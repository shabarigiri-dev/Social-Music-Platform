import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { databaseBoundary } from '../../common/storage/prismaClient';
import { requireAuth, type AuthenticatedRequest } from '../../common/middleware/auth';
import { validateBody } from '../../common/middleware/validate';
import { NotFoundError, ValidationError } from '../../common/errors/AppError';
import {
  getProviderPolicyStatuses,
  validateWatchTogetherMediaUrl,
} from '../../integrations/media/mediaProviderAdapter';

const validateUrlSchema = z.object({
  url: z.string().trim().url('Valid URL is required'),
});

const recordPlaySchema = z.object({
  mediaRefId: z.string().uuid(),
  roomId: z.string().uuid().optional(),
});

export function createIntegrationsRouter(): Router {
  const router = Router();

  router.get('/status', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const connections = await prisma.providerConnection.findMany({
        where: { accountId: req.user!.sub },
        select: { provider: true, entitlementTier: true, scope: true, updatedAt: true },
      });
      res.status(200).json({
        providers: getProviderPolicyStatuses(),
        linkedAccounts: connections,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/validate-media-url', requireAuth, validateBody(validateUrlSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const normalized = validateWatchTogetherMediaUrl(req.body.url);
      const prisma = databaseBoundary.getClient();
      const mediaRef = await prisma.mediaReference.upsert({
        where: { provider_externalId: { provider: normalized.provider, externalId: normalized.externalId } },
        update: {
          streamUrl: normalized.streamUrl,
          externalUrl: normalized.externalUrl,
          isEmbeddable: normalized.isEmbeddable,
        },
        create: {
          provider: normalized.provider,
          externalId: normalized.externalId,
          mediaType: normalized.mediaType,
          title: normalized.title,
          artistName: normalized.artistName,
          artistExternalId: normalized.artistExternalId,
          albumTitle: normalized.albumTitle,
          category: normalized.category,
          durationMs: normalized.durationMs,
          artworkUrl: normalized.artworkUrl,
          streamUrl: normalized.streamUrl,
          externalUrl: normalized.externalUrl,
          licenseInfo: normalized.licenseInfo,
          isEmbeddable: normalized.isEmbeddable,
        },
      });
      res.status(200).json({ mediaRef });
    } catch (err) {
      next(err);
    }
  });

  router.post('/record-play', requireAuth, validateBody(recordPlaySchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const exists = await prisma.mediaReference.findUnique({ where: { id: req.body.mediaRefId }, select: { id: true } });
      if (!exists) throw new NotFoundError('Media reference not found');

      await prisma.$transaction([
        prisma.listeningHistoryEntry.create({
          data: {
            accountId: req.user!.sub,
            mediaRefId: req.body.mediaRefId,
            roomId: req.body.roomId ?? null,
          },
        }),
        prisma.mediaReference.update({
          where: { id: req.body.mediaRefId },
          data: { playCount: { increment: 1 } },
        }),
      ]);

      res.status(200).json({ recorded: true });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:provider', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const provider = String(req.params.provider).toUpperCase();
      if (!['SPOTIFY', 'JAMENDO', 'YOUTUBE', 'VIMEO'].includes(provider)) {
        throw new ValidationError('Unsupported provider');
      }
      const prisma = databaseBoundary.getClient();
      await prisma.providerConnection.deleteMany({
        where: { accountId: req.user!.sub, provider },
      });
      res.status(200).json({ unlinked: true, provider });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
