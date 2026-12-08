# Feature Guide — SoundSync (`v1.0.0-rc1`)

**Release Date:** December 7, 2026

---

## Complete Feature Reference

### Account, Security & Portability
- **Two-Factor Authentication (2FA):** Enable TOTP authenticator codes inside **Settings** (`/settings`) for extra sign-in protection.
- **Active Sessions:** View active browser sessions and revoke any unfamiliar login in one click.
- **Data Export & Account Deletion:** Download a portable JSON archive of your account data or permanently delete your account after confirming your password.

### Persistent Mini-Player & Full Player (`/player`)
- Switch pages freely across Discover, Search, Playlists, and Settings without interrupting music playback.
- Open the Full Player (`/player`) for interactive track scrubbing, shuffle, repeat, and queue management.

### Listening Rooms & Roles
- **Host:** Full playback transport, queue control, room lock/passcode settings, Co-Host promotion/demotion, ownership transfer, participant kick/ban, and room closure.
- **Co-Host:** Shared playback control, chat moderation (delete messages, mute/unmute listeners), knock approvals, and queue management.
- **Listener:** Automatic drift-corrected synchronized playback, **Resync** control, emoji reactions, chat, and collaborative queue additions when permitted by room policy.
- **Disconnect Protection:** If a Host unexpectedly loses internet connection, playback remains protected during a 3-minute grace period before ownership automatically transfers to an active Co-Host (or closes gracefully).
