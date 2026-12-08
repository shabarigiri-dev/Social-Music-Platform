# Frontend Architecture Specification

**Document ID:** `ARCH-DOC-FE-001`  
**Phase:** Phase 2 — System Architecture Design  
**Status:** Updated — Approved Decisions Recorded (Pending Final Phase 2 Review)  
**Technology:** React.js + Tailwind CSS + TypeScript (`AD-001` Approved) + Socket.IO Client  
**Related Documents:**
- [architecture.md](./architecture.md)
- [backend-architecture.md](./backend-architecture.md)
- [technology-stack.md](./technology-stack.md)
- [module-interaction.md](./module-interaction.md)

---

## 1. Architectural Responsibilities & Boundaries

The Frontend is a **Single-Page Application (SPA)** responsible strictly for presentation, client-side routing, local user preferences, rendering official third-party media playback SDKs/embeds (`MOD-04`), and running the client-side playback synchronization controller (`MOD-06`). It **never** stores database secrets, bypasses authorization, or handles raw media proxying (`NFR-PORT-003`, `NFR-COMP-001`).

---

## 2. Application Structure (Logical Feature Organization)

Organize the frontend using a **feature-based modular architecture** aligned 1-to-1 with Phase 1 modules (`MOD-01`–`MOD-10`):

```text
src/ (Conceptual Structure — Not Created in Phase 2)
├── app/                   # Root shell, router, global providers, error boundaries
├── core/
│   ├── api/               # HTTP client, token refresh interceptor, error mapper
│   ├── realtime/          # Socket.IO client manager, event bindings, reconnect hooks
│   ├── playback/          # Unified IPlaybackAdapter interface & SDK adapters (Spotify, YouTube, Preview)
│   ├── sync/              # Client-side drift calculation & resync state machine
│   └── config/            # Environment URLs, feature flags, accessibility defaults
├── shared/
│   ├── ui/                # Accessible Tailwind primitives (Button, Modal, Toast, VirtualList)
│   ├── layouts/           # AuthLayout, AppShell (with persistent Mini-Player), RoomLayout
│   └── utils/             # Formatters, URL validators, reduced-motion & ARIA helpers
└── features/
    ├── auth/              # MOD-01: Login, Register, Verify Email, Reset Password, MFA, Legal
    ├── profile/           # MOD-02: Profile view/edit, Avatar upload, Privacy & Accessibility settings
    ├── discovery/         # MOD-03: Search bar, Filters, Trending feeds, Live Room Directory
    ├── player/            # MOD-04: Persistent Mini-Player, Provider Linking, Attribution badges
    ├── playlists/         # MOD-05: Library, Playlist editor/reorder, Collaborators, Queue-to-Room
    ├── rooms/             # MOD-06: Room creation, Stage/Embed container, Queue, Participant roster, Host controls
    ├── chat/              # MOD-07: Room chat stream, Smart auto-scroll, Emoji reactions, Replies, Slow-mode UX
    ├── social/            # MOD-08: Friends/Follows, Search, Presence badges, Room invites, Block list
    ├── notifications/     # MOD-09: Notification bell, Drawer, Preferences
    └── moderation/        # MOD-10: Report modal, Moderator review queue, Admin config (ROLE-05/06)
```

---

## 3. Routing Strategy & Page Organization

### 3.1 Route Guards & Access Policy (`CLQ-001`, `user-roles.md`)
- **Public / Guest Routes (`ROLE-01`):**
  - `/` (Landing Page), `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`
  - `/legal/terms`, `/legal/privacy`, `/legal/dmca` (`FR-AUTH-013`)
  - `/auth/oauth/callback` (OIDC/OAuth completion handler)
  - *Behavior:* Authenticated users visiting `/login` or `/register` are redirected to `/discover` (`user-roles.md`). Unauthenticated visitors hitting deep links (e.g., `/rooms/join/:code`, `/rooms/:roomId`, or `/playlists/:id`) are redirected to `/login?redirect=<encoded_path>` (`FR-SOC-007`).
- **Protected User Routes (`ROLE-02`+, wrapped in Persistent `AppShell`):**
  - `/discover` — Trending music, genre categories, community playlists, live public & friends-only room directory (`FR-DISC-001`–`007`).
  - `/search` — Unified catalog & user search (`FR-DISC-001`, `FR-SOC-002`).
  - `/playlists` & `/playlists/:playlistId` — Library, creation, track reordering, visibility, sharing (`MOD-05`).
  - `/rooms/new`, `/rooms/join/:code` (resolves shareable invite code via `GET /api/v1/rooms/by-code/:code`), and `/rooms/:roomId` — Room creation and live Listening/Watch-Together experience (`MOD-06` + `MOD-07`).
  - `/profile/:handle` — Public/friends-only profile view (`FR-PROF-005`).
  - `/social` — Friends/followers, pending requests, blocked users (`MOD-08`).
  - `/settings` — Profile edit, account security (password/email change, MFA, active sessions, data export, account deletion), linked music providers, privacy, playback/accessibility preferences (`MOD-01`, `MOD-02`, `MOD-04`, `MOD-09`).
- **Restricted Staff Routes (`ROLE-05` / `ROLE-06` Guarded):**
  - `/moderation` — Abuse report queue & enforcement tools (`ROLE-05`/`ROLE-06`, `FR-MODR-002`, `003`).
  - `/admin` — Feature flags, provider toggles, global limits, staff role assignment (`ROLE-06`, `FR-MODR-004`).

### 3.2 Persistent `AppShell` & Mini-Player Continuity (`FR-PLAY-006`)
- The `AppShell` wraps all protected routes and mounts two long-lived singletons outside route `<Outlet />`:
  1. **`MediaPlayerHost`:** Houses active SDK instances (Spotify Web Playback SDK / YouTube IFrame / Audio Preview) and the persistent **Mini-Player** bar so navigating between `/discover`, `/playlists`, and `/profile/:handle` never interrupts playback.
  2. **`RealtimeBridge`:** Maintains the authenticated Socket.IO connection for live friend presence, room notifications, and active room synchronization.

---

## 4. Component Organization & Media Playback Adapters

### 4.1 Component Hierarchy Principles
- **Dumb UI Primitives (`shared/ui`):** Zero business logic; built with WCAG 2.1 AA keyboard navigation, focus traps, ARIA live regions (for chat & sync status), and Tailwind dark/light theme tokens (`NFR-USAB-002`, `FR-PROF-007`).
- **Feature Containers (`features/*`):** Connect state hooks/queries to presentational views.
- **Responsive Watch-Together Layout (`NFR-USAB-001`):**
  - *Desktop (≥ 1024 px):* Two-column stage (Left: Video Embed/Album Art + Transport/Sync Controls + Queue Tabs; Right: Live Chat + Participant Roster).
  - *Mobile (360 px–767 px):* Sticky top video/player stage + swipeable/tabbed bottom panel (`Chat` | `Queue` | `People`) with zero horizontal overflow.

### 4.2 Unified Client Playback Adapter Pattern (`MOD-04`, `NFR-PORT-003`, `AD-004b`)
All media playback runs behind a provider-independent TypeScript interface `IPlaybackAdapter` (`AD-004b`) so no single external audio/video vendor is hard-coupled to the room sync controller:
- **`load(mediaRef, startPositionMs)`**
- **`play()` / `pause()` / `seek(positionMs)` / `setVolume(0..1)`**
- **`getCurrentPositionMs()`**
- **Events emitted:** `onReady`, `onStateChange`, `onBuffering`, `onEnded`, `onAutoplayBlocked`, `onError`

Candidate browser adapters (all subject to provider developer policies and licensing verification per `AD-004b`):
1. **`JamendoAudioAdapter` / `HtmlAudioAdapter` (`EXT-001` dev candidate):** Plays Jamendo/licensed streams or permitted preview audio during development subject to track licensing (`AD-004b`, `CLQ-005`).
2. **`SpotifySdkAdapter` (`EXT-001` policy-gated):** Wraps Spotify Web Playback SDK strictly subject to Spotify Developer Policy and user Premium entitlement (`TC-002`); detects mobile EME incompatibility (`NFR-PORT-002`).
3. **`YouTubeIframeAdapter` (`EXT-002` policy-gated):** Wraps YouTube IFrame Player API strictly subject to YouTube Terms of Service; supports local fullscreen, captions, and quality (`FR-PLAY-009`) and detects ad-induced pause/drift (`TC-004`).
4. **`VimeoAdapter` (`EXT-002` policy-gated):** Wraps Vimeo Player SDK for supported embeds.

*(Note: Final production audio provider selection remains pending licensing verification per `AD-004b`; commercial streaming or synchronized playback permissions are never assumed without verification.)*

### 4.3 Client Autoplay & Sync UX (`TC-003`, `NFR-USAB-003`)
- If browser autoplay blocks unmuted playback on room join or track advance, `IPlaybackAdapter` emits `onAutoplayBlocked`, transitioning the UI to a prominent **"Click to Join Audio / Sync Playback"** overlay while keeping chat active.
- Room stage always shows a live sync pill: `Synced` | `Resyncing...` | `Buffering` | `Preview Mode` | `Unavailable in Region` (`FR-PLAY-007`).

---

## 5. State Management Strategy

State is cleanly partitioned into **three categories** to avoid over-fetching or synchronization bugs:

| State Category | Mechanism | Owned Data | Lifecycle |
| :--- | :--- | :--- | :--- |
| **1. Server Cache State** | TanStack Query (React Query) | Profiles, Discovery feeds, Search results, Playlists, Notification list, Moderation queue | Cached with stale-while-revalidate, optimistic updates for likes/playlist reorder, invalidated on mutations/Socket events. |
| **2. Real-Time & Playback Store** | Lightweight Client Store (Zustand) | `authSession` (access token in memory + user summary), `activePlayback` (solo vs room mode, track, position, volume, autoplay state), `activeRoom` (settings, authoritative sync state, queue, participants, chat window, typing users) | Updated instantaneously by Socket.IO events and local player telemetry. |
| **3. Persistent Local UI Preferences** | Store + `localStorage` (synced with `FR-PROF-007`) | Theme (dark/light), default volume, reduced-motion override, captions toggle | Synced to server profile preferences on login. |

---

## 6. API Communication Layer & Authentication Flow

### 6.1 REST API Client (`core/api`)
- Base URL: `/api/v1` (configured via build env, proxied/CORS-protected).
- **Credentials Policy:** `withCredentials: true` so the `HttpOnly` Refresh Token cookie (`NFR-SEC-003`) is sent exclusively to `/api/v1/auth/*` endpoints; short-lived JWT **Access Token** is kept **in React memory only** (never in `localStorage` or `sessionStorage`, mitigating XSS token theft). Cookie-backed `POST /api/v1/auth/refresh` and `/logout` attach `X-CSRF-Protection: 1` for CSRF hardening.
- **Silent Refresh Interceptor:**
  1. On `401 Unauthorized` (expired access token), a single-flight mutex queues concurrent failed requests and calls `POST /api/v1/auth/refresh`.
  2. If refresh succeeds, the new in-memory access token updates the HTTP client and Socket.IO auth payload, then replays queued requests.
  3. If refresh fails (revoked/expired), client clears state, disconnects Socket.IO, and redirects to `/login`.
- **Error Normalization:** Maps backend canonical error envelopes (`{ code, message, fieldErrors, correlationId }`) to accessible inline form errors or toast alerts.

### 6.2 Authentication & Provider Linking Flows (`UJ-001`, `UJ-002`)
1. **Standard Login / Registration:** Submits credentials over TLS → if MFA is required (`FR-AUTH-009`), transitions to TOTP form submitting `mfaChallengeToken` + code to `POST /api/v1/auth/mfa/verify` → receives in-memory Access Token + `HttpOnly` Refresh cookie → fetches `GET /api/v1/auth/me` → initializes `SocketManager`.
2. **OAuth Social Sign-In (`FR-AUTH-003`):** Navigates to `/api/v1/auth/oauth/:provider` → backend handles PKCE + `state` → redirects to `/auth/oauth/callback` → triggers silent refresh to obtain memory Access Token.
3. **External Media Provider Linking (`FR-PLAY-001`):** Triggered from Settings or Player prompt → redirects/opens OAuth flow at `/api/v1/integrations/:provider/connect` → backend stores encrypted provider tokens → frontend refreshes `/integrations/status`.
4. **Logout (`FR-AUTH-006`):** Calls `POST /api/v1/auth/logout` → leaves active room cleanly, disconnects Socket.IO, stops active `IPlaybackAdapter`, clears in-memory state and Query cache.

### 6.3 Socket.IO Client Manager (`core/realtime`)
- Connects on authentication with `{ auth: { token: accessToken } }` over WSS (`NFR-SEC-001`).
- **Auto-Reconnect & Catch-Up (`NFR-AVAIL-003`):** Uses Socket.IO exponential backoff (`1s` → `2s` → `5s` max). On `reconnect`, automatically re-emits `room:join` for `activeRoomId` to re-fetch authoritative playback state (`FR-ROOM-008`) and missed chat window (`FR-CHAT-006`).
- **Client Sync Timer:** During active room playback, a 1-second tick compares `adapter.getCurrentPositionMs()` against `calculateExpectedPosition(authoritativeState, serverClockOffset)`. If drift exceeds `1,500 ms` (`NFR-PERF-004`), triggers `adapter.seek(expectedPos)` with a cooldown guard to prevent seek loops.
