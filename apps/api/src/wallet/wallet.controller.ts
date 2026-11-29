import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Query,
  Param,
  Patch,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { LedgerService } from '../ledger/ledger.service';
import { PrismaService } from '../prisma/prisma.service';
import { DepositDto, WithdrawDto, TransferDto, CreatePaymentRequestDto } from './dto/wallet.dto';
import * as crypto from 'crypto';

@UseGuards(JwtAuthGuard)
@Controller('wallet')
export class WalletController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerService: LedgerService,
  ) {}

  @Get()
  async getWallet(@CurrentUser() user: { id: string }) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId: user.id },
      include: { balance: true },
    });

    return {
      id: wallet?.id,
      currency: wallet?.currency || 'INR',
      availableMinor: wallet?.balance?.availableMinor.toString() || '0',
      available: Number(wallet?.balance?.availableMinor || 0n) / 100,
      pendingMinor: wallet?.balance?.pendingMinor.toString() || '0',
      pending: Number(wallet?.balance?.pendingMinor || 0n) / 100,
    };
  }

  @Post('deposit')
  async deposit(@CurrentUser() user: { id: string }, @Body() dto: DepositDto) {
    const amountMinor = BigInt(Math.round(dto.amount * 100));
    const txn = await this.ledgerService.deposit(
      user.id,
      amountMinor,
      dto.description,
      dto.idempotencyKey,
    );
    return {
      message: 'Deposit successful',
      transaction: {
        ...txn,
        amountMinor: txn.amountMinor.toString(),
        amount: Number(txn.amountMinor) / 100,
      },
    };
  }

  @Post('withdraw')
  async withdraw(@CurrentUser() user: { id: string }, @Body() dto: WithdrawDto) {
    const amountMinor = BigInt(Math.round(dto.amount * 100));
    const txn = await this.ledgerService.withdraw(
      user.id,
      amountMinor,
      dto.description,
      dto.idempotencyKey,
    );
    return {
      message: 'Withdrawal successful',
      transaction: {
        ...txn,
        amountMinor: txn.amountMinor.toString(),
        amount: Number(txn.amountMinor) / 100,
      },
    };
  }

  @Post('transfer')
  async transfer(@CurrentUser() user: { id: string }, @Body() dto: TransferDto) {
    const amountMinor = BigInt(Math.round(dto.amount * 100));
    const txn = await this.ledgerService.transfer(
      user.id,
      dto.recipient,
      amountMinor,
      dto.description,
      dto.idempotencyKey,
    );
    return {
      message: 'Transfer successful',
      transaction: {
        ...txn,
        amountMinor: txn.amountMinor.toString(),
        amount: Number(txn.amountMinor) / 100,
      },
    };
  }

  @Get('transactions')
  async getTransactions(
    @CurrentUser() user: { id: string },
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId: user.id },
    });
    if (!wallet) return { transactions: [], total: 0 };

    const take = parseInt(limit, 10);
    const skip = (parseInt(page, 10) - 1) * take;

    const where: any = {
      OR: [{ senderWalletId: wallet.id }, { receiverWalletId: wallet.id }],
    };

    if (type) where.type = type;
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { reference: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [txns, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          senderWallet: { include: { user: { select: { id: true, fullName: true, email: true } } } },
          receiverWallet: { include: { user: { select: { id: true, fullName: true, email: true } } } },
        },
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      transactions: txns.map((t) => ({
        ...t,
        amountMinor: t.amountMinor.toString(),
        amount: Number(t.amountMinor) / 100,
        isDebit: t.senderWalletId === wallet.id,
      })),
      total,
      page: parseInt(page, 10),
      totalPages: Math.ceil(total / take),
    };
  }

  @Get('analytics')
  async getAnalytics(@CurrentUser() user: { id: string }) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId: user.id },
      include: { balance: true },
    });
    if (!wallet) return { totalSent: 0, totalReceived: 0, monthlySpending: [] };

    const sent = await this.prisma.transaction.aggregate({
      where: { senderWalletId: wallet.id, status: 'CAPTURED' },
      _sum: { amountMinor: true },
    });

    const received = await this.prisma.transaction.aggregate({
      where: { receiverWalletId: wallet.id, status: 'CAPTURED' },
      _sum: { amountMinor: true },
    });

    const totalSent = Number(sent._sum.amountMinor || 0n) / 100;
    const totalReceived = Number(received._sum.amountMinor || 0n) / 100;
    const balance = Number(wallet.balance?.availableMinor || 0n) / 100;

    return {
      balance,
      totalSent,
      totalReceived,
      currency: wallet.currency,
    };
  }

  @Post('requests')
  async createPaymentRequest(
    @CurrentUser() user: { id: string },
    @Body() dto: CreatePaymentRequestDto,
  ) {
    const amountMinor = BigInt(Math.round(dto.amount * 100));
    const reference = `REQ_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    let payerId: string | undefined;
    if (dto.payerEmail) {
      const payer = await this.prisma.user.findUnique({
        where: { email: dto.payerEmail.trim().toLowerCase() },
      });
      if (payer) payerId = payer.id;
    }

    const req = await this.prisma.paymentRequest.create({
      data: {
        reference,
        requesterId: user.id,
        payerId,
        payerEmail: dto.payerEmail?.trim().toLowerCase(),
        amountMinor,
        description: dto.description || 'Payment Request',
      },
    });

    return {
      ...req,
      amountMinor: req.amountMinor.toString(),
      amount: Number(req.amountMinor) / 100,
      paymentUrl: `/pay/${req.reference}`,
    };
  }

  @Get('requests')
  async getPaymentRequests(@CurrentUser() user: { id: string }) {
    const [sent, incoming] = await Promise.all([
      this.prisma.paymentRequest.findMany({
        where: { requesterId: user.id },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.paymentRequest.findMany({
        where: {
          OR: [
            { payerId: user.id },
            { payerEmail: (await this.prisma.user.findUnique({ where: { id: user.id } }))?.email },
          ],
        },
        include: { requester: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      sent: sent.map((r) => ({
        ...r,
        amountMinor: r.amountMinor.toString(),
        amount: Number(r.amountMinor) / 100,
      })),
      incoming: incoming.map((r) => ({
        ...r,
        amountMinor: r.amountMinor.toString(),
        amount: Number(r.amountMinor) / 100,
      })),
    };
  }

  @Patch('requests/:id/respond')
  async respondToRequest(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() body: { action: 'ACCEPT' | 'REJECT' },
  ) {
    const req = await this.prisma.paymentRequest.findUnique({
      where: { id },
      include: { requester: true },
    });
    if (!req) throw new Error('Payment request not found');

    if (body.action === 'REJECT') {
      await this.prisma.paymentRequest.update({
        where: { id },
        data: { status: 'REJECTED' },
      });
      return { message: 'Payment request rejected' };
    }

    // If accept, execute transfer
    await this.ledgerService.transfer(
      user.id,
      req.requesterId,
      req.amountMinor,
      `Settlement for ${req.reference}: ${req.description || ''}`,
    );

    await this.prisma.paymentRequest.update({
      where: { id },
      data: { status: 'ACCEPTED', payerId: user.id },
    });

    return { message: 'Payment request accepted and settled' };
  }
}
