import crypto from 'node:crypto';
import {
  ApiErrorCode,
  UserRole,
  type AuthSessionResponse,
  type AuthUserDTO,
  type LoginInput,
  type RegisterInput,
} from '@edusphere/shared';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import {
  generateOpaqueRefreshToken,
  hashTokenSha256,
  signAccessToken,
} from '../../lib/jwt.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import type { AuthStore, StoredUser } from './auth.store.js';

export interface AuthResultWithRefresh {
  session: AuthSessionResponse;
  refreshToken: string;
  refreshExpiresAt: Date;
}

function toUserDTO(user: StoredUser): AuthUserDTO {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

export class AuthService {
  constructor(private readonly store: AuthStore) {}

  private computeRefreshExpiry(): Date {
    return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  }

  private async issueSession(
    user: StoredUser,
    familyId: string,
  ): Promise<AuthResultWithRefresh> {
    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    });
    const refreshToken = generateOpaqueRefreshToken();
    const refreshExpiresAt = this.computeRefreshExpiry();
    await this.store.createRefreshToken({
      userId: user.id,
      tokenHash: hashTokenSha256(refreshToken),
      familyId,
      expiresAt: refreshExpiresAt,
    });

    return {
      session: {
        accessToken,
        user: toUserDTO(user),
      },
      refreshToken,
      refreshExpiresAt,
    };
  }

  async register(input: RegisterInput, requestId: string): Promise<AuthResultWithRefresh> {
    const existing = await this.store.findUserByEmail(input.email);
    if (existing) {
      throw new AppError(409, ApiErrorCode.CONFLICT, 'An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await this.store.createUser({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      role: UserRole.LEARNER,
    });

    await this.store.recordAuditLog({
      actorId: user.id,
      action: 'AUTH_REGISTER',
      resourceType: 'User',
      resourceId: user.id,
      requestId,
      metadata: { role: user.role },
    });

    return this.issueSession(user, crypto.randomUUID());
  }

  async login(input: LoginInput, requestId: string): Promise<AuthResultWithRefresh> {
    const user = await this.store.findUserByEmail(input.email);
    if (!user) {
      throw new AppError(401, ApiErrorCode.UNAUTHORIZED, 'Invalid email or password');
    }
    if (!user.isActive) {
      throw new AppError(403, ApiErrorCode.FORBIDDEN, 'Account has been deactivated');
    }

    const passwordValid = await verifyPassword(user.passwordHash, input.password);
    if (!passwordValid) {
      await this.store.recordAuditLog({
        actorId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        resourceId: user.id,
        requestId,
      });
      throw new AppError(401, ApiErrorCode.UNAUTHORIZED, 'Invalid email or password');
    }

    await this.store.recordAuditLog({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      resourceType: 'User',
      resourceId: user.id,
      requestId,
    });

    return this.issueSession(user, crypto.randomUUID());
  }

  async refresh(rawRefreshToken: string | undefined, requestId: string): Promise<AuthResultWithRefresh> {
    if (!rawRefreshToken) {
      throw new AppError(401, ApiErrorCode.UNAUTHORIZED, 'Refresh token is missing');
    }

    const tokenHash = hashTokenSha256(rawRefreshToken);
    const stored = await this.store.findRefreshTokenByHash(tokenHash);
    if (!stored) {
      throw new AppError(401, ApiErrorCode.TOKEN_INVALID, 'Invalid refresh token');
    }

    // Reuse detection: if a previously rotated/revoked token is re-presented,
    // revoke the entire token family immediately to mitigate token theft.
    if (stored.revokedAt !== null || stored.replacedByTokenId !== null) {
      await this.store.revokeTokenFamily(stored.familyId);
      await this.store.recordAuditLog({
        actorId: stored.userId,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        resourceType: 'RefreshToken',
        resourceId: stored.familyId,
        requestId,
      });
      throw new AppError(
        401,
        ApiErrorCode.TOKEN_REUSE_DETECTED,
        'Refresh token reuse detected; session family revoked',
      );
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      await this.store.revokeTokenFamily(stored.familyId);
      throw new AppError(401, ApiErrorCode.TOKEN_EXPIRED, 'Refresh token has expired');
    }

    const user = await this.store.findUserById(stored.userId);
    if (!user || !user.isActive) {
      await this.store.revokeTokenFamily(stored.familyId);
      throw new AppError(401, ApiErrorCode.UNAUTHORIZED, 'User account is unavailable');
    }

    const newRefreshToken = generateOpaqueRefreshToken();
    const refreshExpiresAt = this.computeRefreshExpiry();
    await this.store.rotateRefreshToken({
      oldTokenId: stored.id,
      newTokenHash: hashTokenSha256(newRefreshToken),
      familyId: stored.familyId,
      userId: user.id,
      expiresAt: refreshExpiresAt,
    });

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    });

    return {
      session: {
        accessToken,
        user: toUserDTO(user),
      },
      refreshToken: newRefreshToken,
      refreshExpiresAt,
    };
  }

  async logout(rawRefreshToken: string | undefined, requestId: string): Promise<void> {
    if (!rawRefreshToken) return;
    const stored = await this.store.findRefreshTokenByHash(hashTokenSha256(rawRefreshToken));
    if (stored) {
      await this.store.revokeTokenFamily(stored.familyId);
      await this.store.recordAuditLog({
        actorId: stored.userId,
        action: 'AUTH_LOGOUT',
        resourceType: 'RefreshToken',
        resourceId: stored.familyId,
        requestId,
      });
    }
  }

  async getMe(userId: string): Promise<AuthUserDTO> {
    const user = await this.store.findUserById(userId);
    if (!user || !user.isActive) {
      throw new AppError(401, ApiErrorCode.UNAUTHORIZED, 'Authenticated user not found');
    }
    return toUserDTO(user);
  }
}
