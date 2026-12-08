import http from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { createRealtimeGateway } from './realtime/socketServer';
import { databaseBoundary } from './common/storage/prismaClient';

const bundle = createApp();
const httpServer = http.createServer(bundle.app);
const realtime = createRealtimeGateway(httpServer, {
  roomsService: bundle.roomsService,
  chatService: bundle.chatService,
  socialService: bundle.socialService,
});

bundle.setRealtimeHooks({
  pushToUser: realtime.pushToUser,
  broadcastRoomClosed: realtime.broadcastRoomClosed,
  broadcastRoomUpdated: realtime.broadcastRoomUpdated,
});

httpServer.listen(env.PORT, () => {
  console.log(
    JSON.stringify({
      level: 'info',
      message: `Backend server listening on http://localhost:${env.PORT}`,
      environment: env.NODE_ENV,
      ephemeralDriver: env.EPHEMERAL_STORE_DRIVER,
    }),
  );
});

async function shutdown(signal: string): Promise<void> {
  console.log(JSON.stringify({ level: 'info', message: `Received ${signal}, shutting down...` }));
  await realtime.close();
  await databaseBoundary.disconnect();
  httpServer.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
