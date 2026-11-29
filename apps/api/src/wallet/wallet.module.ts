import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { LedgerModule } from '../ledger/ledger.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule, LedgerModule],
  controllers: [WalletController],
})
export class WalletModule {}
