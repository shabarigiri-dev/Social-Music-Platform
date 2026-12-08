import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import type { SocialService } from './social.service';
import { requireAuth, requireVerifiedEmail, type AuthenticatedRequest } from '../../common/middleware/auth';
import { mutationRateLimiter } from '../../common/middleware/rateLimiter';
import { validateBody } from '../../common/middleware/validate';

const sendRequestSchema = z.object({
  recipientId: z.string().uuid(),
});

export function createSocialRouter(socialService: SocialService): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-08', code: 'SOC', status: 'active' });
  });

  router.get('/search', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      res.status(200).json({ users: await socialService.searchUsers(req.user!.sub, q) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/connections', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.getConnections(req.user!.sub));
    } catch (err) {
      next(err);
    }
  });

  router.get('/activity', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json({ activities: await socialService.getActivityFeed(req.user!.sub) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/requests',
    requireAuth,
    requireVerifiedEmail,
    mutationRateLimiter,
    validateBody(sendRequestSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        res.status(201).json(await socialService.sendFriendRequest(req.user!.sub, req.body.recipientId));
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/requests/:id/accept', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.acceptFriendRequest(req.user!.sub, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/requests/:id/reject', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.rejectFriendRequest(req.user!.sub, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/requests/:id', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.cancelFriendRequest(req.user!.sub, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/connections/:userId', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.removeFriend(req.user!.sub, String(req.params.userId)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/playlists/:id/like', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.likePlaylist(req.user!.sub, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/playlists/:id/like', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.unlikePlaylist(req.user!.sub, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/blocks', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json({ blockedUsers: await socialService.listBlockedUsers(req.user!.sub) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/blocks/:userId', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.blockUser(req.user!.sub, String(req.params.userId)));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/blocks/:userId', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await socialService.unblockUser(req.user!.sub, String(req.params.userId)));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
