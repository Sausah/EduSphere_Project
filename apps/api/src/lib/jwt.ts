import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { ApiErrorCode, UserRole } from '@edusphere/shared';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  fullName: string;
}

export function signAccessToken(payload: AccessTokenPayload, expiresIn?: string): string {
  const options: SignOptions = {
    expiresIn: (expiresIn ?? env.JWT_ACCESS_EXPIRES_IN) as SignOptions['expiresIn'],
    issuer: 'edusphere-api',
    audience: 'edusphere-web',
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: 'edusphere-api',
      audience: 'edusphere-web',
    });
    if (typeof decoded === 'string' || !decoded.sub || !decoded.role) {
      throw new AppError(401, ApiErrorCode.TOKEN_INVALID, 'Invalid access token payload');
    }
    return {
      sub: String(decoded.sub),
      email: String(decoded.email),
      role: decoded.role as UserRole,
      fullName: String(decoded.fullName ?? ''),
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError(401, ApiErrorCode.TOKEN_EXPIRED, 'Access token has expired');
    }
    throw new AppError(401, ApiErrorCode.TOKEN_INVALID, 'Invalid access token');
  }
}

export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashTokenSha256(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
