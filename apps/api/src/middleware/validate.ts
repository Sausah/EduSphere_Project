import { ApiErrorCode } from '@edusphere/shared';
import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';
import { AppError } from '../lib/errors.js';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      next();
    } catch (err) {
      if (err instanceof Error && 'flatten' in err) {
        next(
          new AppError(
            400,
            ApiErrorCode.VALIDATION_ERROR,
            'Request validation failed',
            (err as { flatten: () => unknown }).flatten(),
          ),
        );
        return;
      }
      next(err);
    }
  };
}
