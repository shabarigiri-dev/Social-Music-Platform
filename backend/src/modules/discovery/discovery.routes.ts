import { Router, type NextFunction, type Response } from 'express';
import { DiscoveryService } from './discovery.service';
import { requireAuth, type AuthenticatedRequest } from '../../common/middleware/auth';
import { searchRateLimiter } from '../../common/middleware/rateLimiter';
import type { IEphemeralStore } from '../../common/storage/ephemeralStore';

export function createDiscoveryRouter(ephemeralStore: IEphemeralStore): Router {
  const service = new DiscoveryService(ephemeralStore);
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-03', code: 'DISC', status: 'active' });
  });

  router.get('/trending', requireAuth, async (_req, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await service.getTrendingAndFeatured());
    } catch (err) {
      next(err);
    }
  });

  router.get('/recommendations', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await service.getRecommendations(req.user!.sub));
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', requireAuth, searchRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const type = typeof req.query.type === 'string' ? (req.query.type as 'ALL' | 'TRACK' | 'VIDEO' | 'ARTIST' | 'PLAYLIST') : 'ALL';
      const category = typeof req.query.category === 'string' && req.query.category ? req.query.category : undefined;
      const provider = typeof req.query.provider === 'string' && req.query.provider ? req.query.provider : undefined;
      res.status(200).json(await service.search(req.user!.sub, { q, type, category, provider }));
    } catch (err) {
      next(err);
    }
  });

  router.get('/tracks/:id', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await service.getTrackById(String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/artists/:externalId', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await service.getArtistDetails(String(req.params.externalId)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/rooms/public', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json({ rooms: await service.getRoomDirectory(req.user!.sub, 'public') });
    } catch (err) {
      next(err);
    }
  });

  router.get('/rooms/friends', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json({ rooms: await service.getRoomDirectory(req.user!.sub, 'friends') });
    } catch (err) {
      next(err);
    }
  });

  router.get('/history', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json({ entries: await service.getSearchHistory(req.user!.sub) });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/history', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      res.status(200).json(await service.clearSearchHistory(req.user!.sub));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
