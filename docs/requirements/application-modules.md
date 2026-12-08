# Application Modules Specification

**Document ID:** `REQ-DOC-MODS-001`  
**Phase:** Phase 1 — Requirement Analysis  
**Status:** Approved (Baseline v1.0 — Audit Corrections & Defaults Applied)  
**Related Documents:**
- [requirements.md](./requirements.md)
- [user-roles.md](./user-roles.md)
- [functional-requirements.md](./functional-requirements.md)
- [non-functional-requirements.md](./non-functional-requirements.md)

---

## 1. Overview

This document decomposes the **Social Music and Watch-Together** web application into cohesive, modular functional domains. Each module defines its business purpose, responsibilities, mapped user roles, conceptual domain entities (without prescribing database schemas or physical architecture), external dependencies, inter-module boundaries, and requirement traceability.

---

## 2. Module Summary Table

| Module ID | Code | Module Name | Classification | Primary Roles |
| :--- | :--- | :--- | :--- | :--- |
| `MOD-01` | `AUTH` | Authentication & Account Management | Confirmed | `ROLE-01`, `ROLE-02` |
| `MOD-02` | `PROF` | User Profiles & Preferences | Confirmed | `ROLE-02` |
| `MOD-03` | `DISC` | Music Discovery & Catalog Search | Confirmed | `ROLE-02` (`ROLE-01` TBD) |
| `MOD-04` | `PLAY` | Legal Media Playback & External Integrations | Confirmed | `ROLE-02`, `ROLE-03` |
| `MOD-05` | `PLST` | Playlist Management | Confirmed | `ROLE-02` |
| `MOD-06` | `ROOM` | Listening Rooms & Watch-Together Synchronization | Confirmed | `ROLE-02`, `ROLE-03`, `ROLE-04` |
| `MOD-07` | `CHAT` | Real-Time Chat & Reactions | Confirmed | `ROLE-02`, `ROLE-03`, `ROLE-04` |
| `MOD-08` | `SOC` | Social Graph & User Interactions | Confirmed | `ROLE-02` |
| `MOD-09` | `NOTIF` | Notifications & Activity Feed | Assumption (`ASM-007`) | `ROLE-02`, `ROLE-03` |
| `MOD-10` | `MODR` | Trust, Safety, Moderation & Administration | Assumption (`ASM-003`, `ASM-004`) | `ROLE-02`, `ROLE-05`, `ROLE-06` |

---

## 3. Detailed Module Specifications

### 3.1 `MOD-01`: Authentication & Account Management (`AUTH`)
- **Purpose:** Manage user identity, onboarding, credential security, session lifecycle, and account recovery.
- **Core Capabilities:**
  - Email/password registration and login (`FR-AUTH-001`, `FR-AUTH-002`).
  - Optional third-party OAuth/OIDC sign-in (`FR-AUTH-003`).
  - Email verification and password reset flows (`FR-AUTH-004`, `FR-AUTH-005`).
  - Session management, logout, and active session revocation (`FR-AUTH-006`, `FR-AUTH-007`).
  - Account deactivation/deletion with GDPR/privacy compliance (`FR-AUTH-008`).
  - Credential update (authenticated password/email change) & multi-factor authentication (MFA) support (`FR-AUTH-009`, `FR-AUTH-010`, `FR-AUTH-011`).
  - Personal data export & public legal notices (`FR-AUTH-012`, `FR-AUTH-013`).
- **Conceptual Domain Entities:** Account, Credential, Verification Token, User Session, Linked Identity.
- **External Dependencies:** `EXT-003` (OAuth/OIDC Providers), `EXT-005` (Transactional Email Service).
- **Inter-Module Touchpoints:** Supplies authenticated identity context to all modules; triggers `MOD-02` profile initialization upon registration; enforces account suspension flags from `MOD-10`.
- **Mapped Requirements:** `FR-AUTH-001` to `FR-AUTH-013`; `NFR-SEC-001` to `NFR-SEC-005`, `NFR-SEC-008`; `NFR-PRIV-001`, `NFR-PRIV-004`, `NFR-PRIV-005`, `NFR-PRIV-006`.

---

### 3.2 `MOD-02`: User Profiles & Preferences (`PROF`)
- **Purpose:** Enable users to customize their public identity, showcase musical tastes, and control privacy and playback preferences.
- **Core Capabilities:**
  - Profile creation and editing (display name, unique handle/username, bio, avatar image) (`FR-PROF-001`, `FR-PROF-002`).
  - Musical taste tags / favorite genres / pinned tracks or playlists (`FR-PROF-003`).
  - Profile visibility and activity-sharing privacy controls (`FR-PROF-004`).
  - Public profile viewing (respecting blocks and privacy settings) (`FR-PROF-005`).
  - Personal listening/watch statistics and recent history (`FR-PROF-006`).
  - Notification and UI/accessibility preferences (`FR-PROF-007`).
- **Conceptual Domain Entities:** User Profile, Avatar Asset, Music Preference Tag, Privacy Setting, Listening History Entry.
- **External Dependencies:** `EXT-006` (Media Asset Storage for user avatars).
- **Inter-Module Touchpoints:** Consumed by `MOD-06`, `MOD-07`, and `MOD-08` to display user identity; reads block lists from `MOD-08`.
- **Mapped Requirements:** `FR-PROF-001` to `FR-PROF-007`; `NFR-PRIV-002`, `NFR-PRIV-006`, `NFR-SEC-007`, `NFR-USAB-003`.

---

### 3.3 `MOD-03`: Music Discovery & Catalog Search (`DISC`)
- **Purpose:** Provide unified search, browsing, and personalized discovery of legal music tracks, artists, albums, public playlists, and supported watch-together media.
- **Core Capabilities:**
  - Unified search across integrated external music/media catalogs (`FR-DISC-001`).
  - Filtering by media type (track, artist, album, playlist, video), genre, or provider (`FR-DISC-002`).
  - Curated/trending discovery feeds (popular tracks, genres, active public rooms) (`FR-DISC-003`, `FR-DISC-004`).
  - Media detail views with metadata, attribution, and provider availability indicators (`FR-DISC-005`).
  - Personalized recommendations based on user preferences/history (`FR-DISC-006` — Assumption).
  - Live public listening/watch room directory discovery (`FR-DISC-007`).
- **Conceptual Domain Entities:** Media Item Reference (external ID, provider, metadata), Search Query, Discovery Feed, Room Listing Summary.
- **External Dependencies:** `EXT-001` (Music Provider APIs), `EXT-002` (Watch-Together Media Provider APIs).
- **Inter-Module Touchpoints:** Feeds media references to `MOD-04` (Playback), `MOD-05` (Playlists), and `MOD-06` (Room Queues); surfaces public rooms from `MOD-06`.
- **Mapped Requirements:** `FR-DISC-001` to `FR-DISC-007`; `NFR-PERF-002`, `NFR-SCAL-004`, `NFR-AVAIL-002`, `NFR-COMP-002`.

---

### 3.4 `MOD-04`: Legal Media Playback & External Integrations (`PLAY`)
- **Purpose:** Integrate legally authorized music streaming SDKs/APIs and watch-together video embed players while strictly honoring provider licensing, DRM, attribution, and entitlement rules.
- **Core Capabilities:**
  - Link and unlink external media provider accounts via OAuth (`FR-PLAY-001`).
  - Validate user playback entitlements (e.g., premium vs. free tier, 30s preview fallback, regional availability) (`FR-PLAY-002`, `FR-PLAY-003`).
  - Render compliant embedded/SDK players for audio and supported watch-together video, including URL validation and local viewer controls (`FR-PLAY-004`, `FR-PLAY-009`).
  - Standard solo transport controls (play, pause, seek, volume, mute, next/previous, shuffle/repeat) (`FR-PLAY-005`).
  - Persistent mini-player across route navigation (`FR-PLAY-006`).
  - Graceful error handling for unplayable/geo-blocked/unavailable tracks or expired tokens (`FR-PLAY-007`).
  - Provider branding and legal attribution display (`FR-PLAY-008`).
- **Conceptual Domain Entities:** Provider Connection, OAuth Token Reference, Playback Session, Entitlement Status, Media Player Adapter.
- **External Dependencies:** `EXT-001` (Music SDKs/APIs), `EXT-002` (Video Embed APIs).
- **Inter-Module Touchpoints:** Controlled directly by user in solo mode or driven by synchronized room state from `MOD-06`; receives items from `MOD-03` and `MOD-05`.
- **Mapped Requirements:** `FR-PLAY-001` to `FR-PLAY-009`; `NFR-COMP-001` to `NFR-COMP-004`, `NFR-SCAL-004`, `NFR-AVAIL-002`, `NFR-SEC-006`, `NFR-PORT-002`, `NFR-PORT-003`.

---

### 3.5 `MOD-05`: Playlist Management (`PLST`)
- **Purpose:** Enable users to organize, curate, reorder, collaborate on, and share playlists of legally supported media references.
- **Core Capabilities:**
  - Create, rename, describe, set cover image, and delete playlists (`FR-PLST-001`, `FR-PLST-002`).
  - Add, remove, and reorder tracks/media items within playlists (`FR-PLST-003`).
  - Configure playlist visibility (private, friends-only, public) (`FR-PLST-004`).
  - Search/filter within personal and public playlists (`FR-PLST-005`).
  - Import/export or sync playlists with linked external providers (`FR-PLST-006` — Assumption/Clarification `CLQ-006`).
  - Collaborative playlists with invited contributors (`FR-PLST-007` — Assumption/Clarification `CLQ-007`).
  - Load/push a playlist directly into solo playback or a listening room queue (`FR-PLST-008`).
- **Conceptual Domain Entities:** Playlist, Playlist Item, Playlist Collaborator, Playlist Visibility Rule.
- **External Dependencies:** `EXT-001`/`EXT-002` (for metadata validation and optional external sync), `EXT-006` (custom playlist cover art).
- **Inter-Module Touchpoints:** Feeds `MOD-04` and `MOD-06`; respects `MOD-08` social/friend visibility and blocks.
- **Mapped Requirements:** `FR-PLST-001` to `FR-PLST-008`; `NFR-PERF-002`, `NFR-SCAL-003`, `NFR-PRIV-002`, `NFR-COMP-004`.

---

### 3.6 `MOD-06`: Listening Rooms & Watch-Together Synchronization (`ROOM`)
- **Purpose:** Provide shared real-time virtual rooms where users listen to music or watch supported media together with synchronized playback state and shared queue management.
- **Core Capabilities:**
  - Create and configure rooms (name, topic/genre, mode: Music Listening / Watch-Together, visibility: Public / Friends-Only / Private Invite-Only, max participants) (`FR-ROOM-001`, `FR-ROOM-002`).
  - Generate and validate shareable invite links or room codes (`FR-ROOM-003`).
  - Join/leave rooms and display real-time participant presence list (`FR-ROOM-004`).
  - Authoritative Host playback state broadcasting (play, pause, seek, track/video change, playback rate) (`FR-ROOM-005`).
  - Client-side playback synchronization and drift correction (`FR-ROOM-006`).
  - Shared room queue management (add, remove, reorder, up-next, optional collaborative mode/voting) (`FR-ROOM-007`).
  - Late-joiner state catch-up and reconnection resynchronization (`FR-ROOM-008`).
  - Participant admission/approval (optional waiting room/lock) and room moderation (kick, ban, mute) (`FR-ROOM-009`, `FR-ROOM-010`).
  - Co-host delegation and Host ownership transfer (`FR-ROOM-011` — Assumption).
  - Room closure, idle timeout handling, and host-disconnect policy (`FR-ROOM-012`).
- **Conceptual Domain Entities:** Room, Room Settings, Room Participant, Room Queue Item, Authoritative Playback State (media ref, status, timestamp, epoch), Room Ban/Invite.
- **External Dependencies:** `EXT-004` (Real-Time Transport), `EXT-001`/`EXT-002` (Media Playback SDKs via `MOD-04`).
- **Inter-Module Touchpoints:** Drives `MOD-04` player state; hosts `MOD-07` chat; checks `MOD-08` friendships/blocks; sends invites via `MOD-09`; surfaced in `MOD-03` room directory.
- **Mapped Requirements:** `FR-ROOM-001` to `FR-ROOM-012`; `NFR-PERF-003`, `NFR-PERF-004`, `NFR-SCAL-001` to `NFR-SCAL-003`, `NFR-AVAIL-003`, `NFR-COMP-003`, `NFR-SEC-004`.

---

### 3.7 `MOD-07`: Real-Time Chat & Reactions (`CHAT`)
- **Purpose:** Enable real-time text messaging, reactions, and social engagement inside listening and watch-together rooms (and optionally direct messaging).
- **Core Capabilities:**
  - Send and receive real-time text messages in room chat (`FR-CHAT-001`).
  - Send lightweight emoji reactions / floating reactions synced with room moments (`FR-CHAT-002`).
  - System event messages in chat (user joined/left, track changed, host transferred) (`FR-CHAT-003`).
  - Typing indicators and message delivery timestamps (`FR-CHAT-004`).
  - Message reply/mention support (`FR-CHAT-005`).
  - Bounded chat history retrieval on room join (`FR-CHAT-006`).
  - Room-level chat moderation (delete message, mute user, slow mode, profanity/spam rate limiting) (`FR-CHAT-007`).
  - Direct Messaging (1:1 or friend chat) (`FR-CHAT-008` — Assumption/Clarification `CLQ-011`).
- **Conceptual Domain Entities:** Chat Message, Emoji Reaction, Room Chat Channel, Mute State, Direct Message Thread (TBD).
- **External Dependencies:** `EXT-004` (Real-Time Transport), `EXT-007` (Content/Profanity Filtering — Assumed).
- **Inter-Module Touchpoints:** Bound to `MOD-06` room lifecycle; filters messages from blocked users in `MOD-08`; feeds reported messages to `MOD-10`.
- **Mapped Requirements:** `FR-CHAT-001` to `FR-CHAT-008`; `NFR-PERF-005`, `NFR-SEC-007`, `NFR-USAB-004`.

---

### 3.8 `MOD-08`: Social Graph & User Interactions (`SOC`)
- **Purpose:** Allow users to build social connections, discover peers with shared tastes, invite friends to rooms, and manage safety boundaries.
- **Core Capabilities:**
  - Follow / unfollow users and/or bidirectional friend requests (`FR-SOC-001`, `CLQ-012`).
  - Search users by username or display name (`FR-SOC-002`).
  - View follower/following or friends lists and mutual connections (`FR-SOC-003`).
  - View online/listening presence status (e.g., "Listening to X in Room Y", subject to privacy controls) (`FR-SOC-004`).
  - Send direct room invitations to connected users (`FR-SOC-005`).
  - Like/favorite public playlists or react to friend listening activity (`FR-SOC-006`).
  - Share external links to profiles, playlists, or public rooms (`FR-SOC-007`).
  - Block and unblock users (severing interaction, hiding chat/presence, preventing invites) (`FR-SOC-008`).
- **Conceptual Domain Entities:** Follow Relationship, Friend Request, User Block, Presence Status, Room Invitation, Playlist Like.
- **External Dependencies:** None mandatory (uses `EXT-004` for real-time presence updates).
- **Inter-Module Touchpoints:** Enforces block/visibility rules across `MOD-02`, `MOD-05`, `MOD-06`, `MOD-07`; emits social events to `MOD-09`.
- **Mapped Requirements:** `FR-SOC-001` to `FR-SOC-008`; `NFR-PRIV-002`, `NFR-PRIV-003`.

---

### 3.9 `MOD-09`: Notifications & Activity Feed (`NOTIF`) — *Assumed Supporting Module*
- **Purpose:** Keep users informed of social interactions, room invitations, and important account/moderation events in real time and asynchronously.
- **Core Capabilities:**
  - In-app notification center (unread badge, mark read/unread, clear) (`FR-NOTIF-001`).
  - Trigger notifications for room invites, friend/follow events, playlist collaboration invites, and host promotions (`FR-NOTIF-002`).
  - Per-category notification preference controls (`FR-NOTIF-003`).
  - Optional email/web-push alerts for offline critical events (`FR-NOTIF-004` — Assumption).
- **Conceptual Domain Entities:** Notification, Notification Preference, Delivery Channel.
- **External Dependencies:** `EXT-004` (Real-Time Push), `EXT-005` (Email Service).
- **Inter-Module Touchpoints:** Subscribes to domain events from `MOD-01`, `MOD-05`, `MOD-06`, `MOD-08`, `MOD-10`; respects preferences in `MOD-02`.
- **Mapped Requirements:** `FR-NOTIF-001` to `FR-NOTIF-004`; `NFR-PERF-005`, `NFR-PRIV-002`.

---

### 3.10 `MOD-10`: Trust, Safety, Moderation & Administration (`MODR`) — *Assumed Supporting Module*
- **Purpose:** Provide abuse reporting, community guideline enforcement, auditability, and platform-level operational governance.
- **Core Capabilities:**
  - User reporting workflow for abusive users, chat messages, rooms, or playlists (`FR-MODR-001`).
  - Moderation queue and case inspection (`FR-MODR-002`).
  - Enforcement actions (warnings, temporary mutes, room termination, account suspension/ban) (`FR-MODR-003`).
  - Platform configuration & provider toggle controls (`FR-MODR-004`).
  - Immutable security and moderation audit logging (`FR-MODR-005`).
- **Conceptual Domain Entities:** Abuse Report, Moderation Case, Enforcement Action, Audit Log Entry, Platform Configuration Flag.
- **External Dependencies:** `EXT-007` (Automated Content Filtering — Assumed).
- **Inter-Module Touchpoints:** Receives reports from `MOD-02`, `MOD-05`, `MOD-06`, `MOD-07`; enforces account/room restrictions in `MOD-01`, `MOD-06`, `MOD-07`.
- **Mapped Requirements:** `FR-MODR-001` to `FR-MODR-005`; `NFR-SEC-008`, `NFR-COMP-004`, `NFR-MAINT-003`.

---

## 4. Inter-Module Dependency Matrix

| Source Module | Depends On | Nature of Dependency |
| :--- | :--- | :--- |
| `MOD-02` (`PROF`) | `MOD-01` (`AUTH`), `MOD-08` (`SOC`) | Requires authenticated user ID; checks block/privacy rules before exposing profile data. |
| `MOD-03` (`DISC`) | `MOD-04` (`PLAY`), `MOD-06` (`ROOM`) | Uses provider adapters for catalog search; lists active public rooms. |
| `MOD-04` (`PLAY`) | `MOD-01` (`AUTH`), `EXT-001`, `EXT-002` | Stores/uses user-linked provider OAuth tokens; renders legal playback SDKs. |
| `MOD-05` (`PLST`) | `MOD-01`, `MOD-03`, `MOD-08` | Ownership via auth; validates media items; enforces social visibility rules. |
| `MOD-06` (`ROOM`) | `MOD-01`, `MOD-02`, `MOD-04`, `MOD-05`, `MOD-08` | Auth identity, display profiles, drives `MOD-04` sync player, loads `MOD-05` playlists, enforces `MOD-08` blocks/friends. |
| `MOD-07` (`CHAT`) | `MOD-01`, `MOD-02`, `MOD-06`, `MOD-08` | Auth sender, avatar/name, room membership/mute state, hides blocked users. |
| `MOD-08` (`SOC`) | `MOD-01`, `MOD-02`, `MOD-06` | User identities, profile privacy settings, room invitation deep links. |
| `MOD-09` (`NOTIF`) | `MOD-01`, `MOD-02`, `MOD-06`, `MOD-08` | Delivers event alerts respecting user notification preferences. |
| `MOD-10` (`MODR`) | All Modules | Receives abuse reports; enforces account, chat, and room restrictions; logs audit events. |

---

## 5. Cross-Cutting / Platform-Wide NFR Traceability

All modules (`MOD-01`–`MOD-10`) are governed by the following cross-cutting non-functional requirements in addition to module-specific mappings above:
- **Performance & Scalability:** `NFR-PERF-001`, `NFR-SCAL-001`, `NFR-SCAL-002`, `NFR-SCAL-003`, `NFR-SCAL-004`
- **Availability & Durability:** `NFR-AVAIL-001`, `NFR-AVAIL-002`, `NFR-AVAIL-004`
- **Security & Privacy:** `NFR-SEC-001`, `NFR-SEC-002`, `NFR-SEC-003`, `NFR-SEC-004`, `NFR-SEC-005`, `NFR-SEC-007`, `NFR-SEC-008`, `NFR-SEC-009`, `NFR-PRIV-001`–`NFR-PRIV-006`
- **Usability, Compatibility & Maintainability:** `NFR-USAB-001`, `NFR-USAB-002`, `NFR-USAB-005`, `NFR-PORT-001`, `NFR-PORT-003`, `NFR-MAINT-001`, `NFR-MAINT-002`, `NFR-MAINT-003`, `NFR-MAINT-004`
