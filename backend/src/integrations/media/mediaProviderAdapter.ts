import { env } from '../../config/env';
import { ExternalProviderError, ValidationError } from '../../common/errors/AppError';
import type { IEphemeralStore } from '../../common/storage/ephemeralStore';

export interface NormalizedMediaItem {
  provider: 'JAMENDO' | 'SPOTIFY' | 'YOUTUBE' | 'VIMEO' | 'SAMPLE_CC';
  externalId: string;
  mediaType: 'TRACK' | 'VIDEO';
  title: string;
  artistName: string;
  artistExternalId: string | null;
  albumTitle: string | null;
  category: string | null;
  durationMs: number;
  artworkUrl: string | null;
  streamUrl: string | null;
  externalUrl: string | null;
  licenseInfo: string;
  isEmbeddable: boolean;
}

export interface ProviderPolicyStatus {
  provider: 'JAMENDO' | 'SPOTIFY' | 'YOUTUBE' | 'VIMEO' | 'SAMPLE_CC';
  configured: boolean;
  playbackMode: 'DIRECT_CC_STREAM' | 'EMBED_API' | 'POLICY_GATED_OAUTH';
  requiresUserPremium: boolean;
  syncPermitted: boolean;
  notice: string;
}

export function getProviderPolicyStatuses(): ProviderPolicyStatus[] {
  return [
    {
      provider: 'SAMPLE_CC',
      configured: true,
      playbackMode: 'DIRECT_CC_STREAM',
      requiresUserPremium: false,
      syncPermitted: true,
      notice: 'Built-in Creative Commons / Public Domain catalog for development & synchronized demo playback.',
    },
    {
      provider: 'JAMENDO',
      configured: Boolean(env.JAMENDO_CLIENT_ID),
      playbackMode: 'DIRECT_CC_STREAM',
      requiresUserPremium: false,
      syncPermitted: true,
      notice: env.JAMENDO_CLIENT_ID
        ? 'Jamendo API configured; streams subject to per-track Creative Commons license.'
        : 'Set JAMENDO_CLIENT_ID in backend/.env to enable live Jamendo API catalog search.',
    },
    {
      provider: 'YOUTUBE',
      configured: true,
      playbackMode: 'EMBED_API',
      requiresUserPremium: false,
      syncPermitted: false,
      notice:
        'YouTube IFrame Player API URL validation enabled. Usage remains strictly subject to YouTube Terms of Service; commercial/unrestricted sync is not assumed (AD-004b).',
    },
    {
      provider: 'VIMEO',
      configured: true,
      playbackMode: 'EMBED_API',
      requiresUserPremium: false,
      syncPermitted: false,
      notice:
        'Vimeo Player SDK embed validation enabled, subject to creator embed permissions and Vimeo developer policy.',
    },
    {
      provider: 'SPOTIFY',
      configured: Boolean(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET),
      playbackMode: 'POLICY_GATED_OAUTH',
      requiresUserPremium: true,
      syncPermitted: false,
      notice:
        'Spotify Web Playback SDK requires user Premium entitlement and developer policy approval; synchronized playback permissions are not assumed (AD-004b).',
    },
  ];
}

export function validateWatchTogetherMediaUrl(rawUrl: string): NormalizedMediaItem {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ValidationError('Invalid media URL format');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ValidationError('Only HTTP/HTTPS media URLs are supported');
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // YouTube validation (youtube.com/watch?v=... or youtu.be/...)
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0] || null;
    } else if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] || null;
    }
    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      throw new ValidationError('Invalid YouTube video ID in URL');
    }
    return {
      provider: 'YOUTUBE',
      externalId: videoId,
      mediaType: 'VIDEO',
      title: `YouTube Video (${videoId})`,
      artistName: 'YouTube Creator',
      artistExternalId: null,
      albumTitle: null,
      category: 'Watch-Together',
      durationMs: 0,
      artworkUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      streamUrl: `https://www.youtube.com/embed/${videoId}`,
      externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      licenseInfo: 'Subject to YouTube Terms of Service (Embed Player)',
      isEmbeddable: true,
    };
  }

  // Vimeo validation (vimeo.com/<digits>)
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d+)/);
    const videoId = match?.[1] ?? null;
    if (!videoId) {
      throw new ValidationError('Invalid Vimeo video ID in URL');
    }
    return {
      provider: 'VIMEO',
      externalId: videoId,
      mediaType: 'VIDEO',
      title: `Vimeo Video (${videoId})`,
      artistName: 'Vimeo Creator',
      artistExternalId: null,
      albumTitle: null,
      category: 'Watch-Together',
      durationMs: 0,
      artworkUrl: null,
      streamUrl: `https://player.vimeo.com/video/${videoId}`,
      externalUrl: `https://vimeo.com/${videoId}`,
      licenseInfo: 'Subject to Vimeo Embed Policy',
      isEmbeddable: true,
    };
  }

  throw new ValidationError('Unsupported media URL provider. Supported embed hosts: youtube.com, youtu.be, vimeo.com');
}

interface JamendoApiTrack {
  id: string;
  name: string;
  artist_id: string;
  artist_name: string;
  album_name?: string;
  duration: number;
  image?: string;
  audio?: string;
  shareurl?: string;
  license_ccurl?: string;
}

export async function searchJamendoCatalog(
  query: string,
  ephemeralStore: IEphemeralStore,
  limit = 15,
): Promise<NormalizedMediaItem[]> {
  if (!env.JAMENDO_CLIENT_ID) {
    return [];
  }
  const cacheKey = `jamendo:search:${query.toLowerCase()}:${limit}`;
  const cached = await ephemeralStore.get(cacheKey);
  if (cached) {
    return JSON.parse(cached) as NormalizedMediaItem[];
  }

  const url = new URL('https://api.jamendo.com/v3.0/tracks/');
  url.searchParams.set('client_id', env.JAMENDO_CLIENT_ID);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('search', query);
  url.searchParams.set('audioformat', 'mp32');

  const response = await fetch(url.toString(), { signal: AbortSignal.timeout(5000) });
  if (!response.ok) {
    throw new ExternalProviderError(`Jamendo API error (${response.status})`);
  }
  const json = (await response.json()) as { results?: JamendoApiTrack[] };
  const items: NormalizedMediaItem[] = (json.results ?? []).map((t) => ({
    provider: 'JAMENDO',
    externalId: String(t.id),
    mediaType: 'TRACK',
    title: t.name,
    artistName: t.artist_name,
    artistExternalId: String(t.artist_id),
    albumTitle: t.album_name ?? null,
    category: 'Indie / CC',
    durationMs: (t.duration || 0) * 1000,
    artworkUrl: t.image ?? null,
    streamUrl: t.audio ?? null,
    externalUrl: t.shareurl ?? null,
    licenseInfo: t.license_ccurl ?? 'Creative Commons (Jamendo)',
    isEmbeddable: true,
  }));

  await ephemeralStore.set(cacheKey, JSON.stringify(items), 300);
  return items;
}
