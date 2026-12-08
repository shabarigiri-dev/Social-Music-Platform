export interface FrontendFeatureBoundary {
  moduleId: string;
  key: string;
  label: string;
}

export const FRONTEND_FEATURES: readonly FrontendFeatureBoundary[] = [
  { moduleId: 'MOD-01', key: 'auth', label: 'Authentication & Legal' },
  { moduleId: 'MOD-02', key: 'profile', label: 'Profiles & Preferences' },
  { moduleId: 'MOD-03', key: 'discovery', label: 'Music Discovery & Directory' },
  { moduleId: 'MOD-04', key: 'player', label: 'Legal Media Playback' },
  { moduleId: 'MOD-05', key: 'playlists', label: 'Playlist Management' },
  { moduleId: 'MOD-06', key: 'rooms', label: 'Listening & Watch Rooms' },
  { moduleId: 'MOD-07', key: 'chat', label: 'Real-Time Chat & Reactions' },
  { moduleId: 'MOD-08', key: 'social', label: 'Social Connections' },
  { moduleId: 'MOD-09', key: 'notifications', label: 'Notifications' },
  { moduleId: 'MOD-10', key: 'moderation', label: 'Trust, Safety & Admin' },
];
