# Release Notes — SoundSync `v1.0.0-rc1`

**Release Date:** December 7, 2026  
**Release Type:** Release Candidate 1 (Development & Free-Tier Deployment Preparation Complete)

---

## What Is Included in `v1.0.0-rc1`

- **Complete Authentication & Security (`MOD-01`):** Registration (anti-enumeration), email verification, Argon2id login, optional TOTP MFA, HTTP-only refresh rotation with CSRF protection, session management, JSON data export, account deletion, and Terms/Privacy/DMCA notices.
- **Profiles & Preferences (`MOD-02`):** Customizable public/friend profiles, featured pinned playlists, favorite genres, dark/light themes, volume/captions/reduced-motion accessibility settings, and listening history.
- **Music Discovery, Player & Playlists (`MOD-03`, `MOD-04`, `MOD-05`):** Trending & personalized feeds, multi-type search + clearable history, persistent mini-player & full player queue, collaborative playlists, inline playlist filtering, metadata editing, track reordering, and likes.
- **Live Synchronized Rooms & Chat (`MOD-06`, `MOD-07`):** Public/Friends/Private rooms with passcodes & knock admission, Host/Co-Host role controls, HTML5 audio/video clock sync with 2.5s drift correction, automatic Socket.IO reconnect recovery, Watch-Together official YouTube/Vimeo embed previews, live room chat, replies, reactions, slow mode, and user mute/kick/ban.
- **Social, Notifications & Moderation (`MOD-08`, `MOD-09`, `MOD-10`):** User discovery, friend requests, live presence links, mutual blocking, real-time notifications, abuse reporting across profiles/rooms/chat/playlists, moderator review queue, and immutable admin audit logs.
- **Cloud Deployment Package (`$0` Free Stack Ready):** Configurations and guides for Vercel Hobby, Render Free Web Service, TiDB Cloud Starter, CI checks, and customer documentation.
