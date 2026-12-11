import { env } from '../../config/env';
import { ExternalProviderError, RateLimitError, ValidationError } from '../../common/errors/AppError';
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
      configured: Boolean(env.YOUTUBE_API_KEY),
      playbackMode: 'EMBED_API',
      requiresUserPremium: false,
      syncPermitted: true,
      notice: env.YOUTUBE_API_KEY
        ? 'YouTube Data API v3 & official IFrame Player API enabled (official embed player with branding, controls, and ads preserved; AD-004b compliant).'
        : 'YOUTUBE_API_KEY not set — serving mocked YouTube Data API v3 catalog responses with official YouTube IFrame Player API embeds.',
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

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * Parse an ISO 8601 duration string (e.g. PT3M42S, PT1H2M5S) into milliseconds.
 */
export function parseIsoDurationToMs(isoDuration: string | undefined | null): number {
  if (!isoDuration) return 0;
  const match = isoDuration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return ((hours * 3600) + (minutes * 60) + seconds) * 1000;
}

const MOCK_YOUTUBE_MUSIC_CATALOG: NormalizedMediaItem[] = [
  {
    provider: 'YOUTUBE',
    externalId: 'jfKfPfyJRdk',
    mediaType: 'VIDEO',
    title: 'lofi hip hop radio - beats to relax/study to',
    artistName: 'Lofi Girl',
    artistExternalId: 'UCSJ4gkVC6NrvII8umztf0Ow',
    albumTitle: null,
    category: 'YouTube Music',
    durationMs: 245_000,
    artworkUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/embed/jfKfPfyJRdk',
    externalUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    licenseInfo: 'Mock YouTube Data API v3 Response (Set YOUTUBE_API_KEY for live results)',
    isEmbeddable: true,
  },
  {
    provider: 'YOUTUBE',
    externalId: '4xDzrJKXOOY',
    mediaType: 'VIDEO',
    title: 'synthwave radio - chill synth / retro beats',
    artistName: 'Lofi Girl Synthwave',
    artistExternalId: 'UCsIg9WMfxjZZvwROleiVsQg',
    albumTitle: null,
    category: 'YouTube Music',
    durationMs: 218_000,
    artworkUrl: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/embed/4xDzrJKXOOY',
    externalUrl: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    licenseInfo: 'Mock YouTube Data API v3 Response (Set YOUTUBE_API_KEY for live results)',
    isEmbeddable: true,
  },
  {
    provider: 'YOUTUBE',
    externalId: '5qap5aO4i9A',
    mediaType: 'VIDEO',
    title: 'Midnight Jazz & Rain - Instrumental Quartet',
    artistName: 'Cafe Music BGM channel',
    artistExternalId: 'UCJhjE7wbdYAae1G25m0tHAA',
    albumTitle: null,
    category: 'YouTube Music',
    durationMs: 264_000,
    artworkUrl: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/embed/5qap5aO4i9A',
    externalUrl: 'https://www.youtube.com/watch?v=5qap5aO4i9A',
    licenseInfo: 'Mock YouTube Data API v3 Response (Set YOUTUBE_API_KEY for live results)',
    isEmbeddable: true,
  },
  {
    provider: 'YOUTUBE',
    externalId: 'DWcJFNfaw9c',
    mediaType: 'VIDEO',
    title: 'Ambient Space Drift - Electronic Chill Mix',
    artistName: 'Ambient Soundscapes',
    artistExternalId: 'UCambientDemoChannel01',
    albumTitle: null,
    category: 'YouTube Music',
    durationMs: 312_000,
    artworkUrl: 'https://i.ytimg.com/vi/DWcJFNfaw9c/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/embed/DWcJFNfaw9c',
    externalUrl: 'https://www.youtube.com/watch?v=DWcJFNfaw9c',
    licenseInfo: 'Mock YouTube Data API v3 Response (Set YOUTUBE_API_KEY for live results)',
    isEmbeddable: true,
  },
  {
    provider: 'YOUTUBE',
    externalId: 'aqz-KE-bpKQ',
    mediaType: 'VIDEO',
    title: 'Big Buck Bunny Soundtrack & Indie Acoustic Session',
    artistName: 'Blender Open Music',
    artistExternalId: 'UCSMOQeBJ2RAnuFungnQOxLg',
    albumTitle: null,
    category: 'YouTube Music',
    durationMs: 196_000,
    artworkUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/embed/aqz-KE-bpKQ',
    externalUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    licenseInfo: 'Mock YouTube Data API v3 Response (Set YOUTUBE_API_KEY for live results)',
    isEmbeddable: true,
  },
  {
    provider: 'YOUTUBE',
    externalId: 'M7lc1UVf-VE',
    mediaType: 'VIDEO',
    title: 'Neon Horizon Live Studio Performance',
    artistName: 'YouTube Developers Studio',
    artistExternalId: 'UC_x5XG1OV2P6uZZ5FSM9Ttw',
    albumTitle: null,
    category: 'YouTube Music',
    durationMs: 185_000,
    artworkUrl: 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg',
    streamUrl: 'https://www.youtube.com/embed/M7lc1UVf-VE',
    externalUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    licenseInfo: 'Mock YouTube Data API v3 Response (Set YOUTUBE_API_KEY for live results)',
    isEmbeddable: true,
  },
];

export function getMockYouTubeSearchResults(query: string, limit = 10): NormalizedMediaItem[] {
  const clean = query.trim().toLowerCase();
  const terms = clean.split(/\s+/).filter(Boolean);
  const matched =
    terms.length === 0
      ? MOCK_YOUTUBE_MUSIC_CATALOG
      : MOCK_YOUTUBE_MUSIC_CATALOG.filter((item) => {
          const hay = `${item.title} ${item.artistName} ${item.externalId}`.toLowerCase();
          return terms.some((t) => hay.includes(t));
        });

  if (matched.length > 0) {
    return matched.slice(0, limit);
  }
  return MOCK_YOUTUBE_MUSIC_CATALOG.slice(0, Math.min(limit, 3));
}

interface YouTubeSearchApiItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    channelId?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface YouTubeVideoApiItem {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    channelId?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  contentDetails?: {
    duration?: string;
  };
  status?: {
    embeddable?: boolean;
  };
}

/**
 * Search YouTube music videos using the official YouTube Data API v3 on the backend only.
 * Falls back cleanly to deterministic mock catalog items when YOUTUBE_API_KEY is unconfigured.
 */
export async function searchYouTubeCatalog(
  query: string,
  ephemeralStore: IEphemeralStore,
  limit = 10,
): Promise<{ items: NormalizedMediaItem[]; mode: 'live' | 'mock' }> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return { items: [], mode: env.YOUTUBE_API_KEY ? 'live' : 'mock' };
  }

  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 20);
  if (!env.YOUTUBE_API_KEY) {
    return {
      items: getMockYouTubeSearchResults(cleanQuery, safeLimit),
      mode: 'mock',
    };
  }

  const cacheKey = `youtube:search:v3:${cleanQuery.toLowerCase()}:${safeLimit}`;
  const cached = await ephemeralStore.get(cacheKey);
  if (cached) {
    return { items: JSON.parse(cached) as NormalizedMediaItem[], mode: 'live' };
  }

  const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('videoEmbeddable', 'true');
  searchUrl.searchParams.set('videoCategoryId', '10');
  searchUrl.searchParams.set('maxResults', String(safeLimit));
  searchUrl.searchParams.set('q', cleanQuery);
  searchUrl.searchParams.set('key', env.YOUTUBE_API_KEY);

  let searchResponse: Response;
  try {
    searchResponse = await fetch(searchUrl.toString(), { signal: AbortSignal.timeout(5000) });
  } catch {
    throw new ExternalProviderError('Unable to reach YouTube Data API v3 search service.');
  }
  if (!searchResponse.ok) {
    if (searchResponse.status === 403 || searchResponse.status === 429) {
      throw new RateLimitError('YouTube Data API quota or rate limit reached; please try again shortly.');
    }
    throw new ExternalProviderError(`YouTube Data API search error (${searchResponse.status})`);
  }

  const searchJson = (await searchResponse.json()) as { items?: YouTubeSearchApiItem[] };
  const videoIds = (searchJson.items ?? [])
    .map((item) => item.id?.videoId)
    .filter((id): id is string => Boolean(id && /^[a-zA-Z0-9_-]{11}$/.test(id)));

  if (videoIds.length === 0) {
    await ephemeralStore.set(cacheKey, JSON.stringify([]), 300);
    return { items: [], mode: 'live' };
  }

  const videosUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
  videosUrl.searchParams.set('part', 'snippet,contentDetails,status');
  videosUrl.searchParams.set('id', videoIds.join(','));
  videosUrl.searchParams.set('key', env.YOUTUBE_API_KEY);

  let videosResponse: Response;
  try {
    videosResponse = await fetch(videosUrl.toString(), { signal: AbortSignal.timeout(5000) });
  } catch {
    throw new ExternalProviderError('Unable to reach YouTube Data API v3 videos service.');
  }
  if (!videosResponse.ok) {
    if (videosResponse.status === 403 || videosResponse.status === 429) {
      throw new RateLimitError('YouTube Data API quota or rate limit reached; please try again shortly.');
    }
    throw new ExternalProviderError(`YouTube Data API videos lookup error (${videosResponse.status})`);
  }

  const videosJson = (await videosResponse.json()) as { items?: YouTubeVideoApiItem[] };
  const detailMap = new Map<string, YouTubeVideoApiItem>();
  for (const video of videosJson.items ?? []) {
    if (video.id) {
      detailMap.set(video.id, video);
    }
  }

  const items: NormalizedMediaItem[] = [];
  for (const searchItem of searchJson.items ?? []) {
    const videoId = searchItem.id?.videoId;
    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) continue;
    const detail = detailMap.get(videoId);
    if (detail?.status?.embeddable === false) continue;

    const snippet = detail?.snippet ?? searchItem.snippet;
    const rawTitle = snippet?.title?.trim() || `YouTube Video (${videoId})`;
    const channelName = snippet?.channelTitle?.trim() || 'YouTube Creator';
    const thumb =
      snippet?.thumbnails?.high?.url ??
      snippet?.thumbnails?.medium?.url ??
      snippet?.thumbnails?.default?.url ??
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    items.push({
      provider: 'YOUTUBE',
      externalId: videoId,
      mediaType: 'VIDEO',
      title: decodeHtmlEntities(rawTitle).slice(0, 191),
      artistName: decodeHtmlEntities(channelName).slice(0, 191),
      artistExternalId: snippet?.channelId ?? null,
      albumTitle: null,
      category: 'YouTube Music',
      durationMs: parseIsoDurationToMs(detail?.contentDetails?.duration),
      artworkUrl: thumb,
      streamUrl: `https://www.youtube.com/embed/${videoId}`,
      externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      licenseInfo: 'YouTube Data API v3 (Official Embed Player)',
      isEmbeddable: true,
    });
  }

  await ephemeralStore.set(cacheKey, JSON.stringify(items), 600);
  return { items, mode: 'live' };
}
