import type { NextFunction, Response } from 'express';
import type { GlobalRole } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError';
import { isSuspensionActive, verifyAccessToken, type AccessTokenClaims } from '../security/crypto';
import { databaseBoundary } from '../storage/prismaClient';
import { env } from '../../config/env';
import type { RequestWithId } from './requestId';

export interface AuthenticatedRequest extends RequestWithId {
  user?: AccessTokenClaims;
}

interface CachedAuthAccount {
  id: string;
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';
  globalRole: GlobalRole;
  emailVerified: boolean;
  username: string;
  suspendedUntil: Date | null;
  expiresAtMs: number;
}

const AUTH_CACHE_TTL_MS = 10_000;
const AUTH_CACHE_MAX = 5_000;
const authAccountCache = new Map<string, CachedAuthAccount>();

export function invalidateAuthAccountCache(accountId?: string): void {
  if (!accountId) {
    authAccountCache.clear();
    return;
  }
  authAccountCache.delete(accountId);
}

async function resolveAccountForAuth(accountId: string): Promise<Omit<CachedAuthAccount, 'expiresAtMs'> | null> {
  const useCache = env.NODE_ENV !== 'test';
  if (useCache) {
    const cached = authAccountCache.get(accountId);
    if (cached && cached.expiresAtMs > Date.now()) {
      return cached;
    }
  }

  const prisma = databaseBoundary.getClient();
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      accountStatus: true,
      globalRole: true,
      emailVerified: true,
      username: true,
      suspendedUntil: true,
    },
  });
  if (!account) {
    authAccountCache.delete(accountId);
    return null;
  }

  if (useCache) {
    if (authAccountCache.size >= AUTH_CACHE_MAX) {
      const oldestKey = authAccountCache.keys().next().value;
      if (oldestKey) authAccountCache.delete(oldestKey);
    }
    authAccountCache.set(accountId, {
      ...account,
      expiresAtMs: Date.now() + AUTH_CACHE_TTL_MS,
    });
  }

  return account;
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
    const account = await resolveAccountForAuth(claims.sub);
    if (!account || account.accountStatus === 'DELETED' || account.accountStatus === 'BANNED') {
      next(new UnauthorizedError('Account is inactive or unavailable'));
      return;
    }
    if (account.accountStatus === 'SUSPENDED' && isSuspensionActive(account.suspendedUntil)) {
      next(new ForbiddenError('Account is currently suspended'));
      return;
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
