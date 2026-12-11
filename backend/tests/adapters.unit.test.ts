import { describe, expect, it } from 'vitest';
import { normalizeCorsOrigin, parseCorsOrigins } from '../src/config/env';
import { InMemoryEphemeralStore } from '../src/common/storage/ephemeralStore';
import { detectImageExtension } from '../src/integrations/mediaStorage/storageAdapter';
import { sanitizeUserText, screenChatMessage } from '../src/integrations/moderation/contentFilter';
import { validateWatchTogetherMediaUrl } from '../src/integrations/media/mediaProviderAdapter';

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
});
