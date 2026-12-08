import { Router } from 'express';
import multer from 'multer';
import { ProfilesService } from './profiles.service';
import { ProfilesController } from './profiles.controller';
import { requireAuth } from '../../common/middleware/auth';
import { mutationRateLimiter } from '../../common/middleware/rateLimiter';
import { validateBody } from '../../common/middleware/validate';
import {
  updatePinsSchema,
  updatePreferencesSchema,
  updatePrivacySchema,
  updateProfileSchema,
} from './profiles.schemas';
import type { IStorageAdapter } from '../../integrations/mediaStorage/storageAdapter';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

export function createProfileRouters(storageAdapter: IStorageAdapter): {
  usersRouter: Router;
  profilesRouter: Router;
} {
  const service = new ProfilesService(storageAdapter);
  const controller = new ProfilesController(service);

  const usersRouter = Router();
  usersRouter.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-02', code: 'PROF', status: 'active' });
  });
  usersRouter.get('/me/profile', requireAuth, controller.getMe);
  usersRouter.patch('/me/profile', requireAuth, mutationRateLimiter, validateBody(updateProfileSchema), controller.updateProfile);
  usersRouter.put('/me/avatar', requireAuth, mutationRateLimiter, upload.single('avatar'), controller.updateAvatar);
  usersRouter.put('/me/pins', requireAuth, mutationRateLimiter, validateBody(updatePinsSchema), controller.updatePins);
  usersRouter.put('/me/privacy', requireAuth, mutationRateLimiter, validateBody(updatePrivacySchema), controller.updatePrivacy);
  usersRouter.put('/me/preferences', requireAuth, mutationRateLimiter, validateBody(updatePreferencesSchema), controller.updatePreferences);
  usersRouter.get('/me/history', requireAuth, controller.getHistory);
  usersRouter.delete('/me/history', requireAuth, mutationRateLimiter, controller.clearHistory);

  const profilesRouter = Router();
  profilesRouter.get('/:handle', requireAuth, controller.getPublicProfile);

  return { usersRouter, profilesRouter };
}
