# Customer Troubleshooting Guide — SoundSync (`v1.0.0-rc1`)

**Release Date:** December 7, 2026

---

## Common Questions & Solutions

### 1. Audio or Video Does Not Auto-Start When Joining a Room
- **Why:** Modern browsers block unmuted automatic playback until you interact with the page.
- **Fix:** Click the **Browser paused autoplay — Click to Enable Audio** prompt in the player bar (or click **Resync** inside the room stage).

### 2. Why Does a Page Take 30–60 Seconds to Load on First Visit? *(Free-Tier Hosting)*
- **Why:** Render's `$0` Free Web Service goes to sleep after **15 minutes** of zero visitors or room messages.
- **Fix:** Wait 30–60 seconds for the backend to wake cleanly; subsequent clicks will respond immediately.

### 3. Avatar or Playlist Cover Upload Says Storage Is Unavailable (`503`)
- **Why:** On free-tier Render deployments without an external image CDN configured, uploads are safely disabled so your images do not vanish when the server sleeps.
- **Fix:** Site administrators can configure the free-tier **Cloudinary** adapter (`STORAGE_DRIVER=cloudinary`) at `$0` to enable persistent custom uploads.

### 4. YouTube / Vimeo or Spotify Link Cannot Be Synced in Room Queue
- **Why (`AD-004b` Policy Compliance):** Commercial music services (like Spotify) require user-level subscriptions and developer policy approval; YouTube/Vimeo embeds are validated as preview links without unauthorized sync playback.
- **Fix:** Use **YouTube** / **Vimeo** URLs in the External Watch Reference preview panel, or queue cleared **Creative Commons (`SAMPLE_CC`)** and **Jamendo** tracks for full host-synchronized playback.

### 5. Cannot Send Friend Requests or Create Public Rooms
- **Fix:** Verify your email address from **Settings** (`/settings`) or `/login?tab=verify`.
