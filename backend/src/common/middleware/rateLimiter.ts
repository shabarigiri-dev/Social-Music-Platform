import rateLimit from 'express-rate-limit';
import { env } from '../../config/env';

function createLimiter(windowMs: number, max: number, code: string, message: string) {
  return rateLimit({
    windowMs,
    max: env.NODE_ENV === 'production' ? max : max * 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        code,
        message,
      });
    },
  });
}

export const authRateLimiter = createLimiter(
  15 * 60 * 1000,
  30,
  'AUTH_RATE_LIMIT',
  'Too many authentication attempts. Please try again later.',
);

export const searchRateLimiter = createLimiter(
  60 * 1000,
  60,
  'SEARCH_RATE_LIMIT',
  'Search rate limit exceeded. Please slow down.',
);

export const mutationRateLimiter = createLimiter(
  60 * 1000,
  120,
  'MUTATION_RATE_LIMIT',
  'Too many requests. Please slow down.',
);
