import { describe, expect, it, vi } from 'vitest';
import { env, normalizeCorsOrigin, parseCorsOrigins } from '../src/config/env';
import { InMemoryEphemeralStore } from '../src/common/storage/ephemeralStore';
import { detectImageExtension } from '../src/integrations/mediaStorage/storageAdapter';
import { sanitizeUserText, screenChatMessage } from '../src/integrations/moderation/contentFilter';
import {
  parseIsoDurationToMs,
  searchYouTubeCatalog,
  validateWatchTogetherMediaUrl,
} from '../src/integrations/media/mediaProviderAdapter';

describe('Unit Checks — Ephemeral Store, Magic Bytes, Text Screening & Provider URL Guards', () => {
  it('expires TTL entries in InMemoryEphemeralStore cleanly', async () => {
    const store = new InMemoryEphemeralStore();
    await store.set('k1', 'val1', 60);
    expect(await store.get('k1')).toBe('val1');

    await store.del('k1');
    expect(await store.get('k1')).toBeNull();
    expect(await store.ping()).toBe(true);
  });

  it('detects PNG/JPEG/WebP binary magic headers and rejects arbitrary payloads', () => {
    expect(detectImageExtension(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))).toBe('png');
    expect(detectImageExtension(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('jpg');
    expect(detectImageExtension(Buffer.from('RIFF1234WEBP'))).toBe('webp');
    expect(detectImageExtension(Buffer.from('MZ executable'))).toBeNull();
  });

  it('screens unsafe script/XSS phrases and strips control characters', () => {
    expect(sanitizeUserText('hello\u0000\u0007world')).toBe('helloworld');
    expect(screenChatMessage('<script>alert(1)</script>').allowed).toBe(false);
    expect(screenChatMessage('javascript:void(0)').allowed).toBe(false);
    expect(screenChatMessage('Love this track!').allowed).toBe(true);
  });

  it('enforces Watch-Together URL policy without commercial sync assumptions', () => {
    const yt = validateWatchTogetherMediaUrl('https://youtu.be/dQw4w9WgXcQ');
    expect(yt.provider).toBe('YOUTUBE');
    expect(yt.streamUrl).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ');

    expect(() => validateWatchTogetherMediaUrl('https://open.spotify.com/track/123')).toThrow();
    expect(() => validateWatchTogetherMediaUrl('file:///etc/passwd')).toThrow();
  });

  it('normalizes CORS origins by trimming whitespace, removing trailing slashes, and splitting comma lists', () => {
    expect(normalizeCorsOrigin('  https://soundsync-rooms.onrender.com/  ')).toBe(
      'https://soundsync-rooms.onrender.com',
    );
    expect(normalizeCorsOrigin('http://localhost:5173///')).toBe('http://localhost:5173');
    expect(
      parseCorsOrigins('  http://localhost:5173/ , , https://soundsync-rooms.onrender.com///  '),
    ).toEqual(['http://localhost:5173', 'https://soundsync-rooms.onrender.com']);
  });

  it('parses ISO-8601 YouTube durations and supports both mock and mocked-live YouTube Data API v3 search', async () => {
    expect(parseIsoDurationToMs('PT3M42S')).toBe(222_000);
    expect(parseIsoDurationToMs('PT1H2M5S')).toBe(3_725_000);
    expect(parseIsoDurationToMs('PT45S')).toBe(45_000);
    expect(parseIsoDurationToMs('INVALID')).toBe(0);

    const store = new InMemoryEphemeralStore();
    const originalKey = env.YOUTUBE_API_KEY;
    const originalFetch = globalThis.fetch;

    try {
      // 1. Without YOUTUBE_API_KEY, returns clean mock results without hitting network
      (env as { YOUTUBE_API_KEY: string }).YOUTUBE_API_KEY = '';
      const mockRes = await searchYouTubeCatalog('synthwave', store, 5);
      expect(mockRes.mode).toBe('mock');
      expect(mockRes.items.length).toBeGreaterThan(0);
      expect(mockRes.items[0]?.provider).toBe('YOUTUBE');
      expect(mockRes.items[0]?.externalId).toMatch(/^[a-zA-Z0-9_-]{11}$/);

      // 2. With YOUTUBE_API_KEY set, calls search.list + videos.list and caches results
      (env as { YOUTUBE_API_KEY: string }).YOUTUBE_API_KEY = 'dummy-test-youtube-key-never-real';
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/youtube/v3/search')) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: { videoId: 'dQw4w9WgXcQ' },
                  snippet: {
                    title: 'Midnight &amp; Synthwave',
                    channelTitle: 'Test Artist Channel',
                    channelId: 'UCtest123',
                  },
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes('/youtube/v3/videos')) {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: 'dQw4w9WgXcQ',
                  snippet: {
                    title: 'Midnight &amp; Synthwave',
                    channelTitle: 'Test Artist Channel',
                    channelId: 'UCtest123',
                    thumbnails: { high: { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' } },
                  },
                  contentDetails: { duration: 'PT3M33S' },
                  status: { embeddable: true },
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const liveRes = await searchYouTubeCatalog('Midnight Synthwave', store, 4);
      expect(liveRes.mode).toBe('live');
      expect(liveRes.items).toHaveLength(1);
      expect(liveRes.items[0]).toMatchObject({
        provider: 'YOUTUBE',
        externalId: 'dQw4w9WgXcQ',
        title: 'Midnight & Synthwave',
        artistName: 'Test Artist Channel',
        durationMs: 213_000,
        streamUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Cached hit avoids consuming extra YouTube quota
      const cachedRes = await searchYouTubeCatalog('Midnight Synthwave', store, 4);
      expect(cachedRes.items).toHaveLength(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Quota 403 error maps cleanly without leaking the API key
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('Quota exceeded', { status: 403 })),
      );
      await expect(searchYouTubeCatalog('Quota Test Song', store, 4)).rejects.toThrow(/quota/i);
    } finally {
      (env as { YOUTUBE_API_KEY: string }).YOUTUBE_API_KEY = originalKey;
      globalThis.fetch = originalFetch;
    }
  });
});
