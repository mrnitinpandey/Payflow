import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Query,
  Param,
  Patch,
  Delete,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import { PaymentStatus, TransactionType, LedgerEntryType } from '@payflow/shared';
import * as crypto from 'crypto';

@UseGuards(JwtAuthGuard)
@Controller('merchant')
export class MerchantController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerService: LedgerService,
  ) {}

  private async getMerchant(userId: string) {
    const merchant = await this.prisma.merchant.findUnique({
      where: { userId },
      include: { user: { include: { wallet: { include: { balance: true } } } } },
    });
    if (!merchant) throw new NotFoundException('Merchant profile not found');
    return merchant;
  }

  @Get('overview')
  async getOverview(@CurrentUser() user: { id: string }) {
    const merchant = await this.getMerchant(user.id);

    const [payments, refunds, recent] = await Promise.all([
      this.prisma.payment.findMany({
        where: { merchantId: merchant.id },
      }),
      this.prisma.refund.findMany({
        where: { payment: { merchantId: merchant.id } },
      }),
      this.prisma.payment.findMany({
        where: { merchantId: merchant.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    const totalVolume = payments
      .filter((p) => p.status === 'CAPTURED' || p.status === 'SETTLED')
      .reduce((acc, p) => acc + Number(p.amountMinor), 0) / 100;

    const successful = payments.filter((p) => p.status === 'CAPTURED' || p.status === 'SETTLED').length;
    const failed = payments.filter((p) => p.status === 'FAILED').length;
    const pending = payments.filter((p) => p.status === 'PENDING' || p.status === 'CREATED').length;
    const totalRefunds = refunds.reduce((acc, r) => acc + Number(r.amountMinor), 0) / 100;
    const successRate = payments.length > 0 ? Math.round((successful / payments.length) * 100) : 100;

    return {
      merchant: {
        id: merchant.id,
        businessName: merchant.businessName,
        merchantCode: merchant.merchantCode,
        verificationStatus: merchant.verificationStatus,
      },
      walletBalance: Number(merchant.user.wallet?.balance?.availableMinor || 0n) / 100,
      totalVolume,
      successful,
      failed,
      pending,
      totalRefunds,
      successRate,
      recent: recent.map((p) => ({
        ...p,
        amountMinor: p.amountMinor.toString(),
        amount: Number(p.amountMinor) / 100,
      })),
    };
  }

  @Get('payments')
  async getPayments(
    @CurrentUser() user: { id: string },
    @Query('status') status?: PaymentStatus,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    const merchant = await this.getMerchant(user.id);
    const take = parseInt(limit, 10);
    const skip = (parseInt(page, 10) - 1) * take;

    const where: any = { merchantId: merchant.id };
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { reference: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { refunds: true },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      payments: payments.map((p) => ({
        ...p,
        amountMinor: p.amountMinor.toString(),
        amount: Number(p.amountMinor) / 100,
        refundedMinor: p.refundedMinor.toString(),
        refunded: Number(p.refundedMinor) / 100,
      })),
      total,
      page: parseInt(page, 10),
      totalPages: Math.ceil(total / take),
    };
  }

  @Post('payments/create')
  async createPayment(
    @CurrentUser() user: { id: string },
    @Body() body: { amount: number; description?: string },
  ) {
    const merchant = await this.getMerchant(user.id);
    const amountMinor = BigInt(Math.round(body.amount * 100));
    const reference = `PAY_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    const payment = await this.prisma.payment.create({
      data: {
        reference,
        merchantId: merchant.id,
        amountMinor,
        description: body.description || 'Payment Order',
        status: PaymentStatus.PENDING,
      },
    });

    return {
      ...payment,
      amountMinor: payment.amountMinor.toString(),
      amount: Number(payment.amountMinor) / 100,
      checkoutUrl: `/checkout/${payment.reference}`,
    };
  }

  @Post('refunds')
  async refundPayment(
    @CurrentUser() user: { id: string },
    @Body() body: { paymentId: string; amount?: number; reason?: string },
  ) {
    const merchant = await this.getMerchant(user.id);
    const payment = await this.prisma.payment.findUnique({
      where: { id: body.paymentId },
      include: { merchant: { include: { user: { include: { wallet: { include: { balance: true, ledgerAccount: true } } } } } } },
    });

    if (!payment || payment.merchantId !== merchant.id) {
      throw new NotFoundException('Payment not found');
    }

    if (payment.status !== PaymentStatus.CAPTURED && payment.status !== PaymentStatus.SETTLED) {
      throw new BadRequestException('Only captured payments can be refunded');
    }

    const availableToRefund = payment.amountMinor - payment.refundedMinor;
    const refundAmountMinor = body.amount ? BigInt(Math.round(body.amount * 100)) : availableToRefund;

    if (refundAmountMinor <= 0n || refundAmountMinor > availableToRefund) {
      throw new BadRequestException('Invalid refund amount');
    }

    const refReference = `REF_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    return this.prisma.$transaction(async (tx) => {
      const updatedRefunded = payment.refundedMinor + refundAmountMinor;
      const newStatus = updatedRefunded === payment.amountMinor ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED;

      const refund = await tx.refund.create({
        data: {
          reference: refReference,
          paymentId: payment.id,
          amountMinor: refundAmountMinor,
          reason: body.reason || 'Merchant initiated refund',
          status: PaymentStatus.REFUNDED,
        },
      });

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedMinor: updatedRefunded,
          status: newStatus,
        },
      });

      return {
        ...refund,
        amountMinor: refund.amountMinor.toString(),
        amount: Number(refund.amountMinor) / 100,
      };
    });
  }

  @Get('refunds')
  async getRefunds(@CurrentUser() user: { id: string }) {
    const merchant = await this.getMerchant(user.id);
    const refunds = await this.prisma.refund.findMany({
      where: { payment: { merchantId: merchant.id } },
      include: { payment: true },
      orderBy: { createdAt: 'desc' },
    });

    return refunds.map((r) => ({
      ...r,
      amountMinor: r.amountMinor.toString(),
      amount: Number(r.amountMinor) / 100,
    }));
  }

  @Get('apikeys')
  async getApiKeys(@CurrentUser() user: { id: string }) {
    const merchant = await this.getMerchant(user.id);
    return this.prisma.apiKey.findMany({
      where: { merchantId: merchant.id, revokedAt: null },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        isActive: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });
  }

  @Post('apikeys')
  async createApiKey(
    @CurrentUser() user: { id: string },
    @Body() body: { name: string },
  ) {
    const merchant = await this.getMerchant(user.id);
    const rawKey = `pf_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawKey.slice(0, 12);
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    const created = await this.prisma.apiKey.create({
      data: {
        merchantId: merchant.id,
        name: body.name || 'Default Secret Key',
        keyPrefix,
        keyHash,
      },
    });

    return {
      id: created.id,
      name: created.name,
      keyPrefix,
      rawKey, // returned only once
      createdAt: created.createdAt,
    };
  }

  @Delete('apikeys/:id')
  async revokeApiKey(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    const merchant = await this.getMerchant(user.id);
    await this.prisma.apiKey.updateMany({
      where: { id, merchantId: merchant.id },
      data: { revokedAt: new Date(), isActive: false },
    });
    return { message: 'API key revoked' };
  }

  @Get('webhooks')
  async getWebhooks(@CurrentUser() user: { id: string }) {
    const merchant = await this.getMerchant(user.id);
    return this.prisma.webhookEndpoint.findMany({
      where: { merchantId: merchant.id },
      include: { deliveries: { take: 5, orderBy: { createdAt: 'desc' } } },
    });
  }

  @Post('webhooks')
  async createWebhook(
    @CurrentUser() user: { id: string },
    @Body() body: { url: string; events?: string[] },
  ) {
    const merchant = await this.getMerchant(user.id);
    const rawSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const secretHash = crypto.createHash('sha256').update(rawSecret).digest('hex');

    const endpoint = await this.prisma.webhookEndpoint.create({
      data: {
        merchantId: merchant.id,
        url: body.url,
        secretHash,
        events: body.events || ['payment.captured', 'refund.created'],
      },
    });

    return {
      ...endpoint,
      rawSecret,
    };
  }
}
