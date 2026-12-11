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
          <ListMusic className="h-6 w-6 text-indigo-400" /> Your Playlists
        </h1>
        <p className="mt-1 text-sm text-slate-400">Create solo or collaborative collections to share or load into rooms.</p>
      </div>

      <form onSubmit={handleCreate} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="text-sm font-bold text-white">New Playlist</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-12">
          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Playlist title"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white sm:col-span-4"
          />
          <input
            type="text"
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white sm:col-span-4"
          />
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as typeof visibility)}
            aria-label="Playlist visibility"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white sm:col-span-2"
          >
            <option value="PUBLIC">Public</option>
            <option value="FRIENDS_ONLY">Friends Only</option>
            <option value="PRIVATE">Private</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50 sm:col-span-2"
          >
            <Plus className="h-4 w-4" /> {creating ? 'Saving...' : 'Create'}
          </button>
        </div>
        <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={isCollaborative}
            onChange={(e) => setIsCollaborative(e.target.checked)}
            className="rounded border-slate-700 bg-slate-950"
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
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-indigo-500/40"
            >
              <div>
                <div className="mb-3 flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-slate-950">
                  {p.coverUrl ? (
                    <img src={resolveBackendAssetUrl(p.coverUrl) ?? ''} alt={p.title} className="h-full w-full object-cover" />
                  ) : (
                    <ListMusic className="h-10 w-10 text-indigo-400/70" />
                  )}
                </div>
                <p className="truncate text-base font-semibold text-white">{p.title}</p>
                {p.description && <p className="mt-1 line-clamp-2 text-xs text-slate-400">{p.description}</p>}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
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
      <div className="flex flex-wrap items-start justify-between gap-5 rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-950">
            {playlist.coverUrl ? (
              <img src={resolveBackendAssetUrl(playlist.coverUrl) ?? ''} alt={playlist.title} className="h-full w-full object-cover" />
            ) : (
              <ListMusic className="h-10 w-10 text-indigo-400" />
            )}
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
              {playlist.visibility} {playlist.isCollaborative ? '• Collaborative' : ''}
            </span>
            <h1 className="mt-1 text-2xl font-bold">{playlist.title}</h1>
            {playlist.description && <p className="mt-1 max-w-xl text-sm text-slate-300">{playlist.description}</p>}
            <p className="mt-2 text-xs text-slate-400">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400"
            >
              <Play className="h-4 w-4" /> Play Playlist
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleLike}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              liked ? 'border-rose-500/40 bg-rose-500/15 text-rose-300' : 'border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Heart className="h-4 w-4" /> {liked ? 'Liked' : 'Like'}
          </button>
          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                {editing ? 'Cancel Edit' : 'Edit Details'}
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800">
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDeletePlaylist}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Confirm Delete
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {editing && isOwner && (
        <form onSubmit={handleSaveMeta} className="grid gap-3 rounded-2xl border border-indigo-500/30 bg-slate-900 p-4 sm:grid-cols-12">
          <input
            type="text"
            aria-label="Edit playlist title"
            required
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            placeholder="Title"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white sm:col-span-4"
          />
          <input
            type="text"
            aria-label="Edit playlist description"
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            placeholder="Description"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white sm:col-span-4"
          />
          <select
            aria-label="Edit playlist visibility"
            value={editVisibility}
            onChange={(e) => setEditVisibility(e.target.value as typeof editVisibility)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white sm:col-span-2"
          >
            <option value="PUBLIC">Public</option>
            <option value="FRIENDS_ONLY">Friends Only</option>
            <option value="PRIVATE">Private</option>
          </select>
          <button type="submit" className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white sm:col-span-2">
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
            className="w-full rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              className="shrink-0 rounded-xl border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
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
            <Link to="/discover" className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white">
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
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => playTrack(item.mediaRef, tracks)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500 hover:text-white"
                >
                  <Play className="ml-0.5 h-3.5 w-3.5" />
                </button>
                <div className="min-w-0">
                  <Link to={`/tracks/${item.mediaRef.id}`} className="block truncate text-sm font-medium hover:text-indigo-300">
                    {item.mediaRef.title}
                  </Link>
                  <p className="truncate text-xs text-slate-400">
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
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={idx === playlist.items!.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove item"
                    onClick={() => handleRemoveItem(item.id)}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-slate-800"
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
