import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { UserRole } from '@payflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto, LoginDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto, ipAddress?: string, userAgent?: string) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    this.logger.log(`Registration request received for ${normalizedEmail}`);

    const existing = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    this.logger.log(`Existing user lookup completed for ${normalizedEmail}: ${existing ? 'found' : 'not found'}`);
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const rounds = Number(process.env.BCRYPT_ROUNDS) || 12;
    const passwordHash = await bcrypt.hash(dto.password, rounds);
    this.logger.log(`Password hashing completed for ${normalizedEmail}`);
    const role = dto.role || UserRole.CUSTOMER;

    const user = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: dto.email.toLowerCase(),
          passwordHash,
          fullName: dto.fullName,
          role,
          status: 'ACTIVE',
          emailVerified: false,
        },
      });

      const wallet = await tx.wallet.create({
        data: {
          userId: createdUser.id,
          currency: 'INR',
        },
      });

      await tx.walletBalance.create({
        data: {
          walletId: wallet.id,
          availableMinor: 0n,
          pendingMinor: 0n,
        },
      });

      await tx.ledgerAccount.create({
        data: {
          walletId: wallet.id,
          code: `WALLET_${createdUser.id.slice(0, 8).toUpperCase()}`,
          name: `${createdUser.fullName} Wallet`,
          currency: 'INR',
          isSystem: false,
        },
      });

      if (role === UserRole.MERCHANT) {
        const merchantCode = `MCH_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        await tx.merchant.create({
          data: {
            userId: createdUser.id,
            merchantCode,
            businessName: dto.businessName || `${dto.fullName} Business`,
            businessEmail: createdUser.email,
            verificationStatus: 'PENDING_VERIFICATION',
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: createdUser.id,
          action: 'USER_REGISTERED',
          resource: 'User',
          resourceId: createdUser.id,
          ipAddress,
        },
      });

      return createdUser;
    });

    this.logger.log(`Database user creation completed for ${user.id} (${user.role})`);
    return this.issueTokensAndSession(user, ipAddress, userAgent);
  }

  async login(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.status === 'SUSPENDED') {
      throw new ForbiddenException('Account is suspended');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Account temporarily locked due to failed login attempts');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: attempts,
          lockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    return this.issueTokensAndSession(user, ipAddress, userAgent);
  }

  async refresh(refreshToken: string, ipAddress?: string, userAgent?: string) {
    let payload: { sub: string; sid: string };
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'change-me-refresh-secret-min-32-chars-dev-only',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session revoked or expired');
    }

    const tokenHash = this.hashToken(refreshToken);
    if (session.refreshTokenHash !== tokenHash) {
      throw new UnauthorizedException('Refresh token mismatch');
    }

    // Revoke old session (refresh token rotation)
    await this.prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokensAndSession(session.user, ipAddress, userAgent);
  }

  async logout(refreshToken: string) {
    try {
      const payload = this.jwtService.verify<{ sid: string }>(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'change-me-refresh-secret-min-32-chars-dev-only',
      });
      await this.prisma.session.updateMany({
        where: { id: payload.sid, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      // Idempotent logout
    }
    return { message: 'Logged out successfully' };
  }

  private async issueTokensAndSession(
    user: { id: string; email: string; fullName: string; role: string },
    ipAddress?: string,
    userAgent?: string,
  ) {
    const sessionId = crypto.randomUUID();

    const accessToken = this.jwtService.sign(
      { sub: user.id, email: user.email, role: user.role },
      {
        secret: process.env.JWT_ACCESS_SECRET || 'change-me-access-secret-min-32-chars-dev-only',
        expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
      },
    );

    const refreshToken = this.jwtService.sign(
      { sub: user.id, sid: sessionId },
      {
        secret: process.env.JWT_REFRESH_SECRET || 'change-me-refresh-secret-min-32-chars-dev-only',
        expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
      },
    );

    await this.prisma.session.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash: this.hashToken(refreshToken),
        ipAddress,
        userAgent,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    this.logger.log(`JWT generation and session creation completed for user ${user.id}`);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
