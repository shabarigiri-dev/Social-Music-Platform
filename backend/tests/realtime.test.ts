import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { io as createClient, type Socket } from 'socket.io-client';
import { createApp, type AppBundle } from '../src/app';
import { env } from '../src/config/env';
import { createRealtimeGateway, type RealtimeGateway } from '../src/realtime/socketServer';
import { databaseBoundary } from '../src/common/storage/prismaClient';

const RUN_TAG = `rt${Date.now().toString(36)}`;
const HOST_EMAIL = `host_${RUN_TAG}@example.test`;
const HOST_USER = `host_${RUN_TAG}`;
const GUEST_EMAIL = `guest_${RUN_TAG}@example.test`;
const GUEST_USER = `guest_${RUN_TAG}`;
const TEST_PASS = 'StrongPass123!';

function connectRealtimeClient(port: number, token?: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(`http://127.0.0.1:${port}/realtime`, {
      path: '/realtime',
      auth: token ? { token } : {},
      transports: ['websocket'],
      reconnection: false,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connection timed out'));
    }, 5000);
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      socket.disconnect();
      reject(err);
    });
  });
}

describe('Real-Time Socket.IO Room Sync & Chat Security', () => {
  let bundle: AppBundle;
  let httpServer: http.Server;
  let gateway: RealtimeGateway;
  let port = 0;

  const createdUserIds: string[] = [];
  let hostToken = '';
  let guestToken = '';
  let hostSocket: Socket | null = null;
  let guestSocket: Socket | null = null;
  let roomId = '';
  let seededTrackId = '';

  beforeAll(async () => {
    bundle = createApp();
    httpServer = http.createServer(bundle.app);
    gateway = createRealtimeGateway(httpServer, {
      roomsService: bundle.roomsService,
      chatService: bundle.chatService,
      socialService: bundle.socialService,
    });
    bundle.setRealtimeHooks({
      pushToUser: gateway.pushToUser,
      broadcastRoomClosed: gateway.broadcastRoomClosed,
      broadcastRoomUpdated: gateway.broadcastRoomUpdated,
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });

    const prisma = databaseBoundary.getClient();
    const track = await prisma.mediaReference.findFirst({ where: { provider: 'SAMPLE_CC' } });
    if (!track) throw new Error('Seeded track missing');
    seededTrackId = track.id;

    await request(bundle.app).post('/api/v1/auth/register').send({
      email: HOST_EMAIL,
      username: HOST_USER,
      password: TEST_PASS,
      tosAccepted: true,
    });
    await request(bundle.app).post('/api/v1/auth/register').send({
      email: GUEST_EMAIL,
      username: GUEST_USER,
      password: TEST_PASS,
      tosAccepted: true,
    });

    const accs = await prisma.account.findMany({
      where: { username: { in: [HOST_USER, GUEST_USER] } },
      select: { id: true },
    });
    for (const a of accs) createdUserIds.push(a.id);
    await prisma.account.updateMany({ where: { id: { in: createdUserIds } }, data: { emailVerified: true } });

    const hLogin = await request(bundle.app).post('/api/v1/auth/login').send({
      identifier: HOST_USER,
      password: TEST_PASS,
    });
    hostToken = hLogin.body.accessToken;

    const gLogin = await request(bundle.app).post('/api/v1/auth/login').send({
      identifier: GUEST_USER,
      password: TEST_PASS,
    });
    guestToken = gLogin.body.accessToken;

    const roomRes = await request(bundle.app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({ title: `Realtime Room ${RUN_TAG}`, mode: 'MUSIC', visibility: 'PUBLIC', queuePolicy: 'COLLABORATIVE' });
    expect(roomRes.status).toBe(201);
    roomId = roomRes.body.id;
  });

  afterAll(async () => {
    hostSocket?.disconnect();
    guestSocket?.disconnect();
    await gateway.close();
    const prisma = databaseBoundary.getClient();
    if (roomId) {
      await prisma.room.deleteMany({ where: { id: roomId } });
    }
    if (createdUserIds.length > 0) {
      await prisma.account.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await databaseBoundary.disconnect();
  });

  it('rejects unauthenticated Socket.IO handshake', async () => {
    await expect(connectRealtimeClient(port)).rejects.toThrow(/Authentication token required/i);
  });

  it('authenticates host & guest, synchronizes playback state, enforces host-only transport control, and relays chat', async () => {
    hostSocket = await connectRealtimeClient(port, hostToken);
    guestSocket = await connectRealtimeClient(port, guestToken);

    // Join room
    const hostJoin = await new Promise<{ ok: boolean; data?: { roomRole: string } }>((resolve) => {
      hostSocket!.emit('room:join', { roomId }, resolve);
    });
    expect(hostJoin.ok).toBe(true);
    expect(hostJoin.data?.roomRole).toBe('HOST');

    const guestJoin = await new Promise<{ ok: boolean; data?: { roomRole: string } }>((resolve) => {
      guestSocket!.emit('room:join', { roomId }, resolve);
    });
    expect(guestJoin.ok).toBe(true);
    expect(guestJoin.data?.roomRole).toBe('LISTENER');

    // Add track to queue and broadcast sync:state when host loads item
    const queueAck = await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket!.emit('queue:add', { roomId, mediaRefId: seededTrackId }, resolve);
    });
    expect(queueAck.ok).toBe(true);

    const syncStatePromise = new Promise<{ status: string; mediaRef?: { id: string } }>((resolve) => {
      guestSocket!.once('sync:state', resolve);
    });

    const loadAck = await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket!.emit('sync:command', { roomId, action: 'LOAD_ITEM', mediaRefId: seededTrackId }, resolve);
    });
    expect(loadAck.ok).toBe(true);

    const syncedState = await syncStatePromise;
    expect(syncedState.status).toBe('PLAYING');
    expect(syncedState.mediaRef?.id).toBe(seededTrackId);

    // Non-host listener cannot emit PAUSE
    const unauthorizedPause = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      guestSocket!.emit('sync:command', { roomId, action: 'PAUSE' }, resolve);
    });
    expect(unauthorizedPause.ok).toBe(false);
    expect(unauthorizedPause.code).toBe('SYNC_ERROR');

    // Real-time chat message delivery & XSS phrase rejection
    const badChat = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      hostSocket!.emit('chat:send', { roomId, content: '<script>alert(1)</script>' }, resolve);
    });
    expect(badChat.ok).toBe(false);
    expect(badChat.code).toBe('CHAT_ERROR');

    const chatReceived = new Promise<{ content: string }>((resolve) => {
      guestSocket!.on('chat:message', (msg: { messageType: string; content: string }) => {
        if (msg.messageType === 'TEXT') resolve(msg);
      });
    });

    const sendChatAck = await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket!.emit('chat:send', { roomId, content: 'Hello synchronized listeners!' }, resolve);
    });
    expect(sendChatAck.ok).toBe(true);
    const msg = await chatReceived;
    expect(msg.content).toBe('Hello synchronized listeners!');

    // Synchronized YouTube playback in room via official embed provider
    const ytSearchRes = await request(bundle.app)
      .get('/api/v1/discover/youtube/search?q=synthwave&limit=2')
      .set('Authorization', `Bearer ${hostToken}`);
    expect(ytSearchRes.status).toBe(200);
    const ytId = ytSearchRes.body.items[0].id as string;

    const ytQueueAck = await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket!.emit('queue:add', { roomId, mediaRefId: ytId }, resolve);
    });
    expect(ytQueueAck.ok).toBe(true);

    const ytSyncPromise = new Promise<{ status: string; mediaRef?: { id: string; provider: string } }>((resolve) => {
      guestSocket!.once('sync:state', resolve);
    });
    const ytLoadAck = await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket!.emit('sync:command', { roomId, action: 'LOAD_ITEM', mediaRefId: ytId }, resolve);
    });
    expect(ytLoadAck.ok).toBe(true);
    const ytState = await ytSyncPromise;
    expect(ytState.status).toBe('PLAYING');
    expect(ytState.mediaRef?.provider).toBe('YOUTUBE');

    const ytSeekAck = await new Promise<{ ok: boolean; data?: { basePositionMs: number } }>((resolve) => {
      hostSocket!.emit('sync:command', { roomId, action: 'SEEK', positionMs: 42_000 }, resolve);
    });
    expect(ytSeekAck.ok).toBe(true);
    expect(ytSeekAck.data?.basePositionMs).toBe(42_000);

    // Multi-sample NTP clock ping telemetry
    const pingAck = await new Promise<{ ok: boolean; data?: { clientSentAt: number; seq: number; serverTimeMs: number } }>(
      (resolve) => {
        guestSocket!.emit('sync:ping', { clientSentAt: Date.now(), seq: 7 }, resolve);
      },
    );
    expect(pingAck.ok).toBe(true);
    expect(pingAck.data?.seq).toBe(7);
    expect(typeof pingAck.data?.serverTimeMs).toBe('number');

    // Scheduled future playback, idempotent commandId deduplication, stale expectedSequenceId, NEXT & reconnect resync
    const seqBefore = (await new Promise<{ data?: { sequenceId: number } }>((resolve) => {
      hostSocket!.emit('sync:command', { roomId, action: 'PAUSE', commandId: 'pause-dedup-1', leadMs: 0 }, resolve);
    })).data!.sequenceId;

    const dupPause = await new Promise<{ ok: boolean; data?: { sequenceId: number } }>((resolve) => {
      hostSocket!.emit('sync:command', { roomId, action: 'PAUSE', commandId: 'pause-dedup-1', leadMs: 0 }, resolve);
    });
    expect(dupPause.ok).toBe(true);
    expect(dupPause.data?.sequenceId).toBe(seqBefore);

    const staleReject = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
      hostSocket!.emit(
        'sync:command',
        { roomId, action: 'PLAY', expectedSequenceId: Math.max(0, seqBefore - 1), leadMs: 180 },
        resolve,
      );
    });
    expect(staleReject.ok).toBe(false);
    expect(staleReject.code).toBe('SYNC_ERROR');

    const scheduledPlayPromise = new Promise<{
      status: string;
      sequenceId: number;
      playbackSessionId?: string;
      scheduledAtServerMs?: number;
      serverTimestampMs: number;
    }>((resolve) => {
      guestSocket!.once('sync:state', resolve);
    });
    const scheduledAck = await new Promise<{
      ok: boolean;
      data?: { sequenceId: number; playbackSessionId?: string; scheduledAtServerMs?: number; serverTimestampMs: number };
    }>(
      (resolve) => {
        hostSocket!.emit('sync:command', { roomId, action: 'PLAY', leadMs: 180, commandId: 'sched-play-1' }, resolve);
      },
    );
    expect(scheduledAck.ok).toBe(true);
    expect((scheduledAck.data?.scheduledAtServerMs ?? 0) >= scheduledAck.data!.serverTimestampMs).toBe(true);
    expect(typeof scheduledAck.data?.playbackSessionId).toBe('string');
    const guestSched = await scheduledPlayPromise;
    expect(guestSched.status).toBe('PLAYING');
    const sessionBeforeNext = scheduledAck.data!.playbackSessionId;

    // Redundant PLAY without positionMs when already PLAYING does not bump sequenceId or rebroadcast
    const redundantPlayAck = await new Promise<{ ok: boolean; data?: { sequenceId: number } }>((resolve) => {
      hostSocket!.emit('sync:command', { roomId, action: 'PLAY', commandId: 'redundant-play-1' }, resolve);
    });
    expect(redundantPlayAck.ok).toBe(true);
    expect(redundantPlayAck.data?.sequenceId).toBe(scheduledAck.data!.sequenceId);

    // Queue another item and verify NEXT transitions cleanly across both sockets with a fresh playbackSessionId
    await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket!.emit('queue:add', { roomId, mediaRefId: seededTrackId }, resolve);
    });
    const nextStatePromise = new Promise<{ epoch: number; playbackSessionId?: string; mediaRef?: { id: string } }>((resolve) => {
      guestSocket!.once('sync:state', resolve);
    });
    const nextAck = await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket!.emit('sync:command', { roomId, action: 'NEXT', commandId: 'next-dedup-1', leadMs: 0 }, resolve);
    });
    expect(nextAck.ok).toBe(true);
    const nextState = await nextStatePromise;
    expect(nextState.mediaRef?.id).toBe(seededTrackId);
    expect(nextState.playbackSessionId).not.toBe(sessionBeforeNext);

    // Reconnection recovery pulls latest authoritative snapshot without duplicating join chat messages
    guestSocket!.disconnect();
    const reconnectedGuest = await connectRealtimeClient(port, guestToken);
    try {
      const resyncAck = await new Promise<{
        ok: boolean;
        data?: { playbackState: { sequenceId: number; mediaRef?: { id: string } }; queueItems: unknown[] };
      }>((resolve) => {
        reconnectedGuest.emit('sync:request_state', { roomId }, resolve);
      });
      expect(resyncAck.ok).toBe(true);
      expect(resyncAck.data?.playbackState.mediaRef?.id).toBe(seededTrackId);
      expect(Array.isArray(resyncAck.data?.queueItems)).toBe(true);
    } finally {
      reconnectedGuest.disconnect();
    }
  });

  it('normalizes CORS_ORIGIN whitespace and trailing slashes for Socket.IO handshakes while enforcing exact matching', async () => {
    const originalCors = env.CORS_ORIGIN;
    (env as { CORS_ORIGIN: string }).CORS_ORIGIN =
      '  http://localhost:5173/ , https://soundsync-rooms.onrender.com///  ';

    const corsServer = http.createServer(bundle.app);
    let corsGateway: RealtimeGateway | null = null;
    try {
      corsGateway = createRealtimeGateway(corsServer, {
        roomsService: bundle.roomsService,
        chatService: bundle.chatService,
        socialService: bundle.socialService,
      });

      const pollOk1 = await request(corsServer)
        .get('/realtime/?EIO=4&transport=polling')
        .set('Origin', 'http://localhost:5173');
      expect(pollOk1.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(pollOk1.headers['access-control-allow-credentials']).toBe('true');

      const pollOk2 = await request(corsServer)
        .get('/realtime/?EIO=4&transport=polling')
        .set('Origin', 'https://soundsync-rooms.onrender.com');
      expect(pollOk2.headers['access-control-allow-origin']).toBe('https://soundsync-rooms.onrender.com');
      expect(pollOk2.headers['access-control-allow-credentials']).toBe('true');

      const pollEvil = await request(corsServer)
        .get('/realtime/?EIO=4&transport=polling')
        .set('Origin', 'https://evil.example.com');
      expect(pollEvil.headers['access-control-allow-origin']).toBeUndefined();

      const pollSlash = await request(corsServer)
        .get('/realtime/?EIO=4&transport=polling')
        .set('Origin', 'https://soundsync-rooms.onrender.com/');
      expect(pollSlash.headers['access-control-allow-origin']).toBeUndefined();

      await new Promise<void>((resolve) => {
        corsServer.listen(0, '127.0.0.1', () => resolve());
      });
      const addr = corsServer.address();
      const corsPort = typeof addr === 'object' && addr ? addr.port : 0;
      const client = await connectRealtimeClient(corsPort, hostToken);
      expect(client.connected).toBe(true);
      client.disconnect();
    } finally {
      if (corsGateway) {
        await corsGateway.close();
      }
      await new Promise<void>((resolve) => corsServer.close(() => resolve()));
      (env as { CORS_ORIGIN: string }).CORS_ORIGIN = originalCors;
    }
  });
});
