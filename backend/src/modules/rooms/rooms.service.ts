import crypto from 'node:crypto';
import { databaseBoundary } from '../../common/storage/prismaClient';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../common/errors/AppError';
import { hashPassword, verifyPassword } from '../../common/security/password';
import type { IEphemeralStore } from '../../common/storage/ephemeralStore';
import type { SocialService } from '../social/social.service';
import { eventBus } from '../../common/events/eventBus';
import { sanitizeUserText } from '../../integrations/moderation/contentFilter';

export interface AuthoritativePlaybackState {
  roomId: string;
  epoch: number;
  sequenceId: number;
  playbackSessionId: string;
  mediaRef: {
    id: string;
    provider: 'JAMENDO' | 'SPOTIFY' | 'YOUTUBE' | 'VIMEO' | 'SAMPLE_CC';
    externalId: string;
    mediaType: 'TRACK' | 'VIDEO';
    title: string;
    artistName: string;
    durationMs: number;
    artworkUrl: string | null;
    streamUrl: string | null;
    externalUrl: string | null;
    licenseInfo: string | null;
  } | null;
  status: 'PLAYING' | 'PAUSED' | 'ENDED';
  basePositionMs: number;
  serverTimestampMs: number;
  scheduledAtServerMs?: number;
  playbackRate: number;
  lastAction?: 'PLAY' | 'PAUSE' | 'SEEK' | 'LOAD_ITEM' | 'NEXT';
  lastCommandId?: string | null;
  lastUpdatedBy?: string | null;
}

const SYNC_PERMITTED_PROVIDERS = new Set(['SAMPLE_CC', 'JAMENDO', 'YOUTUBE']);
const DEFAULT_SYNC_LEAD_MS = 220;
const MAX_SYNC_LEAD_MS = 1000;

export class RoomsService {
  constructor(
    private readonly ephemeralStore: IEphemeralStore,
    private readonly socialService: SocialService,
  ) {}

  private playbackKey(roomId: string): string {
    return `room:playback:${roomId}`;
  }

  public computeExpectedPositionMs(state: AuthoritativePlaybackState): number {
    if (state.status !== 'PLAYING') {
      return state.basePositionMs;
    }
    const effectiveStartMs = Math.max(state.serverTimestampMs, state.scheduledAtServerMs ?? state.serverTimestampMs);
    const elapsed = Math.max(0, Date.now() - effectiveStartMs);
    const computed = Math.floor(state.basePositionMs + elapsed * state.playbackRate);
    if (state.mediaRef && state.mediaRef.durationMs > 0) {
      return Math.min(computed, state.mediaRef.durationMs);
    }
    return computed;
  }

  public async getPlaybackState(roomId: string): Promise<AuthoritativePlaybackState> {
    const raw = await this.ephemeralStore.get(this.playbackKey(roomId));
    if (raw) {
      const parsed = JSON.parse(raw) as AuthoritativePlaybackState;
      return parsed.playbackSessionId
        ? parsed
        : { ...parsed, playbackSessionId: crypto.randomUUID() };
    }
    const now = Date.now();
    const initial: AuthoritativePlaybackState = {
      roomId,
      epoch: 1,
      sequenceId: 0,
      playbackSessionId: crypto.randomUUID(),
      mediaRef: null,
      status: 'PAUSED',
      basePositionMs: 0,
      serverTimestampMs: now,
      scheduledAtServerMs: now,
      playbackRate: 1.0,
      lastCommandId: null,
      lastUpdatedBy: null,
    };
    await this.ephemeralStore.set(this.playbackKey(roomId), JSON.stringify(initial));
    return initial;
  }

  private async savePlaybackState(state: AuthoritativePlaybackState): Promise<void> {
    await this.ephemeralStore.set(this.playbackKey(state.roomId), JSON.stringify(state));
  }

  public async createRoom(
    hostId: string,
    input: {
      title: string;
      description?: string;
      tags?: string[];
      mode?: 'MUSIC' | 'WATCH_TOGETHER' | 'MIXED';
      visibility?: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
      passcode?: string;
      maxParticipants?: number;
      queuePolicy?: 'HOST_ONLY' | 'COLLABORATIVE';
    },
  ) {
    const prisma = databaseBoundary.getClient();
    const inviteCode = crypto.randomBytes(5).toString('hex').toUpperCase();
    const passcodeHash = input.passcode ? await hashPassword(input.passcode) : null;
    const maxParticipants = Math.min(Math.max(input.maxParticipants ?? 50, 2), 200);

    const room = await prisma.$transaction(async (tx) => {
      const created = await tx.room.create({
        data: {
          hostId,
          title: sanitizeUserText(input.title),
          description: input.description ? sanitizeUserText(input.description) : null,
          tags: input.tags ?? [],
          mode: input.mode ?? 'MUSIC',
          visibility: input.visibility ?? 'PUBLIC',
          inviteCode,
          passcodeHash,
          maxParticipants,
        },
      });

      await tx.roomSettings.create({
        data: {
          roomId: created.id,
          queuePolicy: input.queuePolicy ?? 'HOST_ONLY',
        },
      });

      await tx.roomParticipant.create({
        data: {
          roomId: created.id,
          accountId: hostId,
          roomRole: 'HOST',
          status: 'ACTIVE',
        },
      });

      await tx.activityLog.create({
        data: {
          accountId: hostId,
          activityType: 'CREATED_ROOM',
          summary: `Opened room "${created.title}"`,
          targetId: created.id,
        },
      });

      return created;
    });

    await this.getPlaybackState(room.id);
    return this.getRoomDetails(room.id, hostId);
  }

  public async getRoomByCode(inviteCode: string, viewerId: string) {
    const prisma = databaseBoundary.getClient();
    const room = await prisma.room.findUnique({
      where: { inviteCode: inviteCode.trim().toUpperCase() },
      select: { id: true },
    });
    if (!room) throw new NotFoundError('Room invite code not found');
    return this.getRoomDetails(room.id, viewerId);
  }

  public async getRoomDetails(roomId: string, viewerId: string) {
    const prisma = databaseBoundary.getClient();
    const room = await prisma.room.findUnique({
      where: { id: roomId },
      include: {
        host: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
        settings: true,
        participants: {
          where: { status: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
          include: {
            account: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
          },
          orderBy: { joinedAt: 'asc' },
        },
        queueItems: {
          where: { status: { in: ['QUEUED', 'PLAYING'] } },
          include: {
            mediaRef: true,
            addedBy: { select: { id: true, username: true } },
          },
          orderBy: { position: 'asc' },
        },
        playedHistory: {
          include: { mediaRef: true },
          orderBy: { playedAt: 'desc' },
          take: 15,
        },
      },
    });
    if (!room) throw new NotFoundError('Room not found');
    if (room.status === 'CLOSED') {
      throw new NotFoundError('This room has been closed');
    }

    if (room.hostId !== viewerId && (await this.socialService.isBlocked(viewerId, room.hostId))) {
      throw new ForbiddenError('Room is unavailable');
    }

    const playbackState = await this.getPlaybackState(room.id);
    const { passcodeHash: _secret, ...safeRoom } = room;
    return {
      ...safeRoom,
      hasPasscode: Boolean(_secret),
      playbackState: {
        ...playbackState,
        serverNowMs: Date.now(),
      },
      expectedPositionMs: this.computeExpectedPositionMs(playbackState),
    };
  }

  public async validateAndJoinRoom(
    roomId: string,
    userId: string,
    options?: { inviteCode?: string; passcode?: string },
  ) {
    const prisma = databaseBoundary.getClient();
    const room = await prisma.room.findUnique({
      where: { id: roomId },
      include: {
        settings: true,
        participants: { where: { status: 'ACTIVE' } },
      },
    });
    if (!room || room.status !== 'ACTIVE') {
      throw new NotFoundError('Active room not found');
    }

    const ban = await prisma.roomBan.findUnique({
      where: { roomId_bannedUserId: { roomId, bannedUserId: userId } },
    });
    if (ban) {
      throw new ForbiddenError('You are banned from this room');
    }

    if (room.hostId !== userId && (await this.socialService.isBlocked(userId, room.hostId))) {
      throw new ForbiddenError('Unable to join this room');
    }

    const existing = await prisma.roomParticipant.findUnique({
      where: { roomId_accountId: { roomId, accountId: userId } },
    });

    if (existing?.status !== 'ACTIVE') {
      if (room.settings?.isLocked && room.hostId !== userId) {
        throw new ForbiddenError('Room is currently locked by the host');
      }
      if (room.participants.length >= room.maxParticipants) {
        throw new ConflictError('Room has reached maximum participant capacity');
      }

      if (room.hostId !== userId) {
        if (room.visibility === 'FRIENDS_ONLY') {
          const friends = await this.socialService.areFriends(userId, room.hostId);
          if (!friends) throw new ForbiddenError('This room is restricted to friends of the host');
        }
        if (room.visibility === 'PRIVATE') {
          const invite = await prisma.roomInvite.findFirst({
            where: { roomId, recipientId: userId, status: { in: ['PENDING', 'ACCEPTED'] } },
          });
          const validCode =
            options?.inviteCode && options.inviteCode.trim().toUpperCase() === room.inviteCode;
          if (!invite && !validCode) {
            throw new ForbiddenError('Valid invite link or invitation is required for this private room');
          }
          if (invite && invite.status === 'PENDING') {
            await prisma.roomInvite.update({ where: { id: invite.id }, data: { status: 'ACCEPTED' } });
          }
        }
        if (room.passcodeHash) {
          if (!options?.passcode || !(await verifyPassword(room.passcodeHash, options.passcode))) {
            throw new ForbiddenError('Valid room passcode is required');
          }
        }
      }
    }

    const targetStatus =
      room.hostId !== userId && room.settings?.requireApproval && existing?.status !== 'ACTIVE'
        ? 'PENDING_APPROVAL'
        : 'ACTIVE';

    const participant = await prisma.roomParticipant.upsert({
      where: { roomId_accountId: { roomId, accountId: userId } },
      update: {
        status: targetStatus,
        leftAt: null,
        ...(room.hostId === userId ? { roomRole: 'HOST' } : {}),
      },
      create: {
        roomId,
        accountId: userId,
        roomRole: room.hostId === userId ? 'HOST' : 'LISTENER',
        status: targetStatus,
      },
    });

    await prisma.room.update({ where: { id: roomId }, data: { lastActivityAt: new Date() } });

    return {
      status: participant.status,
      roomRole: participant.roomRole,
      details: await this.getRoomDetails(roomId, userId),
    };
  }

  public async leaveRoom(roomId: string, userId: string) {
    const prisma = databaseBoundary.getClient();
    await prisma.roomParticipant.updateMany({
      where: { roomId, accountId: userId },
      data: { status: 'LEFT', leftAt: new Date() },
    });
    return { left: true };
  }

  public async admitKnock(roomId: string, actorId: string, targetUserId: string, approve: boolean) {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST', 'CO_HOST']);
    const prisma = databaseBoundary.getClient();
    if (approve) {
      await prisma.roomParticipant.updateMany({
        where: { roomId, accountId: targetUserId, status: 'PENDING_APPROVAL' },
        data: { status: 'ACTIVE' },
      });
    } else {
      await prisma.roomParticipant.updateMany({
        where: { roomId, accountId: targetUserId, status: 'PENDING_APPROVAL' },
        data: { status: 'LEFT', leftAt: new Date() },
      });
    }
    return { approved: approve, targetUserId };
  }

  public async updateSettings(
    roomId: string,
    actorId: string,
    input: {
      queuePolicy?: 'HOST_ONLY' | 'COLLABORATIVE';
      perUserQueueLimit?: number;
      requireApproval?: boolean;
      isLocked?: boolean;
      slowModeSeconds?: number;
      passcode?: string | null;
    },
  ) {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST']);
    const prisma = databaseBoundary.getClient();

    if (input.passcode !== undefined) {
      const passcodeHash = input.passcode ? await hashPassword(input.passcode) : null;
      await prisma.room.update({ where: { id: roomId }, data: { passcodeHash } });
    }

    return prisma.roomSettings.update({
      where: { roomId },
      data: {
        ...(input.queuePolicy !== undefined ? { queuePolicy: input.queuePolicy } : {}),
        ...(input.perUserQueueLimit !== undefined ? { perUserQueueLimit: input.perUserQueueLimit } : {}),
        ...(input.requireApproval !== undefined ? { requireApproval: input.requireApproval } : {}),
        ...(input.isLocked !== undefined ? { isLocked: input.isLocked } : {}),
        ...(input.slowModeSeconds !== undefined ? { slowModeSeconds: input.slowModeSeconds } : {}),
      },
    });
  }

  public async rotateInviteCode(roomId: string, actorId: string) {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST']);
    const prisma = databaseBoundary.getClient();
    const inviteCode = crypto.randomBytes(5).toString('hex').toUpperCase();
    return prisma.room.update({
      where: { id: roomId },
      data: { inviteCode },
      select: { id: true, inviteCode: true },
    });
  }

  public async sendInvitation(roomId: string, senderId: string, recipientId: string) {
    const prisma = databaseBoundary.getClient();
    const room = await prisma.room.findUnique({ where: { id: roomId }, include: { host: { select: { username: true } } } });
    if (!room || room.status !== 'ACTIVE') throw new NotFoundError('Active room not found');
    if (await this.socialService.isBlocked(senderId, recipientId)) {
      throw new ForbiddenError('Cannot invite this user');
    }

    const sender = await prisma.account.findUnique({ where: { id: senderId }, select: { username: true } });
    const invite = await prisma.roomInvite.create({
      data: {
        roomId,
        senderId,
        recipientId,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    eventBus.emit('social.notification', {
      recipientId,
      actorId: senderId,
      category: 'ROOM_INVITE',
      title: 'Room Invitation',
      body: `@${sender?.username ?? 'Someone'} invited you to "${room.title}"`,
      actionUrl: `/rooms/join/${room.inviteCode}`,
    });

    return { invite, inviteCode: room.inviteCode, roomTitle: room.title };
  }

  public async addToQueue(roomId: string, userId: string, mediaRefId: string) {
    const prisma = databaseBoundary.getClient();
    const [room, participant, mediaRef] = await Promise.all([
      prisma.room.findUnique({ where: { id: roomId }, include: { settings: true } }),
      prisma.roomParticipant.findUnique({ where: { roomId_accountId: { roomId, accountId: userId } } }),
      prisma.mediaReference.findUnique({ where: { id: mediaRefId } }),
    ]);
    if (!room || room.status !== 'ACTIVE') throw new NotFoundError('Active room not found');
    if (!participant || participant.status !== 'ACTIVE') throw new ForbiddenError('Join the room first');
    if (!mediaRef) throw new NotFoundError('Media reference not found');

    const isPrivileged = participant.roomRole === 'HOST' || participant.roomRole === 'CO_HOST';
    if (!isPrivileged && room.settings?.queuePolicy !== 'COLLABORATIVE') {
      throw new ForbiddenError('Room queue is currently Host-Only');
    }

    const activeQueueCount = await prisma.roomQueueItem.count({
      where: { roomId, status: 'QUEUED' },
    });
    if (activeQueueCount >= 200) {
      throw new ConflictError('Room queue has reached the 200-item limit');
    }

    if (!isPrivileged) {
      const userQueued = await prisma.roomQueueItem.count({
        where: { roomId, addedById: userId, status: 'QUEUED' },
      });
      if (userQueued >= (room.settings?.perUserQueueLimit ?? 5)) {
        throw new ConflictError('You have reached the per-user room queue limit');
      }
    }

    const last = await prisma.roomQueueItem.findFirst({
      where: { roomId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });

    const item = await prisma.roomQueueItem.create({
      data: {
        roomId,
        mediaRefId,
        addedById: userId,
        position: (last?.position ?? -1) + 1,
        status: 'QUEUED',
      },
      include: { mediaRef: true, addedBy: { select: { id: true, username: true } } },
    });

    await prisma.room.update({ where: { id: roomId }, data: { lastActivityAt: new Date() } });
    return item;
  }

  public async queuePlaylist(roomId: string, userId: string, playlistId: string) {
    const prisma = databaseBoundary.getClient();
    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      include: { items: { where: { isUnavailable: false }, include: { mediaRef: true }, orderBy: { position: 'asc' } } },
    });
    if (!playlist) throw new NotFoundError('Playlist not found');
    if (playlist.visibility === 'PRIVATE' && playlist.ownerId !== userId) {
      throw new ForbiddenError('Cannot queue private playlist');
    }

    let addedCount = 0;
    let skippedCount = 0;
    for (const item of playlist.items) {
      try {
        await this.addToQueue(roomId, userId, item.mediaRefId);
        addedCount += 1;
      } catch {
        skippedCount += 1;
      }
    }
    return { addedCount, skippedCount };
  }

  public async removeQueueItem(roomId: string, actorId: string, queueItemId: string) {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST', 'CO_HOST']);
    const prisma = databaseBoundary.getClient();
    await prisma.roomQueueItem.deleteMany({
      where: { id: queueItemId, roomId, status: 'QUEUED' },
    });
    return { removed: true };
  }

  public async getAuthoritativeSyncSnapshot(roomId: string, userId: string) {
    const prisma = databaseBoundary.getClient();
    const [room, participant, playbackState] = await Promise.all([
      prisma.room.findUnique({
        where: { id: roomId },
        select: {
          id: true,
          status: true,
          hostId: true,
          queueItems: {
            where: { status: { in: ['QUEUED', 'PLAYING'] } },
            include: { mediaRef: true, addedBy: { select: { id: true, username: true } } },
            orderBy: { position: 'asc' },
          },
          participants: {
            where: { status: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
            include: {
              account: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
            },
            orderBy: { joinedAt: 'asc' },
          },
        },
      }),
      prisma.roomParticipant.findUnique({
        where: { roomId_accountId: { roomId, accountId: userId } },
        select: { status: true, roomRole: true },
      }),
      this.getPlaybackState(roomId),
    ]);

    if (!room || room.status !== 'ACTIVE') {
      throw new NotFoundError('Active room not found');
    }
    if (!participant || participant.status !== 'ACTIVE') {
      throw new ForbiddenError('Must be an active participant to sync room state');
    }

    const serverNowMs = Date.now();
    return {
      roomRole: participant.roomRole,
      playbackState: {
        ...playbackState,
        expectedPositionMs: this.computeExpectedPositionMs(playbackState),
        serverNowMs,
      },
      queueItems: room.queueItems,
      participants: room.participants,
      hostId: room.hostId,
    };
  }

  public async applyPlaybackCommand(
    roomId: string,
    actorId: string,
    command: {
      action: 'PLAY' | 'PAUSE' | 'SEEK' | 'LOAD_ITEM' | 'NEXT';
      positionMs?: number;
      queueItemId?: string;
      mediaRefId?: string;
      commandId?: string;
      leadMs?: number;
      expectedSequenceId?: number;
    },
  ): Promise<AuthoritativePlaybackState> {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST', 'CO_HOST']);

    if (command.commandId) {
      const dedupKey = `room:cmd:${roomId}:${command.commandId}`;
      const existingRaw = await this.ephemeralStore.get(dedupKey);
      if (existingRaw) {
        return JSON.parse(existingRaw) as AuthoritativePlaybackState;
      }
    }

    const prisma = databaseBoundary.getClient();
    const current = await this.getPlaybackState(roomId);
    if (command.expectedSequenceId !== undefined && command.expectedSequenceId < current.sequenceId) {
      throw new ConflictError('Stale playback command rejected; resyncing room state');
    }

    const now = Date.now();
    const clampedLeadMs =
      command.leadMs !== undefined
        ? Math.min(Math.max(0, Math.floor(command.leadMs)), MAX_SYNC_LEAD_MS)
        : DEFAULT_SYNC_LEAD_MS;

    const persistAndReturn = async (state: AuthoritativePlaybackState): Promise<AuthoritativePlaybackState> => {
      await this.savePlaybackState(state);
      if (command.commandId) {
        await this.ephemeralStore.set(`room:cmd:${roomId}:${command.commandId}`, JSON.stringify(state), 15);
      }
      await prisma.room.update({ where: { id: roomId }, data: { lastActivityAt: new Date() } });
      return state;
    };

    if (command.action === 'LOAD_ITEM' || command.action === 'NEXT') {
      let nextMedia: AuthoritativePlaybackState['mediaRef'] = null;
      if (command.action === 'NEXT') {
        if (current.mediaRef) {
          await prisma.roomPlayedHistory.create({
            data: { roomId, mediaRefId: current.mediaRef.id, playedById: actorId },
          });
        }
        await prisma.roomQueueItem.updateMany({
          where: { roomId, status: 'PLAYING' },
          data: { status: 'PLAYED' },
        });
        const nextQueued = await prisma.roomQueueItem.findFirst({
          where: { roomId, status: 'QUEUED' },
          include: { mediaRef: true },
          orderBy: { position: 'asc' },
        });
        if (!nextQueued) {
          const ended: AuthoritativePlaybackState = {
            ...current,
            epoch: current.epoch + 1,
            sequenceId: current.sequenceId + 1,
            playbackSessionId: crypto.randomUUID(),
            mediaRef: null,
            status: 'ENDED',
            basePositionMs: 0,
            serverTimestampMs: now,
            scheduledAtServerMs: now,
            lastAction: command.action,
            lastCommandId: command.commandId ?? null,
            lastUpdatedBy: actorId,
          };
          return persistAndReturn(ended);
        }
        await prisma.roomQueueItem.update({
          where: { id: nextQueued.id },
          data: { status: 'PLAYING' },
        });
        nextMedia = nextQueued.mediaRef;
      } else if (command.queueItemId || command.mediaRefId) {
        const queuedRow = command.queueItemId
          ? await prisma.roomQueueItem.findFirst({
              where: { id: command.queueItemId, roomId },
              include: { mediaRef: true },
            })
          : await prisma.roomQueueItem.findFirst({
              where: { roomId, mediaRefId: command.mediaRefId, status: 'QUEUED' },
              include: { mediaRef: true },
              orderBy: { position: 'asc' },
            });
        const ref =
          queuedRow?.mediaRef ??
          (command.mediaRefId ? await prisma.mediaReference.findUnique({ where: { id: command.mediaRefId } }) : null);
        if (!ref) throw new NotFoundError('Media reference not found');
        if (!SYNC_PERMITTED_PROVIDERS.has(ref.provider)) {
          throw new ForbiddenError(
            `Synchronized playback is restricted for provider ${ref.provider} without verified commercial/sync licensing (AD-004b)`,
          );
        }
        await prisma.roomQueueItem.updateMany({
          where: { roomId, status: 'PLAYING' },
          data: { status: 'PLAYED' },
        });
        if (queuedRow) {
          await prisma.roomQueueItem.update({
            where: { id: queuedRow.id },
            data: { status: 'PLAYING' },
          });
        }
        nextMedia = ref;
      }

      if (nextMedia && !SYNC_PERMITTED_PROVIDERS.has(nextMedia.provider)) {
        throw new ForbiddenError(
          `Synchronized playback is restricted for provider ${nextMedia.provider} without verified commercial/sync licensing (AD-004b)`,
        );
      }

      const loaded: AuthoritativePlaybackState = {
        roomId,
        epoch: current.epoch + 1,
        sequenceId: current.sequenceId + 1,
        playbackSessionId: crypto.randomUUID(),
        mediaRef: nextMedia,
        status: nextMedia ? 'PLAYING' : 'PAUSED',
        basePositionMs: 0,
        serverTimestampMs: now,
        scheduledAtServerMs: nextMedia ? now + clampedLeadMs : now,
        playbackRate: 1.0,
        lastAction: command.action,
        lastCommandId: command.commandId ?? null,
        lastUpdatedBy: actorId,
      };
      return persistAndReturn(loaded);
    }

    if (current.mediaRef && !SYNC_PERMITTED_PROVIDERS.has(current.mediaRef.provider)) {
      throw new ForbiddenError(
        `Synchronized playback is restricted for provider ${current.mediaRef.provider} (AD-004b)`,
      );
    }

    // Ignore redundant PLAY/PAUSE toggles that do not override position, preventing feedback pulses
    if (
      (command.action === 'PLAY' && current.status === 'PLAYING' && command.positionMs === undefined) ||
      (command.action === 'PAUSE' && current.status === 'PAUSED' && command.positionMs === undefined)
    ) {
      if (command.commandId) {
        await this.ephemeralStore.set(`room:cmd:${roomId}:${command.commandId}`, JSON.stringify(current), 15);
      }
      return current;
    }

    const currentExpected = this.computeExpectedPositionMs(current);
    const targetStatus =
      command.action === 'PLAY'
        ? 'PLAYING'
        : command.action === 'PAUSE'
          ? 'PAUSED'
          : current.status;
    let nextPosMs = command.positionMs !== undefined ? Math.max(0, Math.floor(command.positionMs)) : currentExpected;
    if (current.mediaRef && current.mediaRef.durationMs > 0) {
      nextPosMs = Math.min(nextPosMs, current.mediaRef.durationMs);
    }

    const nextState: AuthoritativePlaybackState = {
      ...current,
      playbackSessionId: current.playbackSessionId || crypto.randomUUID(),
      sequenceId: current.sequenceId + 1,
      serverTimestampMs: now,
      scheduledAtServerMs: targetStatus === 'PLAYING' ? now + clampedLeadMs : now,
      basePositionMs: nextPosMs,
      status: targetStatus,
      lastAction: command.action,
      lastCommandId: command.commandId ?? null,
      lastUpdatedBy: actorId,
    };

    return persistAndReturn(nextState);
  }

  public async kickParticipant(roomId: string, actorId: string, targetUserId: string) {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST', 'CO_HOST']);
    const prisma = databaseBoundary.getClient();
    const room = await prisma.room.findUnique({ where: { id: roomId }, select: { hostId: true } });
    if (room?.hostId === targetUserId) {
      throw new ForbiddenError('Cannot kick the Room Host');
    }
    await prisma.roomParticipant.updateMany({
      where: { roomId, accountId: targetUserId },
      data: { status: 'LEFT', leftAt: new Date() },
    });
    return { kicked: true };
  }

  public async banParticipant(roomId: string, actorId: string, targetUserId: string, reason?: string) {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST', 'CO_HOST']);
    const prisma = databaseBoundary.getClient();
    const room = await prisma.room.findUnique({ where: { id: roomId }, select: { hostId: true } });
    if (room?.hostId === targetUserId) {
      throw new ForbiddenError('Cannot ban the Room Host');
    }
    await prisma.$transaction([
      prisma.roomBan.upsert({
        where: { roomId_bannedUserId: { roomId, bannedUserId: targetUserId } },
        update: { bannedById: actorId, reason: reason ?? null },
        create: { roomId, bannedUserId: targetUserId, bannedById: actorId, reason: reason ?? null },
      }),
      prisma.roomParticipant.updateMany({
        where: { roomId, accountId: targetUserId },
        data: { status: 'LEFT', leftAt: new Date() },
      }),
    ]);
    return { banned: true };
  }

  public async unbanParticipant(roomId: string, actorId: string, targetUserId: string) {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST']);
    const prisma = databaseBoundary.getClient();
    await prisma.roomBan.deleteMany({ where: { roomId, bannedUserId: targetUserId } });
    return { unbanned: true };
  }

  public async setCoHost(roomId: string, actorId: string, targetUserId: string, promote: boolean) {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST']);
    const prisma = databaseBoundary.getClient();
    const participant = await prisma.roomParticipant.findUnique({
      where: { roomId_accountId: { roomId, accountId: targetUserId } },
    });
    if (!participant || participant.status !== 'ACTIVE') {
      throw new ValidationError('Target user must be an active participant in the room');
    }
    if (participant.roomRole === 'HOST') {
      throw new ValidationError('Cannot alter Host role directly; use transfer-host');
    }
    return prisma.roomParticipant.update({
      where: { id: participant.id },
      data: { roomRole: promote ? 'CO_HOST' : 'LISTENER' },
    });
  }

  public async transferHost(roomId: string, currentHostId: string, newHostId: string) {
    await this.assertRoomPrivilege(roomId, currentHostId, ['HOST']);
    if (currentHostId === newHostId) throw new ValidationError('Target is already Host');
    const prisma = databaseBoundary.getClient();
    const target = await prisma.roomParticipant.findUnique({
      where: { roomId_accountId: { roomId, accountId: newHostId } },
    });
    if (!target || target.status !== 'ACTIVE') {
      throw new ValidationError('New Host must be an active room participant');
    }

    await prisma.$transaction([
      prisma.room.update({ where: { id: roomId }, data: { hostId: newHostId } }),
      prisma.roomParticipant.updateMany({
        where: { roomId, accountId: currentHostId },
        data: { roomRole: 'LISTENER' },
      }),
      prisma.roomParticipant.update({
        where: { id: target.id },
        data: { roomRole: 'HOST' },
      }),
    ]);

    return { newHostId };
  }

  public async closeRoom(roomId: string, actorId: string, reason = 'closed_by_host') {
    await this.assertRoomPrivilege(roomId, actorId, ['HOST']);
    return this.forceCloseRoom(roomId, reason);
  }

  public async forceCloseRoom(roomId: string, reason: string) {
    const prisma = databaseBoundary.getClient();
    await prisma.$transaction([
      prisma.room.updateMany({
        where: { id: roomId, status: 'ACTIVE' },
        data: { status: 'CLOSED', closedReason: reason, closedAt: new Date() },
      }),
      prisma.roomParticipant.updateMany({
        where: { roomId, status: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
        data: { status: 'LEFT', leftAt: new Date() },
      }),
    ]);
    await this.ephemeralStore.del(this.playbackKey(roomId));
    return { closed: true, reason };
  }

  public async handleHostDisconnectTimeout(roomId: string, disconnectedHostId: string): Promise<{
    action: 'TRANSFERRED' | 'CLOSED' | 'NOOP';
    newHostId?: string;
  }> {
    const prisma = databaseBoundary.getClient();
    const room = await prisma.room.findUnique({
      where: { id: roomId },
      include: {
        participants: {
          where: { status: 'ACTIVE' },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });
    if (!room || room.status !== 'ACTIVE' || room.hostId !== disconnectedHostId) {
      return { action: 'NOOP' };
    }
    const coHost = room.participants.find((p) => p.roomRole === 'CO_HOST' && p.accountId !== disconnectedHostId);
    if (coHost) {
      await this.transferHost(roomId, disconnectedHostId, coHost.accountId);
      return { action: 'TRANSFERRED', newHostId: coHost.accountId };
    }
    await this.forceCloseRoom(roomId, 'host_disconnected_timeout');
    return { action: 'CLOSED' };
  }

  public async sweepIdleRooms(idleMinutes = 30): Promise<string[]> {
    const prisma = databaseBoundary.getClient();
    const cutoff = new Date(Date.now() - idleMinutes * 60 * 1000);
    const stale = await prisma.room.findMany({
      where: { status: 'ACTIVE', lastActivityAt: { lt: cutoff } },
      select: { id: true },
    });
    for (const r of stale) {
      await this.forceCloseRoom(r.id, 'idle_timeout');
    }
    return stale.map((r) => r.id);
  }

  public async assertRoomPrivilege(
    roomId: string,
    userId: string,
    allowed: Array<'HOST' | 'CO_HOST' | 'LISTENER'>,
  ) {
    const prisma = databaseBoundary.getClient();
    const participant = await prisma.roomParticipant.findUnique({
      where: { roomId_accountId: { roomId, accountId: userId } },
    });
    if (!participant || participant.status !== 'ACTIVE' || !allowed.includes(participant.roomRole)) {
      throw new ForbiddenError('Insufficient room permissions');
    }
    return participant;
  }
}
