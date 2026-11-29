import { Module } from '@nestjs/common';
import { CheckoutController } from './checkout.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [CheckoutController],
})
export class CheckoutModule {}
