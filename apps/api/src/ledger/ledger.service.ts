import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionType, LedgerEntryType, PaymentStatus } from '@payflow/shared';
import * as crypto from 'crypto';

@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async deposit(userId: string, amountMinor: bigint, description?: string, idempotencyKey?: string) {
    if (amountMinor <= 0n) {
      throw new BadRequestException('Amount must be positive');
    }

    if (idempotencyKey) {
      const existing = await this.prisma.transaction.findFirst({
        where: { idempotencyKey },
      });
      if (existing) return existing;
    }

    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({
        where: { userId },
        include: { balance: true, ledgerAccount: true },
      });
      if (!wallet || !wallet.balance || !wallet.ledgerAccount) {
        throw new NotFoundException('Wallet not found');
      }

      const treasury = await tx.ledgerAccount.findUnique({
        where: { code: 'SYS_TREASURY' },
      });
      if (!treasury) {
        throw new NotFoundException('System treasury ledger account missing');
      }

      const reference = `TXN_DEP_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

      // Update wallet balance
      await tx.walletBalance.update({
        where: { walletId: wallet.id },
        data: {
          availableMinor: { increment: amountMinor },
          version: { increment: 1 },
        },
      });

      // Create transaction
      const txn = await tx.transaction.create({
        data: {
          reference,
          type: TransactionType.DEPOSIT,
          status: PaymentStatus.CAPTURED,
          amountMinor,
          currency: wallet.currency,
          description: description || 'Wallet Deposit',
          receiverWalletId: wallet.id,
          idempotencyKey,
        },
      });

      // Double-entry ledger: Credit user wallet, Debit treasury
      await tx.ledgerEntry.createMany({
        data: [
          {
            transactionId: txn.id,
            ledgerAccountId: treasury.id,
            entryType: LedgerEntryType.DEBIT,
            amountMinor,
            currency: wallet.currency,
            reference,
            description: `Deposit to ${wallet.ledgerAccount.name}`,
          },
          {
            transactionId: txn.id,
            ledgerAccountId: wallet.ledgerAccount.id,
            entryType: LedgerEntryType.CREDIT,
            amountMinor,
            currency: wallet.currency,
            reference,
            description: `Deposit from treasury`,
          },
        ],
      });

      return txn;
    });
  }

  async withdraw(userId: string, amountMinor: bigint, description?: string, idempotencyKey?: string) {
    if (amountMinor <= 0n) {
      throw new BadRequestException('Amount must be positive');
    }

    if (idempotencyKey) {
      const existing = await this.prisma.transaction.findFirst({
        where: { idempotencyKey },
      });
      if (existing) return existing;
    }

    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({
        where: { userId },
        include: { balance: true, ledgerAccount: true },
      });
      if (!wallet || !wallet.balance || !wallet.ledgerAccount) {
        throw new NotFoundException('Wallet not found');
      }

      if (wallet.balance.availableMinor < amountMinor) {
        throw new BadRequestException('Insufficient wallet balance');
      }

      const treasury = await tx.ledgerAccount.findUnique({
        where: { code: 'SYS_TREASURY' },
      });
      if (!treasury) {
        throw new NotFoundException('System treasury ledger account missing');
      }

      const reference = `TXN_WTH_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

      await tx.walletBalance.update({
        where: { walletId: wallet.id },
        data: {
          availableMinor: { decrement: amountMinor },
          version: { increment: 1 },
        },
      });

      const txn = await tx.transaction.create({
        data: {
          reference,
          type: TransactionType.WITHDRAWAL,
          status: PaymentStatus.CAPTURED,
          amountMinor,
          currency: wallet.currency,
          description: description || 'Wallet Withdrawal',
          senderWalletId: wallet.id,
          idempotencyKey,
        },
      });

      // Double-entry ledger: Debit user wallet, Credit treasury
      await tx.ledgerEntry.createMany({
        data: [
          {
            transactionId: txn.id,
            ledgerAccountId: wallet.ledgerAccount.id,
            entryType: LedgerEntryType.DEBIT,
            amountMinor,
            currency: wallet.currency,
            reference,
            description: `Withdrawal from ${wallet.ledgerAccount.name}`,
          },
          {
            transactionId: txn.id,
            ledgerAccountId: treasury.id,
            entryType: LedgerEntryType.CREDIT,
            amountMinor,
            currency: wallet.currency,
            reference,
            description: `Withdrawal to external payout`,
          },
        ],
      });

      return txn;
    });
  }

  async transfer(
    senderUserId: string,
    recipientEmailOrId: string,
    amountMinor: bigint,
    description?: string,
    idempotencyKey?: string,
  ) {
    if (amountMinor <= 0n) {
      throw new BadRequestException('Amount must be positive');
    }

    if (idempotencyKey) {
      const existing = await this.prisma.transaction.findFirst({
        where: { idempotencyKey },
      });
      if (existing) return existing;
    }

    return this.prisma.$transaction(async (tx) => {
      const sender = await tx.user.findUnique({
        where: { id: senderUserId },
        include: { wallet: { include: { balance: true, ledgerAccount: true } } },
      });
      if (!sender || !sender.wallet || !sender.wallet.balance || !sender.wallet.ledgerAccount) {
        throw new NotFoundException('Sender wallet not found');
      }

      // Find recipient
      const recipient = await tx.user.findFirst({
        where: {
          OR: [
            { email: recipientEmailOrId.trim().toLowerCase() },
            { id: recipientEmailOrId.trim() },
          ],
        },
        include: { wallet: { include: { balance: true, ledgerAccount: true } } },
      });

      if (!recipient || !recipient.wallet || !recipient.wallet.balance || !recipient.wallet.ledgerAccount) {
        throw new NotFoundException('Recipient user or wallet not found');
      }

      if (sender.id === recipient.id) {
        throw new BadRequestException('Cannot transfer funds to yourself');
      }

      if (sender.wallet.balance.availableMinor < amountMinor) {
        throw new BadRequestException('Insufficient wallet balance');
      }

      const reference = `TXN_TRF_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

      // Update sender balance
      await tx.walletBalance.update({
        where: { walletId: sender.wallet.id },
        data: {
          availableMinor: { decrement: amountMinor },
          version: { increment: 1 },
        },
      });

      // Update recipient balance
      await tx.walletBalance.update({
        where: { walletId: recipient.wallet.id },
        data: {
          availableMinor: { increment: amountMinor },
          version: { increment: 1 },
        },
      });

      const txn = await tx.transaction.create({
        data: {
          reference,
          type: TransactionType.TRANSFER,
          status: PaymentStatus.CAPTURED,
          amountMinor,
          currency: sender.wallet.currency,
          description: description || `Transfer to ${recipient.fullName}`,
          senderWalletId: sender.wallet.id,
          receiverWalletId: recipient.wallet.id,
          idempotencyKey,
        },
      });

      // Double-entry ledger: Debit sender ledger account, Credit recipient ledger account
      await tx.ledgerEntry.createMany({
        data: [
          {
            transactionId: txn.id,
            ledgerAccountId: sender.wallet.ledgerAccount.id,
            entryType: LedgerEntryType.DEBIT,
            amountMinor,
            currency: sender.wallet.currency,
            reference,
            description: `Transfer to ${recipient.fullName} (${recipient.email})`,
          },
          {
            transactionId: txn.id,
            ledgerAccountId: recipient.wallet.ledgerAccount.id,
            entryType: LedgerEntryType.CREDIT,
            amountMinor,
            currency: recipient.wallet.currency,
            reference,
            description: `Transfer from ${sender.fullName} (${sender.email})`,
          },
        ],
      });

      // Audit logs
      await tx.auditLog.create({
        data: {
          actorId: sender.id,
          action: 'TRANSFER_SENT',
          resource: 'Transaction',
          resourceId: txn.id,
          details: { recipientId: recipient.id, amountMinor: amountMinor.toString() },
        },
      });

      return txn;
    });
  }
}
