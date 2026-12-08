import { Router } from 'express';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { requireAuth } from '../../common/middleware/auth';
import { authRateLimiter, mutationRateLimiter } from '../../common/middleware/rateLimiter';
import { validateBody } from '../../common/middleware/validate';
import {
  changeEmailSchema,
  changePasswordSchema,
  deleteAccountSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaConfirmSchema,
  mfaVerifySchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from './auth.schemas';
import type { IEphemeralStore } from '../../common/storage/ephemeralStore';
import type { IEmailAdapter } from '../../integrations/email/emailAdapter';

export function createAuthRouter(ephemeralStore: IEphemeralStore, emailAdapter: IEmailAdapter): {
  authRouter: Router;
  legalRouter: Router;
  authService: AuthService;
} {
  const authService = new AuthService(ephemeralStore, emailAdapter);
  const controller = new AuthController(authService);
  const authRouter = Router();

  authRouter.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-01', code: 'AUTH', status: 'active' });
  });

  authRouter.post('/register', authRateLimiter, validateBody(registerSchema), controller.register);
  authRouter.post('/login', authRateLimiter, validateBody(loginSchema), controller.login);
  authRouter.post('/mfa/verify', authRateLimiter, validateBody(mfaVerifySchema), controller.verifyMfa);
  authRouter.post('/refresh', authRateLimiter, controller.refresh);
  authRouter.post('/logout', controller.logout);
  authRouter.post('/verify-email', authRateLimiter, validateBody(verifyEmailSchema), controller.verifyEmail);
  authRouter.post('/verify-email/resend', requireAuth, authRateLimiter, controller.resendVerification);
  authRouter.post('/password/forgot', authRateLimiter, validateBody(forgotPasswordSchema), controller.forgotPassword);
  authRouter.post('/password/reset', authRateLimiter, validateBody(resetPasswordSchema), controller.resetPassword);

  authRouter.get('/me', requireAuth, controller.me);
  authRouter.post('/password/change', requireAuth, mutationRateLimiter, validateBody(changePasswordSchema), controller.changePassword);
  authRouter.post('/email/change', requireAuth, mutationRateLimiter, validateBody(changeEmailSchema), controller.changeEmail);
  authRouter.get('/sessions', requireAuth, controller.listSessions);
  authRouter.delete('/sessions/:id', requireAuth, mutationRateLimiter, controller.revokeSession);
  authRouter.post('/mfa/setup', requireAuth, mutationRateLimiter, controller.setupMfa);
  authRouter.post('/mfa/enable', requireAuth, mutationRateLimiter, validateBody(mfaConfirmSchema), controller.enableMfa);
  authRouter.post('/mfa/disable', requireAuth, mutationRateLimiter, validateBody(mfaConfirmSchema), controller.disableMfa);
  authRouter.get('/export', requireAuth, controller.exportData);
  authRouter.delete('/account', requireAuth, mutationRateLimiter, validateBody(deleteAccountSchema), controller.deleteAccount);

  const legalRouter = Router();
  legalRouter.get('/terms', (_req, res) => {
    res.json({
      title: 'Terms of Service',
      effectiveDate: '2026-12-07',
      summary:
        'Users must be at least 13 years old (16+ where required), respect community guidelines, and use only legally authorized media playback integrations.',
    });
  });
  legalRouter.get('/privacy', (_req, res) => {
    res.json({
      title: 'Privacy Policy',
      effectiveDate: '2026-12-07',
      summary:
        'We collect minimal account data, never expose email addresses or private activity publicly, and support self-service data export and account erasure.',
    });
  });
  legalRouter.get('/dmca', (_req, res) => {
    res.json({
      title: 'Copyright & DMCA Notice',
      effectiveDate: '2026-12-07',
      summary:
        'This platform does not host or redistribute copyrighted audio or video files. Report custom avatar or playlist cover infringements via the reporting workflow or dmca@socialmusic.local.',
    });
  });

  return { authRouter, legalRouter, authService };
}
