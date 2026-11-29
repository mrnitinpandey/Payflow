import 'dotenv/config';
import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const devPassword = 'PayFlow@Dev2026!';
  const passwordHash = await bcrypt.hash(devPassword, 10);

  // System Ledger Accounts
  await prisma.ledgerAccount.upsert({
    where: { code: 'SYS_TREASURY' },
    update: {},
    create: {
      code: 'SYS_TREASURY',
      name: 'PayFlow System Treasury',
      currency: 'INR',
      isSystem: true,
    },
  });

  const demoUsers = [
    {
      email: 'customer@payflow.dev',
      fullName: 'Aarav Sharma (Demo Customer)',
      role: UserRole.CUSTOMER,
      initialBalanceMinor: 2500000n, // ₹25,000.00
    },
    {
      email: 'merchant@payflow.dev',
      fullName: 'Priya Patel (Demo Merchant)',
      role: UserRole.MERCHANT,
      initialBalanceMinor: 10000000n, // ₹1,00,000.00
      businessName: 'PayFlow Demo Store',
    },
    {
      email: 'admin@payflow.dev',
      fullName: 'Vikram Singh (Demo Admin)',
      role: UserRole.ADMIN,
      initialBalanceMinor: 0n,
    },
  ];

  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash,
        fullName: u.fullName,
        role: u.role,
        status: 'ACTIVE',
        emailVerified: true,
      },
    });

    const wallet = await prisma.wallet.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        currency: 'INR',
      },
    });

    await prisma.walletBalance.upsert({
      where: { walletId: wallet.id },
      update: {},
      create: {
        walletId: wallet.id,
        availableMinor: u.initialBalanceMinor,
        pendingMinor: 0n,
      },
    });

    await prisma.ledgerAccount.upsert({
      where: { walletId: wallet.id },
      update: {},
      create: {
        walletId: wallet.id,
        code: `WALLET_${user.id.slice(0, 8).toUpperCase()}`,
        name: `${user.fullName} Wallet`,
        currency: 'INR',
        isSystem: false,
      },
    });

    if (u.role === UserRole.MERCHANT && u.businessName) {
      await prisma.merchant.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          merchantCode: 'MCH_DEMO001',
          businessName: u.businessName,
          businessEmail: u.email,
          description: 'Official PayFlow Demo Merchant Store',
          verificationStatus: 'ACTIVE',
        },
      });
    }
  }

  console.log('Seeded demo accounts:');
  console.log('  Customer: customer@payflow.dev / PayFlow@Dev2026!');
  console.log('  Merchant: merchant@payflow.dev / PayFlow@Dev2026!');
  console.log('  Admin:    admin@payflow.dev    / PayFlow@Dev2026!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
