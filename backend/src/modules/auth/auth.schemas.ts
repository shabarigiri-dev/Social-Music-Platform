import { z } from 'zod';

export const usernameRegex = /^[a-zA-Z0-9_]{3,30}$/;

export const registerSchema = z.object({
  email: z.string().trim().email('Valid email address is required').max(191),
  username: z
    .string()
    .trim()
    .regex(usernameRegex, 'Username must be 3-30 characters (letters, numbers, underscores)'),
  displayName: z.string().trim().min(1).max(80).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  tosAccepted: z.literal(true, { error: 'You must accept the Terms of Service and Privacy Policy' }),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or username is required').max(191),
  password: z.string().min(1, 'Password is required').max(128),
});

export const mfaVerifySchema = z.object({
  mfaChallengeToken: z.string().min(16),
  code: z.string().trim().regex(/^\d{6}$/, '6-digit TOTP code is required'),
});

export const mfaConfirmSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, '6-digit TOTP code is required'),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(191),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16),
  newPassword: z.string().min(8).max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const changeEmailSchema = z.object({
  currentPassword: z.string().min(1),
  newEmail: z.string().trim().email().max(191),
});

export const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1),
});
