import type { NextFunction, Request, Response } from 'express';
import type { AuthService } from './auth.service';
import type { AuthenticatedRequest } from '../../common/middleware/auth';
import { ForbiddenError } from '../../common/errors/AppError';
import { env, parseCorsOrigins } from '../../config/env';

const REFRESH_COOKIE_NAME = 'smp_refresh_token';

function getRefreshCookieOptions() {
  const sameSite: 'lax' | 'none' =
    env.COOKIE_SAME_SITE ?? (env.NODE_ENV === 'production' ? 'none' : 'lax');
  const secure = env.NODE_ENV === 'production' || sameSite === 'none';
  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/api/v1/auth',
  } as const;
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...getRefreshCookieOptions(),
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
}

function assertCsrfCheck(req: Request): void {
  const customHeader = req.header('x-csrf-protection');
  if (customHeader !== '1') {
    throw new ForbiddenError('Missing required CSRF protection header');
  }
  const origin = req.header('origin');
  if (origin) {
    const allowedOrigins = parseCorsOrigins(env.CORS_ORIGIN);
    if (!allowedOrigins.includes(origin)) {
      throw new ForbiddenError('Request origin is not permitted');
    }
  }
}

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  public register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.register(req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  public login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const outcome = await this.authService.login(req.body, {
        userAgent: req.header('user-agent'),
        ip: req.ip,
      });
      if (outcome.mfaRequired) {
        res.status(200).json({
          mfaRequired: true,
          mfaChallengeToken: outcome.mfaChallengeToken,
        });
        return;
      }
      if (!outcome.session) {
        throw new Error('Unexpected missing session');
      }
      setRefreshCookie(res, outcome.session.refreshToken);
      res.status(200).json({
        mfaRequired: false,
        accessToken: outcome.session.accessToken,
        user: outcome.session.user,
        unreadNotifications: outcome.session.unreadNotifications,
      });
    } catch (err) {
      next(err);
    }
  };

  public verifyMfa = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.authService.verifyMfaLogin(req.body, {
        userAgent: req.header('user-agent'),
        ip: req.ip,
      });
      setRefreshCookie(res, session.refreshToken);
      res.status(200).json({
        accessToken: session.accessToken,
        user: session.user,
        unreadNotifications: session.unreadNotifications,
      });
    } catch (err) {
      next(err);
    }
  };

  public refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      assertCsrfCheck(req);
      const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const session = await this.authService.refreshSession(token, {
        userAgent: req.header('user-agent'),
        ip: req.ip,
      });
      setRefreshCookie(res, session.refreshToken);
      res.status(200).json({
        accessToken: session.accessToken,
        user: session.user,
        unreadNotifications: session.unreadNotifications,
      });
    } catch (err) {
      clearRefreshCookie(res);
      next(err);
    }
  };

  public logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      assertCsrfCheck(req);
      const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await this.authService.logout(token);
      clearRefreshCookie(res);
      res.status(200).json({ loggedOut: true });
    } catch (err) {
      next(err);
    }
  };

  public me = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.getMe(req.user!.sub);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public verifyEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.verifyEmail(req.body.token);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public resendVerification = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.resendVerification(req.user!.sub);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.requestPasswordReset(req.body.email);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.confirmPasswordReset(req.body.token, req.body.newPassword);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public changePassword = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.changePassword(
        req.user!.sub,
        req.body.currentPassword,
        req.body.newPassword,
      );
      clearRefreshCookie(res);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public changeEmail = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.requestEmailChange(
        req.user!.sub,
        req.body.currentPassword,
        req.body.newEmail,
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public listSessions = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const sessions = await this.authService.listSessions(req.user!.sub);
      res.status(200).json({ sessions });
    } catch (err) {
      next(err);
    }
  };

  public revokeSession = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const sessionId = String(req.params.id);
      const result = await this.authService.revokeSession(req.user!.sub, sessionId);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public setupMfa = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.setupMfa(req.user!.sub);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public enableMfa = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.enableMfa(req.user!.sub, req.body.code);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public disableMfa = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.disableMfa(req.user!.sub, req.body.code);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public exportData = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const data = await this.authService.exportPersonalData(req.user!.sub);
      res.status(200).json({ exportedAt: new Date().toISOString(), data });
    } catch (err) {
      next(err);
    }
  };

  public deleteAccount = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const result = await this.authService.deleteAccount(req.user!.sub, req.body.currentPassword);
      clearRefreshCookie(res);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
