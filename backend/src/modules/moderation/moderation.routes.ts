import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { databaseBoundary } from '../../common/storage/prismaClient';
import {
  invalidateAuthAccountCache,
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from '../../common/middleware/auth';
import { mutationRateLimiter } from '../../common/middleware/rateLimiter';
import { validateBody } from '../../common/middleware/validate';
import { ConflictError, NotFoundError } from '../../common/errors/AppError';
import { eventBus } from '../../common/events/eventBus';

const createReportSchema = z.object({
  targetType: z.enum(['USER', 'ROOM', 'CHAT_MESSAGE', 'PLAYLIST']),
  targetId: z.string().min(1).max(64),
  reason: z.string().trim().min(2).max(120),
  details: z.string().trim().max(1000).optional(),
});

const moderationActionSchema = z.object({
  reportId: z.string().uuid().optional(),
  targetUserId: z.string().uuid().optional(),
  targetRoomId: z.string().uuid().optional(),
  actionType: z.enum(['WARN', 'MUTE', 'FORCE_CLOSE_ROOM', 'SUSPEND', 'BAN', 'LIFT_SUSPENSION', 'DISMISS']),
  reason: z.string().trim().min(2).max(255),
  durationHours: z.number().int().min(1).max(720).optional(),
});

const configSchema = z.object({
  key: z.string().min(2).max(80),
  valueJson: z.unknown(),
});

const roleAssignSchema = z.object({
  globalRole: z.enum(['USER', 'PLATFORM_MOD', 'PLATFORM_ADMIN']),
});

export function createModerationRouters(): { moderationRouter: Router; adminRouter: Router } {
  const moderationRouter = Router();
  const adminRouter = Router();

  moderationRouter.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-10', code: 'MODR', status: 'active' });
  });

  moderationRouter.post(
    '/reports',
    requireAuth,
    mutationRateLimiter,
    validateBody(createReportSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const prisma = databaseBoundary.getClient();
        const recent = await prisma.abuseReport.findFirst({
          where: {
            reporterId: req.user!.sub,
            targetType: req.body.targetType,
            targetId: req.body.targetId,
            createdAt: { gt: new Date(Date.now() - 10 * 60 * 1000) },
          },
        });
        if (recent) throw new ConflictError('You recently reported this item; please wait before reporting again');

        const report = await prisma.abuseReport.create({
          data: {
            reporterId: req.user!.sub,
            targetType: req.body.targetType,
            targetId: req.body.targetId,
            reason: req.body.reason,
            details: req.body.details ?? null,
            evidenceJson: { submittedAt: new Date().toISOString() },
          },
        });
        res.status(201).json(report);
      } catch (err) {
        next(err);
      }
    },
  );

  moderationRouter.get(
    '/reports',
    requireAuth,
    requireRole('PLATFORM_MOD', 'PLATFORM_ADMIN'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const prisma = databaseBoundary.getClient();
        const reports = await prisma.abuseReport.findMany({
          include: {
            reporter: { select: { id: true, username: true } },
            actions: true,
          },
          orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
          take: 50,
        });
        await prisma.auditLogEntry.create({
          data: {
            actorId: req.user!.sub,
            actionType: 'MODERATION_QUEUE_VIEWED',
            targetType: 'AbuseReport',
            correlationId: req.requestId ?? null,
          },
        });
        res.status(200).json({ reports });
      } catch (err) {
        next(err);
      }
    },
  );

  moderationRouter.post(
    '/actions',
    requireAuth,
    requireRole('PLATFORM_MOD', 'PLATFORM_ADMIN'),
    validateBody(moderationActionSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const prisma = databaseBoundary.getClient();
        const { reportId, targetUserId, targetRoomId, actionType, reason, durationHours } = req.body;
        const expiresAt = durationHours ? new Date(Date.now() + durationHours * 3600 * 1000) : null;

        const action = await prisma.$transaction(async (tx) => {
          const created = await tx.moderationAction.create({
            data: {
              reportId: reportId ?? null,
              moderatorId: req.user!.sub,
              targetUserId: targetUserId ?? null,
              actionType,
              reason,
              expiresAt,
            },
          });

          if (reportId) {
            await tx.abuseReport.update({
              where: { id: reportId },
              data: {
                status: actionType === 'DISMISS' ? 'DISMISSED' : 'RESOLVED',
                resolvedAt: new Date(),
              },
            });
          }

          if (targetUserId && (actionType === 'SUSPEND' || actionType === 'BAN')) {
            await tx.account.update({
              where: { id: targetUserId },
              data: {
                accountStatus: actionType === 'BAN' ? 'BANNED' : 'SUSPENDED',
                suspendedUntil: actionType === 'SUSPEND' ? expiresAt : null,
              },
            });
            await tx.sessionToken.updateMany({
              where: { accountId: targetUserId, revokedAt: null },
              data: { revokedAt: new Date() },
            });
          }

          if (targetUserId && actionType === 'LIFT_SUSPENSION') {
            await tx.account.update({
              where: { id: targetUserId },
              data: { accountStatus: 'ACTIVE', suspendedUntil: null },
            });
          }

          if (targetRoomId && actionType === 'FORCE_CLOSE_ROOM') {
            await tx.room.updateMany({
              where: { id: targetRoomId, status: 'ACTIVE' },
              data: { status: 'CLOSED', closedReason: 'moderation', closedAt: new Date() },
            });
          }

          await tx.auditLogEntry.create({
            data: {
              actorId: req.user!.sub,
              actionType: `MOD_ACTION_${actionType}`,
              targetType: targetRoomId ? 'Room' : 'Account',
              targetId: targetRoomId ?? targetUserId ?? reportId ?? null,
              metadata: { reason, durationHours },
              correlationId: req.requestId ?? null,
            },
          });

          return created;
        });

        if (targetUserId && (actionType === 'SUSPEND' || actionType === 'BAN')) {
          invalidateAuthAccountCache(targetUserId);
          eventBus.emit('moderation.user_suspended', { userId: targetUserId, reason });
        } else if (targetUserId && actionType === 'LIFT_SUSPENSION') {
          invalidateAuthAccountCache(targetUserId);
        }
        if (targetRoomId && actionType === 'FORCE_CLOSE_ROOM') {
          eventBus.emit('moderation.room_force_closed', { roomId: targetRoomId, reason });
        }

        res.status(201).json(action);
      } catch (err) {
        next(err);
      }
    },
  );

  moderationRouter.delete(
    '/suspensions/:userId',
    requireAuth,
    requireRole('PLATFORM_MOD', 'PLATFORM_ADMIN'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const prisma = databaseBoundary.getClient();
        const userId = String(req.params.userId);
        await prisma.account.update({
          where: { id: userId },
          data: { accountStatus: 'ACTIVE', suspendedUntil: null },
        });
        invalidateAuthAccountCache(userId);
        await prisma.auditLogEntry.create({
          data: {
            actorId: req.user!.sub,
            actionType: 'MOD_ACTION_LIFT_SUSPENSION',
            targetType: 'Account',
            targetId: userId,
          },
        });
        res.status(200).json({ lifted: true });
      } catch (err) {
        next(err);
      }
    },
  );

  adminRouter.get('/config', requireAuth, requireRole('PLATFORM_ADMIN'), async (_req, res, next) => {
    try {
      const prisma = databaseBoundary.getClient();
      const entries = await prisma.platformConfig.findMany();
      res.status(200).json({ config: entries });
    } catch (err) {
      next(err);
    }
  });

  adminRouter.patch(
    '/config',
    requireAuth,
    requireRole('PLATFORM_ADMIN'),
    validateBody(configSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const prisma = databaseBoundary.getClient();
        const updated = await prisma.platformConfig.upsert({
          where: { key: req.body.key },
          update: { valueJson: req.body.valueJson as object, updatedById: req.user!.sub },
          create: { key: req.body.key, valueJson: req.body.valueJson as object, updatedById: req.user!.sub },
        });
        await prisma.auditLogEntry.create({
          data: {
            actorId: req.user!.sub,
            actionType: 'ADMIN_CONFIG_UPDATED',
            targetType: 'PlatformConfig',
            targetId: req.body.key,
          },
        });
        res.status(200).json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  adminRouter.put(
    '/roles/:userId',
    requireAuth,
    requireRole('PLATFORM_ADMIN'),
    validateBody(roleAssignSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const prisma = databaseBoundary.getClient();
        const userId = String(req.params.userId);
        const existing = await prisma.account.findUnique({ where: { id: userId }, select: { id: true } });
        if (!existing) throw new NotFoundError('User not found');

        const updated = await prisma.account.update({
          where: { id: userId },
          data: { globalRole: req.body.globalRole },
          select: { id: true, username: true, globalRole: true },
        });
        await prisma.auditLogEntry.create({
          data: {
            actorId: req.user!.sub,
            actionType: 'ADMIN_ROLE_UPDATED',
            targetType: 'Account',
            targetId: userId,
            metadata: { globalRole: req.body.globalRole },
          },
        });
        res.status(200).json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  adminRouter.get('/audit-logs', requireAuth, requireRole('PLATFORM_ADMIN'), async (_req, res, next) => {
    try {
      const prisma = databaseBoundary.getClient();
      const logs = await prisma.auditLogEntry.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      res.status(200).json({ logs });
    } catch (err) {
      next(err);
    }
  });

  return { moderationRouter, adminRouter };
}
