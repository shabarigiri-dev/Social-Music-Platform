# Administrator & Moderator Guide — SoundSync (`v1.0.0-rc1`)

**Release Date:** December 7, 2026

---

## 1. Platform Roles

| Role | Access Level | Notes |
| :--- | :--- | :--- |
| **`USER`** | Standard Customer | Can access personal library, rooms, social features, and submit abuse reports |
| **`PLATFORM_MOD`** | Safety Moderator | Can access **Moderation** (`/moderation`) to inspect reports and issue warnings, mutes, room closures, suspensions, or bans |
| **`PLATFORM_ADMIN`** | Platform Administrator | Full moderation access plus append-only **Admin Audit Log** inspection |

---

## 2. Reviewing & Resolving Abuse Reports (`/moderation`)

1. Sign in with a `PLATFORM_MOD` or `PLATFORM_ADMIN` account (TOTP 2FA recommended/required for staff).
2. Open **Moderation** from the navigation sidebar.
3. Inspect open reports (`USER`, `ROOM`, `CHAT_MESSAGE`, `PLAYLIST`), reporter username, target ID, and submitted reason/details.
4. Enter an audit rationale in the rationale field and apply an action:
   - **Dismiss:** Marks case dismissed when no policy violation occurred.
   - **Warn:** Records an official warning.
   - **Suspend 24h / Ban:** Immediately revokes active user sessions and disconnects live Socket.IO connections.
   - **Close Room:** Force-closes a violating active room and disconnects participants.
5. Every report view and enforcement action automatically records an immutable entry in `AuditLogEntry` (viewable by Admins on `/moderation`).

---

## 3. Ongoing Maintenance Tasks

- **Database Backups:** Export logical MySQL/TiDB snapshots routinely (`mysqldump --single-transaction ...`) using the commands in [rollback-plan.md](../../rollback-plan.md) and [backup-recovery-guide.md](../implementation/backup-recovery-guide.md).
- **Monitoring Health:** Check `/api/v1/health/ready` after updates to verify database connectivity (`database.status: "connected"`).
- **Secret Rotation:** Rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, or `OAUTH_ENCRYPTION_KEY` cleanly in hosting environment variables whenever staff or credential changes occur.
