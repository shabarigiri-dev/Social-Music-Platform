import express, { Router } from 'express';
import path from 'node:path';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env, parseCorsOrigins } from './config/env';
import { requestIdMiddleware } from './common/middleware/requestId';
import { centralErrorHandler, notFoundHandler } from './common/middleware/errorHandler';
import { createEphemeralStore, type IEphemeralStore } from './common/storage/ephemeralStore';
import { databaseBoundary } from './common/storage/prismaClient';
import { createEmailAdapter } from './integrations/email/emailAdapter';
import { createStorageAdapter } from './integrations/mediaStorage/storageAdapter';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createProfileRouters } from './modules/profiles/profiles.routes';
import { createDiscoveryRouter } from './modules/discovery/discovery.routes';
import { createIntegrationsRouter } from './modules/playback/playback.routes';
import { createPlaylistsRouter } from './modules/playlists/playlists.routes';
import { SocialService } from './modules/social/social.service';
import { createSocialRouter } from './modules/social/social.routes';
import { RoomsService } from './modules/rooms/rooms.service';
import { createRoomsRouter } from './modules/rooms/rooms.routes';
import { ChatService } from './modules/chat/chat.service';
import { createNotificationsRouter, NotificationsService } from './modules/notifications/notifications.routes';
import { createModerationRouters } from './modules/moderation/moderation.routes';
import { openApiSpec } from './openapi/openapi';

export interface RealtimeHooks {
  pushToUser: (userId: string, event: string, payload: unknown) => void;
  broadcastRoomClosed: (roomId: string, reason: string) => void;
  broadcastRoomUpdated: (roomId: string) => Promise<void>;
}

export interface AppBundle {
  app: express.Express;
  ephemeralStore: IEphemeralStore;
  roomsService: RoomsService;
  chatService: ChatService;
  socialService: SocialService;
  setRealtimeHooks: (hooks: RealtimeHooks) => void;
}

export function createApp(): AppBundle {
  const app = express();
  if (env.NODE_ENV === 'production' || Boolean(process.env.RENDER)) {
    app.set('trust proxy', 1);
  }
  const ephemeralStore = createEphemeralStore(env.EPHEMERAL_STORE_DRIVER);
  const emailAdapter = createEmailAdapter();
  const storageAdapter = createStorageAdapter();

  let realtimeHooks: RealtimeHooks = {
    pushToUser: () => undefined,
    broadcastRoomClosed: () => undefined,
    broadcastRoomUpdated: async () => undefined,
  };

  const socialService = new SocialService();
  const roomsService = new RoomsService(ephemeralStore, socialService);
  const chatService = new ChatService(ephemeralStore, socialService, roomsService);
  new NotificationsService((userId, event, payload) => {
    realtimeHooks.pushToUser(userId, event, payload);
  });

  app.use(requestIdMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: parseCorsOrigins(env.CORS_ORIGIN),
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  // Serve validated local avatar/cover uploads safely (AD-004c)
  app.use(
    '/uploads',
    express.static(path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR), {
      fallthrough: true,
      index: false,
    }),
  );

  const apiV1 = Router();

  apiV1.get('/health/live', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'social-music-platform-backend',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  apiV1.get('/health/ready', async (_req, res) => {
    const [dbHealth, ephemeralOk] = await Promise.all([
      databaseBoundary.checkHealth(),
      ephemeralStore.ping(),
    ]);

    const ready = dbHealth.status === 'connected' && ephemeralOk;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'degraded',
      architecture: 'modular-monolith',
      database: dbHealth,
      ephemeralStore: {
        driver: ephemeralStore.driverName,
        status: ephemeralOk ? 'ok' : 'unavailable',
      },
      adapters: {
        email: env.EMAIL_DRIVER,
        storage: env.STORAGE_DRIVER,
      },
      timestamp: new Date().toISOString(),
    });
  });

  apiV1.get('/health', async (_req, res) => {
    const [dbHealth, ephemeralOk] = await Promise.all([
      databaseBoundary.checkHealth(),
      ephemeralStore.ping(),
    ]);

    res.status(200).json({
      status: 'ok',
      service: 'social-music-platform-backend',
      environment: env.NODE_ENV,
      modulesLoaded: [
        'MOD-01',
        'MOD-02',
        'MOD-03',
        'MOD-04',
        'MOD-05',
        'MOD-06',
        'MOD-07',
        'MOD-08',
        'MOD-09',
        'MOD-10',
      ],
      database: dbHealth,
      ephemeralStore: {
        driver: ephemeralStore.driverName,
        status: ephemeralOk ? 'ok' : 'unavailable',
      },
      timestamp: new Date().toISOString(),
    });
  });

  // OpenAPI & Interactive Reference Docs
  apiV1.get('/openapi.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  apiV1.get('/docs', (_req, res) => {
    res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>API Docs</title>
<style>body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;background:#0f172a;color:#e2e8f0}
code{background:#1e293b;padding:.15rem .4rem;border-radius:4px}a{color:#818cf8}</style></head>
<body><h1>Social Music & Watch-Together API v1</h1>
<p>OpenAPI 3.0.3 JSON specification: <a href="/api/v1/openapi.json">/api/v1/openapi.json</a></p>
<h2>Modules Mounted (MOD-01..MOD-10)</h2>
<ul><li><code>/api/v1/auth</code> &amp; <code>/api/v1/legal</code> (MOD-01)</li>
<li><code>/api/v1/users</code> &amp; <code>/api/v1/profiles</code> (MOD-02)</li>
<li><code>/api/v1/discover</code> (MOD-03)</li>
<li><code>/api/v1/integrations</code> (MOD-04)</li>
<li><code>/api/v1/playlists</code> (MOD-05)</li>
<li><code>/api/v1/rooms</code> (MOD-06)</li>
<li><code>/api/v1/chat</code> &amp; Socket.IO <code>/realtime</code> (MOD-07)</li>
<li><code>/api/v1/social</code> (MOD-08)</li>
<li><code>/api/v1/notifications</code> (MOD-09)</li>
<li><code>/api/v1/moderation</code> &amp; <code>/api/v1/admin</code> (MOD-10)</li></ul></body></html>`);
  });

  const { authRouter, legalRouter } = createAuthRouter(ephemeralStore, emailAdapter);
  const { usersRouter, profilesRouter } = createProfileRouters(storageAdapter);
  const discoveryRouter = createDiscoveryRouter(ephemeralStore);
  const integrationsRouter = createIntegrationsRouter();
  const playlistsRouter = createPlaylistsRouter(storageAdapter);
  const roomsRouter = createRoomsRouter(
    roomsService,
    (roomId, reason) => realtimeHooks.broadcastRoomClosed(roomId, reason),
    (roomId) => void realtimeHooks.broadcastRoomUpdated(roomId),
  );
  const chatRouter = Router();
  chatRouter.get('/status', (_req, res) => {
    res.json({ moduleId: 'MOD-07', code: 'CHAT', status: 'active' });
  });
  const socialRouter = createSocialRouter(socialService);
  const notificationsRouter = createNotificationsRouter();
  const { moderationRouter, adminRouter } = createModerationRouters();

  apiV1.use('/auth', authRouter);
  apiV1.use('/legal', legalRouter);
  apiV1.use('/users', usersRouter);
  apiV1.use('/profiles', profilesRouter);
  apiV1.use('/discover', discoveryRouter);
  apiV1.use('/integrations', integrationsRouter);
  apiV1.use('/playlists', playlistsRouter);
  apiV1.use('/rooms', roomsRouter);
  apiV1.use('/chat', chatRouter);
  apiV1.use('/social', socialRouter);
  apiV1.use('/notifications', notificationsRouter);
  apiV1.use('/moderation', moderationRouter);
  apiV1.use('/admin', adminRouter);

  app.use('/api/v1', apiV1);
  app.use(notFoundHandler);
  app.use(centralErrorHandler);

  return {
    app,
    ephemeralStore,
    roomsService,
    chatService,
    socialService,
    setRealtimeHooks: (hooks) => {
      realtimeHooks = hooks;
    },
  };
}
