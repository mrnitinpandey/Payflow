import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentStatus, TransactionType, LedgerEntryType } from '@payflow/shared';
import * as crypto from 'crypto';

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':reference')
  async getCheckoutDetails(@Param('reference') reference: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { reference },
      include: {
        merchant: {
          select: { businessName: true, merchantCode: true, businessEmail: true },
        },
      },
    });

    if (!payment) throw new NotFoundException('Payment session not found');

    return {
      reference: payment.reference,
      status: payment.status,
      amountMinor: payment.amountMinor.toString(),
      amount: Number(payment.amountMinor) / 100,
      currency: payment.currency,
      description: payment.description,
      merchant: payment.merchant,
    };
  }

  @UseGuards(JwtAuthGuard)
  @Post(':reference/pay')
  async processPayment(
    @CurrentUser() user: { id: string },
    @Param('reference') reference: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { reference },
        include: {
          merchant: {
            include: {
              user: {
                include: {
                  wallet: { include: { balance: true, ledgerAccount: true } },
                },
              },
            },
          },
        },
      });

      if (!payment) throw new NotFoundException('Payment session not found');
      if (payment.status !== PaymentStatus.PENDING && payment.status !== PaymentStatus.CREATED) {
        throw new BadRequestException('Payment is already processed or expired');
      }

      const customer = await tx.user.findUnique({
        where: { id: user.id },
        include: { wallet: { include: { balance: true, ledgerAccount: true } } },
      });

      if (!customer || !customer.wallet || !customer.wallet.balance || !customer.wallet.ledgerAccount) {
        throw new BadRequestException('Customer wallet not found');
      }

      if (customer.wallet.balance.availableMinor < payment.amountMinor) {
        throw new BadRequestException('Insufficient wallet balance');
      }

      const merchantWallet = payment.merchant.user.wallet;
      if (!merchantWallet || !merchantWallet.balance || !merchantWallet.ledgerAccount) {
        throw new BadRequestException('Merchant wallet not found');
      }

      // Deduct from customer wallet
      await tx.walletBalance.update({
        where: { walletId: customer.wallet.id },
        data: {
          availableMinor: { decrement: payment.amountMinor },
          version: { increment: 1 },
        },
      });

      // Credit to merchant wallet
      await tx.walletBalance.update({
        where: { walletId: merchantWallet.id },
        data: {
          availableMinor: { increment: payment.amountMinor },
          version: { increment: 1 },
        },
      });

      const txnRef = `TXN_MCH_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

      // Create transaction
      const txn = await tx.transaction.create({
        data: {
          reference: txnRef,
          type: TransactionType.MERCHANT_PAYMENT,
          status: PaymentStatus.CAPTURED,
          amountMinor: payment.amountMinor,
          currency: payment.currency,
          description: `Checkout for ${payment.reference}: ${payment.description || ''}`,
          senderWalletId: customer.wallet.id,
          receiverWalletId: merchantWallet.id,
          paymentId: payment.id,
        },
      });

      // Double-entry ledger
      await tx.ledgerEntry.createMany({
        data: [
          {
            transactionId: txn.id,
            ledgerAccountId: customer.wallet.ledgerAccount.id,
            entryType: LedgerEntryType.DEBIT,
            amountMinor: payment.amountMinor,
            currency: payment.currency,
            reference: txnRef,
            description: `Payment to ${payment.merchant.businessName}`,
          },
          {
            transactionId: txn.id,
            ledgerAccountId: merchantWallet.ledgerAccount.id,
            entryType: LedgerEntryType.CREDIT,
            amountMinor: payment.amountMinor,
            currency: payment.currency,
            reference: txnRef,
            description: `Payment from customer ${customer.email}`,
          },
        ],
      });

      // Update payment
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.CAPTURED,
          customerUserId: customer.id,
          capturedAt: new Date(),
        },
      });

      return {
        message: 'Payment completed successfully',
        reference: payment.reference,
        transactionReference: txnRef,
        amount: Number(payment.amountMinor) / 100,
        status: PaymentStatus.CAPTURED,
      };
    });
  }
}
