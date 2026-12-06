# Master Requirements Analysis Specification

**Project:** Original Social Music and Watch-Together Web Application  
**Document ID:** `REQ-DOC-MASTER-001`  
**Phase:** Phase 1 — Requirement Analysis  
**Status:** Draft (Awaiting Stakeholder Approval & Clarification Resolution)

---

## 1. Companion Documents Index

| Document | File | Purpose |
| :--- | :--- | :--- |
| **Master Requirements Analysis** | [requirements.md](./requirements.md) | Concept analysis, scope, user journeys, external dependencies, technical constraints, security/privacy overview, assumptions, and open clarifications. |
| **User Roles & RBAC** | [user-roles.md](./user-roles.md) | Human and contextual roles (`ROLE-01`–`ROLE-06`), capabilities, restrictions, and permission matrix. |
| **Application Modules** | [application-modules.md](./application-modules.md) | Logical domain decomposition (`MOD-01`–`MOD-10`), responsibilities, conceptual entities, and module dependencies. |
| **Functional Requirements** | [functional-requirements.md](./functional-requirements.md) | Detailed module-grouped functional requirements (`FR-*`) with classification, priority, and acceptance criteria. |
| **Non-Functional Requirements** | [non-functional-requirements.md](./non-functional-requirements.md) | Performance, sync, scalability, availability, security, privacy, legal compliance, usability, and maintainability requirements (`NFR-*`). |

---

## 2. Project Concept Analysis

### 2.1 Vision & Problem Statement
Music and media consumption is frequently a solitary experience across fragmented streaming platforms, while existing watch-party tools often lack integrated music discovery, persistent social identity, playlist curation, and legal multi-provider support in one cohesive web application.

This project aims to build an **original Social Music and Watch-Together web application** that unifies:
1. **Personal Music Identity & Curation:** User accounts, expressive musical profiles, discovery feeds, and personal/collaborative playlists.
2. **Legally Compliant Media Playback:** Integration exclusively with official, legally licensed music streaming APIs/SDKs and supported video/media embed providers (never hosting or pirating copyrighted files).
3. **Shared Real-Time Experiences:** Synchronized listening rooms and watch-together sessions where hosts and participants experience media in lockstep alongside real-time chat and reactions.
4. **Social Connectivity:** Discovering peers, following/friending users, viewing live listening presence (with privacy controls), and inviting friends into shared rooms.

### 2.2 Scope Definition

#### Confirmed In-Scope (Core Platform)
- User registration, login, credential recovery, and session management (`MOD-01`).
- User profile creation, customization, musical tastes, and privacy preferences (`MOD-02`).
- Music & supported media search, discovery feeds, and live public room directory (`MOD-03`).
- Solo and room-based playback via legally authorized external integrations (`MOD-04`).
- Playlist creation, editing, reordering, visibility management, and room queueing (`MOD-05`).
- Listening rooms and watch-together rooms with synchronized playback, shared queue, and participant controls (`MOD-06`).
- Real-time room chat, emoji reactions, and room chat moderation (`MOD-07`).
- User social graph (connections, search, presence, room invitations, likes, blocking) (`MOD-08`).

#### Assumed Supporting Scope (Requires Confirmation)
- In-app notification center and critical security email alerts (`MOD-09`, `ASM-007`).
- Trust, safety, abuse reporting, and moderation/admin governance (`MOD-10`, `ASM-003`, `ASM-004`).
- Collaborative playlists, external playlist import/export, 1:1 direct messaging, and room co-hosts (`CLQ-006`, `CLQ-007`, `CLQ-009`, `CLQ-011`).

#### Explicitly Out-of-Scope
- Hosting, uploading, transcoding, or restreaming copyrighted third-party audio/video files (`TC-001`, `NFR-COMP-001`).
- Native mobile applications (iOS/Android) or desktop Electron apps in initial web scope (responsive web only, `NFR-USAB-001`).
- Screen-sharing / WebRTC video-call streaming of copyrighted media or live audio/video camera streaming (unless explicitly requested later — `CLQ-008`).
- E-commerce, ticketing, or creator monetization/payout systems.

---

## 3. User Journeys (`UJ`)

### `UJ-001`: New User Registration, Onboarding & Profile Setup
- **Primary Actor:** `ROLE-01` Guest → `ROLE-02` Registered User
- **Mapped Requirements:** `FR-AUTH-001`, `FR-AUTH-004`, `FR-PROF-001`, `FR-PROF-002`, `FR-PROF-003`, `FR-PROF-004`, `NFR-PRIV-005`
- **Preconditions:** User has a valid email address and navigates to the platform web URL.
- **Main Flow:**
  1. User opens Registration, enters email, unique username, and compliant password, and accepts Terms/Privacy (`FR-AUTH-001`, `NFR-PRIV-005`).
  2. System creates account, initializes baseline profile (`FR-PROF-001`), and sends email verification (`FR-AUTH-004`).
  3. User verifies email via link and signs in (`FR-AUTH-002`).
  4. Onboarding prompts user to optionally upload an avatar, add a short bio, select favorite music genres (`FR-PROF-002`, `FR-PROF-003`), and confirm default activity privacy (`FR-PROF-004`).
  5. System lands user on the Discovery home view.
- **Alternate / Exception Flows:**
  - *A1 (OAuth Sign-In):* User registers via supported OAuth provider (`FR-AUTH-003`) and chooses a unique handle.
  - *E1 (Duplicate Email/Handle):* System prompts correction inline without creating duplicate accounts.

---

### `UJ-002`: Music Discovery, External Provider Linking & Solo Playback
- **Primary Actor:** `ROLE-02` Registered User
- **Mapped Requirements:** `FR-DISC-001`, `FR-DISC-003`, `FR-DISC-005`, `FR-PLAY-001`, `FR-PLAY-002`, `FR-PLAY-003`, `FR-PLAY-005`, `FR-PLAY-006`, `FR-PLAY-008`
- **Preconditions:** User is authenticated.
- **Main Flow:**
  1. User browses trending/genre feeds (`FR-DISC-003`) or searches for a track/artist (`FR-DISC-001`).
  2. User opens a track detail card showing provider attribution (`FR-DISC-005`, `FR-PLAY-008`) and clicks **Play**.
  3. If the track's provider requires user account authorization and is not yet linked, system guides user through OAuth provider linking (`FR-PLAY-001`).
  4. System validates user entitlement (`FR-PLAY-002`), initializes the official legal SDK player (`FR-PLAY-003`), and begins solo playback in the persistent mini-player (`FR-PLAY-005`, `FR-PLAY-006`).
- **Alternate / Exception Flows:**
  - *E1 (Free-Tier / Geo-Blocked Track):* System detects missing premium entitlement or regional restriction and offers permitted preview playback or alternative provider notice (`FR-PLAY-002`, `FR-PLAY-007`).
  - *E2 (Browser Autoplay Blocked):* UI presents a clear playback prompt (`TC-003`).

---

### `UJ-003`: Playlist Creation, Curation & Sharing
- **Primary Actor:** `ROLE-02` Registered User
- **Mapped Requirements:** `FR-PLST-001`, `FR-PLST-002`, `FR-PLST-003`, `FR-PLST-004`, `FR-PLST-008`, `FR-SOC-006`, `FR-SOC-007`
- **Preconditions:** User is authenticated.
- **Main Flow:**
  1. User navigates to Library → New Playlist, sets title, description, cover art, and visibility (`Public`, `Friends-Only`, or `Private`) (`FR-PLST-001`, `FR-PLST-004`).
  2. From search or discovery, user adds multiple tracks to the playlist (`FR-PLST-003`).
  3. User reorders tracks and optionally pins the playlist to their profile (`FR-PROF-003`).
  4. User copies a shareable link (`FR-SOC-007`) or loads the playlist into a listening room queue (`FR-PLST-008`).
- **Alternate / Exception Flows:**
  - *A1 (Collaborative Curation):* If enabled (`CLQ-007`), owner invites a friend as collaborator (`FR-PLST-007`).

---

### `UJ-004`: Creating and Hosting a Synchronized Listening Room
- **Primary Actor:** `ROLE-02` Registered User → `ROLE-03` Room Host
- **Mapped Requirements:** `FR-ROOM-001`, `FR-ROOM-002`, `FR-ROOM-003`, `FR-ROOM-005`, `FR-ROOM-007`, `FR-SOC-005`, `FR-ROOM-012`
- **Preconditions:** User is authenticated and has at least one usable playback integration/embed.
- **Main Flow:**
  1. User selects **Create Room**, chooses title, tags, mode (`Music Listening` or `Watch-Together`), visibility (`Public`, `Friends-Only`, `Private`), capacity, and queue policy (`FR-ROOM-001`, `FR-ROOM-002`).
  2. System creates the room, elevates the creator to `ROLE-03` Room Host, and generates an invite link (`FR-ROOM-003`).
  3. Host loads a track, video, or existing playlist (`FR-PLST-008`) into the room queue (`FR-ROOM-007`) and presses Play.
  4. System broadcasts authoritative playback state (`FR-ROOM-005`) and invites selected friends (`FR-SOC-005`).
  5. Host manages playback (pause, seek, skip), moderates chat/participants if needed (`FR-ROOM-010`, `FR-CHAT-007`), and ends or transfers the room when finished (`FR-ROOM-011`, `FR-ROOM-012`).
- **Alternate / Exception Flows:**
  - *E1 (Host Disconnect):* System holds room during grace period before auto-transferring to Co-Host or closing (`FR-ROOM-012`, `CLQ-010`).

---

### `UJ-005`: Joining a Room, Synchronized Watch-Together & Real-Time Chat
- **Primary Actor:** `ROLE-02` Registered User
- **Mapped Requirements:** `FR-DISC-004`, `FR-ROOM-004`, `FR-ROOM-006`, `FR-ROOM-008`, `FR-PLAY-004`, `FR-CHAT-001`, `FR-CHAT-002`, `FR-CHAT-006`, `NFR-PERF-003`, `NFR-PERF-004`
- **Preconditions:** User is authenticated; an active room exists (public or user holds valid invite).
- **Main Flow:**
  1. User discovers an active Watch-Together room in the directory (`FR-DISC-004`) or clicks an invite link/notification (`FR-ROOM-003`, `FR-NOTIF-002`).
  2. System verifies access permissions and room capacity, joins user to room presence (`FR-ROOM-004`), and loads bounded chat history (`FR-CHAT-006`).
  3. Late-joiner sync (`FR-ROOM-008`) loads the official video embed (`FR-PLAY-004`) and seeks to the current live timestamp; user clicks to confirm audio if browser blocks autoplay (`TC-003`).
  4. User watches media synchronized with Host actions (`FR-ROOM-005`, `FR-ROOM-006`) while exchanging real-time chat messages and emoji reactions (`FR-CHAT-001`, `FR-CHAT-002`).
- **Alternate / Exception Flows:**
  - *E1 (Network Drop):* Client auto-reconnects and resynchronizes (`NFR-AVAIL-003`).
  - *E2 (Track/Video Unavailable for Participant):* Participant sees unavailability notice (`FR-PLAY-007`) while remaining in chat.

---

### `UJ-006`: Social Connection, Activity Interaction & Safety Blocking
- **Primary Actor:** `ROLE-02` Registered User
- **Mapped Requirements:** `FR-SOC-001`, `FR-SOC-002`, `FR-SOC-004`, `FR-SOC-008`, `FR-PROF-005`, `FR-NOTIF-002`
- **Preconditions:** Two or more registered accounts exist.
- **Main Flow:**
  1. User searches for another listener (`FR-SOC-002`), views their public profile (`FR-PROF-005`), and sends a friend/follow connection (`FR-SOC-001`).
  2. Recipient receives notification (`FR-NOTIF-002`) and accepts.
  3. Connected users view each other's public listening presence (`FR-SOC-004`) and join each other's Friends-Only rooms.
- **Alternate / Exception Flows:**
  - *A1 (Blocking):* If a user encounters unwanted behavior, they block the user (`FR-SOC-008`), immediately severing the connection, hiding chat messages, and blocking future invitations/profile access.

---

### `UJ-007`: Reporting Abuse & Moderation Resolution *(Assumed Supporting Journey)*
- **Primary Actor:** `ROLE-02` Registered User, `ROLE-05` Platform Moderator
- **Mapped Requirements:** `FR-MODR-001`, `FR-MODR-002`, `FR-MODR-003`, `FR-MODR-005`
- **Main Flow:**
  1. User flags a chat message, room, playlist, or profile via Report (`FR-MODR-001`).
  2. Platform Moderator reviews the captured snapshot in the Moderation Queue (`FR-MODR-002`).
  3. Moderator issues an enforcement action (warning, room closure, or suspension) (`FR-MODR-003`), recorded in the audit trail (`FR-MODR-005`).

---

## 4. External Service Dependencies (`EXT`)

| Dependency ID | Service Category | Candidate Providers (TBD) | Purpose & Usage | Key Constraints / Risks | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `EXT-001` | **Legal Music Streaming APIs & Web Playback SDKs** | Spotify Web API + Web Playback SDK; Apple MusicKit JS; SoundCloud API; Deezer/Jamendo (for free/CC catalog) | Music catalog search (`MOD-03`), metadata, user library/playlist sync (`MOD-05`), and legal client-side audio playback (`MOD-04`). | Often requires users to hold paid subscriptions (e.g., Spotify Premium for full SDK playback); strict rate limits, region locks, and brand attribution rules. | Confirmed Category / Exact Providers TBD (`CLQ-003`) |
| `EXT-002` | **Watch-Together Media Embed Providers** | YouTube IFrame Player API; Vimeo Player SDK; Twitch Embed; Licensed/Public-Domain HLS/MP4 embeds | Search/validation and programmatic synchronized video playback (`play`, `pause`, `seekTo`, `getCurrentTime`) in `MOD-04`/`MOD-06`. | Creator-disabled embeds, ads desynchronizing playback across viewers, and YouTube API quota limits. | Confirmed Category / Exact Providers TBD (`CLQ-004`) |
| `EXT-003` | **OAuth 2.0 / OIDC Identity Providers** | Google, Spotify, Discord, Apple | Optional social login (`FR-AUTH-003`) and mandatory account linking for music SDKs (`FR-PLAY-001`). | Provider consent screen review, token expiration, and scope approval processes. | Assumed (`CLQ-002`) |
| `EXT-004` | **Real-Time Messaging & Sync Transport** | WebSocket server / managed pub-sub broker | Low-latency room playback state broadcast (`MOD-06`), chat/reactions (`MOD-07`), and live presence/notifications (`MOD-08`, `MOD-09`). | Connection scaling, horizontal state fan-out, and disconnect detection. | Confirmed Requirement (Implementation TBD in Design) |
| `EXT-005` | **Transactional Email Service** | SMTP / Email API (e.g., SES, Postmark, SendGrid) | Email verification (`FR-AUTH-004`), password resets (`FR-AUTH-005`), and security alerts (`FR-NOTIF-004`). | Deliverability, SPF/DKIM setup, and anti-spam throttling. | Assumed (`ASM-006`) |
| `EXT-006` | **Object Storage & Image CDN** | S3-compatible object storage + CDN | Storing user-uploaded avatars (`MOD-02`) and custom playlist cover images (`MOD-05`). *Never stores copyrighted audio/video.* | Malware/image validation, storage quotas, and DMCA takedown removal. | Assumed (`ASM-009`) |
| `EXT-007` | **Content / Profanity Moderation Service** | Automated text/URL filter or moderation API | Pre-filtering or flagging severe abuse/phishing links in room chat and profiles (`MOD-07`, `MOD-10`). | False positives across multi-language music titles vs. chat safety. | Assumed (`ASM-003`) |

---

## 5. Technical Constraints (`TC`)

| Constraint ID | Constraint Name | Description & Impact |
| :--- | :--- | :--- |
| `TC-001` | **No Self-Hosting or Proxying of Copyrighted Media** | Due to copyright and licensing law, the platform must **not** host, upload, cache raw streams, or restream copyrighted audio/video files. Playback must occur client-side directly from authorized provider SDKs/embeds (`NFR-COMP-001`). |
| `TC-002` | **Third-Party Subscription & Regional Entitlements** | Providers like Spotify restrict full-track Web Playback SDK streaming to Premium subscribers and enforce country availability. Users on free tiers or mismatched regions may experience limited previews or unplayable tracks inside shared rooms (`FR-PLAY-002`, `CLQ-005`). |
| `TC-003` | **Browser Autoplay & User-Gesture Policies** | Modern browsers (Chrome, Safari, Firefox) block unmuted audio/video autoplay prior to explicit user interaction. Late-joining a room or auto-advancing media requires a clear user gesture ("Join Audio / Enable Playback") before synchronized audio can play (`NFR-USAB-003`). |
| `TC-004` | **Network Latency, Clock Skew & Ad Desynchronization** | Client clocks differ and external video embeds (e.g., YouTube) may serve localized pre-roll/mid-roll ads to individual users, temporarily causing playback drift. Sync logic must rely on server-authoritative timestamps and handle temporary client buffering/ad delays gracefully (`NFR-PERF-004`). |
| `TC-005` | **External Provider API Quotas & Terms of Service** | Providers enforce strict API request quotas (e.g., YouTube Data API daily units, Spotify rate limits) and prohibit certain caching or commercial uses. Discovery and metadata lookups must use caching, rate throttling, and compliant attribution (`NFR-SCAL-004`, `NFR-COMP-002`). |
| `TC-006` | **Browser-Based Web Platform & Mobile SDK Limits** | Some third-party Web Playback SDKs (DRM/EME) have limited or unsupported behavior in specific mobile browsers (e.g., iOS Safari). Playback adapters must detect capabilities and provide graceful fallbacks (`NFR-PORT-002`). |
| `TC-007` | **Project Governance & Phase Separation** | Per project rules: strict separation between frontend and backend, no application code or database schema design during Phase 1, and explicit stakeholder approval before Phase 2. |

---

## 6. Security & Privacy Requirements Summary

Detailed verifiable requirements are cataloged in [non-functional-requirements.md](./non-functional-requirements.md) under `NFR-SEC-001`–`NFR-SEC-009` and `NFR-PRIV-001`–`NFR-PRIV-006`. Key pillars include:

1. **Identity & Credential Protection:** Strong salted password hashing (`NFR-SEC-002`), TLS 1.2+/1.3 everywhere (`NFR-SEC-001`), hardened `HttpOnly`/`Secure`/`SameSite` session handling (`NFR-SEC-003`), brute-force rate limiting (`NFR-SEC-005`), and mandatory MFA for privileged staff (`FR-AUTH-009`).
2. **Third-Party OAuth Token Safety:** Encrypted storage of external media provider tokens with PKCE and strict `state` validation, never leaked to client peers or logs (`NFR-SEC-006`).
3. **Strict Authorization & Anti-Abuse:** Server-side RBAC and ownership enforcement on every API and WebSocket message (`NFR-SEC-004`), preventing unauthorized host spoofing, room hijacking, or private playlist access.
4. **Input & Content Security:** XSS neutralization across chat/profiles, image upload magic-byte verification, CSP headers, and parameterized queries (`NFR-SEC-007`).
5. **Privacy by Design:** User-controlled visibility for profiles, playlists, rooms, and listening presence (`FR-PROF-004`, `NFR-PRIV-002`), strict PII masking (`NFR-PRIV-006`), user blocking (`FR-SOC-008`), and self-service account erasure (`FR-AUTH-008`, `NFR-PRIV-004`).

---

## 7. Confirmed Requirements vs. Assumptions Register

### 7.1 Summary of Confirmed Core Requirements
Directly mandated by the project concept:
- User registration, login, and account lifecycle (`MOD-01`, `FR-AUTH-001`, `FR-AUTH-002`, `FR-AUTH-006`).
- User profile creation and management (`MOD-02`, `FR-PROF-001`–`FR-PROF-005`).
- Music discovery and catalog search (`MOD-03`, `FR-DISC-001`–`FR-DISC-005`, `FR-DISC-007`).
- Legal music and watch-together playback via official integrations (`MOD-04`, `FR-PLAY-001`–`FR-PLAY-005`, `FR-PLAY-007`, `FR-PLAY-008`, `NFR-COMP-001`–`NFR-COMP-003`).
- Playlist creation and management (`MOD-05`, `FR-PLST-001`–`FR-PLST-004`, `FR-PLST-008`).
- Listening rooms and watch-together synchronization (`MOD-06`, `FR-ROOM-001`–`FR-ROOM-008`, `FR-ROOM-010`, `FR-ROOM-012`).
- Real-time chat and room chat moderation (`MOD-07`, `FR-CHAT-001`, `FR-CHAT-002`, `FR-CHAT-007`).
- Social connections and user interactions (`MOD-08`, `FR-SOC-001`–`FR-SOC-008`).

### 7.2 Assumptions Register (`ASM`)

| Assumption ID | Assumption Description | Impacted Items |
| :--- | :--- | :--- |
| `ASM-001` | Unauthenticated visitors (`ROLE-01`) are restricted to landing/auth pages until login (pending `CLQ-001`). | `ROLE-01`, `MOD-03`, `MOD-06` |
| `ASM-002` | Room Hosts can optionally delegate Co-Host/Room Moderator privileges (`ROLE-04`) to manage queue/chat. | `ROLE-04`, `FR-ROOM-011` |
| `ASM-003` | Basic trust & safety reporting and Platform Moderator enforcement (`ROLE-05`, `MOD-10`) are required for public social rooms. | `ROLE-05`, `MOD-10`, `FR-MODR-001`–`003` |
| `ASM-004` | Platform Administrator role (`ROLE-06`) and immutable audit logging are required for provider config and governance. | `ROLE-06`, `FR-MODR-004`, `FR-MODR-005`, `NFR-SEC-008` |
| `ASM-005` | Optional OAuth social sign-in is desirable alongside email/password auth. | `FR-AUTH-003`, `EXT-003` |
| `ASM-006` | Standard security hygiene (email verification, MFA for staff, session management, account deletion, security emails) is required. | `FR-AUTH-004`, `007`, `008`, `009`, `FR-NOTIF-004` |
| `ASM-007` | An in-app Notification Center (`MOD-09`) is needed to deliver room invites and friend/follow alerts. | `MOD-09`, `FR-NOTIF-001`–`003` |
| `ASM-008` | Quality-of-life discovery/library features (listening history, playlist track filtering, personalized recommendations, UI preferences) improve retention. | `FR-PROF-006`, `007`, `FR-DISC-006`, `FR-PLST-005` |
| `ASM-009` | Persistent mini-player, bounded chat history on join, system messages, replies, and typing indicators are expected in modern social music apps. | `FR-PLAY-006`, `FR-CHAT-003`–`006` |
| `ASM-010` | Hosts may want room locking / waiting-room admission controls for semi-private gatherings. | `FR-ROOM-009` |
| `ASM-011` | Quantitative MVP performance targets (≤300 ms sync broadcast, ≤1 s audio drift, ≤250 ms chat latency) reflect industry baselines. | `NFR-PERF-001`–`005`, `NFR-SCAL-003` |
| `ASM-012` | Operational baselines (99.5% uptime, daily backups, structured logging, API versioning) are appropriate for MVP. | `NFR-AVAIL-001`, `004`, `NFR-MAINT-002`–`004` |
| `ASM-013` | Minimum user age eligibility and Terms/Privacy consent are legally necessary at signup. | `NFR-PRIV-005` |
| `ASM-014` | WCAG 2.1 AA accessibility, reduced-motion safety, and full UTF-8 support are expected web standards. | `NFR-USAB-002`, `004`, `005` |

---

## 8. Missing Information & Clarifications Needed (`CLQ`)

The following unresolved questions require stakeholder input before finalizing Phase 2 (System Architecture & Design):

| Clarification ID | Question / Ambiguity | Impacted Requirements | Recommended Default (If Unspecified) |
| :--- | :--- | :--- | :--- |
| `CLQ-001` | **Guest Access:** Should unauthenticated visitors (`ROLE-01`) be allowed to browse public discovery feeds, public profiles, or view public rooms (read-only), or is login strictly required? | `ROLE-01`, `FR-DISC-001`–`004`, `FR-PROF-005` | Require login for rooms/playback/profiles; allow landing page + optional read-only preview of public room titles. |
| `CLQ-002` | **Authentication Methods:** Are email/password accounts mandatory, and which OAuth sign-in providers (Google, Spotify, Discord, Apple) are required at launch? | `FR-AUTH-001`, `FR-AUTH-003`, `EXT-003` | Email/password mandatory + Google and Spotify OAuth sign-in. |
| `CLQ-003` | **Primary Music Streaming Integrations:** Which exact legal music APIs/SDKs must be supported in MVP (e.g., Spotify, Apple Music, SoundCloud, Jamendo/royalty-free)? | `FR-PLAY-001`, `FR-PLAY-003`, `EXT-001` | Spotify Web API/SDK + at least one open/no-paywall provider (e.g., SoundCloud or Jamendo/YouTube Audio) so non-subscribers can participate. |
| `CLQ-004` | **Watch-Together Media Integrations:** Which exact video/media sources must "Watch supported media together" support (e.g., YouTube IFrame, Vimeo, Twitch, user-supplied public HLS/MP4 URLs)? | `FR-PLAY-004`, `FR-ROOM-001`, `EXT-002` | YouTube IFrame Player API (and optionally Vimeo) for MVP. |
| `CLQ-005` | **Non-Premium Participant Experience:** In a Spotify-powered room, how should participants without a Spotify Premium account be handled (30s preview fallback, listen-only chat participation, or room provider filter)? | `FR-PLAY-002`, `FR-PLAY-007`, `TC-002` | Allow joining room chat with clear "Preview / Connect Premium account for full sync playback" banner, or use universal-access embeds (e.g., YouTube) in mixed rooms. |
| `CLQ-006` | **External Playlist Import/Export:** Should users be able to import playlists from or export playlists to linked external accounts (e.g., Spotify)? | `FR-PLST-006` | Phase as Should/Could Have (one-way import from Spotify in MVP, or post-MVP). |
| `CLQ-007` | **Collaborative Playlists:** Should multiple users be able to co-edit a shared playlist? | `FR-PLST-007`, `ROLE-02` | Include in specification as Could Have; defer implementation if MVP timeline is tight. |
| `CLQ-008` | **Room Media Modes & Voice/Video Chat:** Can a single room mix music tracks and watch-together videos in the same queue, and is live microphone/webcam chat (WebRTC) excluded or desired? | `FR-ROOM-001`, `FR-CHAT-001` | Allow mixed or mode-selected rooms; exclude live mic/cam streaming in MVP (text chat + emoji reactions only). |
| `CLQ-009` | **Room Control Model:** Should room playback always be strictly Host-controlled, or should Hosts be able to assign Co-Hosts (`ROLE-04`) or enable democratic/collaborative queue & skip voting? | `ROLE-03`, `ROLE-04`, `FR-ROOM-002`, `FR-ROOM-007`, `FR-ROOM-011` | Host controls playback by default; Host can toggle collaborative queueing and promote Co-Hosts. |
| `CLQ-010` | **Host Disconnect Behavior:** When a Room Host unexpectedly loses connection or leaves, should the room close immediately, pause for a grace period, or auto-promote a Co-Host / longest-present user? | `FR-ROOM-012` | 3-minute reconnect grace period; auto-transfer to Co-Host if present, otherwise close cleanly after grace period. |
| `CLQ-011` | **Direct Messaging (1:1 Chat):** Is real-time chat scoped strictly to listening/watch rooms, or should 1:1 Direct Messaging between friends also be supported? | `FR-CHAT-008`, `MOD-07` | Room chat is MVP Must Have; 1:1 DMs marked Could Have / Phase 2 unless requested. |
| `CLQ-012` | **Social Connection Model:** Should user connections be asymmetric (`Follow`), symmetric (`Add Friend` with acceptance), or hybrid? | `FR-SOC-001`, `FR-SOC-003`, `MOD-08` | Mutual Friends (for private rooms/presence) or Follow + Mutual Friend detection. Confirm preferred UX. |
| `CLQ-013` | **Scale & Room Capacity Targets:** What are the expected concurrent users, peak active rooms, and maximum participants per room for initial launch? | `NFR-SCAL-001`, `NFR-SCAL-002` | Target 1,000 concurrent users, 100 active rooms, default cap 50 participants/room. |
| `CLQ-014` | **Moderation & Admin Scope:** Is a dedicated Moderator/Admin UI (`ROLE-05`, `ROLE-06`, `MOD-10`) required in the initial release, or only user-facing reporting/blocking + room host controls? | `ROLE-05`, `ROLE-06`, `MOD-10`, `FR-MODR-001`–`005` | Include user reporting/blocking in MVP + basic moderation review queue. |
| `CLQ-015` | **Target Jurisdiction & Regulatory Compliance:** Which regions/regulations apply (GDPR, CCPA, COPPA age threshold 13+ vs 16+) and are there specific data-residency requirements? | `NFR-PRIV-004`, `NFR-PRIV-005` | Design for GDPR/CCPA baseline (consent, export/erasure, 13+/16+ configurable age gate). |
