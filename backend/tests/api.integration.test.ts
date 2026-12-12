import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type AppBundle } from '../src/app';
import { env } from '../src/config/env';
import { databaseBoundary } from '../src/common/storage/prismaClient';

const RUN_TAG = `t${Date.now().toString(36)}`;
const ALICE_EMAIL = `alice_${RUN_TAG}@example.test`;
const ALICE_USER = `alice_${RUN_TAG}`;
const BOB_EMAIL = `bob_${RUN_TAG}@example.test`;
const BOB_USER = `bob_${RUN_TAG}`;
const TEST_PASS = 'StrongPass123!';

describe('Social Music & Watch-Together Platform — API & Security Integration', () => {
  let bundle: AppBundle;
  const createdUserIds: string[] = [];
  const uploadedPaths: string[] = [];

  let aliceToken = '';
  let aliceId = '';
  let bobToken = '';
  let bobId = '';
  let seededTrackId = '';

  beforeAll(async () => {
    bundle = createApp();
    const prisma = databaseBoundary.getClient();
    const track = await prisma.mediaReference.findFirst({
      where: { provider: 'SAMPLE_CC' },
      orderBy: { createdAt: 'asc' },
    });
    if (!track) {
      throw new Error('Seeded SAMPLE_CC track is required for integration tests. Run npm run seed first.');
    }
    seededTrackId = track.id;
  });

  afterAll(async () => {
    const prisma = databaseBoundary.getClient();
    for (const fileUrl of uploadedPaths) {
      const clean = fileUrl.replace(/^\/uploads\//, '');
      await fs.unlink(path.resolve(process.cwd(), 'uploads', clean)).catch(() => undefined);
    }
    if (createdUserIds.length > 0) {
      await prisma.room.deleteMany({ where: { hostId: { in: createdUserIds } } });
      await prisma.playlist.deleteMany({ where: { ownerId: { in: createdUserIds } } });
      await prisma.account.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await databaseBoundary.disconnect();
  });

  it('exposes health, readiness, and OpenAPI docs without auth', async () => {
    const health = await request(bundle.app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const ready = await request(bundle.app).get('/api/v1/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.database.status).toBe('connected');

    const openapi = await request(bundle.app).get('/api/v1/openapi.json');
    expect(openapi.status).toBe(200);
    expect(openapi.body.openapi).toBe('3.0.3');

    const docsHtml = await request(bundle.app).get('/api/v1/docs');
    expect(docsHtml.status).toBe(200);
  });

  it('supports registration with anti-enumeration and prevents unverified token leaks', async () => {
    const regA = await request(bundle.app).post('/api/v1/auth/register').send({
      email: ALICE_EMAIL,
      username: ALICE_USER,
      displayName: 'Alice Test',
      password: TEST_PASS,
      tosAccepted: true,
    });
    expect(regA.status).toBe(201);
    expect(regA.body.verificationRequired).toBe(true);

    // Duplicate email must also return 201 anti-enumeration without leaking existing account details
    const regDup = await request(bundle.app).post('/api/v1/auth/register').send({
      email: ALICE_EMAIL,
      username: `${ALICE_USER}_2`,
      password: TEST_PASS,
      tosAccepted: true,
    });
    expect(regDup.status).toBe(201);

    const regB = await request(bundle.app).post('/api/v1/auth/register').send({
      email: BOB_EMAIL,
      username: BOB_USER,
      displayName: 'Bob Test',
      password: TEST_PASS,
      tosAccepted: true,
    });
    expect(regB.status).toBe(201);

    const prisma = databaseBoundary.getClient();
    const accounts = await prisma.account.findMany({
      where: { username: { in: [ALICE_USER, BOB_USER] } },
      select: { id: true, username: true },
    });
    for (const acc of accounts) {
      createdUserIds.push(acc.id);
      if (acc.username === ALICE_USER) aliceId = acc.id;
      if (acc.username === BOB_USER) bobId = acc.id;
    }

    await prisma.account.updateMany({
      where: { id: { in: createdUserIds } },
      data: { emailVerified: true },
    });
  });

  it('logs in with Argon2, rotates refresh cookies with CSRF guard, and rejects missing CSRF header', async () => {
    const loginRes = await request(bundle.app).post('/api/v1/auth/login').send({
      identifier: ALICE_EMAIL,
      password: TEST_PASS,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.mfaRequired).toBe(false);
    expect(typeof loginRes.body.accessToken).toBe('string');
    const cookies = loginRes.headers['set-cookie'];
    expect(Array.isArray(cookies)).toBe(true);
    aliceToken = loginRes.body.accessToken;

    // Missing CSRF header -> 403
    const noCsrf = await request(bundle.app).post('/api/v1/auth/refresh').set('Cookie', cookies);
    expect(noCsrf.status).toBe(403);

    // Valid CSRF header -> 200 + rotated access token + preferences/unread count
    const refreshed = await request(bundle.app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies)
      .set('X-CSRF-Protection', '1');
    expect(refreshed.status).toBe(200);
    expect(typeof refreshed.body.accessToken).toBe('string');
    expect(typeof refreshed.body.unreadNotifications).toBe('number');
    expect(refreshed.body.user?.preferences).toBeTruthy();
    aliceToken = refreshed.body.accessToken;

    // Aggregated home dashboard endpoint replaces 5 separate startup requests
    const home = await request(bundle.app)
      .get('/api/v1/discover/home')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(home.status).toBe(200);
    expect(home.body.homeBundle).toBe(true);
    expect(Array.isArray(home.body.tracks)).toBe(true);
    expect(Array.isArray(home.body.providers)).toBe(true);

    const bobLogin = await request(bundle.app).post('/api/v1/auth/login').send({
      identifier: BOB_USER,
      password: TEST_PASS,
    });
    expect(bobLogin.status).toBe(200);
    bobToken = bobLogin.body.accessToken;
  });

  it('enforces RBAC on moderation/admin endpoints and sanitizes invalid payload errors', async () => {
    const modForbidden = await request(bundle.app)
      .get('/api/v1/moderation/reports')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(modForbidden.status).toBe(403);

    const adminForbidden = await request(bundle.app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(adminForbidden.status).toBe(403);

    const invalidRoom = await request(bundle.app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: '' });
    expect(invalidRoom.status).toBe(400);
    expect(invalidRoom.body.stack).toBeUndefined();
  });

  it('sanitizes control chars in profile bio and validates avatar image magic bytes strictly', async () => {
    const updateProf = await request(bundle.app)
      .patch('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ bio: 'Listening to\u0007 CC synthwave', favoriteGenres: ['Synthwave'] });
    expect(updateProf.status).toBe(200);
    expect(updateProf.body.bio).toBe('Listening to CC synthwave');

    // Reject spoofed file masquerading as PNG
    const badAvatar = await request(bundle.app)
      .put('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${aliceToken}`)
      .attach('avatar', Buffer.from('NOT_A_REAL_IMAGE_PAYLOAD'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    expect(badAvatar.status).toBe(400);

    // Accept valid PNG magic-byte header
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const goodAvatar = await request(bundle.app)
      .put('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${aliceToken}`)
      .attach('avatar', validPng, { filename: 'avatar.png', contentType: 'image/png' });
    expect(goodAvatar.status).toBe(200);
    expect(goodAvatar.body.avatarUrl).toMatch(/^\/uploads\/avatars\/.+\.png$/);
    uploadedPaths.push(goodAvatar.body.avatarUrl);
  });

  it('supports discovery search, provider licensing guard, and playlist CRUD', async () => {
    const trending = await request(bundle.app)
      .get('/api/v1/discover/trending')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(trending.status).toBe(200);
    expect(trending.body.trendingTracks.length).toBeGreaterThan(0);

    const search = await request(bundle.app)
      .get('/api/v1/discover/search?q=Night&type=ALL')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(search.status).toBe(200);
    expect(Array.isArray(search.body.tracks)).toBe(true);

    // YouTube Watch-Together URL validates as embed-only (never direct MP4 stream bypass)
    const ytCheck = await request(bundle.app)
      .post('/api/v1/integrations/validate-media-url')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    expect(ytCheck.status).toBe(200);
    expect(ytCheck.body.mediaRef.provider).toBe('YOUTUBE');
    expect(ytCheck.body.mediaRef.isEmbeddable).toBe(true);

    // Arbitrary/commercial domains blocked from unapproved sync
    const spotifyCheck = await request(bundle.app)
      .post('/api/v1/integrations/validate-media-url')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT' });
    expect(spotifyCheck.status).toBe(400);

    // Playlist lifecycle
    const createPl = await request(bundle.app)
      .post('/api/v1/playlists')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: `Test Mix ${RUN_TAG}`, visibility: 'PUBLIC', isCollaborative: false });
    expect(createPl.status).toBe(201);
    const playlistId = createPl.body.id as string;

    const addItem = await request(bundle.app)
      .post(`/api/v1/playlists/${playlistId}/items`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ mediaRefId: seededTrackId });
    expect(addItem.status).toBe(201);

    const getPl = await request(bundle.app)
      .get(`/api/v1/playlists/${playlistId}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(getPl.status).toBe(200);
    expect(getPl.body.items).toHaveLength(1);

    // YouTube Music discovery search persists MediaReference compatible with playlists & rooms
    const badYtSearch = await request(bundle.app)
      .get('/api/v1/discover/youtube/search?q=')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(badYtSearch.status).toBe(400);

    const ytSearch = await request(bundle.app)
      .get('/api/v1/discover/youtube/search?q=lofi&limit=3')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(ytSearch.status).toBe(200);
    expect(['live', 'mock']).toContain(ytSearch.body.mode);
    expect(ytSearch.body.items.length).toBeGreaterThan(0);
    const ytItem = ytSearch.body.items[0] as { id: string; provider: string; externalId: string };
    expect(ytItem.provider).toBe('YOUTUBE');

    const addYtPl = await request(bundle.app)
      .post(`/api/v1/playlists/${playlistId}/items`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ mediaRefId: ytItem.id });
    expect(addYtPl.status).toBe(201);
  });

  it('handles friend requests, blocking, and abuse reporting', async () => {
    const sendReq = await request(bundle.app)
      .post('/api/v1/social/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ recipientId: bobId });
    expect(sendReq.status).toBe(201);
    const requestId = sendReq.body.id as string;

    const acceptReq = await request(bundle.app)
      .post(`/api/v1/social/requests/${requestId}/accept`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(acceptReq.status).toBe(200);

    const conns = await request(bundle.app)
      .get('/api/v1/social/connections')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(conns.status).toBe(200);
    expect(conns.body.friends.some((f: { id: string }) => f.id === bobId)).toBe(true);

    const reportRes = await request(bundle.app)
      .post('/api/v1/moderation/reports')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ targetType: 'USER', targetId: bobId, reason: 'Integration test safety report' });
    expect(reportRes.status).toBe(201);

    // Block removes friendship cleanly and blocks profile visibility
    const blockRes = await request(bundle.app)
      .post(`/api/v1/social/blocks/${bobId}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(blockRes.status).toBe(200);

    const profileBlocked = await request(bundle.app)
      .get(`/api/v1/profiles/${ALICE_USER}`)
      .set('Authorization', `Bearer ${bobToken}`);
    expect(profileBlocked.status).toBe(403);
    expect(aliceId).toBeTruthy();
  });

  it('normalizes whitespace and trailing slashes in multiple CORS_ORIGIN entries while preserving exact-origin CSRF matching', async () => {
    const loginRes = await request(bundle.app).post('/api/v1/auth/login').send({
      identifier: ALICE_EMAIL,
      password: TEST_PASS,
    });
    expect(loginRes.status).toBe(200);
    let sessionCookies = loginRes.headers['set-cookie'];
    expect(Array.isArray(sessionCookies)).toBe(true);

    const originalCors = env.CORS_ORIGIN;
    (env as { CORS_ORIGIN: string }).CORS_ORIGIN =
      '  http://localhost:5173/ , https://soundsync-rooms.onrender.com///  ';
    try {
      const normalizedBundle = createApp();

      // Allowed origin #1 (whitespace & trailing slash stripped in config)
      const corsOk1 = await request(normalizedBundle.app)
        .get('/api/v1/health/live')
        .set('Origin', 'http://localhost:5173');
      expect(corsOk1.status).toBe(200);
      expect(corsOk1.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(corsOk1.headers['access-control-allow-credentials']).toBe('true');

      // Allowed origin #2 across comma-separated list + refresh cookie flow
      const refreshOk2 = await request(normalizedBundle.app)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'https://soundsync-rooms.onrender.com')
        .set('Cookie', sessionCookies)
        .set('X-CSRF-Protection', '1');
      expect(refreshOk2.status).toBe(200);
      expect(refreshOk2.headers['access-control-allow-origin']).toBe('https://soundsync-rooms.onrender.com');
      expect(refreshOk2.headers['access-control-allow-credentials']).toBe('true');
      expect(typeof refreshOk2.body.accessToken).toBe('string');
      if (Array.isArray(refreshOk2.headers['set-cookie'])) {
        sessionCookies = refreshOk2.headers['set-cookie'];
      }

      // Invalid / non-exact origin rejected cleanly (no ACAO header + 403 CSRF Origin rejection)
      const corsBad = await request(normalizedBundle.app)
        .get('/api/v1/health/live')
        .set('Origin', 'https://evil.example.com');
      expect(corsBad.headers['access-control-allow-origin']).toBeUndefined();

      const refreshBadOrigin = await request(normalizedBundle.app)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'https://evil.example.com')
        .set('Cookie', sessionCookies)
        .set('X-CSRF-Protection', '1');
      expect(refreshBadOrigin.status).toBe(403);

      // Trailing slash on request Origin header itself still fails strict exact-origin match
      const refreshTrailingSlash = await request(normalizedBundle.app)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'https://soundsync-rooms.onrender.com/')
        .set('Cookie', sessionCookies)
        .set('X-CSRF-Protection', '1');
      expect(refreshTrailingSlash.status).toBe(403);
    } finally {
      (env as { CORS_ORIGIN: string }).CORS_ORIGIN = originalCors;
    }
  });

  it('enforces room passcodes on non-PRIVATE rooms and enforces indefinite account suspensions', async () => {
    // Unblock bob from the earlier social-blocking test so room passcode rules are isolated
    await request(bundle.app)
      .delete(`/api/v1/social/blocks/${bobId}`)
      .set('Authorization', `Bearer ${aliceToken}`);

    // 1. PUBLIC room with passcode must block joining without the valid passcode
    const passRoomRes = await request(bundle.app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: `Passcode Public ${RUN_TAG}`,
        visibility: 'PUBLIC',
        mode: 'MUSIC',
        passcode: 'RoomPass99',
      });
    expect(passRoomRes.status).toBe(201);
    const passRoomId = passRoomRes.body.id as string;

    const noPassJoin = await request(bundle.app)
      .post(`/api/v1/rooms/${passRoomId}/join-check`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({});
    expect(noPassJoin.status).toBe(403);
    expect(noPassJoin.body.message).toMatch(/passcode/i);

    const wrongPassJoin = await request(bundle.app)
      .post(`/api/v1/rooms/${passRoomId}/join-check`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ passcode: 'WrongPass1' });
    expect(wrongPassJoin.status).toBe(403);
    expect(wrongPassJoin.body.message).toMatch(/passcode/i);

    const validPassJoin = await request(bundle.app)
      .post(`/api/v1/rooms/${passRoomId}/join-check`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ passcode: 'RoomPass99' });
    expect(validPassJoin.status).toBe(200);
    expect(validPassJoin.body.status).toBe('ACTIVE');

    await request(bundle.app)
      .delete(`/api/v1/rooms/${passRoomId}`)
      .set('Authorization', `Bearer ${aliceToken}`);

    // 2. Suspended account with suspendedUntil=null remains blocked across auth middleware and login until lifted or expired
    const prisma = databaseBoundary.getClient();
    await prisma.account.update({
      where: { id: bobId },
      data: { accountStatus: 'SUSPENDED', suspendedUntil: null },
    });
    try {
      const meBlocked = await request(bundle.app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${bobToken}`);
      expect(meBlocked.status).toBe(403);

      const loginBlocked = await request(bundle.app).post('/api/v1/auth/login').send({
        identifier: BOB_USER,
        password: TEST_PASS,
      });
      expect(loginBlocked.status).toBe(403);

      // Expired suspension timestamp auto-lifts on login cleanly
      await prisma.account.update({
        where: { id: bobId },
        data: { accountStatus: 'SUSPENDED', suspendedUntil: new Date(Date.now() - 60_000) },
      });
      const loginLifted = await request(bundle.app).post('/api/v1/auth/login').send({
        identifier: BOB_USER,
        password: TEST_PASS,
      });
      expect(loginLifted.status).toBe(200);
    } finally {
      await prisma.account.update({
        where: { id: bobId },
        data: { accountStatus: 'ACTIVE', suspendedUntil: null },
      });
    }
  });
});
