import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Heart,
  ImagePlus,
  ListMusic,
  Lock,
  Play,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { ApiError, apiRequest, resolveBackendAssetUrl } from '../../core/api/client';
import { type MediaTrack, usePlayerStore } from '../../core/store/usePlayerStore';
import { useAuthStore } from '../../core/store/useAuthStore';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../shared/components/UIPrimitives';

interface PlaylistItemRow {
  id: string;
  position: number;
  mediaRef: MediaTrack;
}

interface PlaylistRecord {
  id: string;
  ownerId: string;
  title: string;
  description?: string | null;
  coverUrl?: string | null;
  visibility: 'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE';
  isCollaborative: boolean;
  likedByMe?: boolean;
  owner?: { id: string; username: string; profile?: { displayName?: string | null } | null };
  items?: PlaylistItemRow[];
  _count?: { items?: number; likes?: number };
}

export function PlaylistsIndexPage() {
  const pushToast = useAuthStore((s) => s.pushToast);
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE'>('PUBLIC');
  const [isCollaborative, setIsCollaborative] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ playlists: PlaylistRecord[] }>('/playlists');
      setPlaylists(res.playlists);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load playlists.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const created = await apiRequest<PlaylistRecord>('/playlists', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          visibility,
          isCollaborative,
        }),
      });
      setTitle('');
      setDescription('');
      pushToast('success', `Playlist "${created.title}" created`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not create playlist.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <ListMusic className="h-6 w-6 text-[var(--color-primary)]" /> Your Playlists
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">Create solo or collaborative collections to share or load into rooms.</p>
      </div>

      <form onSubmit={handleCreate} className="ss-surface p-5">
        <h2 className="text-sm font-bold">New Playlist</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-12">
          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Playlist title"
            className="ss-input sm:col-span-4"
          />
          <input
            type="text"
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
            className="ss-input sm:col-span-4"
          />
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as typeof visibility)}
            aria-label="Playlist visibility"
            className="ss-select sm:col-span-2"
          >
            <option value="PUBLIC">Public</option>
            <option value="FRIENDS_ONLY">Friends Only</option>
            <option value="PRIVATE">Private</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="ss-btn ss-btn-primary sm:col-span-2"
          >
            <Plus className="h-4 w-4" /> {creating ? 'Saving...' : 'Create'}
          </button>
        </div>
        <label className="mt-3 inline-flex items-center gap-2 text-xs text-[var(--color-muted)]">
          <input
            type="checkbox"
            checked={isCollaborative}
            onChange={(e) => setIsCollaborative(e.target.checked)}
            className="ss-checkbox"
          />
          Allow collaborative editing
        </label>
      </form>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : playlists.length === 0 ? (
        <EmptyState title="No playlists yet" description="Create your first playlist above, then add tracks from Discover or Search." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {playlists.map((p) => (
            <Link
              key={p.id}
              to={`/playlists/${p.id}`}
              className="ss-card-interactive flex flex-col justify-between p-4"
            >
              <div>
                <div className="ss-artwork-frame mb-3 flex aspect-video items-center justify-center">
                  {p.coverUrl ? (
                    <img src={resolveBackendAssetUrl(p.coverUrl) ?? ''} alt={p.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <ListMusic className="h-10 w-10 text-[var(--color-primary)] opacity-75" />
                  )}
                </div>
                <p className="truncate text-base font-semibold">{p.title}</p>
                {p.description && <p className="mt-1 line-clamp-2 text-xs text-[var(--color-muted)]">{p.description}</p>}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-[var(--color-muted)]">
                <span className="inline-flex items-center gap-1">
                  {p.visibility === 'PRIVATE' ? <Lock className="h-3.5 w-3.5" /> : <Users className="h-3.5 w-3.5" />}
                  {p.visibility}
                </span>
                <span>{p._count?.items ?? 0} tracks</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function PlaylistDetailsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const pushToast = useAuthStore((s) => s.pushToast);
  const playTrack = usePlayerStore((s) => s.playTrack);

  const [playlist, setPlaylist] = useState<PlaylistRecord | null>(null);
  const [liked, setLiked] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editVisibility, setEditVisibility] = useState<'PUBLIC' | 'FRIENDS_ONLY' | 'PRIVATE'>('PUBLIC');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PlaylistRecord>(`/playlists/${id}`);
      setPlaylist(res);
      setLiked(Boolean(res.likedByMe));
      setEditTitle(res.title);
      setEditDescription(res.description ?? '');
      setEditVisibility(res.visibility);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load playlist.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const isOwner = playlist?.ownerId === user?.id;

  const handleToggleLike = async () => {
    if (!playlist) return;
    try {
      if (liked) {
        await apiRequest(`/social/playlists/${playlist.id}/like`, { method: 'DELETE' });
        setLiked(false);
      } else {
        await apiRequest(`/social/playlists/${playlist.id}/like`, { method: 'POST' });
        setLiked(true);
      }
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Failed to update like.');
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !playlist) return;
    const form = new FormData();
    form.append('cover', file);
    try {
      await apiRequest(`/playlists/${playlist.id}/cover`, {
        method: 'PUT',
        isFormData: true,
        body: form,
      });
      pushToast('success', 'Playlist cover updated');
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Cover upload failed (PNG/JPEG/WebP <= 2MB).');
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    if (!playlist) return;
    try {
      await apiRequest(`/playlists/${playlist.id}/items/${itemId}`, { method: 'DELETE' });
      pushToast('info', 'Track removed from playlist');
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Could not remove item.');
    }
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    if (!playlist?.items) return;
    const target = index + dir;
    if (target < 0 || target >= playlist.items.length) return;
    const reordered = [...playlist.items];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(target, 0, moved);
    try {
      await apiRequest(`/playlists/${playlist.id}/items/reorder`, {
        method: 'PATCH',
        body: JSON.stringify({ itemIds: reordered.map((i) => i.id) }),
      });
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Reorder failed.');
    }
  };

  const handleDeletePlaylist = async () => {
    if (!playlist) return;
    try {
      await apiRequest(`/playlists/${playlist.id}`, { method: 'DELETE' });
      pushToast('info', 'Playlist deleted');
      navigate('/playlists');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Delete failed.');
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlist) return;
    try {
      await apiRequest(`/playlists/${playlist.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDescription.trim() || undefined,
          visibility: editVisibility,
        }),
      });
      setEditing(false);
      pushToast('success', 'Playlist updated');
      await load();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Failed to update playlist.');
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error || !playlist) return <ErrorBanner message={error ?? 'Playlist not found'} onRetry={load} />;

  const tracks = (playlist.items ?? []).map((i) => i.mediaRef);
  const q = filterText.trim().toLowerCase();
  const visibleItems = (playlist.items ?? []).filter(
    (item) =>
      !q ||
      item.mediaRef.title.toLowerCase().includes(q) ||
      item.mediaRef.artistName.toLowerCase().includes(q) ||
      item.mediaRef.provider.toLowerCase().includes(q),
  );

  return (
    <div className="space-y-6">
      <div className="ss-hero-panel flex flex-wrap items-start justify-between gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <div className="ss-artwork-frame flex h-24 w-24 shrink-0 items-center justify-center sm:h-28 sm:w-28">
            {playlist.coverUrl ? (
              <img src={resolveBackendAssetUrl(playlist.coverUrl) ?? ''} alt={playlist.title} decoding="async" className="h-full w-full object-cover" />
            ) : (
              <ListMusic className="h-10 w-10 text-[var(--color-primary)]" />
            )}
          </div>
          <div>
            <span className="ss-badge">
              {playlist.visibility} {playlist.isCollaborative ? '• Collaborative' : ''}
            </span>
            <h1 className="mt-2 text-2xl font-bold">{playlist.title}</h1>
            {playlist.description && <p className="mt-1 max-w-xl text-sm text-[var(--color-muted)]">{playlist.description}</p>}
            <p className="mt-2 text-xs text-[var(--color-muted)]">
              Curated by {playlist.owner?.profile?.displayName ?? playlist.owner?.username ?? 'User'} • {tracks.length} tracks •{' '}
              {playlist._count?.likes ?? 0} likes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => playTrack(tracks[0]!, tracks)}
              className="ss-btn ss-btn-primary text-xs"
            >
              <Play className="h-4 w-4" /> Play Playlist
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleLike}
            className={`ss-btn text-xs ${
              liked ? 'ss-btn-highlight' : 'ss-btn-secondary'
            }`}
          >
            <Heart className="h-4 w-4" /> {liked ? 'Liked' : 'Like'}
          </button>
          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="ss-btn ss-btn-secondary text-xs"
              >
                {editing ? 'Cancel Edit' : 'Edit Details'}
              </button>
              <label className="ss-btn ss-btn-secondary cursor-pointer text-xs">
                <ImagePlus className="h-4 w-4" /> Upload Cover
                <input
                  type="file"
                  aria-label="Upload playlist cover"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleCoverUpload}
                />
              </label>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="ss-btn ss-btn-danger text-xs"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDeletePlaylist}
                  className="ss-btn ss-btn-danger text-xs font-bold"
                >
                  Confirm Delete
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {editing && isOwner && (
        <form onSubmit={handleSaveMeta} className="ss-surface grid gap-3 border-[var(--color-border-strong)] p-4 sm:grid-cols-12">
          <input
            type="text"
            aria-label="Edit playlist title"
            required
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            placeholder="Title"
            className="ss-input sm:col-span-4"
          />
          <input
            type="text"
            aria-label="Edit playlist description"
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            placeholder="Description"
            className="ss-input sm:col-span-4"
          />
          <select
            aria-label="Edit playlist visibility"
            value={editVisibility}
            onChange={(e) => setEditVisibility(e.target.value as typeof editVisibility)}
            className="ss-select sm:col-span-2"
          >
            <option value="PUBLIC">Public</option>
            <option value="FRIENDS_ONLY">Friends Only</option>
            <option value="PRIVATE">Private</option>
          </select>
          <button type="submit" className="ss-btn ss-btn-primary text-xs sm:col-span-2">
            Save
          </button>
        </form>
      )}

      {tracks.length > 0 && (
        <div className="flex items-center gap-2">
          <input
            type="search"
            aria-label="Filter playlist tracks"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter tracks in this playlist by title, artist, or provider..."
            className="ss-input text-xs"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              className="ss-btn ss-btn-secondary shrink-0 text-xs"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {(!playlist.items || playlist.items.length === 0) ? (
        <EmptyState
          title="This playlist is empty"
          description="Browse Discover or Search to add Creative Commons or Jamendo tracks here."
          action={
            <Link to="/discover" className="ss-btn ss-btn-primary text-xs">
              Browse Music
            </Link>
          }
        />
      ) : visibleItems.length === 0 ? (
        <EmptyState title="No tracks match your filter" description="Clear the filter above to see the full playlist order." />
      ) : (
        <div className="space-y-2">
          {visibleItems.map((item, idx) => (
            <div
              key={item.id}
              className="ss-subcard ss-subcard-hover flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => playTrack(item.mediaRef, tracks)}
                  className="ss-play-fab flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                >
                  <Play className="ml-0.5 h-3.5 w-3.5" />
                </button>
                <div className="min-w-0">
                  <Link to={`/tracks/${item.mediaRef.id}`} className="block truncate text-sm font-medium hover:text-[var(--color-secondary)]">
                    {item.mediaRef.title}
                  </Link>
                  <p className="truncate text-xs text-[var(--color-muted)]">
                    {item.mediaRef.artistName} • {item.mediaRef.provider}
                  </p>
                </div>
              </div>
              {isOwner && !q && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    className="ss-btn ss-btn-ghost min-h-8 p-1.5 text-[var(--color-muted)]"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={idx === playlist.items!.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    className="ss-btn ss-btn-ghost min-h-8 p-1.5 text-[var(--color-muted)]"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove item"
                    onClick={() => handleRemoveItem(item.id)}
                    className="ss-btn ss-btn-ghost min-h-8 p-1.5 text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
