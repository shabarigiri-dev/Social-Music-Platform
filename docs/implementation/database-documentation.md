# Database Documentation — SoundSync Platform

- **Engine:** MySQL `8.4 LTS` (`utf8mb4` character set, `utf8mb4_unicode_ci` collation)
- **ORM:** Prisma `6.19.3` (`backend/prisma/schema.prisma`, ADR `AD-004a`)
- **Initial Migration:** `backend/prisma/migrations/20261207110000_init_social_platform/migration.sql` (33 tables, 55 foreign keys)
- **Temporary Ephemeral State (`AD-002`):** `IEphemeralStore` (`InMemoryEphemeralStore` in single-node dev; Redis-backed in production multi-node via `REDIS_URL`)

---

## Schema Domain Breakdown (33 Models)

### 1. Identity & Security (`MOD-01`)
- `Account` — Core user credentials (`email`, `username`, `passwordHash` Argon2id, `globalRole`, `accountStatus`, `emailVerified`, `mfaEnabled`, `mfaSecretEnc`, `tosAcceptedAt`).
- `SessionToken` — Refresh token SHA-256 hashes organized by `tokenFamily` for rotation & reuse detection (`revokedAt`, `expiresAt`).
- `EmailVerificationToken` & `PasswordResetToken` — Single-use hashed verification/reset tokens with expiration timestamps.
- `OAuthAccountLink` — External identity bindings when enabled.

### 2. Profiles, Preferences & History (`MOD-02` / `MOD-03`)
- `UserProfile` — `displayName`, `bio`, `avatarUrl`, `favoriteGenres` JSON, visibility flags (`profileVisibility`, `activityVisibility`, `dmPolicy`), theme & accessibility preferences (`defaultVolume`, `reducedMotion`, `captionsEnabled`, `hideFloatingReactions`).
- `ListeningHistoryEntry` & `SearchHistoryEntry` — User-clearable playback and search logs.

### 3. Media Catalog & Playlists (`MOD-04` / `MOD-05`)
- `MediaReference` — Provider-independent catalog records (`provider`, `externalId`, `mediaType`, `title`, `artistName`, `durationMs`, `streamUrl`, `externalUrl`, `licenseInfo`, `isEmbeddable`, `playCount`, `isFeatured`). Indexed cleanly on `[provider, externalId]` unique key and `playCount`.
- `ProviderConnection` — User-linked provider metadata & entitlement tiers.
- `Playlist`, `PlaylistItem`, `PlaylistCollaborator`, `PlaylistLike` — Ordered playlist items (`position`), co-editing support, and likes.

### 4. Listening Rooms & Chat (`MOD-06` / `MOD-07`)
- `Room`, `RoomSetting`, `RoomParticipant`, `RoomInvite`, `RoomBan`, `RoomQueueItem`, `RoomPlayedHistory` — Full room state, settings (`queuePolicy`, `slowModeSeconds`, `isLocked`, `requireApproval`), active/pending roster, invite codes, bans, queue (`max 200`), and room playback log.
- `ChatMessage`, `ChatReaction`, `RoomChatMute` — Messages (`TEXT` / `SYSTEM`), self-referential replies (`replyToId`), emoji reactions, soft-deletes (`deletedAt`), and chat mutes.

### 5. Social, Notifications & Moderation (`MOD-08` / `MOD-09` / `MOD-10`)
- `Friendship`, `FriendRequest`, `UserBlock`, `ActivityLog` — Canonical ordered friend pairs (`userOneId < userTwoId`), pending requests, mutual blocks, and privacy-respecting activity entries.
- `Notification`, `NotificationPreference` — Persistent notifications and per-category opt-ins.
- `AbuseReport`, `ModerationAction`, `AuditLogEntry`, `PlatformSetting` — Report queue, moderator enforcement history, system audit trails, and runtime configuration.

---

## Prisma Workflow Note for Least-Privilege MySQL (`P3014`)

Because `social_dev_user@127.0.0.1` has privileges strictly scoped to `social_platform_dev.*` (no global `CREATE DATABASE` permission required by Prisma shadow databases), create future SQL migrations cleanly using:

```powershell
npx.cmd prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/<timestamp>_<name>/migration.sql
npx.cmd prisma migrate deploy
```
*(Ensure generated SQL files are saved as UTF-8 without BOM before running `migrate deploy`.)*
