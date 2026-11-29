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
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole, AccountStatus, FraudDecision } from '@payflow/shared';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  async getOverview() {
    const [
      totalUsers,
      totalMerchants,
      payments,
      refunds,
      fraudAlerts,
      recentUsers,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.merchant.count(),
      this.prisma.payment.findMany({ select: { status: true, amountMinor: true } }),
      this.prisma.refund.findMany({ select: { amountMinor: true } }),
      this.prisma.fraudAssessment.count({ where: { decision: 'FLAG' } }),
      this.prisma.user.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: { id: true, email: true, fullName: true, role: true, status: true, createdAt: true },
      }),
    ]);

    const totalVolume = payments
      .filter((p) => p.status === 'CAPTURED' || p.status === 'SETTLED')
      .reduce((acc, p) => acc + Number(p.amountMinor), 0) / 100;

    const successfulPayments = payments.filter((p) => p.status === 'CAPTURED' || p.status === 'SETTLED').length;
    const failedPayments = payments.filter((p) => p.status === 'FAILED').length;
    const pendingPayments = payments.filter((p) => p.status === 'PENDING' || p.status === 'CREATED').length;
    const totalRefundsVolume = refunds.reduce((acc, r) => acc + Number(r.amountMinor), 0) / 100;

    return {
      totalUsers,
      totalMerchants,
      totalVolume,
      successfulPayments,
      failedPayments,
      pendingPayments,
      totalRefundsVolume,
      fraudAlerts,
      recentUsers,
    };
  }

  @Get('users')
  async getUsers(
    @Query('search') search?: string,
    @Query('role') role?: UserRole,
    @Query('status') status?: AccountStatus,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    const take = parseInt(limit, 10);
    const skip = (parseInt(page, 10) - 1) * take;

    const where: any = {};
    if (role) where.role = role;
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { fullName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          wallet: { include: { balance: true } },
          merchant: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        status: u.status,
        walletBalance: Number(u.wallet?.balance?.availableMinor || 0n) / 100,
        merchantCode: u.merchant?.merchantCode,
        createdAt: u.createdAt,
      })),
      total,
      page: parseInt(page, 10),
      totalPages: Math.ceil(total / take),
    };
  }

  @Patch('users/:id/status')
  async updateUserStatus(
    @CurrentUser() admin: { id: string },
    @Param('id') userId: string,
    @Body() body: { status: AccountStatus },
  ) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status: body.status },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: `USER_STATUS_${body.status}`,
        resource: 'User',
        resourceId: userId,
      },
    });

    return updated;
  }

  @Get('merchants')
  async getMerchants() {
    return this.prisma.merchant.findMany({
      include: {
        user: { select: { email: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch('merchants/:id/verify')
  async verifyMerchant(
    @CurrentUser() admin: { id: string },
    @Param('id') merchantId: string,
    @Body() body: { status: AccountStatus },
  ) {
    const updated = await this.prisma.merchant.update({
      where: { id: merchantId },
      data: { verificationStatus: body.status },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: `MERCHANT_VERIFICATION_${body.status}`,
        resource: 'Merchant',
        resourceId: merchantId,
      },
    });

    return updated;
  }

  @Get('transactions')
  async getAllTransactions(
    @Query('page') page = '1',
    @Query('limit') limit = '10',
    @Query('search') search?: string,
  ) {
    const take = parseInt(limit, 10);
    const skip = (parseInt(page, 10) - 1) * take;

    const where: any = {};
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
          senderWallet: { include: { user: { select: { email: true, fullName: true } } } },
          receiverWallet: { include: { user: { select: { email: true, fullName: true } } } },
          ledgerEntries: true,
        },
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      transactions: txns.map((t) => ({
        ...t,
        amountMinor: t.amountMinor.toString(),
        amount: Number(t.amountMinor) / 100,
      })),
      total,
      page: parseInt(page, 10),
      totalPages: Math.ceil(total / take),
    };
  }

  @Get('ledger')
  async getLedgerEntries(@Query('page') page = '1', @Query('limit') limit = '15') {
    const take = parseInt(limit, 10);
    const skip = (parseInt(page, 10) - 1) * take;

    const [entries, total] = await Promise.all([
      this.prisma.ledgerEntry.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { ledgerAccount: true },
      }),
      this.prisma.ledgerEntry.count(),
    ]);

    const totalDebits = await this.prisma.ledgerEntry.aggregate({
      where: { entryType: 'DEBIT' },
      _sum: { amountMinor: true },
    });

    const totalCredits = await this.prisma.ledgerEntry.aggregate({
      where: { entryType: 'CREDIT' },
      _sum: { amountMinor: true },
    });

    return {
      entries: entries.map((e) => ({
        ...e,
        amountMinor: e.amountMinor.toString(),
        amount: Number(e.amountMinor) / 100,
      })),
      total,
      isBalanced: totalDebits._sum.amountMinor === totalCredits._sum.amountMinor,
      totalDebits: Number(totalDebits._sum.amountMinor || 0n) / 100,
      totalCredits: Number(totalCredits._sum.amountMinor || 0n) / 100,
      page: parseInt(page, 10),
      totalPages: Math.ceil(total / take),
    };
  }

  @Get('audit-logs')
  async getAuditLogs() {
    return this.prisma.auditLog.findMany({
      include: { actor: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Get('fraud')
  async getFraudAlerts() {
    return this.prisma.fraudAssessment.findMany({
      include: { transaction: true, payment: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Patch('fraud/:id')
  async resolveFraud(
    @CurrentUser() admin: { id: string },
    @Param('id') id: string,
    @Body() body: { decision: FraudDecision; notes?: string },
  ) {
    return this.prisma.fraudAssessment.update({
      where: { id },
      data: {
        decision: body.decision,
        notes: body.notes,
        reviewedBy: admin.id,
        reviewedAt: new Date(),
      },
    });
  }

  @Post('reconcile')
  async runReconciliation(@CurrentUser() admin: { id: string }) {
    const totalDebits = await this.prisma.ledgerEntry.aggregate({
      where: { entryType: 'DEBIT' },
      _sum: { amountMinor: true },
    });
    const totalCredits = await this.prisma.ledgerEntry.aggregate({
      where: { entryType: 'CREDIT' },
      _sum: { amountMinor: true },
    });

    const balanced = totalDebits._sum.amountMinor === totalCredits._sum.amountMinor;

    await this.prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: 'RUN_RECONCILIATION',
        resource: 'Ledger',
        details: { balanced, totalDebits: totalDebits._sum.amountMinor?.toString(), totalCredits: totalCredits._sum.amountMinor?.toString() },
      },
    });

    return {
      status: balanced ? 'SUCCESS' : 'MISMATCH_DETECTED',
      balanced,
      debitSum: Number(totalDebits._sum.amountMinor || 0n) / 100,
      creditSum: Number(totalCredits._sum.amountMinor || 0n) / 100,
      timestamp: new Date(),
    };
  }
}
