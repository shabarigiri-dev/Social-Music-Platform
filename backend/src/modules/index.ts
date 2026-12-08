import { Router } from 'express';

export interface ModuleRegistration {
  moduleId: string;
  code: string;
  name: string;
  mountPath: string;
  router: Router;
}

function createPlaceholderModule(
  moduleId: string,
  code: string,
  name: string,
  mountPath: string,
): ModuleRegistration {
  const router = Router();
  router.get('/status', (_req, res) => {
    res.json({
      moduleId,
      code,
      name,
      status: 'initialized',
    });
  });
  return { moduleId, code, name, mountPath, router };
}

export const MODULES: readonly ModuleRegistration[] = [
  createPlaceholderModule('MOD-01', 'AUTH', 'Authentication & Account Management', '/auth'),
  createPlaceholderModule('MOD-02', 'PROF', 'User Profiles & Preferences', '/users'),
  createPlaceholderModule('MOD-03', 'DISC', 'Music Discovery & Catalog Search', '/discover'),
  createPlaceholderModule('MOD-04', 'PLAY', 'Legal Media Playback & External Integrations', '/integrations'),
  createPlaceholderModule('MOD-05', 'PLST', 'Playlist Management', '/playlists'),
  createPlaceholderModule('MOD-06', 'ROOM', 'Listening Rooms & Watch-Together Synchronization', '/rooms'),
  createPlaceholderModule('MOD-07', 'CHAT', 'Real-Time Chat & Reactions', '/chat'),
  createPlaceholderModule('MOD-08', 'SOC', 'Social Graph & User Interactions', '/social'),
  createPlaceholderModule('MOD-09', 'NOTIF', 'Notifications & Activity Feed', '/notifications'),
  createPlaceholderModule('MOD-10', 'MODR', 'Trust, Safety, Moderation & Administration', '/moderation'),
];
