# API Documentation — SoundSync Platform v1

- **Base URL:** `/api/v1`
- **Machine-Readable OpenAPI Specification:** `GET /api/v1/openapi.json`
- **Interactive Docs UI:** `GET /api/v1/docs`
- **Realtime Namespace:** Socket.IO `/realtime` (path: `/realtime`, JWT supplied via `socket.handshake.auth.token`)

---

## Security & Authentication Headers

- **Bearer Authentication:** `Authorization: Bearer <accessToken>` on all protected routes.
- **Refresh Cookie (`smp_refresh_token`):** HTTP-only, `SameSite=Lax`, scoped to `/api/v1/auth`.
- **CSRF Guard:** `X-CSRF-Protection: 1` header required on `POST /api/v1/auth/refresh` and `POST /api/v1/auth/logout`.
- **Error Envelope:** `{ code, message, requestId, fieldErrors? }` — stack traces and SQL internals are never exposed.

---

## REST Endpoint Summary (`MOD-01`–`MOD-10`)

### System & Legal
- `GET /health` — Aggregate service, module (`MOD-01`–`MOD-10`), database, and ephemeral store health.
- `GET /health/live` — Process liveness check.
- `GET /health/ready` — Readiness probe verifying MySQL (`SELECT 1`) and ephemeral store ping.
- `GET /legal/:docType` (`terms` | `privacy` | `dmca`) — Effective legal notices.

### `MOD-01` Authentication (`/api/v1/auth`)
- `POST /auth/register` — Account creation (anti-enumeration 201 response; sends local dev verification email).
- `POST /auth/login` — Credential verification; returns `{ mfaRequired, accessToken, user }` or `{ mfaRequired: true, mfaChallengeToken }`.
- `POST /auth/mfa/verify` — Completes login with TOTP 6-digit code.
- `POST /auth/refresh` — Rotates HTTP-only refresh token and returns fresh access JWT (detects reuse and revokes token family).
- `POST /auth/logout` — Revokes active refresh session and clears cookie.
- `POST /auth/verify-email`, `POST /auth/verify-email/resend` — Email verification lifecycle.
- `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/password/change` — Password recovery & rotation.
- `POST /auth/email/change`, `GET /auth/sessions`, `DELETE /auth/sessions/:id` — Session and email management.
- `POST /auth/mfa/setup`, `POST /auth/mfa/enable`, `POST /auth/mfa/disable` — TOTP 2FA configuration.
- `GET /auth/export`, `DELETE /auth/account` — Personal data export and account erasure.

### `MOD-02` Profiles (`/api/v1/users`, `/api/v1/profiles`)
- `GET /users/me/profile`, `PATCH /users/me/profile` — Profile fields & favorite genres.
- `PUT /users/me/avatar` — Multipart `avatar` image upload (magic-byte verified PNG/JPEG/WebP, max 2 MB).
- `PUT /users/me/pins`, `PUT /users/me/privacy`, `PUT /users/me/preferences` — Pinned media, visibility rules, UI preferences.
- `GET /users/me/history`, `DELETE /users/me/history` — Personal playback history.
- `GET /profiles/:handle` — Public/friend profile view respecting privacy & mutual block rules.

### `MOD-03` & `MOD-04` Discovery & Playback (`/api/v1/discover`, `/api/v1/integrations`)
- `GET /discover/trending`, `GET /discover/recommendations`, `GET /discover/search`
- `GET /discover/tracks/:id`, `GET /discover/artists/:externalId`
- `GET /discover/rooms/public`, `GET /discover/rooms/friends`, `GET /discover/history`, `DELETE /discover/history`
- `GET /integrations/status` — Licensing/playback mode inspection (`SAMPLE_CC`, `JAMENDO`, `YOUTUBE`, `VIMEO`, `SPOTIFY`).
- `POST /integrations/validate-media-url` — Validates Watch-Together YouTube/Vimeo embed URLs cleanly; rejects unsupported commercial/direct scraping URLs.
- `POST /integrations/record-play` — Records listening telemetry safely.

### `MOD-05` Playlists (`/api/v1/playlists`)
- `GET /playlists`, `POST /playlists`, `GET /playlists/:id`, `PATCH /playlists/:id`, `DELETE /playlists/:id`
- `PUT /playlists/:id/cover` — Cover image upload (`cover` field, max 2 MB).
- `POST /playlists/:id/items`, `PATCH /playlists/:id/items/reorder`, `DELETE /playlists/:id/items/:itemId`

### `MOD-06` Rooms (`/api/v1/rooms`)
- `POST /rooms`, `GET /rooms/by-code/:code`, `GET /rooms/:roomId`, `POST /rooms/:roomId/join-check`
- `PATCH /rooms/:roomId/settings`, `POST /rooms/:roomId/invite-link/rotate`, `POST /rooms/:roomId/invitations`
- `POST /rooms/:roomId/queue`, `POST /rooms/:roomId/queue-playlist`
- `POST /rooms/:roomId/kick`, `POST /rooms/:roomId/ban`, `DELETE /rooms/:roomId/ban/:userId`
- `POST /rooms/:roomId/cohost`, `POST /rooms/:roomId/transfer-host`, `DELETE /rooms/:roomId`

### `MOD-08`, `MOD-09`, `MOD-10` Social, Notifications & Moderation
- `GET /social/search`, `GET /social/connections`, `GET /social/activity`
- `POST /social/requests`, `POST /social/requests/:id/accept`, `POST /social/requests/:id/reject`, `DELETE /social/requests/:id`, `DELETE /social/connections/:userId`
- `POST /social/playlists/:id/like`, `DELETE /social/playlists/:id/like`
- `GET /social/blocks`, `POST /social/blocks/:userId`, `DELETE /social/blocks/:userId`
- `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `PUT /notifications/preferences`
- `POST /moderation/reports`, `GET /moderation/reports` (Mod/Admin), `POST /moderation/actions` (Mod/Admin), `GET /admin/audit-logs` (Admin)

---

## Socket.IO Events (`/realtime`)

- **Client -> Server:** `sync:ping`, `room:join`, `room:leave`, `room:knock_decision`, `sync:command` (`PLAY` | `PAUSE` | `SEEK` | `LOAD_ITEM` | `NEXT`), `queue:add`, `queue:remove`, `chat:send`, `chat:react`, `chat:typing`, `chat:delete`, `chat:mute`.
- **Server -> Client:** `system:connected`, `sync:pong`, `sync:state`, `room:roster_updated`, `room:settings_updated`, `room:knock_request`, `room:knock_decision`, `room:host_changed`, `room:closed`, `room:error`, `queue:updated`, `chat:message`, `chat:react`, `chat:typing`, `chat:deleted`, `notif:new`, `user:banned`.
