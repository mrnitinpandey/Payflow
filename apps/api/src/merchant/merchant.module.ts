import { Module } from '@nestjs/common';
import { MerchantController } from './merchant.controller';
import { LedgerModule } from '../ledger/ledger.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule, LedgerModule],
  controllers: [MerchantController],
})
export class MerchantModule {}
