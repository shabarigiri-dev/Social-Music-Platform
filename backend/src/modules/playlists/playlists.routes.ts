import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { databaseBoundary } from '../../common/storage/prismaClient';
import { requireAuth, type AuthenticatedRequest } from '../../common/middleware/auth';
import { mutationRateLimiter } from '../../common/middleware/rateLimiter';
import { validateBody } from '../../common/middleware/validate';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../common/errors/AppError';
import type { IStorageAdapter } from '../../integrations/mediaStorage/storageAdapter';
import { sanitizeUserText } from '../../integrations/moderation/contentFilter';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

const createPlaylistSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  visibility: z.enum(['PUBLIC', 'FRIENDS_ONLY', 'PRIVATE']).default('PUBLIC'),
  isCollaborative: z.boolean().default(false),
});

const updatePlaylistSchema = createPlaylistSchema.partial();

const addItemSchema = z.object({
  mediaRefId: z.string().uuid(),
});

const reorderSchema = z.object({
  itemIds: z.array(z.string().uuid()).min(1),
});

export function createPlaylistsRouter(storageAdapter: IStorageAdapter): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-05', code: 'PLST', status: 'active' });
  });

  router.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const playlists = await prisma.playlist.findMany({
        where: {
          OR: [
            { ownerId: req.user!.sub },
            { collaborators: { some: { accountId: req.user!.sub } } },
          ],
        },
        include: {
          _count: { select: { items: true, likes: true } },
        },
        orderBy: { updatedAt: 'desc' },
      });
      res.status(200).json({ playlists });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireAuth, mutationRateLimiter, validateBody(createPlaylistSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const playlist = await prisma.playlist.create({
        data: {
          ownerId: req.user!.sub,
          title: sanitizeUserText(req.body.title),
          description: req.body.description ? sanitizeUserText(req.body.description) : null,
          visibility: req.body.visibility,
          isCollaborative: req.body.isCollaborative,
        },
      });
      await prisma.activityLog.create({
        data: {
          accountId: req.user!.sub,
          activityType: 'CREATED_PLAYLIST',
          summary: `Created playlist "${playlist.title}"`,
          targetId: playlist.id,
        },
      });
      res.status(201).json(playlist);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const playlist = await prisma.playlist.findUnique({
        where: { id: String(req.params.id) },
        include: {
          owner: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
          items: { include: { mediaRef: true }, orderBy: { position: 'asc' } },
          collaborators: { include: { account: { select: { id: true, username: true } } } },
          _count: { select: { likes: true } },
        },
      });
      if (!playlist) throw new NotFoundError('Playlist not found');

      const viewerId = req.user!.sub;
      const isCollab = playlist.collaborators.some((c) => c.accountId === viewerId);
      if (playlist.ownerId !== viewerId && !isCollab) {
        if (playlist.visibility === 'PRIVATE') throw new ForbiddenError('Playlist is private');
        if (playlist.visibility === 'FRIENDS_ONLY') {
          const [u1, u2] = viewerId < playlist.ownerId ? [viewerId, playlist.ownerId] : [playlist.ownerId, viewerId];
          const friend = await prisma.friendship.findUnique({ where: { userOneId_userTwoId: { userOneId: u1, userTwoId: u2 } } });
          if (!friend) throw new ForbiddenError('Playlist is restricted to friends');
        }
      }

      const likedByMe = Boolean(
        await prisma.playlistLike.findUnique({
          where: { playlistId_accountId: { playlistId: playlist.id, accountId: viewerId } },
        }),
      );

      res.status(200).json({ ...playlist, likedByMe });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', requireAuth, mutationRateLimiter, validateBody(updatePlaylistSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const playlist = await prisma.playlist.findUnique({ where: { id: String(req.params.id) } });
      if (!playlist) throw new NotFoundError('Playlist not found');
      if (playlist.ownerId !== req.user!.sub) throw new ForbiddenError('Only the playlist owner can update settings');

      const updated = await prisma.playlist.update({
        where: { id: playlist.id },
        data: {
          ...(req.body.title !== undefined ? { title: sanitizeUserText(req.body.title) } : {}),
          ...(req.body.description !== undefined
            ? { description: req.body.description ? sanitizeUserText(req.body.description) : null }
            : {}),
          ...(req.body.visibility !== undefined ? { visibility: req.body.visibility } : {}),
          ...(req.body.isCollaborative !== undefined ? { isCollaborative: req.body.isCollaborative } : {}),
        },
      });
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id/cover', requireAuth, mutationRateLimiter, upload.single('cover'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.file?.buffer) throw new ValidationError('Cover image file is required');
      const prisma = databaseBoundary.getClient();
      const playlist = await prisma.playlist.findUnique({ where: { id: String(req.params.id) } });
      if (!playlist) throw new NotFoundError('Playlist not found');
      if (playlist.ownerId !== req.user!.sub) throw new ForbiddenError('Only owner can update playlist cover');

      const saved = await storageAdapter.saveValidatedImage(req.file.buffer, 'covers');
      const updated = await prisma.playlist.update({
        where: { id: playlist.id },
        data: { coverUrl: saved.publicUrl },
      });
      if (playlist.coverUrl) await storageAdapter.deleteImageByUrl(playlist.coverUrl);
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const playlist = await prisma.playlist.findUnique({ where: { id: String(req.params.id) } });
      if (!playlist) throw new NotFoundError('Playlist not found');
      if (playlist.ownerId !== req.user!.sub) throw new ForbiddenError('Only owner can delete playlist');

      await prisma.playlist.delete({ where: { id: playlist.id } });
      if (playlist.coverUrl) await storageAdapter.deleteImageByUrl(playlist.coverUrl);
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/items', requireAuth, mutationRateLimiter, validateBody(addItemSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const playlist = await prisma.playlist.findUnique({
        where: { id: String(req.params.id) },
        include: { collaborators: true },
      });
      if (!playlist) throw new NotFoundError('Playlist not found');
      const canEdit =
        playlist.ownerId === req.user!.sub ||
        (playlist.isCollaborative && playlist.collaborators.some((c) => c.accountId === req.user!.sub));
      if (!canEdit) throw new ForbiddenError('You do not have permission to edit this playlist');

      const exists = await prisma.playlistItem.findUnique({
        where: { playlistId_mediaRefId: { playlistId: playlist.id, mediaRefId: req.body.mediaRefId } },
      });
      if (exists) throw new ConflictError('Track is already in this playlist');

      const last = await prisma.playlistItem.findFirst({
        where: { playlistId: playlist.id },
        orderBy: { position: 'desc' },
        select: { position: true },
      });

      const item = await prisma.playlistItem.create({
        data: {
          playlistId: playlist.id,
          mediaRefId: req.body.mediaRefId,
          addedById: req.user!.sub,
          position: (last?.position ?? -1) + 1,
        },
        include: { mediaRef: true },
      });
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/items/reorder', requireAuth, mutationRateLimiter, validateBody(reorderSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const playlist = await prisma.playlist.findUnique({
        where: { id: String(req.params.id) },
        include: { collaborators: true },
      });
      if (!playlist) throw new NotFoundError('Playlist not found');
      const canEdit =
        playlist.ownerId === req.user!.sub ||
        (playlist.isCollaborative && playlist.collaborators.some((c) => c.accountId === req.user!.sub));
      if (!canEdit) throw new ForbiddenError('Insufficient permissions');

      const itemIds: string[] = req.body.itemIds;
      await prisma.$transaction(
        itemIds.map((itemId, idx) =>
          prisma.playlistItem.updateMany({
            where: { id: itemId, playlistId: playlist.id },
            data: { position: idx },
          }),
        ),
      );
      res.status(200).json({ reordered: true });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id/items/:itemId', requireAuth, mutationRateLimiter, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const prisma = databaseBoundary.getClient();
      const playlist = await prisma.playlist.findUnique({
        where: { id: String(req.params.id) },
        include: { collaborators: true },
      });
      if (!playlist) throw new NotFoundError('Playlist not found');
      const canEdit =
        playlist.ownerId === req.user!.sub ||
        (playlist.isCollaborative && playlist.collaborators.some((c) => c.accountId === req.user!.sub));
      if (!canEdit) throw new ForbiddenError('Insufficient permissions');

      await prisma.playlistItem.deleteMany({
        where: { id: String(req.params.itemId), playlistId: playlist.id },
      });
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
