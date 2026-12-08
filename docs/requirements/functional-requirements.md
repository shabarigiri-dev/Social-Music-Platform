# Functional Requirements Specification

**Document ID:** `REQ-DOC-FR-001`  
**Phase:** Phase 1 — Requirement Analysis  
**Status:** Approved (Baseline v1.0 — Audit Corrections & Defaults Applied)  
**Related Documents:**
- [requirements.md](./requirements.md)
- [user-roles.md](./user-roles.md)
- [application-modules.md](./application-modules.md)
- [non-functional-requirements.md](./non-functional-requirements.md)

---

## 1. Conventions & Classification Legend

- **Requirement ID Format:** `FR-<MODULE_CODE>-<NNN>`
- **Classification:**
  - **Confirmed:** Directly derived from the project concept and core features.
  - **Assumption:** Standard capability inferred to satisfy usability, completeness, or operational integrity; references `ASM-xxx`.
  - **Needs Clarification:** Requires stakeholder decision on scope or behavior; references `CLQ-xxx`.
- **Priority (MoSCoW):** `Must Have` | `Should Have` | `Could Have`

---

## 2. `MOD-01`: Authentication & Account Management (`AUTH`)

### `FR-AUTH-001` — User Registration
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-01`
- **Description:** The system shall allow unauthenticated visitors to register a new account using a unique email address, unique username/handle, and password meeting baseline complexity rules (minimum 8 characters, checked against common breached passwords per NIST SP 800-63B).
- **Acceptance Criteria:**
  1. Registration form validates email format, username uniqueness/allowed characters (field-level feedback for public usernames), and minimum password requirements before submission.
  2. Duplicate email submissions enforce anti-enumeration: the registration form returns a generic confirmation notice while dispatching an informational security email to the existing address without creating a duplicate account.
  3. Upon successful submission of a new email, an unverified account is created and a verification email is dispatched (`FR-AUTH-004`).

### `FR-AUTH-002` — Email/Password Login
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-01`
- **Description:** The system shall allow registered users to authenticate using their email (or username) and password.
- **Acceptance Criteria:**
  1. Valid credentials establish an authenticated session and redirect the user to the authenticated home/discovery view.
  2. Invalid credentials return a generic authentication failure message without revealing whether the email/username exists.
  3. Suspended or banned accounts (`MOD-10`) are denied login with a status notice.

### `FR-AUTH-003` — Third-Party OAuth / Social Sign-In
- **Classification:** Assumption (`ASM-005`) / Needs Clarification (`CLQ-002`) | **Priority:** Should Have | **Actor:** `ROLE-01`
- **Description:** The system shall optionally allow users to register and log in using supported OAuth 2.0 / OIDC identity providers (e.g., Google, Spotify, Discord).
- **Acceptance Criteria:**
  1. Completing an OAuth flow creates a new account (prompting for username if needed) or signs into an existing linked account.
  2. Canceling or failing the OAuth consent flow returns the user cleanly to the login screen with a clear message.

### `FR-AUTH-004` — Email Verification
- **Classification:** Assumption (`ASM-006`) | **Priority:** Must Have | **Actor:** `ROLE-01`, `ROLE-02`
- **Description:** The system shall verify user email addresses via a time-limited single-use verification link or code sent to the registered email.
- **Acceptance Criteria:**
  1. Verification tokens expire after a configured TTL (default 24 hours) and are invalidated immediately upon use.
  2. Users can request a resend of the verification email subject to rate limiting.
  3. Unverified accounts may log in, update profile details, and browse/play solo, but are restricted from creating public rooms, sending room chat messages, or sending social/room invitations until email verification completes.

### `FR-AUTH-005` — Password Reset & Recovery
- **Classification:** Assumption (`ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-01`, `ROLE-02`
- **Description:** The system shall provide a self-service password reset workflow via registered email.
- **Acceptance Criteria:**
  1. Submitting the forgot-password form always displays a generic confirmation message regardless of whether the email exists.
  2. Reset links/tokens are single-use, cryptographically random, and expire within a short TTL (e.g., 15–60 minutes).
  3. Completing a password reset invalidates existing active sessions.

### `FR-AUTH-006` — Logout
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** The system shall allow authenticated users to log out of their current session, immediately terminating session validity.
- **Acceptance Criteria:**
  1. Clicking Log Out clears client session state, revokes the active refresh/session token server-side, and exits any active room presence cleanly.
  2. Subsequent requests using the terminated session are rejected with HTTP 401.

### `FR-AUTH-007` — Active Session Management
- **Classification:** Assumption (`ASM-006`) | **Priority:** Could Have | **Actor:** `ROLE-02`
- **Description:** The system shall allow users to view active login sessions/devices and revoke individual or all other sessions.
- **Acceptance Criteria:**
  1. Account settings display active sessions with approximate timestamp and device/browser label.
  2. Revoking a session invalidates its tokens immediately on next request.

### `FR-AUTH-008` — Account Deactivation & Deletion
- **Classification:** Assumption (`ASM-006`) / Privacy (`NFR-PRIV-004`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** The system shall allow users to request permanent deletion or deactivation of their account after re-authenticating.
- **Acceptance Criteria:**
  1. User must re-enter password (or re-verify OAuth) before confirming account deletion.
  2. Personal profile data, playlists, social links, and stored third-party OAuth tokens are deleted or anonymized per retention policy.
  3. Active rooms hosted by the user are closed or transferred prior to deletion.

### `FR-AUTH-009` — Multi-Factor Authentication (MFA)
- **Classification:** Assumption (`ASM-006`) | **Priority:** Should Have (Must Have for `ROLE-05`/`ROLE-06`) | **Actor:** `ROLE-02`, `ROLE-05`, `ROLE-06`
- **Description:** The system shall support optional TOTP-based MFA for standard users and enforce MFA for moderator and administrator accounts.
- **Acceptance Criteria:**
  1. Users can enable/disable TOTP MFA using an authenticator app and receive single-use backup recovery codes.
  2. Moderator/Admin login challenges cannot complete without valid second-factor verification.

### `FR-AUTH-010` — Authenticated Password Change
- **Classification:** Assumption (`ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Authenticated users shall be able to update their password from Account Settings by verifying their current password and supplying a compliant new password.
- **Acceptance Criteria:**
  1. Submitting an incorrect current password is rejected and logged as a security event (`NFR-SEC-008`).
  2. Updating the password revokes all other active sessions (`FR-AUTH-007`) and dispatches a critical security email alert (`FR-NOTIF-004`).

### `FR-AUTH-011` — Authenticated Email Address Update
- **Classification:** Assumption (`ASM-015`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Authenticated users shall be able to change their registered email address after re-authenticating and verifying ownership of the new email address.
- **Acceptance Criteria:**
  1. The previous email address remains active until the verification link sent to the new email is confirmed.
  2. Upon completion, a security notice is sent to the previous email address (`FR-NOTIF-004`).

### `FR-AUTH-012` — Personal Data Export
- **Classification:** Assumption (`ASM-006`) / Approved Default (`CLQ-015`) | **Priority:** Could Have | **Actor:** `ROLE-02`
- **Description:** Authenticated users shall be able to request a portable JSON export of their personal profile, preferences, social connections, and playlist metadata (`NFR-PRIV-004`).
- **Acceptance Criteria:**
  1. Export excludes sensitive internal credentials, hashed passwords, and encrypted third-party OAuth tokens.
  2. Requests are rate-limited to prevent abuse and scoped strictly to the requesting user.

### `FR-AUTH-013` — Public Legal Notices & DMCA Contact
- **Classification:** Assumption (`ASM-013`, `ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-01`, `ROLE-02`
- **Description:** The platform shall provide publicly accessible Terms of Service, Privacy Policy, and Copyright/DMCA Takedown Notice pages linked from registration and application footers.
- **Acceptance Criteria:**
  1. All legal pages are accessible without authentication (`ROLE-01`) and display effective dates.
  2. Registration enforces explicit acknowledgment of Terms and Privacy Policy (`NFR-PRIV-005`).

---

## 3. `MOD-02`: User Profiles & Preferences (`PROF`)

### `FR-PROF-001` — Profile Creation & Initialization
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Upon account registration, the system shall initialize a user profile containing at minimum username, display name, and default privacy settings, and guide the user through optional onboarding customization.
- **Acceptance Criteria:**
  1. Every newly registered user immediately has a resolvable profile record.
  2. First-time login offers (but allows skipping) avatar, bio, and favorite genre setup.

### `FR-PROF-002` — Profile Editing
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to update their display name, username/handle (subject to uniqueness), bio, and profile avatar image.
- **Acceptance Criteria:**
  1. Uploaded avatars are validated for supported image formats, maximum file size, and dimensions.
  2. Profile bio enforces maximum character length and sanitizes input against XSS.
  3. Saved changes reflect immediately across rooms, chat, and public profile views.

### `FR-PROF-003` — Musical Taste & Featured Content
- **Classification:** Confirmed | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to select favorite music genres/tags and pin favorite tracks or public playlists to their profile.
- **Acceptance Criteria:**
  1. Users can add/remove up to a configured limit of genre/mood tags.
  2. Users can pin/unpin public playlists or tracks; deleted or private items are automatically unpinned from public view.

### `FR-PROF-004` — Profile & Activity Privacy Settings
- **Classification:** Assumption (`ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to configure visibility of their profile, listening activity/currently playing status, and playlists (Public, Friends-Only, or Private).
- **Acceptance Criteria:**
  1. Setting listening activity to Private hides current track/room presence from all other users.
  2. Setting profile to Friends-Only restricts full profile details to approved connections (`MOD-08`).

### `FR-PROF-005` — Viewing User Profiles
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02` (`ROLE-01` TBD via `CLQ-001`)
- **Description:** Users shall be able to view another user's profile page displaying their public metadata, pinned playlists, mutual connections, and current public room status (if permitted).
- **Acceptance Criteria:**
  1. Blocked users (`FR-SOC-008`) cannot view the blocker's profile details or activity.
  2. Private fields are omitted server-side according to the target user's privacy settings.

### `FR-PROF-006` — Personal Listening & Watch History
- **Classification:** Assumption (`ASM-008`) | **Priority:** Could Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to view and clear their own recent listening and watch-together history on the platform.
- **Acceptance Criteria:**
  1. Recently played media items and joined rooms appear in chronological order visible only to the profile owner.
  2. Users can clear their history on demand.

### `FR-PROF-007` — User Playback & Accessibility Preferences
- **Classification:** Assumption (`ASM-008`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to save personal preferences for default audio volume, theme (light/dark), reduced motion, captions preference, and notification toggles.
- **Acceptance Criteria:**
  1. Preferences persist across sessions and devices for the authenticated account.
  2. Invalid preference values are rejected server-side without overwriting saved settings.

---

## 4. `MOD-03`: Music Discovery & Catalog Search (`DISC`)

### `FR-DISC-001` — Unified Media Search
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02` (`ROLE-01` TBD)
- **Description:** Users shall be able to search for music tracks, artists, albums, playlists, and supported watch-together videos across integrated external legal providers.
- **Acceptance Criteria:**
  1. Entering a query returns categorized results within target latency (`NFR-PERF-002`).
  2. Each result displays title, creator/artist, thumbnail, duration, and source provider badge.
  3. Empty or failed provider searches show clear non-crashing states and retry options.

### `FR-DISC-002` — Search Filtering & Sorting
- **Classification:** Confirmed | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to filter search results by media type (Track, Album, Artist, Playlist, Video) and integrated provider.
- **Acceptance Criteria:**
  1. Applying or clearing filters updates displayed results accurately without losing the query string.
  2. Combining media-type and provider filters returns strictly matching items or an empty-state message.

### `FR-DISC-003` — Curated & Trending Music Discovery Feeds
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** The platform shall present a Discovery view showcasing trending tracks, curated genre/mood categories, and popular community playlists.
- **Acceptance Criteria:**
  1. Discovery feed loads populated sections from integrated providers and platform-public playlists.
  2. Selecting a genre/category filters or navigates to matching music items.

### `FR-DISC-004` — Live Public Listening & Watch Room Directory
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to browse and filter currently active public listening and watch-together rooms.
- **Acceptance Criteria:**
  1. Directory displays room name, host, active participant count, current playing media title, media mode (Music/Watch-Together/Mixed), and tags.
  2. Directory supports filtering by mode, genre/tag, or availability (not full), and sorting by active listeners or newest.
  3. Private rooms are excluded from the public directory; Friends-Only rooms appear only to approved friends in a dedicated "Friends' Live Rooms" section (`FR-SOC-004`).

### `FR-DISC-005` — Media Item Detail & Attribution View
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Selecting a track, album, or video shall display full metadata, legal provider attribution, external deep-link, and quick actions (Play Solo, Add to Playlist, Add to Room Queue).
- **Acceptance Criteria:**
  1. Provider branding/attribution complies with provider developer terms (`NFR-COMP-002`).
  2. Unavailable/geo-restricted items clearly indicate why playback is disabled.

### `FR-DISC-006` — Personalized Recommendations
- **Classification:** Assumption (`ASM-008`) | **Priority:** Could Have | **Actor:** `ROLE-02`
- **Description:** The system shall suggest tracks, playlists, and public rooms based on the user's selected genres, listening history, and followed users.
- **Acceptance Criteria:**
  1. New users without history receive recommendations seeded from onboarding genre selections or global trending items.
  2. Recommendations refresh dynamically as user taste tags or playlist contents change and exclude items from blocked users.

### `FR-DISC-007` — Community Playlist Discovery
- **Classification:** Confirmed | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to search and browse public playlists created by other platform users.
- **Acceptance Criteria:**
  1. Only playlists with visibility set to Public appear in search/discovery results.
  2. Playlists owned by users who blocked the viewer (or vice versa) are excluded.

---

## 5. `MOD-04`: Legal Media Playback & External Integrations (`PLAY`)

### `FR-PLAY-001` — External Media Provider Account Linking
- **Classification:** Confirmed / Clarification (`CLQ-003`, `CLQ-004`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to connect and disconnect supported external music/media provider accounts (e.g., Spotify, Apple Music) via official OAuth authorization flows.
- **Acceptance Criteria:**
  1. Linking stores only authorized OAuth access/refresh tokens securely (`NFR-SEC-006`) and displays connected account status.
  2. Users can unlink a provider at any time, revoking/deleting stored tokens.
  3. Token expiration triggers automatic silent refresh or a clear prompt to reconnect.

### `FR-PLAY-002` — Playback Entitlement & Availability Verification
- **Classification:** Confirmed / Technical Constraint (`TC-002`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Before initiating full-track playback through a provider SDK, the system shall verify the user's provider connection, subscription entitlement (where required by the provider), and regional track availability.
- **Acceptance Criteria:**
  1. Users without required provider entitlement (e.g., free tier on a premium-only SDK) are clearly notified and offered permitted fallbacks (such as 30-second previews or alternative supported providers) if available (`CLQ-005`).
  2. Geo-blocked or removed tracks are skipped/flagged without crashing the player.

### `FR-PLAY-003` — Legal Audio Playback via Official SDKs
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** The platform shall play audio exclusively through legally authorized provider Web Playback SDKs, official embeds, or licensed preview streams — never by downloading, proxying, or self-hosting copyrighted audio files.
- **Acceptance Criteria:**
  1. Audio streams originate directly from the authorized provider endpoints via their official client SDK/embed.
  2. No raw copyrighted audio files are stored on or served from platform servers (`TC-001`, `NFR-COMP-001`).

### `FR-PLAY-004` — Watch-Together Video Playback via Official Embeds
- **Classification:** Confirmed / Clarification (`CLQ-004`) | **Priority:** Must Have | **Actor:** `ROLE-02`, `ROLE-03`
- **Description:** The platform shall render supported watch-together video media using official, legally compliant player embeds/APIs (e.g., YouTube IFrame Player API, Vimeo, or licensed embeds) supporting programmatic play, pause, seek, and time-position queries.
- **Acceptance Criteria:**
  1. Video player loads only whitelisted/supported provider URLs/IDs validated server-side.
  2. Player exposes playback state events (`playing`, `paused`, `buffering`, `ended`, `error`) to the synchronization controller (`MOD-06`).

### `FR-PLAY-005` — Solo Player Transport Controls
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** When playing media outside a synchronized room (or as Room Host), users shall have standard transport controls: play, pause, seek timeline, next/previous track, volume slider, mute toggle, shuffle, and repeat.
- **Acceptance Criteria:**
  1. Transport interactions update playback within target UI responsiveness (`NFR-PERF-001`).
  2. Browser autoplay blocks trigger a visible "Click to Enable Audio/Play" prompt (`TC-003`).

### `FR-PLAY-006` — Persistent Mini-Player Across Navigation
- **Classification:** Assumption (`ASM-009`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Navigating between platform pages (Discovery, Profiles, Playlists) shall not interrupt active solo playback or room audio/video background session unless the user explicitly stops or leaves.
- **Acceptance Criteria:**
  1. A persistent mini-player bar displays current track/video, playback controls (or room sync status), and quick return to the active room.
  2. Stopping playback or closing the mini-player cleanly releases active SDK playback without leaving orphaned room sync state.

### `FR-PLAY-007` — Playback Error & Fallback Handling
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** The player shall handle network dropouts, expired provider tokens, DRM initialization failures, and unavailable media gracefully.
- **Acceptance Criteria:**
  1. Specific, actionable error messages are presented to the user (e.g., "Reconnect Spotify", "Track unavailable in your region").
  2. In room mode, an unplayable item for one participant notifies the participant without breaking synchronization for other valid participants.

### `FR-PLAY-008` — Provider Attribution & Deep-Linking
- **Classification:** Confirmed (Compliance `NFR-COMP-002`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Every playable track or video shall display required provider logos, attribution text, and an external link to open the media on the native provider platform.
- **Acceptance Criteria:**
  1. Provider marks and links conform to each integrated provider's brand guidelines.
  2. Clicking the attribution link opens the canonical media item on the external provider in a new tab (`rel="noopener noreferrer"`).

### `FR-PLAY-009` — Watch-Together Media URL Submission & Local Viewer Controls
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`, `ROLE-03`
- **Description:** Authorized users shall be able to submit supported Watch-Together media URLs (e.g., YouTube/Vimeo links) for server-side validation and embeddability checking, while participants retain local-only viewer controls (fullscreen, theater mode, captions, video quality) independent of room timeline sync.
- **Acceptance Criteria:**
  1. Invalid, unsupported-domain, or non-embeddable video URLs are rejected before entering a playlist or room queue with an actionable reason.
  2. Toggling fullscreen, theater mode, captions, or quality affects only the local participant's viewport without altering room playback state.

---

## 6. `MOD-05`: Playlist Management (`PLST`)

### `FR-PLST-001` — Create Playlist
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Authenticated users shall be able to create a new playlist with a title, optional description, visibility level, and optional custom cover image.
- **Acceptance Criteria:**
  1. Title is required (bounded length); cover image upload validates image type and size.
  2. Newly created playlist appears immediately in the user's playlist library.

### `FR-PLST-002` — Edit & Delete Playlist
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Playlist owners shall be able to update playlist metadata (title, description, cover image, visibility) and permanently delete playlists they own.
- **Acceptance Criteria:**
  1. Deleting a playlist requires user confirmation.
  2. Non-owners cannot edit metadata or delete another user's playlist.

### `FR-PLST-003` — Manage Playlist Items (Add, Remove, Reorder)
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Authorized playlist editors shall be able to add media items from search/discovery/rooms, remove items, and reorder items within a playlist.
- **Acceptance Criteria:**
  1. Reordering persists reliably and reflects the updated track sequence across views.
  2. Duplicate track prevention or explicit confirmation is handled cleanly.
  3. External media items that later become unavailable/deleted are flagged visually as "Unavailable" in the playlist so owners can remove or replace them without breaking the playlist.

### `FR-PLST-004` — Playlist Visibility Controls
- **Classification:** Assumption (`ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Playlist owners shall be able to set each playlist's visibility to Public, Friends-Only, or Private.
- **Acceptance Criteria:**
  1. Private playlists are accessible only to the owner (and invited collaborators, if enabled).
  2. Friends-Only playlists are accessible only to approved friends/followers as defined by `MOD-08`.

### `FR-PLST-005` — Playlist Search & Filtering
- **Classification:** Assumption (`ASM-008`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to filter tracks inside a playlist by title, artist, or provider.
- **Acceptance Criteria:**
  1. Filtering narrows displayed tracks instantaneously without altering the stored playlist order.
  2. Clearing the filter restores the full ordered playlist view.

### `FR-PLST-006` — External Provider Playlist Import / Sync
- **Classification:** Assumption / Approved Default (`CLQ-006`) | **Priority:** Could Have | **Actor:** `ROLE-02`
- **Description:** Users with linked external provider accounts may import their external playlists into the platform or export platform playlists back to the linked provider.
- **Acceptance Criteria:**
  1. Import resolves matching track identifiers and reports any tracks that could not be imported.
  2. Attempting import without an active linked provider prompts the user to connect via `FR-PLAY-001`.

### `FR-PLST-007` — Collaborative Playlists
- **Classification:** Assumption / Needs Clarification (`CLQ-007`) | **Priority:** Could Have | **Actor:** `ROLE-02`
- **Description:** Playlist owners may invite specific connected users as collaborators authorized to add, remove, or reorder tracks in the playlist.
- **Acceptance Criteria:**
  1. Owners can add or revoke collaborators at any time.
  2. Collaborators cannot delete the playlist or change its ownership/visibility.

### `FR-PLST-008` — Play Playlist & Queue to Room
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`, `ROLE-03`
- **Description:** Users shall be able to start solo playback from a playlist or push a playlist (or selected tracks) into an active listening room's queue (if permitted by room role/settings).
- **Acceptance Criteria:**
  1. Adding a playlist to a room queue appends valid playable tracks in order up to the remaining room queue capacity, skipping flagged unavailable items with a summary notice.
  2. Users without queue permission in a Host-Only room are prevented from queueing playlists (HTTP 403 / UI disabled).

---

## 7. `MOD-06`: Listening Rooms & Watch-Together Synchronization (`ROOM`)

### `FR-ROOM-001` — Create Listening or Watch-Together Room
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02` -> becomes `ROLE-03`
- **Description:** Authenticated users shall be able to create a live virtual room specifying room name, description/tags, room mode (`Music Listening`, `Watch-Together`, or `Mixed` per `CLQ-008`), visibility (`Public`, `Friends-Only`, `Private`), optional room passcode (for Private rooms), and maximum participant capacity.
- **Acceptance Criteria:**
  1. Creating a room assigns the creator as `ROLE-03` (Room Host) and opens the live room interface.
  2. Capacity cannot exceed the platform maximum configured threshold (`NFR-SCAL-002`).

### `FR-ROOM-002` — Configure Room Access & Queue Policies
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-03`
- **Description:** Room Hosts shall be able to configure whether the queue is Host-Only or Collaborative (all participants or Co-Hosts can add tracks), set or clear a Private room passcode, toggle waiting/lock admission mode, and set slow-mode chat intervals (Off, 5s, 15s, 30s, 60s).
- **Acceptance Criteria:**
  1. Updating room settings takes effect immediately for all connected participants without dropping playback.
  2. Non-host participants attempting to alter room settings are rejected server-side (`NFR-SEC-004`).

### `FR-ROOM-003` — Room Invite Links & Join Codes
- **Classification:** Assumption (`ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-03`, `ROLE-02`
- **Description:** Each room shall have a unique shareable URL and/or join code; Private rooms shall require an authorized invite link, passcode, or direct user invitation.
- **Acceptance Criteria:**
  1. Hosts can copy or regenerate/revoke a private invite link (invalidating prior links).
  2. Banned users are denied entry even with a valid invite link.

### `FR-ROOM-004` — Join, Leave & Live Participant Presence
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`, `ROLE-03`
- **Description:** Authorized users shall be able to join and leave rooms, seeing an accurate real-time list of current participants, their roles (Host, Co-Host, Listener), and sync/ready status.
- **Acceptance Criteria:**
  1. Participant join/leave events update the room roster in real time (`NFR-PERF-005`).
  2. Abrupt browser disconnection removes the user from active presence after a short heartbeat timeout.

### `FR-ROOM-005` — Authoritative Synchronized Playback Controls
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-03` (and `ROLE-04` if enabled)
- **Description:** When the Room Host plays, pauses, seeks, skips, or changes media, the system shall broadcast an authoritative playback state event (media ID, play/pause state, media position, server timestamp/sequence) to all room participants.
- **Acceptance Criteria:**
  1. Non-privileged listeners have local play/pause/seek controls locked to room sync (except local volume/mute/captions and a "Resync" button).
  2. State transitions propagate to all participants within target sync latency (`NFR-PERF-003`).

### `FR-ROOM-006` — Playback Drift Correction & Sync Recovery
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** System / `ROLE-02`
- **Description:** Participant clients shall periodically compare local playback position against the authoritative room timeline and automatically seek/adjust when drift exceeds tolerance.
- **Acceptance Criteria:**
  1. Minor network jitter does not trigger jarring repeated seeks (hysteresis/tolerance threshold applied, e.g., `NFR-PERF-004`).
  2. Users experiencing buffering or browser autoplay suspension see a clear sync status indicator and can click "Resync to Room".

### `FR-ROOM-007` — Shared Room Media Queue Management
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-03`, `ROLE-04`, and `ROLE-02` (if collaborative)
- **Description:** Rooms shall maintain an ordered media queue of upcoming tracks/videos (and a bounded list of recently played room items); when the current item finishes, the room automatically advances to the next queued item in sync.
- **Acceptance Criteria:**
  1. Hosts (and Co-Hosts) can add, remove, reorder, or play-next any item in the queue, and each queued item displays the `addedBy` contributor username.
  2. When collaborative queueing is enabled, `ROLE-02` participants can append items up to configurable per-user queue limits (default 5 active items per participant).
  3. Queue updates broadcast to all participants in real time and completed tracks transition cleanly into room played history.

### `FR-ROOM-008` — Late-Joiner Catch-Up Synchronization
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** A participant joining an active room mid-track or mid-video shall automatically load the current media item and seek to the calculated live playback position.
- **Acceptance Criteria:**
  1. Calculated live position accounts for elapsed server time since the last play event when state is `playing`.
  2. If browser policy blocks unmuted autoplay on join (`TC-003`), the client prompts a single click to start synchronized playback at the current live position.

### `FR-ROOM-009` — Room Locking & Waiting Room / Admission
- **Classification:** Assumption (`ASM-010`) | **Priority:** Could Have | **Actor:** `ROLE-03`
- **Description:** Hosts may lock a room to prevent new joins or enable a knock/approval gate for incoming users.
- **Acceptance Criteria:**
  1. When locked, new join attempts receive a "Room is currently locked by the host" message.
  2. When knock/approval mode is enabled, joining users wait in a pending lobby until admitted or declined by the Host/Co-Host.

### `FR-ROOM-010` — Participant Moderation (Kick, Room Ban & Unban)
- **Classification:** Assumption (`ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-03`, `ROLE-04`
- **Description:** Hosts (and Co-Hosts for non-Host participants) shall be able to kick a disruptive participant from the room or ban them from rejoining that room; Hosts shall be able to unban previously banned users.
- **Acceptance Criteria:**
  1. Kicked/banned users are immediately disconnected from the room media sync and chat channels.
  2. Banned users are blocked from rejoining the room via directory, passcode, or invite link unless unbanned by the `ROLE-03` Room Host.
  3. Co-Hosts (`ROLE-04`) cannot kick or ban the `ROLE-03` Room Host.

### `FR-ROOM-011` — Co-Host Delegation & Host Ownership Transfer
- **Classification:** Assumption / Approved Default (`CLQ-009`) | **Priority:** Should Have | **Actor:** `ROLE-03`
- **Description:** Hosts may promote/demote active participants as Room Co-Host (`ROLE-04`) or permanently transfer Host ownership (`ROLE-03`) to another active participant.
- **Acceptance Criteria:**
  1. Transferred Host immediately gains full Host privileges and the prior Host reverts to `ROLE-02`; role badges update across all connected clients.
  2. Promotion or transfer targets who leave the room before confirmation are rejected cleanly without leaving the room hostless.

### `FR-ROOM-012` — Room Closure, Idle Timeout & Host Disconnect Policy
- **Classification:** Confirmed / Approved Default (`CLQ-010`) | **Priority:** Must Have | **Actor:** `ROLE-03`, System
- **Description:** Hosts shall be able to explicitly end a room, disconnecting all participants cleanly; inactive/empty rooms shall close after a configured idle timeout, and unexpected Host disconnection shall trigger a 3-minute grace period before auto-transferring to an eligible Co-Host or closing the room.
- **Acceptance Criteria:**
  1. Explicit room closure notifies all participants and records session end.
  2. Unexpected Host disconnect triggers a 3-minute grace period during which playback continues; if the Host does not return, an active Co-Host is promoted (or the room closes cleanly if none exists).
  3. Rooms with zero active participants or prolonged playback/chat inactivity exceeding the configured idle threshold (e.g., 30 minutes) are automatically closed.

---

## 8. `MOD-07`: Real-Time Chat & Reactions (`CHAT`)

### `FR-CHAT-001` — Real-Time Room Text Messaging
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`, `ROLE-03`, `ROLE-04`
- **Description:** Participants inside an active room shall be able to send and receive text messages in real time.
- **Acceptance Criteria:**
  1. Messages display sender avatar, username, role badge (e.g., Host), timestamp, and sanitized text content.
  2. Messages enforce a maximum character limit (default 500 characters) and reject empty/whitespace-only submissions.
  3. Messages from users blocked by the recipient (`FR-SOC-008`) are hidden for that recipient.

### `FR-CHAT-002` — Live Emoji & Moment Reactions
- **Classification:** Confirmed | **Priority:** Should Have | **Actor:** `ROLE-02`, `ROLE-03`
- **Description:** Room participants shall be able to send quick emoji reactions (both on chat messages and as transient floating reactions in the room player/stage).
- **Acceptance Criteria:**
  1. Reactions broadcast in real time with rate limits to prevent UI flooding.
  2. Users can toggle floating stage reactions off in local accessibility/UI preferences (`FR-PROF-007`).

### `FR-CHAT-003` — Room System Activity Messages
- **Classification:** Assumption (`ASM-009`) | **Priority:** Should Have | **Actor:** System
- **Description:** The chat stream shall display concise system notices for key room events (track changed, user joined/left, user muted/kicked, host changed).
- **Acceptance Criteria:**
  1. System notices are visually distinct from user messages and cannot be spoofed by user input.
  2. System notices honor user display names and respect room moderation privacy.

### `FR-CHAT-004` — Typing Indicators
- **Classification:** Assumption (`ASM-009`) | **Priority:** Could Have | **Actor:** `ROLE-02`
- **Description:** Room chat may display a transient indicator when one or more participants are actively typing.
- **Acceptance Criteria:**
  1. Indicator automatically clears within 3–5 seconds of inactivity or upon message submission.
  2. Muted users do not emit typing indicators to the room.

### `FR-CHAT-005` — Message Replies & @Mentions
- **Classification:** Assumption (`ASM-009`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Participants shall be able to reply to a specific chat message or `@mention` another participant currently in the room.
- **Acceptance Criteria:**
  1. Mentioning a participant highlights the message for the mentioned user.
  2. Replying to a subsequently deleted message displays a "Original message deleted" placeholder cleanly.

### `FR-CHAT-006` — Bounded Room Chat History on Join
- **Classification:** Assumption (`ASM-009`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Upon joining an active room, a user shall receive the most recent bounded window of room chat messages (e.g., last 50 messages) for context, excluding deleted messages.
- **Acceptance Criteria:**
  1. Users joining a Private room only see history if authorized; deleted messages never appear.
  2. Messages from users blocked by the joining user are filtered out before display.

### `FR-CHAT-007` — Room Chat Moderation & Rate Limiting
- **Classification:** Assumption (`ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-03`, `ROLE-04`
- **Description:** Hosts and Co-Hosts shall be able to delete individual chat messages, mute/unmute specific non-Host participants in chat, and enable chat slow mode; the platform shall also enforce automated spam rate limits.
- **Acceptance Criteria:**
  1. Deleted messages are removed immediately from all connected clients.
  2. Muted users cannot submit messages and see a clear indicator of mute status/duration.
  3. Rapid consecutive message bursts (and messages violating slow-mode cooldown) are throttled per user.

### `FR-CHAT-008` — Direct Messaging (1:1 Chat)
- **Classification:** Assumption / Approved Default (`CLQ-011`) | **Priority:** Could Have | **Actor:** `ROLE-02`
- **Description:** Connected friends may exchange 1:1 direct messages outside of active rooms (e.g., to coordinate listening sessions or share tracks/playlists).
- **Acceptance Criteria:**
  1. Direct messages are disallowed between blocked users or users whose privacy settings restrict DMs to friends only.
  2. Unread 1:1 messages trigger in-app notifications (`MOD-09`) respecting user notification preferences.

---

## 9. `MOD-08`: Social Graph & User Interactions (`SOC`)

### `FR-SOC-001` — Follow / Friend Connections
- **Classification:** Confirmed / Clarification (`CLQ-012`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to connect with other users via following and/or mutual friend requests (exact social model — asymmetric Follow vs. symmetric Friend vs. hybrid — pending `CLQ-012`).
- **Acceptance Criteria:**
  1. Users can send, accept, decline, or cancel connection requests (or follow/unfollow immediately).
  2. Connections cannot be formed with blocked users.

### `FR-SOC-002` — User Search
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to search for other users by username or display name.
- **Acceptance Criteria:**
  1. Blocked users and deactivated accounts are excluded from search results.
  2. Empty or special-character queries are sanitized and return paginated results cleanly (`NFR-SCAL-003`).

### `FR-SOC-003` — Connections List Management
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to view and manage their followers, following, friends, and pending connection requests.
- **Acceptance Criteria:**
  1. Users can remove a connection or withdraw an outgoing request at any time.
  2. Lists paginate cleanly and reflect mutual connection updates immediately.

### `FR-SOC-004` — Live Listening & Room Presence Status
- **Classification:** Confirmed | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Connected users shall be able to see when friends are online, currently listening to a track, or active in a joinable room (respecting privacy settings `FR-PROF-004`).
- **Acceptance Criteria:**
  1. Presence status links directly to joinable Public or Friends-Only rooms; Private room details are masked as "In a Private Room" (or hidden if privacy is set to Private).
  2. Room presence takes precedence over solo listening status and updates in real time on join/leave/offline transitions.

### `FR-SOC-005` — Direct Room Invitations
- **Classification:** Confirmed | **Priority:** Must Have | **Actor:** `ROLE-02`, `ROLE-03`
- **Description:** Users inside a room (where permitted by room visibility/host) shall be able to send direct in-app room invitations to connected friends.
- **Acceptance Criteria:**
  1. Invited user receives an actionable notification (`MOD-09`) with a direct join link.
  2. Invitations from blocked users are silently suppressed.

### `FR-SOC-006` — Playlist Likes & Social Activity Reactions
- **Classification:** Confirmed | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to like/bookmark public or friends-only playlists and view aggregated like counts.
- **Acceptance Criteria:**
  1. Liking/unliking is idempotent per user and updates the user's "Liked Playlists" library.
  2. Liking a playlist whose visibility later changes to Private hides it from other users' libraries.

### `FR-SOC-007` — External Link Sharing
- **Classification:** Confirmed | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to copy shareable web links for public profiles, public playlists, and rooms.
- **Acceptance Criteria:**
  1. Opening a shared link routes authenticated users directly to the resource (or prompts login first, then redirects back to the target resource).
  2. Opening a link to a deleted, private, or unauthorized resource displays a clear non-leaking "Unavailable or Access Denied" view.

### `FR-SOC-008` — Block & Unblock Users
- **Classification:** Assumption (`ASM-015`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to block and unblock other users.
- **Acceptance Criteria:**
  1. Blocking immediately removes any existing follow/friend relationship in both directions.
  2. Blocked users cannot view the blocker's profile, send invitations/DMs, or have their chat messages displayed to the blocker.
  3. Users can review and unblock previously blocked accounts from Privacy Settings.

---

## 10. `MOD-09`: Notifications & Activity Feed (`NOTIF`) — *Assumed Supporting Module*

### `FR-NOTIF-001` — In-App Notification Center
- **Classification:** Assumption (`ASM-007`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall have an in-app notification center displaying unread badges and chronological alerts.
- **Acceptance Criteria:**
  1. Users can mark individual or all notifications as read.
  2. Unread badge count updates in real time and persists across sessions.

### `FR-NOTIF-002` — Real-Time Event Notifications
- **Classification:** Assumption (`ASM-007`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** The system shall generate notifications for friend/follow requests, accepted connections, room invitations, playlist collaborator invitations, and moderation notices.
- **Acceptance Criteria:**
  1. Real-time notifications appear while the user is online without requiring page refresh.
  2. Clicking an actionable notification navigates directly to the target room, profile, or request.

### `FR-NOTIF-003` — Notification Preferences
- **Classification:** Assumption (`ASM-007`) | **Priority:** Should Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to enable or disable specific notification categories.
- **Acceptance Criteria:**
  1. Disabled non-critical categories do not generate alerts.
  2. Changes take effect immediately for subsequent events.

### `FR-NOTIF-004` — Email Alerts for Critical Security Events
- **Classification:** Assumption (`ASM-006`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** The system shall send email notifications for critical account security events (new registration verification, password reset, password/email change, account suspension).
- **Acceptance Criteria:**
  1. Security alert emails cannot be opted out of while the account is active.
  2. Email delivery failures are logged and retried asynchronously without blocking user requests.

---

## 11. `MOD-10`: Trust, Safety, Moderation & Administration (`MODR`) — *Assumed Supporting Module*

### `FR-MODR-001` — User Abuse & Content Reporting
- **Classification:** Assumption (`ASM-003`) / Approved Default (`CLQ-014`) | **Priority:** Must Have | **Actor:** `ROLE-02`
- **Description:** Users shall be able to report abusive users, chat messages, rooms, or playlists by selecting a reason category and optional details.
- **Acceptance Criteria:**
  1. Report captures immutable snapshot metadata (target ID, message text/timestamp if chat, reporter ID, reason) for review.
  2. Duplicate reports from the same user for the same item within a cooldown window are prevented.

### `FR-MODR-002` — Moderation Review Queue
- **Classification:** Assumption (`ASM-003`) / Approved Default (`CLQ-014`) | **Priority:** Should Have | **Actor:** `ROLE-05`, `ROLE-06`
- **Description:** Platform Moderators shall be able to view prioritized open reports, inspect captured evidence, and resolve or dismiss cases.
- **Acceptance Criteria:**
  1. Unauthorized roles (`ROLE-01` to `ROLE-04`) receive HTTP 403 on all moderation endpoints.
  2. Viewing a case records moderator access in the audit trail (`NFR-PRIV-003`).

### `FR-MODR-003` — Enforcement Actions
- **Classification:** Assumption (`ASM-003`) / Approved Default (`CLQ-014`) | **Priority:** Should Have | **Actor:** `ROLE-05`, `ROLE-06`
- **Description:** Platform Moderators shall be able to issue warnings, force-close policy-violating rooms (public rooms, or private/friends-only rooms in response to a verified abuse report), temporarily mute/suspend users, or permanently ban accounts.
- **Acceptance Criteria:**
  1. Account suspension immediately invalidates active sessions, disconnects the user from all live rooms, and notifies the user of reason and duration.
  2. Moderators/Admins can lift temporary suspensions early and every enforcement action writes an audit entry (`FR-MODR-005`).

### `FR-MODR-004` — Platform Configuration & Role Management
- **Classification:** Assumption (`ASM-004`) / Approved Default (`CLQ-014`) | **Priority:** Should Have | **Actor:** `ROLE-06`
- **Description:** Platform Administrators shall be able to manage feature flags, toggle supported external media providers, set global room capacity limits, and assign/revoke `ROLE-05` and `ROLE-06` privileges.
- **Acceptance Criteria:**
  1. Disabling an external provider prevents new playback/searches for that provider while displaying a maintenance notice.
  2. Non-Admin roles (`ROLE-01`–`ROLE-05`) receive HTTP 403 on configuration and role-assignment endpoints.

### `FR-MODR-005` — Security & Moderation Audit Trail
- **Classification:** Assumption (`ASM-004`) | **Priority:** Must Have | **Actor:** `ROLE-05`, `ROLE-06`, System
- **Description:** All moderator and administrator actions, as well as critical authentication/security events, shall be recorded in an append-only audit log.
- **Acceptance Criteria:**
  1. Each audit entry captures actor ID, action type, target entity, timestamp, and reason/metadata.
  2. Audit logs cannot be modified or deleted via the application UI.
