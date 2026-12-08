import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import type { RoomsService } from './rooms.service';
import { requireAuth, requireVerifiedEmail, type AuthenticatedRequest } from '../../common/middleware/auth';
import { mutationRateLimiter } from '../../common/middleware/rateLimiter';
import { validateBody } from '../../common/middleware/validate';

const createRoomSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(8).optional(),
  mode: z.enum(['MUSIC', 'WATCH_TOGETHER', 'MIXED']).optional(),
  visibility: z.enum(['PUBLIC', 'FRIENDS_ONLY', 'PRIVATE']).optional(),
  passcode: z.string().min(4).max(32).optional(),
  maxParticipants: z.number().int().min(2).max(200).optional(),
  queuePolicy: z.enum(['HOST_ONLY', 'COLLABORATIVE']).optional(),
});

const updateSettingsSchema = z.object({
  queuePolicy: z.enum(['HOST_ONLY', 'COLLABORATIVE']).optional(),
  perUserQueueLimit: z.number().int().min(1).max(50).optional(),
  requireApproval: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  slowModeSeconds: z.number().int().min(0).max(120).optional(),
  passcode: z.string().min(4).max(32).nullable().optional(),
});

const joinCheckSchema = z.object({
  inviteCode: z.string().optional(),
  passcode: z.string().optional(),
});

const queueAddSchema = z.object({
  mediaRefId: z.string().uuid(),
});

const queuePlaylistSchema = z.object({
  playlistId: z.string().uuid(),
});

const inviteUserSchema = z.object({
  recipientId: z.string().uuid(),
});

const targetUserSchema = z.object({
  userId: z.string().uuid(),
  reason: z.string().max(255).optional(),
});

const cohostSchema = z.object({
  userId: z.string().uuid(),
  promote: z.boolean(),
});

export function createRoomsRouter(
  roomsService: RoomsService,
  onRoomClosed?: (roomId: string, reason: string) => void,
  onRoomUpdated?: (roomId: string) => void,
): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-06', code: 'ROOM', status: 'active' });
  });

  router.post(
    '/',
    requireAuth,
    mutationRateLimiter,
    validateBody(createRoomSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const room = await roomsService.createRoom(req.user!.sub, req.body);
        res.status(201).json(room);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/by-code/:code', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await roomsService.getRoomByCode(String(req.params.code), req.user!.sub));
    } catch (err) {
      next(err);
    }
  });

  router.get('/:roomId', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await roomsService.getRoomDetails(String(req.params.roomId), req.user!.sub));
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/:roomId/join-check',
    requireAuth,
    validateBody(joinCheckSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const result = await roomsService.validateAndJoinRoom(String(req.params.roomId), req.user!.sub, req.body);
        onRoomUpdated?.(String(req.params.roomId));
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:roomId/settings',
    requireAuth,
    mutationRateLimiter,
    validateBody(updateSettingsSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const updated = await roomsService.updateSettings(String(req.params.roomId), req.user!.sub, req.body);
        onRoomUpdated?.(String(req.params.roomId));
        res.status(200).json(updated);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/:roomId/invite-link/rotate', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await roomsService.rotateInviteCode(String(req.params.roomId), req.user!.sub));
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/:roomId/invitations',
    requireAuth,
    requireVerifiedEmail,
    mutationRateLimiter,
    validateBody(inviteUserSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        res.status(201).json(await roomsService.sendInvitation(String(req.params.roomId), req.user!.sub, req.body.recipientId));
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:roomId/queue',
    requireAuth,
    mutationRateLimiter,
    validateBody(queueAddSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const item = await roomsService.addToQueue(String(req.params.roomId), req.user!.sub, req.body.mediaRefId);
        onRoomUpdated?.(String(req.params.roomId));
        res.status(201).json(item);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:roomId/queue-playlist',
    requireAuth,
    mutationRateLimiter,
    validateBody(queuePlaylistSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const result = await roomsService.queuePlaylist(String(req.params.roomId), req.user!.sub, req.body.playlistId);
        onRoomUpdated?.(String(req.params.roomId));
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/:roomId/kick', requireAuth, validateBody(targetUserSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await roomsService.kickParticipant(String(req.params.roomId), req.user!.sub, req.body.userId));
    } catch (err) {
      next(err);
    }
  });

  router.post('/:roomId/ban', requireAuth, validateBody(targetUserSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await roomsService.banParticipant(String(req.params.roomId), req.user!.sub, req.body.userId, req.body.reason));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:roomId/ban/:userId', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await roomsService.unbanParticipant(String(req.params.roomId), req.user!.sub, String(req.params.userId)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/:roomId/cohost', requireAuth, validateBody(cohostSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await roomsService.setCoHost(String(req.params.roomId), req.user!.sub, req.body.userId, req.body.promote);
      onRoomUpdated?.(String(req.params.roomId));
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:roomId/transfer-host', requireAuth, validateBody(targetUserSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await roomsService.transferHost(String(req.params.roomId), req.user!.sub, req.body.userId);
      onRoomUpdated?.(String(req.params.roomId));
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:roomId', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await roomsService.closeRoom(String(req.params.roomId), req.user!.sub);
      onRoomClosed?.(String(req.params.roomId), 'closed_by_host');
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
