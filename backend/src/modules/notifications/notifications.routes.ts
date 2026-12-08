import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { databaseBoundary } from '../../common/storage/prismaClient';
import { requireAuth, type AuthenticatedRequest } from '../../common/middleware/auth';
import { validateBody } from '../../common/middleware/validate';
import { eventBus, type DomainEvents } from '../../common/events/eventBus';

const updatePrefSchema = z.object({
  friendRequests: z.boolean().optional(),
  roomInvites: z.boolean().optional(),
  playlistCollabs: z.boolean().optional(),
  activityAlerts: z.boolean().optional(),
});

export class NotificationsService {
  constructor(private readonly pushToUser: (userId: string, event: string, payload: unknown) => void) {
    eventBus.on('social.notification', (payload) => {
      void this.handleDomainNotification(payload);
    });
  }

  private async handleDomainNotification(payload: DomainEvents['social.notification']): Promise<void> {
    try {
      const prisma = databaseBoundary.getClient();
      const prefs = await prisma.notificationPreference.findUnique({
        where: { accountId: payload.recipientId },
      });
      if (prefs) {
        if (payload.category === 'FRIEND_REQUEST' && !prefs.friendRequests) return;
        if (payload.category === 'ROOM_INVITE' && !prefs.roomInvites) return;
        if (payload.category === 'PLAYLIST_COLLAB' && !prefs.playlistCollabs) return;
      }

      const notif = await prisma.notification.create({
        data: {
          recipientId: payload.recipientId,
          actorId: payload.actorId ?? null,
          category: payload.category,
          title: payload.title,
          body: payload.body,
          actionUrl: payload.actionUrl ?? null,
        },
      });
      this.pushToUser(payload.recipientId, 'notif:new', notif);
    } catch (err) {
      console.error('Failed to persist notification:', err instanceof Error ? err.message : err);
    }
  }
}

export function createNotificationsRouter(): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-09', code: 'NOTIF', status: 'active' });
  });

  router.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const [notifications, unreadCount, preferences] = await Promise.all([
        prisma.notification.findMany({
          where: { recipientId: req.user!.sub },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        prisma.notification.count({
          where: { recipientId: req.user!.sub, isRead: false },
        }),
        prisma.notificationPreference.findUnique({
          where: { accountId: req.user!.sub },
        }),
      ]);
      res.status(200).json({ notifications, unreadCount, preferences });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/read', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      await prisma.notification.updateMany({
        where: { id: String(req.params.id), recipientId: req.user!.sub },
        data: { isRead: true },
      });
      res.status(200).json({ read: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/read-all', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      await prisma.notification.updateMany({
        where: { recipientId: req.user!.sub, isRead: false },
        data: { isRead: true },
      });
      res.status(200).json({ readAll: true });
    } catch (err) {
      next(err);
    }
  });

  router.put('/preferences', requireAuth, validateBody(updatePrefSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const prefs = await prisma.notificationPreference.upsert({
        where: { accountId: req.user!.sub },
        update: req.body,
        create: { accountId: req.user!.sub, ...req.body },
      });
      res.status(200).json(prefs);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
