import crypto from 'node:crypto';
import { databaseBoundary } from '../../common/storage/prismaClient';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../common/errors/AppError';
import { hashPassword, validatePasswordStrength, verifyPassword } from '../../common/security/password';
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  generateTotpSecretBase32,
  isSuspensionActive,
  sha256Hex,
  signAccessToken,
  verifyTotpCode,
} from '../../common/security/crypto';
import type { IEphemeralStore } from '../../common/storage/ephemeralStore';
import type { IEmailAdapter } from '../../integrations/email/emailAdapter';
import { invalidateAuthAccountCache } from '../../common/middleware/auth';
import { env } from '../../config/env';

const PROFILE_SESSION_SELECT = {
  displayName: true,
  avatarUrl: true,
  theme: true,
  defaultVolume: true,
  reducedMotion: true,
  captionsEnabled: true,
  hideFloatingReactions: true,
} as const;

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  unreadNotifications: number;
  user: {
    id: string;
    email: string;
    username: string;
    globalRole: 'USER' | 'PLATFORM_MOD' | 'PLATFORM_ADMIN';
    emailVerified: boolean;
    mfaEnabled: boolean;
    displayName: string;
    avatarUrl: string | null;
    preferences?: {
      theme?: 'DARK' | 'LIGHT';
      defaultVolume?: number;
      reducedMotion?: boolean;
      captionsEnabled?: boolean;
      hideFloatingReactions?: boolean;
    } | null;
  };
}

export interface LoginOutcome {
  mfaRequired: boolean;
  mfaChallengeToken?: string;
  session?: AuthSessionResult;
}

export class AuthService {
  constructor(
    private readonly ephemeralStore: IEphemeralStore,
    private readonly emailAdapter: IEmailAdapter,
  ) {}

  private async issueSession(
    account: AuthSessionResult['user'],
    meta: { userAgent?: string; ip?: string },
    existingFamily?: string,
    extraPromise?: Promise<unknown>,
  ): Promise<AuthSessionResult> {
    const prisma = databaseBoundary.getClient();
    const rawRefresh = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawRefresh);
    const tokenFamily = existingFamily ?? crypto.randomUUID();
    const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    const [, unreadNotifications] = await Promise.all([
      prisma.sessionToken.create({
        data: {
          accountId: account.id,
          tokenFamily,
          tokenHash,
          userAgent: meta.userAgent?.slice(0, 250) ?? null,
          ipHash: meta.ip ? sha256Hex(meta.ip) : null,
          expiresAt,
        },
      }),
      prisma.notification.count({
        where: { recipientId: account.id, isRead: false },
      }),
      ...(extraPromise ? [extraPromise] : []),
    ]);

    const accessToken = signAccessToken({
      sub: account.id,
      role: account.globalRole,
      emailVerified: account.emailVerified,
      username: account.username,
    });

    return {
      accessToken,
      refreshToken: rawRefresh,
      unreadNotifications,
      user: account,
    };
  }

  public async register(input: {
    email: string;
    username: string;
    displayName?: string;
    password: string;
  }) {
    const pwError = validatePasswordStrength(input.password);
    if (pwError) {
      throw new ValidationError(pwError, { password: [pwError] });
    }

    const prisma = databaseBoundary.getClient();
    const normalizedEmail = input.email.toLowerCase();
    const normalizedUsername = input.username.trim();

    // Public username uniqueness gives field-level feedback (FR-AUTH-001)
    const existingUsername = await prisma.account.findFirst({
      where: { username: normalizedUsername },
      select: { id: true },
    });
    if (existingUsername) {
      throw new ConflictError('Username is already taken', {
        username: ['Username is already taken'],
      });
    }

    // Duplicate email enforces anti-enumeration (FR-AUTH-001 AC2)
    const existingEmail = await prisma.account.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true },
    });
    if (existingEmail) {
      await this.emailAdapter.send({
        to: existingEmail.email,
        subject: 'Registration attempt on Social Music & Watch-Together',
        body: 'Someone attempted to register an account using your email address. If this was you, please sign in or reset your password.',
      });
      return {
        message: 'If this email is eligible, a verification email has been dispatched.',
        verificationRequired: true,
      };
    }

    const passwordHash = await hashPassword(input.password);
    const rawVerifyToken = generateOpaqueToken(24);
    const verifyHash = sha256Hex(rawVerifyToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const created = await prisma.$transaction(async (tx) => {
      const account = await tx.account.create({
        data: {
          email: normalizedEmail,
          username: normalizedUsername,
          passwordHash,
          tosAcceptedAt: new Date(),
          emailVerified: false,
        },
      });

      await tx.userProfile.create({
        data: {
          accountId: account.id,
          displayName: input.displayName?.trim() || normalizedUsername,
          favoriteGenres: ['Electronic', 'Indie', 'Lo-Fi'],
        },
      });

      await tx.notificationPreference.create({
        data: {
          accountId: account.id,
        },
      });

      await tx.verificationToken.create({
        data: {
          accountId: account.id,
          purpose: 'EMAIL_VERIFY',
          targetEmail: normalizedEmail,
          tokenHash: verifyHash,
          expiresAt,
        },
      });

      await tx.auditLogEntry.create({
        data: {
          actorId: account.id,
          actionType: 'AUTH_REGISTERED',
          targetType: 'Account',
          targetId: account.id,
        },
      });

      return account;
    });

    await this.emailAdapter.send({
      to: normalizedEmail,
      subject: 'Verify your Social Music & Watch-Together email',
      body: `Welcome @${created.username}! Use verification token: ${rawVerifyToken} (or open /verify-email?token=${rawVerifyToken})`,
    });

    return {
      message: 'If this email is eligible, a verification email has been dispatched.',
      verificationRequired: true,
      ...(env.NODE_ENV !== 'production' ? { devAccountId: created.id } : {}),
    };
  }

  public async login(
    input: { identifier: string; password: string },
    meta: { userAgent?: string; ip?: string },
  ): Promise<LoginOutcome> {
    const prisma = databaseBoundary.getClient();
    const id = input.identifier.trim();

    // Direct unique-index lookup avoids composite OR table/index scans
    const account = await prisma.account.findUnique({
      where: id.includes('@') ? { email: id.toLowerCase() } : { username: id },
      select: {
        id: true,
        email: true,
        username: true,
        passwordHash: true,
        globalRole: true,
        accountStatus: true,
        emailVerified: true,
        mfaEnabled: true,
        mfaSecretEnc: true,
        suspendedUntil: true,
        profile: { select: PROFILE_SESSION_SELECT },
      },
    });

    if (!account || account.accountStatus === 'DELETED') {
      throw new UnauthorizedError('Invalid credentials');
    }

    const valid = await verifyPassword(account.passwordHash, input.password);
    if (!valid) {
      await prisma.auditLogEntry.create({
        data: {
          actorId: account.id,
          actionType: 'AUTH_LOGIN_FAILED',
          targetType: 'Account',
          targetId: account.id,
        },
      });
      throw new UnauthorizedError('Invalid credentials');
    }

    if (account.accountStatus === 'BANNED') {
      throw new ForbiddenError('This account has been permanently suspended');
    }
    if (account.accountStatus === 'SUSPENDED') {
      if (isSuspensionActive(account.suspendedUntil)) {
        throw new ForbiddenError(
          account.suspendedUntil
            ? `Account suspended until ${account.suspendedUntil.toISOString()}`
            : 'Account is currently suspended',
        );
      }
      await prisma.account.update({
        where: { id: account.id },
        data: { accountStatus: 'ACTIVE', suspendedUntil: null },
      });
      invalidateAuthAccountCache(account.id);
    }

    if (account.mfaEnabled && account.mfaSecretEnc) {
      const challenge = generateOpaqueToken(24);
      await this.ephemeralStore.set(`mfa:${sha256Hex(challenge)}`, account.id, 300);
      return {
        mfaRequired: true,
        mfaChallengeToken: challenge,
      };
    }

    const session = await this.issueSession(
      {
        id: account.id,
        email: account.email,
        username: account.username,
        globalRole: account.globalRole,
        emailVerified: account.emailVerified,
        mfaEnabled: account.mfaEnabled,
        displayName: account.profile?.displayName ?? account.username,
        avatarUrl: account.profile?.avatarUrl ?? null,
        preferences: account.profile ?? null,
      },
      meta,
    );

    return {
      mfaRequired: false,
      session,
    };
  }

  public async verifyMfaLogin(
    input: { mfaChallengeToken: string; code: string },
    meta: { userAgent?: string; ip?: string },
  ): Promise<AuthSessionResult> {
    const key = `mfa:${sha256Hex(input.mfaChallengeToken)}`;
    const accountId = await this.ephemeralStore.get(key);
    if (!accountId) {
      throw new UnauthorizedError('MFA challenge expired or invalid');
    }

    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      include: { profile: { select: PROFILE_SESSION_SELECT } },
    });
    if (!account || !account.mfaEnabled || !account.mfaSecretEnc) {
      throw new UnauthorizedError('MFA verification unavailable');
    }

    const secret = decryptSecret(account.mfaSecretEnc);
    if (!verifyTotpCode(secret, input.code)) {
      throw new UnauthorizedError('Invalid TOTP verification code');
    }

    await this.ephemeralStore.del(key);
    return this.issueSession(
      {
        id: account.id,
        email: account.email,
        username: account.username,
        globalRole: account.globalRole,
        emailVerified: account.emailVerified,
        mfaEnabled: account.mfaEnabled,
        displayName: account.profile?.displayName ?? account.username,
        avatarUrl: account.profile?.avatarUrl ?? null,
        preferences: account.profile ?? null,
      },
      meta,
    );
  }

  public async refreshSession(
    rawRefreshToken: string | undefined,
    meta: { userAgent?: string; ip?: string },
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedError('Refresh token missing');
    }
    const prisma = databaseBoundary.getClient();
    const tokenHash = sha256Hex(rawRefreshToken);

    const stored = await prisma.sessionToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        tokenFamily: true,
        expiresAt: true,
        revokedAt: true,
        account: {
          select: {
            id: true,
            email: true,
            username: true,
            globalRole: true,
            accountStatus: true,
            emailVerified: true,
            mfaEnabled: true,
            profile: { select: PROFILE_SESSION_SELECT },
          },
        },
      },
    });

    if (!stored || stored.expiresAt <= new Date()) {
      throw new UnauthorizedError('Session expired or invalid');
    }

    // Reuse detection: revoke entire token family if already revoked
    if (stored.revokedAt) {
      await prisma.sessionToken.updateMany({
        where: { tokenFamily: stored.tokenFamily, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedError('Session token reuse detected; please sign in again');
    }

    if (stored.account.accountStatus !== 'ACTIVE') {
      throw new ForbiddenError('Account is not active');
    }

    // Revoke previous token in parallel with new session issuance
    const revokePrevious = prisma.sessionToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueSession(
      {
        id: stored.account.id,
        email: stored.account.email,
        username: stored.account.username,
        globalRole: stored.account.globalRole,
        emailVerified: stored.account.emailVerified,
        mfaEnabled: stored.account.mfaEnabled,
        displayName: stored.account.profile?.displayName ?? stored.account.username,
        avatarUrl: stored.account.profile?.avatarUrl ?? null,
        preferences: stored.account.profile ?? null,
      },
      meta,
      stored.tokenFamily,
      revokePrevious,
    );
  }

  public async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const prisma = databaseBoundary.getClient();
    const tokenHash = sha256Hex(rawRefreshToken);
    const stored = await prisma.sessionToken.findUnique({
      where: { tokenHash },
      select: { tokenFamily: true },
    });
    if (stored) {
      await prisma.sessionToken.updateMany({
        where: { tokenFamily: stored.tokenFamily, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }

  public async getMe(accountId: string) {
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      include: {
        profile: {
          select: {
            displayName: true,
            avatarUrl: true,
            theme: true,
            defaultVolume: true,
            reducedMotion: true,
            captionsEnabled: true,
            hideFloatingReactions: true,
            profileVisibility: true,
            activityVisibility: true,
          },
        },
      },
    });
    if (!account || account.accountStatus === 'DELETED') {
      throw new NotFoundError('Account not found');
    }
    return {
      id: account.id,
      email: account.email,
      username: account.username,
      globalRole: account.globalRole,
      emailVerified: account.emailVerified,
      mfaEnabled: account.mfaEnabled,
      displayName: account.profile?.displayName ?? account.username,
      avatarUrl: account.profile?.avatarUrl ?? null,
      preferences: account.profile ?? null,
    };
  }

  public async verifyEmail(rawToken: string) {
    const prisma = databaseBoundary.getClient();
    const tokenHash = sha256Hex(rawToken);
    const record = await prisma.verificationToken.findUnique({
      where: { tokenHash },
    });
    if (
      !record ||
      record.consumedAt ||
      record.expiresAt <= new Date() ||
      (record.purpose !== 'EMAIL_VERIFY' && record.purpose !== 'EMAIL_CHANGE')
    ) {
      throw new ValidationError('Verification token is invalid or expired');
    }

    await prisma.$transaction(async (tx) => {
      await tx.verificationToken.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      });
      await tx.account.update({
        where: { id: record.accountId },
        data: {
          emailVerified: true,
          ...(record.purpose === 'EMAIL_CHANGE' && record.targetEmail
            ? { email: record.targetEmail }
            : {}),
        },
      });
    });
    invalidateAuthAccountCache(record.accountId);

    return { verified: true };
  }

  public async resendVerification(accountId: string) {
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: { id: true, email: true, emailVerified: true },
    });
    if (!account) throw new NotFoundError('Account not found');
    if (account.emailVerified) return { message: 'Email is already verified' };

    const rawToken = generateOpaqueToken(24);
    await prisma.verificationToken.create({
      data: {
        accountId: account.id,
        purpose: 'EMAIL_VERIFY',
        targetEmail: account.email,
        tokenHash: sha256Hex(rawToken),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    await this.emailAdapter.send({
      to: account.email,
      subject: 'Email verification token',
      body: `Verification token: ${rawToken}`,
    });
    return { message: 'Verification email dispatched' };
  }

  public async requestPasswordReset(email: string) {
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, email: true, accountStatus: true },
    });
    if (account && account.accountStatus === 'ACTIVE') {
      const rawToken = generateOpaqueToken(24);
      await prisma.verificationToken.create({
        data: {
          accountId: account.id,
          purpose: 'PASSWORD_RESET',
          targetEmail: account.email,
          tokenHash: sha256Hex(rawToken),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      await this.emailAdapter.send({
        to: account.email,
        subject: 'Password reset request',
        body: `Use this password reset token within 30 minutes: ${rawToken}`,
      });
    }
    return { message: 'If an account exists for that email, a password reset link has been sent.' };
  }

  public async confirmPasswordReset(rawToken: string, newPassword: string) {
    const pwError = validatePasswordStrength(newPassword);
    if (pwError) throw new ValidationError(pwError, { newPassword: [pwError] });

    const prisma = databaseBoundary.getClient();
    const record = await prisma.verificationToken.findUnique({
      where: { tokenHash: sha256Hex(rawToken) },
    });
    if (!record || record.consumedAt || record.expiresAt <= new Date() || record.purpose !== 'PASSWORD_RESET') {
      throw new ValidationError('Reset token is invalid or expired');
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.verificationToken.update({ where: { id: record.id }, data: { consumedAt: new Date() } });
      await tx.account.update({ where: { id: record.accountId }, data: { passwordHash } });
      await tx.sessionToken.updateMany({
        where: { accountId: record.accountId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLogEntry.create({
        data: { actorId: record.accountId, actionType: 'AUTH_PASSWORD_RESET', targetType: 'Account', targetId: record.accountId },
      });
    });
    invalidateAuthAccountCache(record.accountId);

    return { message: 'Password reset complete; please sign in.' };
  }

  public async changePassword(accountId: string, currentPassword: string, newPassword: string) {
    const pwError = validatePasswordStrength(newPassword);
    if (pwError) throw new ValidationError(pwError, { newPassword: [pwError] });

    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundError('Account not found');

    const ok = await verifyPassword(account.passwordHash, currentPassword);
    if (!ok) {
      await prisma.auditLogEntry.create({
        data: { actorId: accountId, actionType: 'AUTH_PASSWORD_CHANGE_FAILED', targetType: 'Account', targetId: accountId },
      });
      throw new UnauthorizedError('Current password is incorrect');
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.account.update({ where: { id: accountId }, data: { passwordHash } });
      await tx.sessionToken.updateMany({
        where: { accountId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLogEntry.create({
        data: { actorId: accountId, actionType: 'AUTH_PASSWORD_CHANGED', targetType: 'Account', targetId: accountId },
      });
    });
    invalidateAuthAccountCache(accountId);

    await this.emailAdapter.send({
      to: account.email,
      subject: 'Security Alert: Password changed',
      body: 'Your Social Music & Watch-Together password was recently changed.',
    });

    return { message: 'Password updated successfully' };
  }

  public async requestEmailChange(accountId: string, currentPassword: string, newEmail: string) {
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundError('Account not found');

    const ok = await verifyPassword(account.passwordHash, currentPassword);
    if (!ok) throw new UnauthorizedError('Current password is incorrect');

    const normalizedNew = newEmail.toLowerCase();
    const exists = await prisma.account.findUnique({ where: { email: normalizedNew }, select: { id: true } });
    if (exists) throw new ConflictError('Email is already associated with another account');

    const rawToken = generateOpaqueToken(24);
    await prisma.verificationToken.create({
      data: {
        accountId,
        purpose: 'EMAIL_CHANGE',
        targetEmail: normalizedNew,
        tokenHash: sha256Hex(rawToken),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    await this.emailAdapter.send({
      to: normalizedNew,
      subject: 'Confirm your new email address',
      body: `Confirm email update using token: ${rawToken}`,
    });
    await this.emailAdapter.send({
      to: account.email,
      subject: 'Security Alert: Email change requested',
      body: `A request was made to change your account email to ${normalizedNew}.`,
    });
    return { message: 'Verification sent to your new email address' };
  }

  public async listSessions(accountId: string) {
    const prisma = databaseBoundary.getClient();
    return prisma.sessionToken.findMany({
      where: { accountId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, tokenFamily: true, userAgent: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  public async revokeSession(accountId: string, sessionId: string) {
    const prisma = databaseBoundary.getClient();
    const target = await prisma.sessionToken.findFirst({
      where: { id: sessionId, accountId },
    });
    if (!target) throw new NotFoundError('Session not found');
    await prisma.sessionToken.updateMany({
      where: { tokenFamily: target.tokenFamily, accountId },
      data: { revokedAt: new Date() },
    });
    return { revoked: true };
  }

  public async setupMfa(accountId: string) {
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundError('Account not found');

    const secret = generateTotpSecretBase32();
    await this.ephemeralStore.set(`mfa_setup:${accountId}`, secret, 600);
    const otpauthUrl = `otpauth://totp/SocialMusic:${encodeURIComponent(account.username)}?secret=${secret}&issuer=SocialMusic`;
    return { secret, otpauthUrl };
  }

  public async enableMfa(accountId: string, code: string) {
    const secret = await this.ephemeralStore.get(`mfa_setup:${accountId}`);
    if (!secret || !verifyTotpCode(secret, code)) {
      throw new ValidationError('Invalid or expired MFA setup code');
    }
    const prisma = databaseBoundary.getClient();
    await prisma.account.update({
      where: { id: accountId },
      data: { mfaEnabled: true, mfaSecretEnc: encryptSecret(secret) },
    });
    await this.ephemeralStore.del(`mfa_setup:${accountId}`);
    return { mfaEnabled: true };
  }

  public async disableMfa(accountId: string, code: string) {
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account || !account.mfaEnabled || !account.mfaSecretEnc) {
      throw new ValidationError('MFA is not currently enabled');
    }
    if (account.globalRole !== 'USER') {
      throw new ForbiddenError('Staff roles must keep MFA enabled');
    }
    const secret = decryptSecret(account.mfaSecretEnc);
    if (!verifyTotpCode(secret, code)) {
      throw new UnauthorizedError('Invalid TOTP code');
    }
    await prisma.account.update({
      where: { id: accountId },
      data: { mfaEnabled: false, mfaSecretEnc: null },
    });
    return { mfaEnabled: false };
  }

  public async exportPersonalData(accountId: string) {
    const prisma = databaseBoundary.getClient();
    const data = await prisma.account.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        email: true,
        username: true,
        createdAt: true,
        profile: true,
        ownedPlaylists: { include: { items: { include: { mediaRef: true } } } },
        listeningHistory: { include: { mediaRef: true }, take: 100 },
      },
    });
    if (!data) throw new NotFoundError('Account not found');
    return data;
  }

  public async deleteAccount(accountId: string, currentPassword: string) {
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundError('Account not found');

    const ok = await verifyPassword(account.passwordHash, currentPassword);
    if (!ok) throw new UnauthorizedError('Password verification failed');

    await prisma.$transaction(async (tx) => {
      await tx.room.updateMany({
        where: { hostId: accountId, status: 'ACTIVE' },
        data: { status: 'CLOSED', closedReason: 'host_account_deleted', closedAt: new Date() },
      });
      await tx.auditLogEntry.create({
        data: {
          actorId: null,
          actionType: 'AUTH_ACCOUNT_DELETED',
          targetType: 'Account',
          targetId: accountId,
        },
      });
      await tx.account.delete({ where: { id: accountId } });
    });
    invalidateAuthAccountCache(accountId);

    return { deleted: true };
  }
}
