import { databaseBoundary } from '../../common/storage/prismaClient';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../common/errors/AppError';
import type { IStorageAdapter } from '../../integrations/mediaStorage/storageAdapter';
import { sanitizeUserText } from '../../integrations/moderation/contentFilter';

export class ProfilesService {
  constructor(private readonly storageAdapter: IStorageAdapter) {}

  public async getMyProfile(accountId: string) {
    const prisma = databaseBoundary.getClient();
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        username: true,
        email: true,
        emailVerified: true,
        globalRole: true,
        createdAt: true,
        profile: true,
      },
    });
    if (!account || !account.profile) {
      throw new NotFoundError('Profile not found');
    }
    return account;
  }

  public async updateProfile(
    accountId: string,
    input: {
      displayName?: string;
      username?: string;
      bio?: string | null;
      favoriteGenres?: string[];
    },
  ) {
    const prisma = databaseBoundary.getClient();

    if (input.username) {
      const existing = await prisma.account.findFirst({
        where: { username: input.username, id: { not: accountId } },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictError('Username is already taken', {
          username: ['Username is already taken'],
        });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (input.username) {
        await tx.account.update({
          where: { id: accountId },
          data: { username: input.username },
        });
      }
      return tx.userProfile.update({
        where: { accountId },
        data: {
          ...(input.displayName !== undefined ? { displayName: sanitizeUserText(input.displayName) } : {}),
          ...(input.bio !== undefined ? { bio: input.bio ? sanitizeUserText(input.bio) : null } : {}),
          ...(input.favoriteGenres !== undefined ? { favoriteGenres: input.favoriteGenres } : {}),
        },
      });
    });

    return updated;
  }

  public async updateAvatar(accountId: string, buffer: Buffer) {
    const prisma = databaseBoundary.getClient();
    const existing = await prisma.userProfile.findUnique({
      where: { accountId },
      select: { avatarUrl: true },
    });
    if (!existing) throw new NotFoundError('Profile not found');

    const saved = await this.storageAdapter.saveValidatedImage(buffer, 'avatars');
    const updated = await prisma.userProfile.update({
      where: { accountId },
      data: { avatarUrl: saved.publicUrl },
    });
    if (existing.avatarUrl) {
      await this.storageAdapter.deleteImageByUrl(existing.avatarUrl);
    }
    return updated;
  }

  public async updatePins(
    accountId: string,
    input: { pinnedPlaylistId?: string | null; pinnedTrackId?: string | null },
  ) {
    const prisma = databaseBoundary.getClient();
    if (input.pinnedPlaylistId) {
      const playlist = await prisma.playlist.findUnique({
        where: { id: input.pinnedPlaylistId },
        select: { ownerId: true, visibility: true },
      });
      if (!playlist || (playlist.ownerId !== accountId && playlist.visibility === 'PRIVATE')) {
        throw new ValidationError('Cannot pin private or missing playlist');
      }
    }
    if (input.pinnedTrackId) {
      const track = await prisma.mediaReference.findUnique({
        where: { id: input.pinnedTrackId },
        select: { id: true },
      });
      if (!track) throw new ValidationError('Pinned track not found');
    }
    return prisma.userProfile.update({
      where: { accountId },
      data: {
        ...(input.pinnedPlaylistId !== undefined ? { pinnedPlaylistId: input.pinnedPlaylistId } : {}),
        ...(input.pinnedTrackId !== undefined ? { pinnedTrackId: input.pinnedTrackId } : {}),
      },
    });
  }

  public async updatePrivacy(
    accountId: string,
    input: {
      profileVisibility?: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
      activityVisibility?: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
      dmPolicy?: 'FRIENDS_ONLY' | 'NOBODY';
    },
  ) {
    const prisma = databaseBoundary.getClient();
    return prisma.userProfile.update({
      where: { accountId },
      data: input,
    });
  }

  public async updatePreferences(
    accountId: string,
    input: {
      theme?: 'DARK' | 'LIGHT';
      defaultVolume?: number;
      reducedMotion?: boolean;
      captionsEnabled?: boolean;
      hideFloatingReactions?: boolean;
    },
  ) {
    const prisma = databaseBoundary.getClient();
    return prisma.userProfile.update({
      where: { accountId },
      data: input,
    });
  }

  public async getHistory(accountId: string) {
    const prisma = databaseBoundary.getClient();
    return prisma.listeningHistoryEntry.findMany({
      where: { accountId },
      include: { mediaRef: true, room: { select: { id: true, title: true } } },
      orderBy: { playedAt: 'desc' },
      take: 50,
    });
  }

  public async clearHistory(accountId: string) {
    const prisma = databaseBoundary.getClient();
    await prisma.listeningHistoryEntry.deleteMany({ where: { accountId } });
    return { cleared: true };
  }

  public async getPublicProfile(viewerId: string, handle: string) {
    const prisma = databaseBoundary.getClient();
    const target = await prisma.account.findUnique({
      where: { username: handle },
      include: {
        profile: true,
        ownedPlaylists: {
          where: { visibility: { in: ['PUBLIC', 'FRIENDS_ONLY'] } },
          include: { _count: { select: { items: true, likes: true } } },
          take: 12,
        },
        roomMemberships: {
          where: { status: 'ACTIVE', room: { status: 'ACTIVE' } },
          include: { room: { select: { id: true, title: true, visibility: true, inviteCode: true } } },
          take: 1,
        },
      },
    });

    if (!target || target.accountStatus !== 'ACTIVE' || !target.profile) {
      throw new NotFoundError('User profile not found');
    }

    if (viewerId !== target.id) {
      const blocked = await prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: target.id },
            { blockerId: target.id, blockedId: viewerId },
          ],
        },
      });
      if (blocked) {
        throw new ForbiddenError('Profile is unavailable');
      }
    }

    const [u1, u2] = viewerId < target.id ? [viewerId, target.id] : [target.id, viewerId];
    const isFriend =
      viewerId === target.id ||
      Boolean(
        await prisma.friendship.findUnique({
          where: { userOneId_userTwoId: { userOneId: u1, userTwoId: u2 } },
        }),
      );

    if (
      viewerId !== target.id &&
      (target.profile.profileVisibility === 'PRIVATE' ||
        (target.profile.profileVisibility === 'FRIENDS_ONLY' && !isFriend))
    ) {
      return {
        id: target.id,
        username: target.username,
        displayName: target.profile.displayName,
        avatarUrl: target.profile.avatarUrl,
        isPrivate: true,
        isFriend,
      };
    }

    const canSeeActivity =
      viewerId === target.id ||
      target.profile.activityVisibility === 'PUBLIC' ||
      (target.profile.activityVisibility === 'FRIENDS_ONLY' && isFriend);

    const activeMembership = target.roomMemberships[0];
    let currentActivity: { roomTitle?: string; inviteCode?: string; status: string } | null = null;
    if (canSeeActivity && activeMembership) {
      if (activeMembership.room.visibility === 'PRIVATE') {
        currentActivity = { status: 'In a Private Room' };
      } else if (activeMembership.room.visibility === 'FRIENDS_ONLY' && !isFriend) {
        currentActivity = { status: 'In a Friends-Only Room' };
      } else {
        currentActivity = {
          status: 'Listening Live',
          roomTitle: activeMembership.room.title,
          inviteCode: activeMembership.room.inviteCode,
        };
      }
    }

    const visiblePlaylists = target.ownedPlaylists.filter(
      (p) => p.visibility === 'PUBLIC' || (p.visibility === 'FRIENDS_ONLY' && isFriend),
    );

    return {
      id: target.id,
      username: target.username,
      displayName: target.profile.displayName,
      bio: target.profile.bio,
      avatarUrl: target.profile.avatarUrl,
      favoriteGenres: target.profile.favoriteGenres ?? [],
      pinnedPlaylistId: target.profile.pinnedPlaylistId,
      pinnedTrackId: target.profile.pinnedTrackId,
      isPrivate: false,
      isFriend,
      currentActivity,
      playlists: visiblePlaylists,
      createdAt: target.createdAt,
    };
  }
}
