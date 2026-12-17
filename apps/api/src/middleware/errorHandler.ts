import { ApiErrorCode } from '@edusphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { AppError } from '../lib/errors.js';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: ApiErrorCode.NOT_FOUND,
      message: `Route ${req.method} ${req.originalUrl} not found`,
      requestId: req.requestId ?? 'unknown',
    },
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId ?? 'unknown';

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        requestId,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: ApiErrorCode.VALIDATION_ERROR,
        message: 'Request validation failed',
        requestId,
        details: err.flatten(),
      },
    });
    return;
  }

  logger.error({ err, requestId }, 'Unhandled server error');
  res.status(500).json({
    error: {
      code: ApiErrorCode.INTERNAL_ERROR,
      message: 'An unexpected internal error occurred',
      requestId,
    },
  });
}
