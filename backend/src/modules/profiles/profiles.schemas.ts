import { z } from 'zod';
import { usernameRegex } from '../auth/auth.schemas';

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  username: z.string().trim().regex(usernameRegex).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  favoriteGenres: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
});

export const updatePinsSchema = z.object({
  pinnedPlaylistId: z.string().uuid().nullable().optional(),
  pinnedTrackId: z.string().uuid().nullable().optional(),
});

export const updatePrivacySchema = z.object({
  profileVisibility: z.enum(['PUBLIC', 'FRIENDS_ONLY', 'PRIVATE']).optional(),
  activityVisibility: z.enum(['PUBLIC', 'FRIENDS_ONLY', 'PRIVATE']).optional(),
  dmPolicy: z.enum(['FRIENDS_ONLY', 'NOBODY']).optional(),
});

export const updatePreferencesSchema = z.object({
  theme: z.enum(['DARK', 'LIGHT']).optional(),
  defaultVolume: z.number().min(0).max(1).optional(),
  reducedMotion: z.boolean().optional(),
  captionsEnabled: z.boolean().optional(),
  hideFloatingReactions: z.boolean().optional(),
});
