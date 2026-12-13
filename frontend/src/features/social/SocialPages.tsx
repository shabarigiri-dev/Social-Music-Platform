import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  Ban,
  Bell,
  Check,
  Download,
  Flag,
  ImagePlus,
  Key,
  Lock,
  Radio,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ApiError, apiRequest, resolveBackendAssetUrl } from '../../core/api/client';
import { useAuthStore } from '../../core/store/useAuthStore';
import { socketManager } from '../../core/realtime/socketClient';
import { usePlayerStore } from '../../core/store/usePlayerStore';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../shared/components/UIPrimitives';

interface PublicProfile {
  id: string;
  username: string;
  displayName: string;
  bio?: string | null;
  avatarUrl?: string | null;
  favoriteGenres?: string[];
  isPrivate: boolean;
  isFriend: boolean;
  currentActivity?: { status: string; roomTitle?: string; inviteCode?: string } | null;
  playlists?: Array<{ id: string; title: string; visibility: string; _count?: { items: number; likes: number } }>;
}

export function ProfileViewPage() {
  const { handle = '' } = useParams<{ handle: string }>();
  const currentUser = useAuthStore((s) => s.user);
  const pushToast = useAuthStore((s) => s.pushToast);

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [history, setHistory] = useState<Array<{ id: string; playedAt: string; mediaRef: { id: string; title: string; artistName: string } }>>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Harassment or abusive profile');
  const [reportDetails, setReportDetails] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isMe = currentUser?.username.toLowerCase() === handle.toLowerCase();

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PublicProfile>(`/profiles/${encodeURIComponent(handle)}`);
      setProfile(res);
      if (isMe) {
        const histRes = await apiRequest<{ entries: typeof history }>('/users/me/history');
        setHistory(histRes.entries);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load user profile.');
    } finally {
      setLoading(false);
    }
  }, [handle, isMe]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const sendFriendRequest = async () => {
    if (!profile) return;
    try {
      await apiRequest('/social/requests', {
        method: 'POST',
        body: JSON.stringify({ recipientId: profile.id }),
      });
      pushToast('success', `Friend request sent to @${profile.username}`);
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not send friend request.');
    }
  };

  const blockUser = async () => {
    if (!profile) return;
    try {
      await apiRequest(`/social/blocks/${profile.id}`, { method: 'POST' });
      pushToast('info', `Blocked @${profile.username}`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Failed to block user.');
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    try {
      await apiRequest('/moderation/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'USER',
          targetId: profile.id,
          reason: reportReason,
          details: reportDetails.trim() || undefined,
        }),
      });
      pushToast('success', 'Abuse report submitted for moderation review.');
      setReportOpen(false);
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not submit report.');
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !profile) return <ErrorBanner message={error ?? 'Profile not found'} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="ss-hero-panel flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="ss-avatar h-20 w-20 shrink-0 text-2xl">
            {profile.avatarUrl ? (
              <img src={resolveBackendAssetUrl(profile.avatarUrl) ?? ''} alt={profile.displayName} decoding="async" className="h-full w-full object-cover" />
            ) : (
              profile.displayName[0]?.toUpperCase()
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold">{profile.displayName}</h1>
            <p className="text-sm text-[var(--color-muted)]">@{profile.username}</p>
            {profile.bio && <p className="mt-2 max-w-xl text-sm text-[var(--color-muted)]">{profile.bio}</p>}
            {profile.favoriteGenres && profile.favoriteGenres.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {profile.favoriteGenres.map((g) => (
                  <span key={g} className="ss-badge">
                    {g}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {isMe ? (
            <Link
              to="/profile/edit"
              className="ss-btn ss-btn-primary text-xs"
            >
              Edit Profile &amp; Preferences
            </Link>
          ) : (
            <>
              {!profile.isFriend && (
                <button
                  type="button"
                  onClick={sendFriendRequest}
                  className="ss-btn ss-btn-primary text-xs"
                >
                  <UserPlus className="h-4 w-4" /> Add Friend
                </button>
              )}
              <button
                type="button"
                onClick={blockUser}
                className="ss-btn ss-btn-secondary text-xs"
              >
                <Ban className="h-4 w-4" /> Block
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(!reportOpen)}
                className="ss-btn ss-btn-danger text-xs"
              >
                <Flag className="h-4 w-4" /> Report
              </button>
            </>
          )}
        </div>
      </div>

      {reportOpen && (
        <form onSubmit={submitReport} className="ss-danger-zone space-y-3 p-4 sm:p-5">
          <h2 className="text-sm font-bold text-[var(--color-danger)]">Report @{profile.username}</h2>
          <input
            type="text"
            required
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="ss-input"
            placeholder="Reason"
          />
          <textarea
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            rows={2}
            className="ss-textarea"
            placeholder="Additional details (optional)"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReportOpen(false)} className="ss-btn ss-btn-ghost text-xs">
              Cancel
            </button>
            <button type="submit" className="ss-btn ss-btn-danger text-xs font-bold">
              Submit Report
            </button>
          </div>
        </form>
      )}

      {profile.currentActivity && (
        <div className="ss-surface flex flex-wrap items-center justify-between gap-3 border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.08)] px-5 py-3.5 text-sm">
          <div className="flex items-center gap-2.5 text-[var(--color-success)]">
            <Radio className="h-4 w-4" />
            <span>
              <strong>{profile.currentActivity.status}</strong>
              {profile.currentActivity.roomTitle ? ` — ${profile.currentActivity.roomTitle}` : ''}
            </span>
          </div>
          {profile.currentActivity.inviteCode && (
            <Link
              to={`/rooms/join/${profile.currentActivity.inviteCode}`}
              className="ss-btn ss-btn-primary text-xs"
            >
              Join Room
            </Link>
          )}
        </div>
      )}

      {profile.isPrivate ? (
        <EmptyState
          title="This profile is private"
          description="Only approved connections can view playlists and listening details for this user."
        />
      ) : (
        <section>
          <h2 className="mb-3 text-lg font-bold">Visible Playlists</h2>
          {!profile.playlists || profile.playlists.length === 0 ? (
            <EmptyState title="No public playlists yet" description="Playlists shared publicly or with friends will appear here." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {profile.playlists.map((p) => (
                <Link
                  key={p.id}
                  to={`/playlists/${p.id}`}
                  className="ss-card-interactive p-4"
                >
                  <p className="truncate font-semibold">{p.title}</p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    {p.visibility} • {p._count?.items ?? 0} tracks • {p._count?.likes ?? 0} likes
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {isMe && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Recent Listening History</h2>
          {history.length === 0 ? (
            <EmptyState title="No playback history yet" description="Play tracks across Discover or Rooms to build your listening log." />
          ) : (
            <div className="space-y-2">
              {history.slice(0, 12).map((entry) => (
                <div
                  key={entry.id}
                  className="ss-subcard ss-subcard-hover flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                >
                  <div>
                    <Link to={`/tracks/${entry.mediaRef.id}`} className="font-medium hover:text-[var(--color-secondary)]">
                      {entry.mediaRef.title}
                    </Link>
                    <span className="ml-2 text-xs text-[var(--color-muted)]">by {entry.mediaRef.artistName}</span>
                  </div>
                  <span className="text-xs text-[var(--color-muted)]">{new Date(entry.playedAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function EditProfilePage() {
  const { user, setUser, pushToast } = useAuthStore();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [bio, setBio] = useState('');
  const [genresText, setGenresText] = useState('');
  const [theme, setTheme] = useState<'DARK' | 'LIGHT'>(user?.preferences?.theme ?? 'DARK');
  const [defaultVolume, setDefaultVolume] = useState(80);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [hideFloatingReactions, setHideFloatingReactions] = useState(false);
  const [pinnedPlaylistId, setPinnedPlaylistId] = useState('');
  const [myPlaylists, setMyPlaylists] = useState<Array<{ id: string; title: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{
      username: string;
      profile: {
        displayName: string;
        bio?: string | null;
        favoriteGenres?: string[] | null;
        pinnedPlaylistId?: string | null;
        theme?: 'DARK' | 'LIGHT';
        defaultVolume?: number;
        reducedMotion?: boolean;
        captionsEnabled?: boolean;
        hideFloatingReactions?: boolean;
      };
    }>('/users/me/profile')
      .then((res) => {
        setUsername(res.username);
        setDisplayName(res.profile.displayName);
        setBio(res.profile.bio ?? '');
        setGenresText(Array.isArray(res.profile.favoriteGenres) ? res.profile.favoriteGenres.join(', ') : '');
        setPinnedPlaylistId(res.profile.pinnedPlaylistId ?? '');
        setTheme(res.profile.theme ?? 'DARK');
        setDefaultVolume(res.profile.defaultVolume ?? 80);
        setReducedMotion(Boolean(res.profile.reducedMotion));
        setCaptionsEnabled(res.profile.captionsEnabled ?? true);
        setHideFloatingReactions(Boolean(res.profile.hideFloatingReactions));
        void apiRequest<{ playlists: Array<{ id: string; title: string }> }>('/playlists')
          .then((plRes) => setMyPlaylists(plRes.playlists))
          .catch(() => undefined);
      })
      .catch(() => pushToast('error', 'Failed to load profile settings.'))
      .finally(() => setLoading(false));
  }, [pushToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const favoriteGenres = genresText
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean);
      const updated = await apiRequest<{ displayName: string; avatarUrl: string | null }>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          username: username.trim(),
          bio: bio.trim(),
          favoriteGenres,
        }),
      });
      await apiRequest('/users/me/preferences', {
        method: 'PUT',
        body: JSON.stringify({ theme, defaultVolume, reducedMotion, captionsEnabled, hideFloatingReactions }),
      });
      await apiRequest('/users/me/pins', {
        method: 'PUT',
        body: JSON.stringify({ pinnedPlaylistId: pinnedPlaylistId || null }),
      });
      if (user) {
        setUser({
          ...user,
          username: username.trim(),
          displayName: updated.displayName,
          preferences: { ...user.preferences, theme, defaultVolume, reducedMotion, captionsEnabled, hideFloatingReactions },
        });
      }
      pushToast('success', 'Profile & preferences saved');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('avatar', file);
    try {
      const res = await apiRequest<{ avatarUrl: string }>('/users/me/avatar', {
        method: 'PUT',
        isFormData: true,
        body: form,
      });
      if (user) {
        setUser({ ...user, avatarUrl: res.avatarUrl });
      }
      pushToast('success', 'Avatar uploaded successfully');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Avatar upload failed (PNG/JPEG/WebP <= 2MB).');
    }
  };

  const clearListeningHistory = async () => {
    try {
      await apiRequest('/users/me/history', { method: 'DELETE' });
      pushToast('info', 'Listening history cleared');
    } catch {
      pushToast('error', 'Could not clear history.');
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Edit Profile &amp; Playback Preferences</h1>
        {user && (
          <Link to={`/profile/${user.username}`} className="text-xs font-semibold text-[var(--color-secondary)] hover:underline">
            View Public Profile →
          </Link>
        )}
      </div>

      <div className="ss-surface flex flex-wrap items-center gap-4 p-5">
        <div className="ss-avatar h-16 w-16 text-xl">
          {user?.avatarUrl ? (
            <img src={resolveBackendAssetUrl(user.avatarUrl) ?? ''} alt={user.displayName} className="h-full w-full object-cover" />
          ) : (
            user?.displayName?.[0]?.toUpperCase()
          )}
        </div>
        <div>
          <label className="ss-btn ss-btn-secondary cursor-pointer text-xs">
            <ImagePlus className="h-4 w-4" /> Upload New Avatar (PNG/JPEG/WebP, max 2MB)
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAvatarUpload} />
          </label>
        </div>
      </div>

      <form onSubmit={handleSave} className="ss-surface space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prof-display" className="block text-xs font-medium text-[var(--color-muted)]">
              Display name
            </label>
            <input
              id="prof-display"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="ss-input mt-1"
            />
          </div>
          <div>
            <label htmlFor="prof-username" className="block text-xs font-medium text-[var(--color-muted)]">
              Username handle
            </label>
            <input
              id="prof-username"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="ss-input mt-1"
            />
          </div>
        </div>

        <div>
          <label htmlFor="prof-bio" className="block text-xs font-medium text-[var(--color-muted)]">
            Bio
          </label>
          <textarea
            id="prof-bio"
            rows={3}
            maxLength={400}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="ss-textarea mt-1"
          />
        </div>

        <div>
          <label htmlFor="prof-genres" className="block text-xs font-medium text-[var(--color-muted)]">
            Favorite genres (comma separated)
          </label>
          <input
            id="prof-genres"
            type="text"
            value={genresText}
            onChange={(e) => setGenresText(e.target.value)}
            placeholder="Synthwave, Ambient, Acoustic"
            className="ss-input mt-1"
          />
        </div>

        <div>
          <label htmlFor="prof-pin" className="block text-xs font-medium text-[var(--color-muted)]">
            Pinned Featured Playlist (FR-PROF-003)
          </label>
          <select
            id="prof-pin"
            value={pinnedPlaylistId}
            onChange={(e) => setPinnedPlaylistId(e.target.value)}
            className="ss-select mt-1"
          >
            <option value="">None pinned</option>
            {myPlaylists.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 border-t border-[var(--color-border)] pt-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[var(--color-muted)]">Theme</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'DARK' | 'LIGHT')}
              className="ss-select mt-1"
            >
              <option value="DARK">Dark Studio</option>
              <option value="LIGHT">Light Mode</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-muted)]">Default Volume ({defaultVolume}%)</label>
            <input
              type="range"
              min={0}
              max={100}
              value={defaultVolume}
              onChange={(e) => setDefaultVolume(Number(e.target.value))}
              className="ss-range mt-3 w-full"
            />
          </div>
        </div>

        <div className="space-y-2 text-xs text-[var(--color-muted)]">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="ss-checkbox" checked={captionsEnabled} onChange={(e) => setCaptionsEnabled(e.target.checked)} />
            Prefer captions when available
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="ss-checkbox" checked={reducedMotion} onChange={(e) => setReducedMotion(e.target.checked)} />
            Reduced motion animations
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="ss-checkbox"
              checked={hideFloatingReactions}
              onChange={(e) => setHideFloatingReactions(e.target.checked)}
            />
            Hide floating room emoji reactions
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={clearListeningHistory}
            className="ss-btn ss-btn-danger text-xs"
          >
            Clear Listening History
          </button>
          <button
            type="submit"
            disabled={saving}
            className="ss-btn ss-btn-primary px-5 py-2.5 text-sm"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface FriendItem {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  liveRoom: { title: string; inviteCode?: string; status: string } | null;
}

interface RequestItem {
  id: string;
  sender?: { id: string; username: string; profile?: { displayName: string } | null };
  recipient?: { id: string; username: string; profile?: { displayName: string } | null };
}

export function FriendsPage() {
  const pushToast = useAuthStore((s) => s.pushToast);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<RequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<RequestItem[]>([]);
  const [activities, setActivities] = useState<
    Array<{ id: string; summary: string; createdAt: string; account?: { username: string } }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const [connRes, actRes] = await Promise.all([
        apiRequest<{ friends: FriendItem[]; incomingRequests: RequestItem[]; outgoingRequests: RequestItem[] }>(
          '/social/connections',
        ),
        apiRequest<{ activities: typeof activities }>('/social/activity'),
      ]);
      setFriends(connRes.friends);
      setIncoming(connRes.incomingRequests);
      setOutgoing(connRes.outgoingRequests);
      setActivities(actRes.activities);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load social connections.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const actRequest = async (action: 'accept' | 'reject' | 'cancel', id: string) => {
    try {
      if (action === 'cancel') {
        await apiRequest(`/social/requests/${id}`, { method: 'DELETE' });
      } else {
        await apiRequest(`/social/requests/${id}/${action}`, { method: 'POST' });
      }
      pushToast('success', 'Friend request updated');
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Action failed.');
    }
  };

  const removeFriend = async (userId: string) => {
    try {
      await apiRequest(`/social/connections/${userId}`, { method: 'DELETE' });
      pushToast('info', 'Removed connection');
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not remove friend.');
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Users className="h-6 w-6 text-[var(--color-primary)]" /> Friends &amp; Live Presence
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">See who is listening live and manage pending friend requests.</p>
        </div>
        <Link to="/users" className="ss-btn ss-btn-primary text-xs">
          Find People
        </Link>
      </div>

      {(incoming.length > 0 || outgoing.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="ss-surface p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-bold">Incoming Requests ({incoming.length})</h2>
            {incoming.length === 0 ? (
              <p className="text-xs text-[var(--color-muted)]">None waiting right now.</p>
            ) : (
              <div className="space-y-2">
                {incoming.map((req) => (
                  <div key={req.id} className="ss-subcard flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <Link to={`/profile/${req.sender?.username}`} className="truncate font-medium hover:text-[var(--color-secondary)]">
                      {req.sender?.profile?.displayName ?? req.sender?.username}
                    </Link>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => actRequest('accept', req.id)}
                        className="ss-btn ss-badge-success min-h-7 px-2.5 py-1 text-xs font-semibold"
                      >
                        <Check className="inline h-3.5 w-3.5" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => actRequest('reject', req.id)}
                        className="ss-btn ss-btn-danger min-h-7 px-2.5 py-1 text-xs"
                      >
                        <X className="inline h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ss-surface p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-bold">Sent Requests ({outgoing.length})</h2>
            {outgoing.length === 0 ? (
              <p className="text-xs text-[var(--color-muted)]">No pending outgoing requests.</p>
            ) : (
              <div className="space-y-2">
                {outgoing.map((req) => (
                  <div key={req.id} className="ss-subcard flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <Link to={`/profile/${req.recipient?.username}`} className="truncate font-medium hover:text-[var(--color-secondary)]">
                      {req.recipient?.profile?.displayName ?? req.recipient?.username}
                    </Link>
                    <button
                      type="button"
                      onClick={() => actRequest('cancel', req.id)}
                      className="ss-btn ss-btn-secondary min-h-7 px-2.5 py-1 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <section>
        <h2 className="mb-3 text-lg font-bold">Your Friends ({friends.length})</h2>
        {friends.length === 0 ? (
          <EmptyState
            title="No friends connected yet"
            description="Search for people you know to send friend requests and listen together."
            action={
              <Link to="/users" className="ss-btn ss-btn-primary text-xs">
                Search Users
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {friends.map((f) => (
              <div key={f.id} className="ss-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <Link to={`/profile/${f.username}`} className="flex min-w-0 items-center gap-2.5">
                    <div className="ss-avatar h-9 w-9 shrink-0 text-xs">
                      {f.avatarUrl ? (
                        <img src={resolveBackendAssetUrl(f.avatarUrl) ?? ''} alt={f.displayName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      ) : (
                        f.displayName[0]?.toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold hover:text-[var(--color-secondary)]">{f.displayName}</p>
                      <p className="truncate text-xs text-[var(--color-muted)]">@{f.username}</p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    title="Remove friend"
                    onClick={() => removeFriend(f.id)}
                    className="ss-btn ss-btn-ghost min-h-8 p-1.5 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                </div>
                {f.liveRoom && (
                  <div className="ss-subcard mt-3 flex items-center justify-between border-[rgba(34,197,94,0.34)] bg-[rgba(34,197,94,0.08)] px-3 py-2 text-xs">
                    <span className="truncate text-[var(--color-success)]">{f.liveRoom.title}</span>
                    {f.liveRoom.inviteCode && (
                      <Link to={`/rooms/join/${f.liveRoom.inviteCode}`} className="font-semibold text-[var(--color-secondary)] hover:underline">
                        Join
                      </Link>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
          <Activity className="h-5 w-5 text-[var(--color-secondary)]" /> Recent Activity Feed
        </h2>
        {activities.length === 0 ? (
          <EmptyState title="Quiet feed" description="Playlist creations, room launches, and new connections show up here." />
        ) : (
          <div className="space-y-2">
            {activities.map((act) => (
              <div key={act.id} className="ss-subcard flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                <span>
                  <strong className="text-[var(--color-secondary)]">@{act.account?.username ?? 'user'}</strong> — {act.summary}
                </span>
                <span className="text-[var(--color-muted)]">{new Date(act.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function UserDiscoveryPage() {
  const pushToast = useAuthStore((s) => s.pushToast);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<
    Array<{ id: string; username: string; profile?: { displayName: string; bio?: string | null } | null }>
  >([]);
  const [loading, setLoading] = useState(true);

  const search = useCallback(async (q: string) => {
    await Promise.resolve();
    setLoading(true);
    try {
      const res = await apiRequest<{ users: typeof users }>(`/social/search?q=${encodeURIComponent(q.trim())}`);
      setUsers(res.users);
    } catch {
      pushToast('error', 'Failed to search users.');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void Promise.resolve().then(() => search(''));
  }, [search]);

  const sendRequest = async (recipientId: string) => {
    try {
      await apiRequest('/social/requests', {
        method: 'POST',
        body: JSON.stringify({ recipientId }),
      });
      pushToast('success', 'Friend request sent');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Unable to send friend request.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Find People</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">Connect with other listeners on SoundSync.</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search(query);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--color-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by username or display name..."
            className="ss-input py-2.5 pl-9 pr-3"
          />
        </div>
        <button type="submit" className="ss-btn ss-btn-primary px-4 py-2.5 text-sm">
          Search
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : users.length === 0 ? (
        <EmptyState title="No users matched your search" description="Try another username or display name." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {users.map((u) => (
            <div key={u.id} className="ss-surface flex flex-col justify-between p-4">
              <div>
                <Link to={`/profile/${u.username}`} className="text-base font-semibold hover:text-[var(--color-secondary)]">
                  {u.profile?.displayName ?? u.username}
                </Link>
                <p className="text-xs text-[var(--color-muted)]">@{u.username}</p>
                {u.profile?.bio && <p className="mt-2 line-clamp-2 text-xs text-[var(--color-muted)]">{u.profile.bio}</p>}
              </div>
              <div className="mt-4 flex gap-2">
                <Link
                  to={`/profile/${u.username}`}
                  className="ss-btn ss-btn-secondary flex-1 py-1.5 text-xs"
                >
                  View Profile
                </Link>
                <button
                  type="button"
                  onClick={() => sendRequest(u.id)}
                  className="ss-btn ss-btn-primary flex-1 py-1.5 text-xs"
                >
                  <UserCheck className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function NotificationsPage() {
  const { setUnreadNotifications, pushToast } = useAuthStore();
  const [notifications, setNotifications] = useState<
    Array<{ id: string; title: string; body: string; isRead: boolean; actionUrl?: string | null; createdAt: string }>
  >([]);
  const [prefs, setPrefs] = useState({
    friendRequests: true,
    roomInvites: true,
    playlistCollabs: true,
    activityAlerts: true,
  });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    try {
      const res = await apiRequest<{
        notifications: typeof notifications;
        unreadCount: number;
        preferences: typeof prefs | null;
      }>('/notifications');
      setNotifications(res.notifications);
      setUnreadNotifications(res.unreadCount);
      if (res.preferences) setPrefs(res.preferences);
    } catch {
      pushToast('error', 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, [pushToast, setUnreadNotifications]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  };

  const markAll = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    await load();
  };

  const updatePref = async (key: keyof typeof prefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    await apiRequest('/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(next),
    });
    pushToast('info', 'Notification preference saved');
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <div className="flex items-center justify-between">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Bell className="h-6 w-6 text-[var(--color-primary)]" /> Notifications
          </h1>
          {notifications.some((n) => !n.isRead) && (
            <button type="button" onClick={markAll} className="text-xs font-semibold text-[var(--color-secondary)] hover:underline">
              Mark all read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <EmptyState title="All caught up" description="Friend requests, room invites, and platform updates appear here." />
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`ss-surface flex items-start justify-between gap-3 p-4 ${
                  n.isRead ? '' : 'border-[var(--color-border-strong)] bg-[rgba(139,92,246,0.1)]'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">{n.body}</p>
                  <span className="mt-1 block text-[11px] text-[var(--color-muted)]">{new Date(n.createdAt).toLocaleString()}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {n.actionUrl && (
                    <Link to={n.actionUrl} className="ss-btn ss-btn-primary min-h-7 px-3 py-1 text-xs">
                      Open
                    </Link>
                  )}
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      className="ss-btn ss-btn-secondary min-h-7 px-2.5 py-1 text-xs"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="ss-surface p-5 lg:col-span-4">
        <h2 className="text-base font-bold">Alert Preferences</h2>
        <div className="mt-4 space-y-3 text-sm">
          {[
            { key: 'friendRequests', label: 'Friend requests & acceptances' },
            { key: 'roomInvites', label: 'Room invitations' },
            { key: 'playlistCollabs', label: 'Playlist collaborations' },
            { key: 'activityAlerts', label: 'Activity alerts' },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--color-muted)]">{item.label}</span>
              <input
                type="checkbox"
                className="ss-checkbox"
                checked={prefs[item.key as keyof typeof prefs]}
                onChange={() => updatePref(item.key as keyof typeof prefs)}
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { user, clearSession, pushToast } = useAuthStore();
  const stopPlayer = usePlayerStore((s) => s.stop);
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<Array<{ id: string; userAgent?: string | null; ipAddress?: string | null; createdAt: string }>>([]);
  const [mfaSetupData, setMfaSetupData] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSessions = useCallback(async () => {
    await Promise.resolve();
    try {
      const res = await apiRequest<{ sessions: typeof sessions }>('/auth/sessions');
      setSessions(res.sessions);
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadSessions());
  }, [loadSessions]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/auth/password/change', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      pushToast('success', 'Password changed successfully');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Password change failed.');
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/auth/email/change', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newEmail }),
      });
      setNewEmail('');
      pushToast('success', 'Verification sent to new email address');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Email change failed.');
    }
  };

  const handleStartMfa = async () => {
    try {
      const res = await apiRequest<{ secret: string; otpauthUrl: string }>('/auth/mfa/setup', { method: 'POST' });
      setMfaSetupData(res);
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not initiate MFA setup.');
    }
  };

  const handleMfaToggle = async (enable: boolean) => {
    try {
      await apiRequest(`/auth/mfa/${enable ? 'enable' : 'disable'}`, {
        method: 'POST',
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      setMfaSetupData(null);
      setMfaCode('');
      pushToast('success', enable ? 'MFA enabled' : 'MFA disabled');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'MFA confirmation failed.');
    }
  };

  const handleExport = async () => {
    try {
      const res = await apiRequest('/auth/export');
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `soundsync-export-${user?.username ?? 'account'}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast('success', 'Account data exported');
    } catch {
      pushToast('error', 'Failed to export personal data.');
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ currentPassword: deletePassword }),
      });
      socketManager.disconnect();
      stopPlayer();
      clearSession();
      pushToast('info', 'Account deleted permanently');
      navigate('/');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Account deletion failed.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Settings className="h-6 w-6 text-[var(--color-primary)]" /> Account &amp; Security Settings
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">Manage password, 2FA, sessions, privacy controls, and data portability.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/profile/edit" className="ss-btn ss-btn-secondary text-xs">
            Edit Profile
          </Link>
          <Link to="/settings/privacy" className="ss-btn ss-btn-primary text-xs">
            Privacy &amp; Blocks
          </Link>
        </div>
      </div>

      {!user?.emailVerified && (
        <div className="ss-surface flex flex-wrap items-center justify-between gap-3 border-[rgba(245,158,11,0.38)] bg-[rgba(245,158,11,0.1)] p-4 text-xs">
          <span className="text-[var(--color-warning)]">Your email address is not yet verified. Friend requests and hosting require verification.</span>
          <button
            type="button"
            onClick={() =>
              void apiRequest('/auth/verify-email/resend', { method: 'POST' })
                .then(() => pushToast('info', 'Verification email sent'))
                .catch((err) =>
                  pushToast('error', err instanceof ApiError ? err.message : 'Unable to resend verification email.'),
                )
            }
            className="ss-btn ss-badge-warning min-h-8 px-3 py-1.5 text-xs font-bold"
          >
            Resend Email
          </button>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <form onSubmit={handleChangePassword} className="ss-surface space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Key className="h-4 w-4 text-[var(--color-primary)]" /> Change Password
          </h2>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="ss-input"
          />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New strong password"
            className="ss-input"
          />
          <button type="submit" className="ss-btn ss-btn-primary w-full py-2 text-xs">
            Update Password
          </button>
        </form>

        <form onSubmit={handleChangeEmail} className="ss-surface space-y-3 p-5">
          <h2 className="text-sm font-bold">Update Email Address</h2>
          <p className="text-xs text-[var(--color-muted)]">Current: {user?.email}</p>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Confirm current password"
            className="ss-input"
          />
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="new@example.com"
            className="ss-input"
          />
          <button type="submit" className="ss-btn ss-btn-secondary w-full py-2 text-xs">
            Request Email Change
          </button>
        </form>
      </div>

      <div className="ss-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Shield className="h-4 w-4 text-[var(--color-primary)]" /> Two-Factor Authentication (TOTP MFA)
            </h2>
            <p className="text-xs text-[var(--color-muted)]">Add a 6-digit authenticator challenge on sign in.</p>
          </div>
          {!mfaSetupData && !user?.mfaEnabled && (
            <button type="button" onClick={handleStartMfa} className="ss-btn ss-btn-primary text-xs">
              Set Up MFA
            </button>
          )}
        </div>
        {(mfaSetupData || user?.mfaEnabled) && (
          <div className="ss-subcard space-y-2 p-4 text-xs">
            {mfaSetupData && (
              <>
                <p className="text-[var(--color-muted)]">Add this secret key to Google Authenticator / 1Password:</p>
                <code className="block break-all rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-2 font-mono text-[var(--color-secondary)]">{mfaSetupData.secret}</code>
              </>
            )}
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="6-digit verification code"
                className="ss-input flex-1"
              />
              <button
                type="button"
                onClick={() => handleMfaToggle(!user?.mfaEnabled)}
                className="ss-btn ss-btn-primary px-4 py-2 text-xs"
              >
                {user?.mfaEnabled ? 'Disable MFA' : 'Confirm & Enable'}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="ss-surface p-5">
        <h2 className="mb-3 text-sm font-bold">Active Sessions ({sessions.length})</h2>
        {loading ? (
          <LoadingSkeleton rows={2} />
        ) : sessions.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)]">No active sessions listed.</p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id} className="ss-subcard flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium">{s.userAgent ?? 'Browser Session'}</p>
                  <p className="text-[var(--color-muted)]">
                    {s.ipAddress ?? 'local'} • {new Date(s.createdAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => apiRequest(`/auth/sessions/${s.id}`, { method: 'DELETE' }).then(loadSessions)}
                  className="ss-btn ss-btn-danger min-h-7 px-2.5 py-1 text-xs"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="ss-surface flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-sm font-bold">Export Personal Data (JSON)</h2>
          <p className="text-xs text-[var(--color-muted)]">Download your profile, playlists, and listening logs.</p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="ss-btn ss-btn-secondary text-xs"
        >
          <Download className="h-4 w-4" /> Download Export
        </button>
      </div>

      <form onSubmit={handleDeleteAccount} className="ss-danger-zone space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--color-danger)]">
          <ShieldAlert className="h-4 w-4" /> Danger Zone — Delete Account
        </h2>
        <p className="text-xs text-[var(--color-muted)]">Enter your password to permanently erase your account and sessions.</p>
        <div className="flex flex-wrap gap-2">
          <input
            type="password"
            required
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Current password"
            className="ss-input min-w-0 flex-1"
          />
          <button type="submit" className="ss-btn ss-btn-danger text-xs font-bold">
            <Trash2 className="h-4 w-4" /> Delete Account
          </button>
        </div>
      </form>
    </div>
  );
}

export function PrivacySettingsPage() {
  const pushToast = useAuthStore((s) => s.pushToast);
  const [profileVisibility, setProfileVisibility] = useState<'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE'>('PUBLIC');
  const [activityVisibility, setActivityVisibility] = useState<'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE'>('FRIENDS_ONLY');
  const [dmPolicy, setDmPolicy] = useState<'FRIENDS_ONLY' | 'NOBODY'>('FRIENDS_ONLY');
  const [blockedUsers, setBlockedUsers] = useState<
    Array<{ id: string; blockedId: string; blocked: { id: string; username: string; profile?: { displayName: string } | null } }>
  >([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    try {
      const [meRes, blkRes] = await Promise.all([
        apiRequest<{ profile: { profileVisibility: typeof profileVisibility; activityVisibility: typeof activityVisibility; dmPolicy: typeof dmPolicy } }>(
          '/users/me/profile',
        ),
        apiRequest<{ blockedUsers: typeof blockedUsers }>('/social/blocks'),
      ]);
      setProfileVisibility(meRes.profile.profileVisibility);
      setActivityVisibility(meRes.profile.activityVisibility);
      setDmPolicy(meRes.profile.dmPolicy);
      setBlockedUsers(blkRes.blockedUsers);
    } catch {
      pushToast('error', 'Could not load privacy settings.');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const savePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/users/me/privacy', {
        method: 'PUT',
        body: JSON.stringify({ profileVisibility, activityVisibility, dmPolicy }),
      });
      pushToast('success', 'Privacy preferences saved');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Save failed.');
    }
  };

  const unblock = async (userId: string) => {
    await apiRequest(`/social/blocks/${userId}`, { method: 'DELETE' });
    pushToast('info', 'User unblocked');
    await load();
  };

  if (loading) return <LoadingSkeleton rows={3} />;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Lock className="h-6 w-6 text-[var(--color-primary)]" /> Privacy &amp; Blocked Users
        </h1>
        <Link to="/settings" className="text-xs font-semibold text-[var(--color-secondary)] hover:underline">
          ← Back to Security Settings
        </Link>
      </div>

      <form onSubmit={savePrivacy} className="ss-surface space-y-4 p-6">
        <div>
          <label className="block text-xs font-medium text-[var(--color-muted)]">Profile Visibility</label>
          <select
            value={profileVisibility}
            onChange={(e) => setProfileVisibility(e.target.value as typeof profileVisibility)}
            className="ss-select mt-1"
          >
            <option value="PUBLIC">Public</option>
            <option value="FRIENDS_ONLY">Friends Only</option>
            <option value="PRIVATE">Private</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--color-muted)]">Listening Activity &amp; Live Room Visibility</label>
          <select
            value={activityVisibility}
            onChange={(e) => setActivityVisibility(e.target.value as typeof activityVisibility)}
            className="ss-select mt-1"
          >
            <option value="PUBLIC">Public</option>
            <option value="FRIENDS_ONLY">Friends Only</option>
            <option value="PRIVATE">Hidden (Private)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--color-muted)]">Room Invitation / Direct Contact Policy</label>
          <select
            value={dmPolicy}
            onChange={(e) => setDmPolicy(e.target.value as typeof dmPolicy)}
            className="ss-select mt-1"
          >
            <option value="FRIENDS_ONLY">Friends Only</option>
            <option value="NOBODY">Nobody</option>
          </select>
        </div>
        <button type="submit" className="ss-btn ss-btn-primary px-5 py-2 text-sm">
          Save Privacy Controls
        </button>
      </form>

      <div className="ss-surface p-6">
        <h2 className="mb-3 text-base font-bold">Blocked Accounts ({blockedUsers.length})</h2>
        {blockedUsers.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)]">You have not blocked any users.</p>
        ) : (
          <div className="space-y-2">
            {blockedUsers.map((entry) => (
              <div key={entry.id} className="ss-subcard flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                <span>
                  {entry.blocked.profile?.displayName ?? entry.blocked.username}{' '}
                  <span className="text-xs text-[var(--color-muted)]">@{entry.blocked.username}</span>
                </span>
                <button
                  type="button"
                  onClick={() => unblock(entry.blockedId)}
                  className="ss-btn ss-btn-secondary min-h-7 px-3 py-1 text-xs"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
