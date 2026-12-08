import type { NextFunction, Response } from 'express';
import { AppError } from '../errors/AppError';
import { env } from '../../config/env';
import type { RequestWithId } from './requestId';

export function notFoundHandler(req: RequestWithId, res: Response): void {
  res.status(404).json({
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
    correlationId: req.requestId ?? null,
  });
}

export function centralErrorHandler(
  err: Error,
  req: RequestWithId,
  res: Response,
  _next: NextFunction,
): void {
  const isAppError = err instanceof AppError;
  const statusCode = isAppError ? err.statusCode : 500;
  const code = isAppError ? err.code : 'INTERNAL_ERROR';
  const message =
    isAppError || env.NODE_ENV !== 'production'
      ? err.message
      : 'An unexpected internal error occurred';

  if (statusCode >= 500) {
    console.error(
      JSON.stringify({
        level: 'error',
        correlationId: req.requestId ?? null,
        code,
        message: err.message,
      }),
    );
  }

  res.status(statusCode).json({
    code,
    message,
    ...(isAppError && err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
    correlationId: req.requestId ?? null,
  });
}
