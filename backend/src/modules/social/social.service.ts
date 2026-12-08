import { databaseBoundary } from '../../common/storage/prismaClient';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../common/errors/AppError';
import { eventBus } from '../../common/events/eventBus';

export class SocialService {
  public async isBlocked(userA: string, userB: string): Promise<boolean> {
    if (userA === userB) return false;
    const prisma = databaseBoundary.getClient();
    const block = await prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { id: true },
    });
    return Boolean(block);
  }

  public async getBlockedPartnerIds(userId: string): Promise<string[]> {
    const prisma = databaseBoundary.getClient();
    const rows = await prisma.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
  }

  public async areFriends(userA: string, userB: string): Promise<boolean> {
    if (userA === userB) return true;
    const [u1, u2] = userA < userB ? [userA, userB] : [userB, userA];
    const prisma = databaseBoundary.getClient();
    const row = await prisma.friendship.findUnique({
      where: { userOneId_userTwoId: { userOneId: u1, userTwoId: u2 } },
      select: { id: true },
    });
    return Boolean(row);
  }

  public async getFriendIds(userId: string): Promise<string[]> {
    const prisma = databaseBoundary.getClient();
    const rows = await prisma.friendship.findMany({
      where: { OR: [{ userOneId: userId }, { userTwoId: userId }] },
    });
    return rows.map((r) => (r.userOneId === userId ? r.userTwoId : r.userOneId));
  }

  public async searchUsers(viewerId: string, q: string) {
    const prisma = databaseBoundary.getClient();
    const blockedIds = await this.getBlockedPartnerIds(viewerId);
    const term = q.trim();
    const users = await prisma.account.findMany({
      where: {
        accountStatus: 'ACTIVE',
        id: { notIn: [viewerId, ...blockedIds] },
        ...(term
          ? {
              OR: [
                { username: { contains: term } },
                { profile: { is: { displayName: { contains: term } } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        username: true,
        profile: { select: { displayName: true, avatarUrl: true, bio: true, favoriteGenres: true } },
      },
      take: 30,
    });
    return users;
  }

  public async getConnections(userId: string) {
    const prisma = databaseBoundary.getClient();
    const [friendships, incoming, outgoing] = await Promise.all([
      prisma.friendship.findMany({
        where: { OR: [{ userOneId: userId }, { userTwoId: userId }] },
        include: {
          userOne: {
            select: {
              id: true,
              username: true,
              profile: { select: { displayName: true, avatarUrl: true, activityVisibility: true } },
              roomMemberships: {
                where: { status: 'ACTIVE', room: { status: 'ACTIVE' } },
                include: { room: { select: { id: true, title: true, visibility: true, inviteCode: true } } },
                take: 1,
              },
            },
          },
          userTwo: {
            select: {
              id: true,
              username: true,
              profile: { select: { displayName: true, avatarUrl: true, activityVisibility: true } },
              roomMemberships: {
                where: { status: 'ACTIVE', room: { status: 'ACTIVE' } },
                include: { room: { select: { id: true, title: true, visibility: true, inviteCode: true } } },
                take: 1,
              },
            },
          },
        },
      }),
      prisma.friendRequest.findMany({
        where: { recipientId: userId, status: 'PENDING' },
        include: {
          sender: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.friendRequest.findMany({
        where: { senderId: userId, status: 'PENDING' },
        include: {
          recipient: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const friends = friendships.map((f) => {
      const peer = f.userOneId === userId ? f.userTwo : f.userOne;
      const roomMember = peer.roomMemberships[0];
      const canShowPresence = peer.profile?.activityVisibility !== 'PRIVATE';
      let liveRoom: { title: string; inviteCode?: string; status: string } | null = null;
      if (canShowPresence && roomMember) {
        liveRoom =
          roomMember.room.visibility === 'PRIVATE'
            ? { title: 'Private Room', status: 'In a Private Room' }
            : { title: roomMember.room.title, inviteCode: roomMember.room.inviteCode, status: 'Listening Live' };
      }
      return {
        id: peer.id,
        username: peer.username,
        displayName: peer.profile?.displayName ?? peer.username,
        avatarUrl: peer.profile?.avatarUrl ?? null,
        liveRoom,
        since: f.createdAt,
      };
    });

    return { friends, incomingRequests: incoming, outgoingRequests: outgoing };
  }

  public async sendFriendRequest(senderId: string, recipientId: string) {
    if (senderId === recipientId) {
      throw new ValidationError('Cannot send a friend request to yourself');
    }
    if (await this.isBlocked(senderId, recipientId)) {
      throw new ForbiddenError('Cannot send friend request to this user');
    }
    if (await this.areFriends(senderId, recipientId)) {
      throw new ConflictError('You are already friends with this user');
    }

    const prisma = databaseBoundary.getClient();
    const recipient = await prisma.account.findUnique({
      where: { id: recipientId },
      select: { id: true, accountStatus: true, username: true },
    });
    if (!recipient || recipient.accountStatus !== 'ACTIVE') {
      throw new NotFoundError('Target user not found');
    }

    // Check if reverse pending request exists -> auto-accept
    const reverse = await prisma.friendRequest.findUnique({
      where: { senderId_recipientId: { senderId: recipientId, recipientId: senderId } },
    });
    if (reverse && reverse.status === 'PENDING') {
      return this.acceptFriendRequest(senderId, reverse.id);
    }

    const req = await prisma.friendRequest.upsert({
      where: { senderId_recipientId: { senderId, recipientId } },
      update: { status: 'PENDING' },
      create: { senderId, recipientId, status: 'PENDING' },
      include: { sender: { select: { username: true } } },
    });

    eventBus.emit('social.notification', {
      recipientId,
      actorId: senderId,
      category: 'FRIEND_REQUEST',
      title: 'New Friend Request',
      body: `@${req.sender.username} sent you a friend request`,
      actionUrl: '/friends',
    });

    return req;
  }

  public async acceptFriendRequest(actorId: string, requestId: string) {
    const prisma = databaseBoundary.getClient();
    const req = await prisma.friendRequest.findUnique({
      where: { id: requestId },
      include: { recipient: { select: { username: true } } },
    });
    if (!req || req.recipientId !== actorId || req.status !== 'PENDING') {
      throw new NotFoundError('Pending friend request not found');
    }

    const [u1, u2] = req.senderId < req.recipientId ? [req.senderId, req.recipientId] : [req.recipientId, req.senderId];
    await prisma.$transaction([
      prisma.friendRequest.update({ where: { id: req.id }, data: { status: 'ACCEPTED' } }),
      prisma.friendship.upsert({
        where: { userOneId_userTwoId: { userOneId: u1, userTwoId: u2 } },
        update: {},
        create: { userOneId: u1, userTwoId: u2 },
      }),
      prisma.activityLog.create({
        data: {
          accountId: actorId,
          activityType: 'BECAME_FRIENDS',
          summary: `Connected with a new friend`,
          targetId: req.senderId,
        },
      }),
    ]);

    eventBus.emit('social.notification', {
      recipientId: req.senderId,
      actorId,
      category: 'FRIEND_ACCEPTED',
      title: 'Friend Request Accepted',
      body: `@${req.recipient.username} accepted your friend request`,
      actionUrl: `/profile/${req.recipient.username}`,
    });

    return { accepted: true };
  }

  public async rejectFriendRequest(actorId: string, requestId: string) {
    const prisma = databaseBoundary.getClient();
    const req = await prisma.friendRequest.findUnique({ where: { id: requestId } });
    if (!req || req.recipientId !== actorId || req.status !== 'PENDING') {
      throw new NotFoundError('Pending friend request not found');
    }
    await prisma.friendRequest.update({ where: { id: req.id }, data: { status: 'REJECTED' } });
    return { rejected: true };
  }

  public async cancelFriendRequest(actorId: string, requestId: string) {
    const prisma = databaseBoundary.getClient();
    const req = await prisma.friendRequest.findUnique({ where: { id: requestId } });
    if (!req || req.senderId !== actorId || req.status !== 'PENDING') {
      throw new NotFoundError('Pending outgoing request not found');
    }
    await prisma.friendRequest.update({ where: { id: req.id }, data: { status: 'CANCELLED' } });
    return { cancelled: true };
  }

  public async removeFriend(actorId: string, targetUserId: string) {
    const [u1, u2] = actorId < targetUserId ? [actorId, targetUserId] : [targetUserId, actorId];
    const prisma = databaseBoundary.getClient();
    await prisma.friendship.deleteMany({ where: { userOneId: u1, userTwoId: u2 } });
    return { removed: true };
  }

  public async likePlaylist(accountId: string, playlistId: string) {
    const prisma = databaseBoundary.getClient();
    const playlist = await prisma.playlist.findUnique({ where: { id: playlistId }, select: { id: true, title: true, visibility: true, ownerId: true } });
    if (!playlist) throw new NotFoundError('Playlist not found');
    if (playlist.visibility === 'PRIVATE' && playlist.ownerId !== accountId) {
      throw new ForbiddenError('Cannot like private playlist');
    }
    await prisma.playlistLike.upsert({
      where: { playlistId_accountId: { playlistId, accountId } },
      update: {},
      create: { playlistId, accountId },
    });
    return { liked: true };
  }

  public async unlikePlaylist(accountId: string, playlistId: string) {
    const prisma = databaseBoundary.getClient();
    await prisma.playlistLike.deleteMany({ where: { playlistId, accountId } });
    return { liked: false };
  }

  public async blockUser(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) throw new ValidationError('Cannot block yourself');
    const prisma = databaseBoundary.getClient();
    const [u1, u2] = blockerId < blockedId ? [blockerId, blockedId] : [blockedId, blockerId];

    await prisma.$transaction([
      prisma.userBlock.upsert({
        where: { blockerId_blockedId: { blockerId, blockedId } },
        update: {},
        create: { blockerId, blockedId },
      }),
      prisma.friendship.deleteMany({ where: { userOneId: u1, userTwoId: u2 } }),
      prisma.friendRequest.deleteMany({
        where: {
          OR: [
            { senderId: blockerId, recipientId: blockedId },
            { senderId: blockedId, recipientId: blockerId },
          ],
        },
      }),
      prisma.roomInvite.deleteMany({
        where: {
          OR: [
            { senderId: blockerId, recipientId: blockedId },
            { senderId: blockedId, recipientId: blockerId },
          ],
        },
      }),
    ]);

    eventBus.emit('social.user_blocked', { blockerId, blockedId });
    return { blocked: true };
  }

  public async unblockUser(blockerId: string, blockedId: string) {
    const prisma = databaseBoundary.getClient();
    await prisma.userBlock.deleteMany({ where: { blockerId, blockedId } });
    return { unblocked: true };
  }

  public async listBlockedUsers(blockerId: string) {
    const prisma = databaseBoundary.getClient();
    return prisma.userBlock.findMany({
      where: { blockerId },
      include: {
        blocked: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  public async getActivityFeed(viewerId: string) {
    const friendIds = await this.getFriendIds(viewerId);
    const prisma = databaseBoundary.getClient();
    return prisma.activityLog.findMany({
      where: {
        accountId: { in: [viewerId, ...friendIds] },
        account: { profile: { is: { activityVisibility: { not: 'PRIVATE' } } } },
      },
      include: {
        account: { select: { id: true, username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }
}
