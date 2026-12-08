import type { NextFunction, Response } from 'express';
import type { GlobalRole } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError';
import { verifyAccessToken, type AccessTokenClaims } from '../security/crypto';
import { databaseBoundary } from '../storage/prismaClient';
import type { RequestWithId } from './requestId';

export interface AuthenticatedRequest extends RequestWithId {
  user?: AccessTokenClaims;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      next(new UnauthorizedError('Missing or invalid Authorization header'));
      return;
    }
    const token = header.slice('Bearer '.length).trim();
    const claims = verifyAccessToken(token);
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({
      where: { id: claims.sub },
      select: { id: true, accountStatus: true, globalRole: true, emailVerified: true, username: true, suspendedUntil: true },
    });
    if (!account || account.accountStatus === 'DELETED' || account.accountStatus === 'BANNED') {
      next(new UnauthorizedError('Account is inactive or unavailable'));
      return;
    }
    if (account.accountStatus === 'SUSPENDED') {
      if (account.suspendedUntil && account.suspendedUntil > new Date()) {
        next(new ForbiddenError('Account is currently suspended'));
        return;
      }
    }
    req.user = {
      sub: account.id,
      role: account.globalRole,
      emailVerified: account.emailVerified,
      username: account.username,
    };
    next();
  } catch {
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.header('authorization');
  if (!header || !header.startsWith('Bearer ')) {
    next();
    return;
  }
  await requireAuth(req, _res, next);
}

export function requireVerifiedEmail(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    next(new UnauthorizedError());
    return;
  }
  if (!req.user.emailVerified) {
    next(new ForbiddenError('Email verification is required for this action'));
    return;
  }
  next();
}

export function requireRole(...allowedRoles: GlobalRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError('Insufficient platform permissions'));
      return;
    }
    next();
  };
}
