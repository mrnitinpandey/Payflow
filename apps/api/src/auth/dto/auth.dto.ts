import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from '@payflow/shared';

export class RegisterDto {
  @ApiProperty({ example: 'alice@payflow.dev' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'StrongPass@123', minLength: 8 })
  @IsString()
  @MinLength(8)
  password: string;

  @ApiProperty({ example: 'Alice Johnson' })
  @IsString()
  @MinLength(2)
  fullName: string;

  @ApiProperty({ enum: [UserRole.CUSTOMER, UserRole.MERCHANT], required: false, default: UserRole.CUSTOMER })
  @IsOptional()
  @IsEnum([UserRole.CUSTOMER, UserRole.MERCHANT])
  role?: UserRole.CUSTOMER | UserRole.MERCHANT;

  @ApiProperty({ example: 'Acme Store', required: false })
  @IsOptional()
  @IsString()
  businessName?: string;
}

export class LoginDto {
  @ApiProperty({ example: 'customer@payflow.dev' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'PayFlow@Dev2026!' })
  @IsString()
  @MinLength(1)
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  refreshToken: string;
}
