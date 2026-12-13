import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { z } from 'zod';
import { env, parseCorsOrigins } from '../config/env';
import { verifyAccessToken } from '../common/security/crypto';
import { databaseBoundary } from '../common/storage/prismaClient';
import type { RoomsService } from '../modules/rooms/rooms.service';
import type { ChatService } from '../modules/chat/chat.service';
import type { SocialService } from '../modules/social/social.service';
import { eventBus } from '../common/events/eventBus';

export interface RealtimeGateway {
  io: SocketIOServer;
  pushToUser: (userId: string, event: string, payload: unknown) => void;
  broadcastRoomClosed: (roomId: string, reason: string) => void;
  broadcastRoomUpdated: (roomId: string) => Promise<void>;
  close: () => Promise<void>;
}

const joinPayloadSchema = z.object({
  roomId: z.string().uuid(),
  inviteCode: z.string().optional(),
  passcode: z.string().optional(),
});

const syncCommandSchema = z.object({
  roomId: z.string().uuid(),
  action: z.enum(['PLAY', 'PAUSE', 'SEEK', 'LOAD_ITEM', 'NEXT']),
  positionMs: z.number().min(0).optional(),
  queueItemId: z.string().uuid().optional(),
  mediaRefId: z.string().uuid().optional(),
  commandId: z.string().min(4).max(80).optional(),
  leadMs: z.number().int().min(0).max(1000).optional(),
  expectedSequenceId: z.number().int().min(0).optional(),
});

const chatSendSchema = z.object({
  roomId: z.string().uuid(),
  content: z.string().min(1).max(500),
  replyToId: z.string().uuid().optional(),
});

const roomIdOnlySchema = z.object({ roomId: z.string().uuid() });

type AckFn = (res: { ok: boolean; data?: unknown; code?: string; message?: string }) => void;

function replyAck(ack: unknown, payload: { ok: boolean; data?: unknown; code?: string; message?: string }): void {
  if (typeof ack === 'function') {
    (ack as AckFn)(payload);
  }
}

export function createRealtimeGateway(
  httpServer: HttpServer,
  deps: {
    roomsService: RoomsService;
    chatService: ChatService;
    socialService: SocialService;
  },
): RealtimeGateway {
  const io = new SocketIOServer(httpServer, {
    path: '/realtime',
    transports: ['websocket', 'polling'],
    pingInterval: 25_000,
    pingTimeout: 20_000,
    cors: {
      origin: parseCorsOrigins(env.CORS_ORIGIN),
      credentials: true,
    },
  });

  const ns = io.of('/realtime');
  const hostGraceTimers = new Map<string, NodeJS.Timeout>();
  const listenerGraceTimers = new Map<string, NodeJS.Timeout>();

  // Handshake JWT Auth Guard (NFR-SEC-003, NFR-SEC-004)
  ns.use(async (socket, next) => {
    try {
      const token =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined;
      if (!token) {
        next(new Error('Authentication token required'));
        return;
      }
      const claims = verifyAccessToken(token);
      const prisma = databaseBoundary.getClient();
      const account = await prisma.account.findUnique({
        where: { id: claims.sub },
        select: { id: true, username: true, globalRole: true, accountStatus: true },
      });
      if (!account || account.accountStatus !== 'ACTIVE') {
        next(new Error('Account is inactive or suspended'));
        return;
      }
      socket.data.userId = account.id;
      socket.data.username = account.username;
      socket.data.globalRole = account.globalRole;
      next();
    } catch {
      next(new Error('Invalid or expired authentication token'));
    }
  });

  const pushToUser = (userId: string, event: string, payload: unknown): void => {
    ns.to(`user:${userId}`).emit(event, payload);
  };

  const broadcastRoomClosed = (roomId: string, reason: string): void => {
    const timer = hostGraceTimers.get(roomId);
    if (timer) {
      clearTimeout(timer);
      hostGraceTimers.delete(roomId);
    }
    ns.to(`room:${roomId}`).emit('room:closed', { roomId, reason });
    ns.in(`room:${roomId}`).socketsLeave(`room:${roomId}`);
  };

  const broadcastRoomUpdated = async (roomId: string): Promise<void> => {
    try {
      const prisma = databaseBoundary.getClient();
      const room = await prisma.room.findUnique({
        where: { id: roomId },
        include: {
          settings: true,
          participants: {
            where: { status: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
            include: {
              account: {
                select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } },
              },
            },
            orderBy: { joinedAt: 'asc' },
          },
          queueItems: {
            where: { status: { in: ['QUEUED', 'PLAYING'] } },
            include: { mediaRef: true, addedBy: { select: { id: true, username: true } } },
            orderBy: { position: 'asc' },
          },
        },
      });
      if (!room) return;
      ns.to(`room:${roomId}`).emit('room:roster_updated', {
        roomId,
        hostId: room.hostId,
        participants: room.participants,
      });
      ns.to(`room:${roomId}`).emit('room:settings_updated', {
        roomId,
        settings: room.settings,
      });
      ns.to(`room:${roomId}`).emit('queue:updated', {
        roomId,
        queueItems: room.queueItems,
      });
    } catch {
      // Non-fatal background broadcast
    }
  };

  // Wire domain events to real-time socket actions
  eventBus.on('moderation.user_suspended', ({ userId, reason }) => {
    ns.to(`user:${userId}`).emit('user:banned', { reason });
    ns.in(`user:${userId}`).disconnectSockets(true);
  });

  eventBus.on('moderation.room_force_closed', ({ roomId, reason }) => {
    broadcastRoomClosed(roomId, reason);
  });

  // Periodic idle room cleanup sweeper (every 5 minutes)
  const idleInterval = setInterval(() => {
    void deps.roomsService
      .sweepIdleRooms(30)
      .then((closedIds) => {
        for (const id of closedIds) {
          broadcastRoomClosed(id, 'idle_timeout');
        }
      })
      .catch(() => undefined);
  }, 5 * 60 * 1000);
  idleInterval.unref();

  ns.on('connection', (socket: Socket) => {
    const userId = String(socket.data.userId);
    const username = String(socket.data.username);

    void socket.join(`user:${userId}`);
    socket.emit('system:connected', { status: 'ready', userId, username });

    socket.on('sync:ping', (payload: { clientSentAt?: number; seq?: number }, ack) => {
      const serverTimeMs = Date.now();
      const pong = {
        clientSentAt: payload?.clientSentAt ?? serverTimeMs,
        seq: payload?.seq ?? 0,
        serverReceivedAtMs: serverTimeMs,
        serverTimeMs,
      };
      socket.emit('sync:pong', pong);
      replyAck(ack, { ok: true, data: pong });
    });

    socket.on('sync:request_state', async (raw, ack) => {
      try {
        const { roomId } = roomIdOnlySchema.parse(raw);
        const listenerGraceKey = `${roomId}:${userId}`;
        const existingListenerTimer = listenerGraceTimers.get(listenerGraceKey);
        if (existingListenerTimer) {
          clearTimeout(existingListenerTimer);
          listenerGraceTimers.delete(listenerGraceKey);
        }
        const hostTimer = hostGraceTimers.get(roomId);
        if (hostTimer) {
          const snapshotCheck = await deps.roomsService.getAuthoritativeSyncSnapshot(roomId, userId);
          if (snapshotCheck.hostId === userId) {
            clearTimeout(hostTimer);
            hostGraceTimers.delete(roomId);
          }
        }
        await socket.join(`room:${roomId}`);
        socket.data.activeRoomId = roomId;
        const snapshot = await deps.roomsService.getAuthoritativeSyncSnapshot(roomId, userId);
        socket.emit('sync:state', snapshot.playbackState);
        replyAck(ack, { ok: true, data: snapshot });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to fetch room sync state';
        replyAck(ack, { ok: false, code: 'SYNC_STATE_ERROR', message: msg });
      }
    });

    socket.on('room:join', async (raw, ack) => {
      try {
        const parsed = joinPayloadSchema.parse(raw);
        const joined = await deps.roomsService.validateAndJoinRoom(parsed.roomId, userId, {
          inviteCode: parsed.inviteCode,
          passcode: parsed.passcode,
        });

        // Cancel host/listener reconnect grace timers if returning cleanly
        const listenerGraceKey = `${parsed.roomId}:${userId}`;
        const existingListenerTimer = listenerGraceTimers.get(listenerGraceKey);
        if (existingListenerTimer) {
          clearTimeout(existingListenerTimer);
          listenerGraceTimers.delete(listenerGraceKey);
        }
        if (joined.details.hostId === userId) {
          const existingTimer = hostGraceTimers.get(parsed.roomId);
          if (existingTimer) {
            clearTimeout(existingTimer);
            hostGraceTimers.delete(parsed.roomId);
          }
        }

        if (joined.status === 'PENDING_APPROVAL') {
          ns.to(`room:${parsed.roomId}`).emit('room:knock_request', {
            roomId: parsed.roomId,
            userId,
            username,
          });
          replyAck(ack, { ok: true, data: { status: 'PENDING_APPROVAL' } });
          return;
        }

        await socket.join(`room:${parsed.roomId}`);
        socket.data.activeRoomId = parsed.roomId;

        const recentChatWindow = await deps.chatService.getRecentChatWindow(parsed.roomId, userId);
        const sysMsg = await deps.chatService.createSystemMessage(parsed.roomId, `@${username} joined the room`);
        ns.to(`room:${parsed.roomId}`).emit('chat:message', sysMsg);
        await broadcastRoomUpdated(parsed.roomId);

        replyAck(ack, {
          ok: true,
          data: {
            status: 'ACTIVE',
            roomRole: joined.roomRole,
            details: joined.details,
            recentChatWindow,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to join room';
        socket.emit('room:error', { message: msg });
        replyAck(ack, { ok: false, code: 'JOIN_ERROR', message: msg });
      }
    });

    socket.on('room:leave', async (raw, ack) => {
      try {
        const { roomId } = roomIdOnlySchema.parse(raw);
        const listenerGraceKey = `${roomId}:${userId}`;
        const pendingTimer = listenerGraceTimers.get(listenerGraceKey);
        if (pendingTimer) {
          clearTimeout(pendingTimer);
          listenerGraceTimers.delete(listenerGraceKey);
        }
        await deps.roomsService.leaveRoom(roomId, userId);
        await socket.leave(`room:${roomId}`);
        if (socket.data.activeRoomId === roomId) {
          socket.data.activeRoomId = undefined;
        }
        const sysMsg = await deps.chatService.createSystemMessage(roomId, `@${username} left the room`);
        ns.to(`room:${roomId}`).emit('chat:message', sysMsg);
        await broadcastRoomUpdated(roomId);
        replyAck(ack, { ok: true });
      } catch (err) {
        replyAck(ack, { ok: false, message: err instanceof Error ? err.message : 'Leave failed' });
      }
    });

    socket.on('room:knock_decision', async (raw: { roomId: string; targetUserId: string; approve: boolean }, ack) => {
      try {
        const result = await deps.roomsService.admitKnock(raw.roomId, userId, raw.targetUserId, raw.approve);
        pushToUser(raw.targetUserId, 'room:knock_decision', {
          roomId: raw.roomId,
          approved: result.approved,
        });
        await broadcastRoomUpdated(raw.roomId);
        replyAck(ack, { ok: true, data: result });
      } catch (err) {
        replyAck(ack, { ok: false, message: err instanceof Error ? err.message : 'Decision failed' });
      }
    });

    socket.on('sync:command', async (raw, ack) => {
      try {
        const cmd = syncCommandSchema.parse(raw);
        const beforeState = await deps.roomsService.getPlaybackState(cmd.roomId);
        const state = await deps.roomsService.applyPlaybackCommand(cmd.roomId, userId, {
          action: cmd.action,
          positionMs: cmd.positionMs,
          queueItemId: cmd.queueItemId,
          mediaRefId: cmd.mediaRefId,
          commandId: cmd.commandId,
          leadMs: cmd.leadMs,
          expectedSequenceId: cmd.expectedSequenceId,
        });
        const serverNowMs = Date.now();
        const enriched = {
          ...state,
          expectedPositionMs: deps.roomsService.computeExpectedPositionMs(state),
          serverNowMs,
          originSocketId: socket.id,
        };
        const stateChanged =
          state.epoch !== beforeState.epoch || state.sequenceId !== beforeState.sequenceId;
        if (stateChanged) {
          ns.to(`room:${cmd.roomId}`).emit('sync:state', enriched);
          if (cmd.action === 'NEXT' || cmd.action === 'LOAD_ITEM') {
            await broadcastRoomUpdated(cmd.roomId);
          }
        }
        replyAck(ack, { ok: true, data: enriched });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Playback command failed';
        socket.emit('room:error', { message: msg });
        replyAck(ack, { ok: false, code: 'SYNC_ERROR', message: msg });
      }
    });

    socket.on('queue:add', async (raw: { roomId: string; mediaRefId: string }, ack) => {
      try {
        const item = await deps.roomsService.addToQueue(raw.roomId, userId, raw.mediaRefId);
        await broadcastRoomUpdated(raw.roomId);
        replyAck(ack, { ok: true, data: item });
      } catch (err) {
        replyAck(ack, { ok: false, message: err instanceof Error ? err.message : 'Queue add failed' });
      }
    });

    socket.on('queue:remove', async (raw: { roomId: string; queueItemId: string }, ack) => {
      try {
        const res = await deps.roomsService.removeQueueItem(raw.roomId, userId, raw.queueItemId);
        await broadcastRoomUpdated(raw.roomId);
        replyAck(ack, { ok: true, data: res });
      } catch (err) {
        replyAck(ack, { ok: false, message: err instanceof Error ? err.message : 'Queue remove failed' });
      }
    });

    socket.on('chat:send', async (raw, ack) => {
      try {
        const parsed = chatSendSchema.parse(raw);
        const msg = await deps.chatService.sendMessage(parsed.roomId, userId, {
          content: parsed.content,
          replyToId: parsed.replyToId,
        });

        // Server-side block-aware delivery (NFR-PRIV-002, FR-SOC-008)
        const blockedPartnerIds = new Set(await deps.socialService.getBlockedPartnerIds(userId));
        const socketsInRoom = await ns.in(`room:${parsed.roomId}`).fetchSockets();
        for (const s of socketsInRoom) {
          const recipientId = String(s.data.userId);
          if (!blockedPartnerIds.has(recipientId)) {
            s.emit('chat:message', msg);
          }
        }
        replyAck(ack, { ok: true, data: msg });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Chat send failed';
        replyAck(ack, { ok: false, code: 'CHAT_ERROR', message: msg });
      }
    });

    socket.on('chat:react', async (raw: { roomId: string; emoji: string }, ack) => {
      try {
        if (!raw?.roomId || !raw?.emoji || raw.emoji.length > 16) {
          throw new Error('Invalid reaction');
        }
        ns.to(`room:${raw.roomId}`).emit('chat:react', {
          roomId: raw.roomId,
          userId,
          username,
          emoji: raw.emoji,
          sentAt: Date.now(),
        });
        replyAck(ack, { ok: true });
      } catch (err) {
        replyAck(ack, { ok: false, message: err instanceof Error ? err.message : 'Reaction failed' });
      }
    });

    socket.on('chat:typing', (raw: { roomId: string; isTyping: boolean }) => {
      if (!raw?.roomId) return;
      socket.to(`room:${raw.roomId}`).emit('chat:typing', {
        roomId: raw.roomId,
        userId,
        username,
        isTyping: Boolean(raw.isTyping),
      });
    });

    socket.on('chat:delete', async (raw: { roomId: string; messageId: string }, ack) => {
      try {
        const res = await deps.chatService.deleteMessage(raw.roomId, userId, raw.messageId);
        ns.to(`room:${raw.roomId}`).emit('chat:deleted', { roomId: raw.roomId, messageId: raw.messageId });
        replyAck(ack, { ok: true, data: res });
      } catch (err) {
        replyAck(ack, { ok: false, message: err instanceof Error ? err.message : 'Delete failed' });
      }
    });

    socket.on('chat:mute', async (raw: { roomId: string; targetUserId: string; mute: boolean }, ack) => {
      try {
        const res = await deps.chatService.setMute(raw.roomId, userId, raw.targetUserId, raw.mute);
        const sysMsg = await deps.chatService.createSystemMessage(
          raw.roomId,
          `A participant was ${raw.mute ? 'muted' : 'unmuted'} in chat`,
        );
        ns.to(`room:${raw.roomId}`).emit('chat:message', sysMsg);
        replyAck(ack, { ok: true, data: res });
      } catch (err) {
        replyAck(ack, { ok: false, message: err instanceof Error ? err.message : 'Mute failed' });
      }
    });

    socket.on('disconnect', () => {
      const activeRoomId = socket.data.activeRoomId as string | undefined;
      if (!activeRoomId) return;

      void (async () => {
        try {
          const prisma = databaseBoundary.getClient();
          const room = await prisma.room.findUnique({
            where: { id: activeRoomId },
            select: { id: true, hostId: true, status: true },
          });
          if (!room || room.status !== 'ACTIVE') return;

          if (room.hostId === userId) {
            // Start 3-minute Host grace period (CLQ-010, FR-ROOM-012)
            if (!hostGraceTimers.has(activeRoomId)) {
              const timer = setTimeout(() => {
                hostGraceTimers.delete(activeRoomId);
                void deps.roomsService
                  .handleHostDisconnectTimeout(activeRoomId, userId)
                  .then(async (outcome) => {
                    if (outcome.action === 'TRANSFERRED' && outcome.newHostId) {
                      ns.to(`room:${activeRoomId}`).emit('room:host_changed', {
                        roomId: activeRoomId,
                        newHostId: outcome.newHostId,
                      });
                      const msg = await deps.chatService.createSystemMessage(
                        activeRoomId,
                        'Host disconnected; ownership transferred to Co-Host.',
                      );
                      ns.to(`room:${activeRoomId}`).emit('chat:message', msg);
                      await broadcastRoomUpdated(activeRoomId);
                    } else if (outcome.action === 'CLOSED') {
                      broadcastRoomClosed(activeRoomId, 'host_disconnected_timeout');
                    }
                  });
              }, 3 * 60 * 1000);
              timer.unref();
              hostGraceTimers.set(activeRoomId, timer);
            }
          } else {
            // Brief 15s reconnect grace window so transient network drops recover via sync:request_state cleanly
            const listenerGraceKey = `${activeRoomId}:${userId}`;
            if (!listenerGraceTimers.has(listenerGraceKey)) {
              const lTimer = setTimeout(() => {
                listenerGraceTimers.delete(listenerGraceKey);
                void deps.roomsService.leaveRoom(activeRoomId, userId).then(() => broadcastRoomUpdated(activeRoomId));
              }, 15_000);
              lTimer.unref();
              listenerGraceTimers.set(listenerGraceKey, lTimer);
            }
          }
        } catch {
          // Non-fatal disconnect handler
        }
      })();
    });
  });

  return {
    io,
    pushToUser,
    broadcastRoomClosed,
    broadcastRoomUpdated,
    close: async () => {
      clearInterval(idleInterval);
      for (const timer of hostGraceTimers.values()) {
        clearTimeout(timer);
      }
      hostGraceTimers.clear();
      for (const timer of listenerGraceTimers.values()) {
        clearTimeout(timer);
      }
      listenerGraceTimers.clear();
      await new Promise<void>((resolve) => {
        io.close(() => resolve());
      });
    },
  };
}
