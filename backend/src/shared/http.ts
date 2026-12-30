import type { NextFunction, Request, Response } from 'express';
import { isAppError } from '@/shared/errors.js';

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (isAppError(error)) {
    const details = error.details === undefined ? {} : { details: error.details };
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...details,
      },
    });
    return;
  }

  console.error(error);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    },
  });
}
