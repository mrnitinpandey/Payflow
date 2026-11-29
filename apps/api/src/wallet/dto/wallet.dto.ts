import { IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class DepositDto {
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  amount: number; // in normal currency units, e.g. 100 for ₹100.00

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class WithdrawDto {
  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  amount: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class TransferDto {
  @IsNotEmpty()
  @IsString()
  recipient: string; // email or user ID

  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  amount: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}

export class CreatePaymentRequestDto {
  @IsOptional()
  @IsString()
  payerEmail?: string;

  @IsNumber()
  @IsPositive()
  @Type(() => Number)
  amount: number;

  @IsOptional()
  @IsString()
  description?: string;
}
