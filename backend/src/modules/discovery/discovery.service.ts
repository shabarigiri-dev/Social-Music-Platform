import { databaseBoundary } from '../../common/storage/prismaClient';
import { NotFoundError } from '../../common/errors/AppError';
import { env } from '../../config/env';
import type { IEphemeralStore } from '../../common/storage/ephemeralStore';
import {
  getProviderPolicyStatuses,
  searchJamendoCatalog,
  searchYouTubeCatalog,
  type NormalizedMediaItem,
} from '../../integrations/media/mediaProviderAdapter';

export class DiscoveryService {
  constructor(private readonly ephemeralStore: IEphemeralStore) {}

  public async getTrendingAndFeatured() {
    const cacheKey = 'discover:trending:v1';
    if (env.NODE_ENV !== 'test') {
      const cached = await this.ephemeralStore.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as {
          featuredTracks: Awaited<ReturnType<typeof prisma.mediaReference.findMany>>;
          trendingTracks: Awaited<ReturnType<typeof prisma.mediaReference.findMany>>;
          categories: string[];
          publicPlaylists: unknown[];
          publicRooms: unknown[];
        };
      }
    }

    const prisma = databaseBoundary.getClient();
    const [featuredTracks, trendingTracks, categoriesRows, publicPlaylists, publicRooms] = await Promise.all([
      prisma.mediaReference.findMany({
        where: { isFeatured: true },
        orderBy: { playCount: 'desc' },
        take: 12,
      }),
      prisma.mediaReference.findMany({
        orderBy: [{ playCount: 'desc' }, { createdAt: 'desc' }],
        take: 20,
      }),
      prisma.mediaReference.findMany({
        where: { category: { not: null } },
        select: { category: true },
        distinct: ['category'],
      }),
      prisma.playlist.findMany({
        where: { visibility: 'PUBLIC' },
        include: {
          owner: { select: { username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
          _count: { select: { items: true, likes: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
      prisma.room.findMany({
        where: { status: 'ACTIVE', visibility: 'PUBLIC' },
        include: {
          host: { select: { username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
          _count: { select: { participants: { where: { status: 'ACTIVE' } } } },
        },
        orderBy: { lastActivityAt: 'desc' },
        take: 10,
      }),
    ]);

    const result = {
      featuredTracks,
      trendingTracks,
      categories: categoriesRows.map((c) => c.category).filter((c): c is string => Boolean(c)),
      publicPlaylists,
      publicRooms,
    };

    if (env.NODE_ENV !== 'test') {
      await this.ephemeralStore.set(cacheKey, JSON.stringify(result), 15);
    }

    return result;
  }

  public async getDashboardHome(accountId: string) {
    const [recommendations, trending, publicRooms, friendRooms] = await Promise.all([
      this.getRecommendations(accountId),
      this.getTrendingAndFeatured(),
      this.getRoomDirectory(accountId, 'public'),
      this.getRoomDirectory(accountId, 'friends'),
    ]);

    return {
      homeBundle: true,
      tracks: recommendations.tracks,
      seededFromGenres: recommendations.seededFromGenres,
      trendingTracks: trending.trendingTracks,
      publicRooms,
      friendRooms,
      providers: getProviderPolicyStatuses(),
    };
  }

  public async getRecommendations(accountId: string) {
    const prisma = databaseBoundary.getClient();
    const profile = await prisma.userProfile.findUnique({
      where: { accountId },
      select: { favoriteGenres: true },
    });
    const genres = Array.isArray(profile?.favoriteGenres) ? (profile.favoriteGenres as string[]) : [];

    const matched = genres.length
      ? await prisma.mediaReference.findMany({
          where: { category: { in: genres } },
          orderBy: { playCount: 'desc' },
          take: 12,
        })
      : [];

    if (matched.length >= 4) {
      return { tracks: matched, seededFromGenres: genres };
    }

    const fallback = await prisma.mediaReference.findMany({
      orderBy: [{ isFeatured: 'desc' }, { playCount: 'desc' }],
      take: 12,
    });
    return { tracks: fallback, seededFromGenres: genres };
  }

  private async upsertMediaItems(items: NormalizedMediaItem[]) {
    const prisma = databaseBoundary.getClient();
    const persisted = [];
    for (const item of items) {
      const row = await prisma.mediaReference.upsert({
        where: { provider_externalId: { provider: item.provider, externalId: item.externalId } },
        update: {
          title: item.title,
          artistName: item.artistName,
          durationMs: item.durationMs,
          streamUrl: item.streamUrl,
          artworkUrl: item.artworkUrl,
          externalUrl: item.externalUrl,
          licenseInfo: item.licenseInfo,
          isEmbeddable: item.isEmbeddable,
        },
        create: {
          provider: item.provider,
          externalId: item.externalId,
          mediaType: item.mediaType,
          title: item.title,
          artistName: item.artistName,
          artistExternalId: item.artistExternalId,
          albumTitle: item.albumTitle,
          category: item.category,
          durationMs: item.durationMs,
          artworkUrl: item.artworkUrl,
          streamUrl: item.streamUrl,
          externalUrl: item.externalUrl,
          licenseInfo: item.licenseInfo,
          isEmbeddable: item.isEmbeddable,
        },
      });
      persisted.push(row);
    }
    return persisted;
  }

  public async searchYouTube(query: string, limit = 10) {
    const { items, mode } = await searchYouTubeCatalog(query, this.ephemeralStore, limit);
    const persisted = await this.upsertMediaItems(items);
    return {
      query: query.trim(),
      mode,
      items: persisted,
    };
  }

  public async search(
    accountId: string,
    params: { q: string; type?: 'ALL' | 'TRACK' | 'VIDEO' | 'ARTIST' | 'PLAYLIST'; category?: string; provider?: string },
  ) {
    const prisma = databaseBoundary.getClient();
    const q = params.q.trim();

    if (q.length > 0) {
      await prisma.searchHistoryEntry.create({
        data: {
          accountId,
          query: q.slice(0, 191),
          mediaType: params.type ?? 'ALL',
        },
      });
    }

    // Optionally augment from live Jamendo API if configured
    if (q.length >= 2 && (!params.provider || params.provider === 'JAMENDO')) {
      try {
        const jamendoItems = await searchJamendoCatalog(q, this.ephemeralStore, 8);
        await this.upsertMediaItems(jamendoItems);
      } catch {
        // Graceful degradation if external provider is unavailable (NFR-AVAIL-002)
      }
    }

    // Augment YouTube Music catalog when explicitly filtering YOUTUBE or performing video/all search
    if (q.length >= 2 && (params.provider === 'YOUTUBE' || (!params.provider && (params.type === 'ALL' || params.type === 'VIDEO')))) {
      try {
        const ytResult = await searchYouTubeCatalog(q, this.ephemeralStore, 8);
        await this.upsertMediaItems(ytResult.items);
      } catch {
        // Graceful degradation if YouTube API quota/network is unavailable
      }
    }

    const mediaWhere = {
      ...(q
        ? {
            OR: [
              { title: { contains: q } },
              { artistName: { contains: q } },
              { albumTitle: { contains: q } },
              { category: { contains: q } },
            ],
          }
        : {}),
      ...(params.type === 'TRACK' || params.type === 'VIDEO' ? { mediaType: params.type } : {}),
      ...(params.category ? { category: params.category } : {}),
      ...(params.provider
        ? { provider: params.provider as 'JAMENDO' | 'SPOTIFY' | 'YOUTUBE' | 'VIMEO' | 'SAMPLE_CC' }
        : {}),
    };

    const [media, playlists] = await Promise.all([
      prisma.mediaReference.findMany({
        where: mediaWhere,
        orderBy: [{ isFeatured: 'desc' }, { playCount: 'desc' }],
        take: 40,
      }),
      params.type === 'PLAYLIST' || !params.type || params.type === 'ALL'
        ? prisma.playlist.findMany({
            where: {
              visibility: 'PUBLIC',
              ...(q ? { title: { contains: q } } : {}),
            },
            include: {
              owner: { select: { username: true, profile: { select: { displayName: true } } } },
              _count: { select: { items: true, likes: true } },
            },
            take: 20,
          })
        : Promise.resolve([]),
    ]);

    const artistMap = new Map<string, { artistExternalId: string; artistName: string; trackCount: number; artworkUrl: string | null }>();
    for (const item of media) {
      const key = item.artistExternalId || item.artistName;
      const existing = artistMap.get(key);
      if (existing) {
        existing.trackCount += 1;
      } else {
        artistMap.set(key, {
          artistExternalId: item.artistExternalId || encodeURIComponent(item.artistName),
          artistName: item.artistName,
          trackCount: 1,
          artworkUrl: item.artworkUrl,
        });
      }
    }

    return {
      query: q,
      tracks: media.filter((m) => m.mediaType === 'TRACK'),
      videos: media.filter((m) => m.mediaType === 'VIDEO'),
      artists: Array.from(artistMap.values()),
      playlists,
    };
  }

  public async getTrackById(trackId: string) {
    const prisma = databaseBoundary.getClient();
    const track = await prisma.mediaReference.findUnique({ where: { id: trackId } });
    if (!track) throw new NotFoundError('Media item not found');
    return track;
  }

  public async getArtistDetails(artistKey: string) {
    const prisma = databaseBoundary.getClient();
    const decoded = decodeURIComponent(artistKey);
    const tracks = await prisma.mediaReference.findMany({
      where: {
        OR: [{ artistExternalId: decoded }, { artistName: decoded }],
      },
      orderBy: { playCount: 'desc' },
    });
    if (tracks.length === 0) {
      throw new NotFoundError('Artist not found');
    }
    return {
      artistExternalId: tracks[0]!.artistExternalId ?? decoded,
      artistName: tracks[0]!.artistName,
      artworkUrl: tracks[0]!.artworkUrl,
      tracks,
    };
  }

  public async getRoomDirectory(viewerId: string, scope: 'public' | 'friends') {
    const prisma = databaseBoundary.getClient();
    const blocks = await prisma.userBlock.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = blocks.map((b) => (b.blockerId === viewerId ? b.blockedId : b.blockerId));

    if (scope === 'friends') {
      const friendships = await prisma.friendship.findMany({
        where: { OR: [{ userOneId: viewerId }, { userTwoId: viewerId }] },
      });
      const friendIds = friendships
        .map((f) => (f.userOneId === viewerId ? f.userTwoId : f.userOneId))
        .filter((id) => !blockedIds.includes(id));

      return prisma.room.findMany({
        where: {
          status: 'ACTIVE',
          visibility: 'FRIENDS_ONLY',
          hostId: { in: friendIds },
        },
        include: {
          host: { select: { username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
          _count: { select: { participants: { where: { status: 'ACTIVE' } } } },
        },
        orderBy: { lastActivityAt: 'desc' },
      });
    }

    return prisma.room.findMany({
      where: {
        status: 'ACTIVE',
        visibility: 'PUBLIC',
        ...(blockedIds.length > 0 ? { hostId: { notIn: blockedIds } } : {}),
      },
      include: {
        host: { select: { username: true, profile: { select: { displayName: true, avatarUrl: true } } } },
        _count: { select: { participants: { where: { status: 'ACTIVE' } } } },
      },
      orderBy: { lastActivityAt: 'desc' },
      take: 50,
    });
  }

  public async getSearchHistory(accountId: string) {
    const prisma = databaseBoundary.getClient();
    return prisma.searchHistoryEntry.findMany({
      where: { accountId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  }

  public async clearSearchHistory(accountId: string) {
    const prisma = databaseBoundary.getClient();
    await prisma.searchHistoryEntry.deleteMany({ where: { accountId } });
    return { cleared: true };
  }
}
