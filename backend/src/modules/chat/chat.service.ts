import { databaseBoundary } from '../../common/storage/prismaClient';
import { ForbiddenError, NotFoundError, RateLimitError, ValidationError } from '../../common/errors/AppError';
import type { IEphemeralStore } from '../../common/storage/ephemeralStore';
import type { SocialService } from '../social/social.service';
import type { RoomsService } from '../rooms/rooms.service';
import { screenChatMessage } from '../../integrations/moderation/contentFilter';

export class ChatService {
  constructor(
    private readonly ephemeralStore: IEphemeralStore,
    private readonly socialService: SocialService,
    private readonly roomsService: RoomsService,
  ) {}

  public async getRecentChatWindow(roomId: string, viewerId: string) {
    const prisma = databaseBoundary.getClient();
    const blockedIds = await this.socialService.getBlockedPartnerIds(viewerId);
    const messages = await prisma.chatMessage.findMany({
      where: {
        roomId,
        deletedAt: null,
        ...(blockedIds.length > 0 ? { OR: [{ senderId: null }, { senderId: { notIn: blockedIds } }] } : {}),
      },
      include: {
        sender: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
        reactions: true,
        replyTo: { select: { id: true, content: true, deletedAt: true, sender: { select: { username: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return messages.reverse();
  }

  public async sendMessage(
    roomId: string,
    senderId: string,
    input: { content: string; replyToId?: string },
  ) {
    const prisma = databaseBoundary.getClient();
    const [room, participant, mute] = await Promise.all([
      prisma.room.findUnique({ where: { id: roomId }, include: { settings: true } }),
      prisma.roomParticipant.findUnique({ where: { roomId_accountId: { roomId, accountId: senderId } } }),
      prisma.roomChatMute.findUnique({ where: { roomId_mutedUserId: { roomId, mutedUserId: senderId } } }),
    ]);

    if (!room || room.status !== 'ACTIVE') throw new NotFoundError('Active room not found');
    if (!participant || participant.status !== 'ACTIVE') throw new ForbiddenError('Join the room to chat');

    if (mute) {
      if (!mute.expiresAt || mute.expiresAt > new Date()) {
        throw new ForbiddenError('You are muted in this room chat');
      }
      await prisma.roomChatMute.delete({ where: { id: mute.id } });
    }

    // Slow-mode & burst rate limit
    const slowSec = room.settings?.slowModeSeconds ?? 0;
    if (slowSec > 0 && participant.roomRole === 'LISTENER') {
      const slowKey = `chat:slow:${roomId}:${senderId}`;
      if (await this.ephemeralStore.get(slowKey)) {
        throw new RateLimitError(`Slow mode active: wait ${slowSec}s between messages`);
      }
      await this.ephemeralStore.set(slowKey, '1', slowSec);
    }

    const burstKey = `chat:burst:${senderId}`;
    const currentBurst = Number((await this.ephemeralStore.get(burstKey)) ?? '0');
    if (currentBurst >= 5) {
      throw new RateLimitError('Chat burst limit exceeded; please slow down');
    }
    await this.ephemeralStore.set(burstKey, String(currentBurst + 1), 5);

    const screened = screenChatMessage(input.content);
    if (screened.sanitized.length === 0 || screened.sanitized.length > 500) {
      throw new ValidationError('Chat message must be 1 to 500 characters');
    }
    if (!screened.allowed) {
      throw new ValidationError(screened.reason ?? 'Message blocked by content filter');
    }

    const msg = await prisma.chatMessage.create({
      data: {
        roomId,
        senderId,
        messageType: 'TEXT',
        content: screened.sanitized,
        replyToId: input.replyToId ?? null,
      },
      include: {
        sender: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
        reactions: true,
        replyTo: { select: { id: true, content: true, deletedAt: true, sender: { select: { username: true } } } },
      },
    });

    await prisma.room.update({ where: { id: roomId }, data: { lastActivityAt: new Date() } });
    return msg;
  }

  public async createSystemMessage(roomId: string, content: string) {
    const prisma = databaseBoundary.getClient();
    return prisma.chatMessage.create({
      data: {
        roomId,
        senderId: null,
        messageType: 'SYSTEM',
        content,
      },
      include: {
        sender: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
        reactions: true,
      },
    });
  }

  public async deleteMessage(roomId: string, actorId: string, messageId: string) {
    const prisma = databaseBoundary.getClient();
    const msg = await prisma.chatMessage.findUnique({ where: { id: messageId } });
    if (!msg || msg.roomId !== roomId) throw new NotFoundError('Message not found');

    if (msg.senderId !== actorId) {
      await this.roomsService.assertRoomPrivilege(roomId, actorId, ['HOST', 'CO_HOST']);
    }

    await prisma.chatMessage.update({
      where: { id: messageId },
      data: { deletedAt: new Date(), deletedById: actorId },
    });
    return { messageId, deleted: true };
  }

  public async setMute(roomId: string, actorId: string, targetUserId: string, mute: boolean, durationMinutes = 15) {
    await this.roomsService.assertRoomPrivilege(roomId, actorId, ['HOST', 'CO_HOST']);
    const prisma = databaseBoundary.getClient();
    const room = await prisma.room.findUnique({ where: { id: roomId }, select: { hostId: true } });
    if (room?.hostId === targetUserId) {
      throw new ForbiddenError('Cannot mute the Room Host');
    }

    if (mute) {
      const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);
      await prisma.roomChatMute.upsert({
        where: { roomId_mutedUserId: { roomId, mutedUserId: targetUserId } },
        update: { mutedById: actorId, expiresAt },
        create: { roomId, mutedUserId: targetUserId, mutedById: actorId, expiresAt },
      });
    } else {
      await prisma.roomChatMute.deleteMany({
        where: { roomId, mutedUserId: targetUserId },
      });
    }
    return { targetUserId, muted: mute };
  }
}
