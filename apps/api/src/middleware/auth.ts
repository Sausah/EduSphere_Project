import { ApiErrorCode, type UserRole } from '@edusphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { verifyAccessToken, type AccessTokenPayload } from '../lib/jwt.js';

declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError(401, ApiErrorCode.UNAUTHORIZED, 'Authentication required'));
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new AppError(401, ApiErrorCode.UNAUTHORIZED, 'Authentication required'));
    return;
  }
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

export function optionalAuthenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    req.user = verifyAccessToken(token);
  } catch {
    // Optional auth leaves req.user undefined on invalid/expired header
  }
  next();
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, ApiErrorCode.UNAUTHORIZED, 'Authentication required'));
      return;
    }
    if (!allowed.includes(req.user.role)) {
      next(
        new AppError(
          403,
          ApiErrorCode.FORBIDDEN,
          `Role ${req.user.role} is not authorized for this resource`,
        ),
      );
      return;
    }
    next();
  };
}
