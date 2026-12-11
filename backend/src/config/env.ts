import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  COOKIE_SAME_SITE: z.enum(['lax', 'none']).optional(),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required in backend/.env'),
  EPHEMERAL_STORE_DRIVER: z.enum(['memory', 'redis']).default('memory'),
  REDIS_URL: z.string().optional().default(''),
  EMAIL_DRIVER: z.enum(['local', 'resend', 'console', 'managed']).default('local'),
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default('SoundSync <onboarding@resend.dev>'),
  STORAGE_DRIVER: z.enum(['local', 'cloudinary', 'disabled', 'managed']).default('local'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  LOCAL_UPLOAD_DIR: z.string().default('./uploads'),
  LOCAL_EMAIL_DIR: z.string().default('./tmp-emails'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  OAUTH_ENCRYPTION_KEY: z.string().min(32, 'OAUTH_ENCRYPTION_KEY must be at least 32 characters'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(14),
  JAMENDO_CLIENT_ID: z.string().optional().default(''),
  SPOTIFY_CLIENT_ID: z.string().optional().default(''),
  SPOTIFY_CLIENT_SECRET: z.string().optional().default(''),
  YOUTUBE_API_KEY: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.flatten().fieldErrors;
  throw new Error(`Invalid environment configuration: ${JSON.stringify(formatted)}`);
}

export const env = parsed.data;

/**
 * Normalize a configured CORS origin by trimming whitespace and stripping trailing slashes.
 */
export function normalizeCorsOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

/**
 * Parse a comma-separated CORS_ORIGIN setting into normalized, non-empty origin strings.
 */
export function parseCorsOrigins(rawOrigins: string): string[] {
  return rawOrigins.split(',').map(normalizeCorsOrigin).filter(Boolean);
}
