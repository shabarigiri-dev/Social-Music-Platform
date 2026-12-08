import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const prisma = new PrismaClient();

// Legal Creative Commons / Public Domain demo catalog (no copyrighted commercial streaming assumed)
const LEGAL_DEMO_TRACKS = [
  {
    provider: 'SAMPLE_CC' as const,
    externalId: 'cc-001-midnight-horizon',
    mediaType: 'TRACK' as const,
    title: 'Midnight Horizon (CC-BY Demo)',
    artistName: 'Aurora Synth Collective',
    artistExternalId: 'artist-aurora-synth',
    albumTitle: 'Neon Sketches',
    category: 'Electronic',
    durationMs: 184000,
    artworkUrl: null,
    streamUrl: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Example.ogg/Example.ogg.mp3',
    externalUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseInfo: 'CC-BY 4.0 Public Demo Reference',
    isEmbeddable: true,
    isFeatured: true,
    playCount: 420,
  },
  {
    provider: 'SAMPLE_CC' as const,
    externalId: 'cc-002-rainy-lofi',
    mediaType: 'TRACK' as const,
    title: 'Rainy Window Study Beat',
    artistName: 'Koto & Tape',
    artistExternalId: 'artist-koto-tape',
    albumTitle: 'Midnight Desk',
    category: 'Lo-Fi',
    durationMs: 162000,
    artworkUrl: null,
    streamUrl: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Example.ogg/Example.ogg.mp3',
    externalUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseInfo: 'CC-BY 4.0 Public Demo Reference',
    isEmbeddable: true,
    isFeatured: true,
    playCount: 380,
  },
  {
    provider: 'SAMPLE_CC' as const,
    externalId: 'cc-003-golden-acoustic',
    mediaType: 'TRACK' as const,
    title: 'Golden Hour Acoustic',
    artistName: 'Mira Lin',
    artistExternalId: 'artist-mira-lin',
    albumTitle: 'Sunlit Strings',
    category: 'Indie',
    durationMs: 205000,
    artworkUrl: null,
    streamUrl: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Example.ogg/Example.ogg.mp3',
    externalUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseInfo: 'CC-BY 4.0 Public Demo Reference',
    isEmbeddable: true,
    isFeatured: true,
    playCount: 310,
  },
  {
    provider: 'SAMPLE_CC' as const,
    externalId: 'cc-004-velvet-jazz',
    mediaType: 'TRACK' as const,
    title: 'Velvet Espresso Quartet',
    artistName: 'Blue Note Commons',
    artistExternalId: 'artist-blue-note-commons',
    albumTitle: 'Late Night Vinyl',
    category: 'Jazz',
    durationMs: 241000,
    artworkUrl: null,
    streamUrl: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Example.ogg/Example.ogg.mp3',
    externalUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseInfo: 'CC-BY 4.0 Public Demo Reference',
    isEmbeddable: true,
    isFeatured: false,
    playCount: 255,
  },
  {
    provider: 'SAMPLE_CC' as const,
    externalId: 'cc-005-ambient-orbit',
    mediaType: 'TRACK' as const,
    title: 'Deep Space Drift',
    artistName: 'Aurora Synth Collective',
    artistExternalId: 'artist-aurora-synth',
    albumTitle: 'Orbital Calm',
    category: 'Ambient',
    durationMs: 276000,
    artworkUrl: null,
    streamUrl: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Example.ogg/Example.ogg.mp3',
    externalUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseInfo: 'CC-BY 4.0 Public Demo Reference',
    isEmbeddable: true,
    isFeatured: true,
    playCount: 290,
  },
  {
    provider: 'SAMPLE_CC' as const,
    externalId: 'cc-006-hiphop-groove',
    mediaType: 'TRACK' as const,
    title: 'City Skyline Groove',
    artistName: 'Metro Beat Lab',
    artistExternalId: 'artist-metro-beat-lab',
    albumTitle: 'Concrete Echoes',
    category: 'Hip-Hop',
    durationMs: 192000,
    artworkUrl: null,
    streamUrl: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Example.ogg/Example.ogg.mp3',
    externalUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseInfo: 'CC-BY 4.0 Public Demo Reference',
    isEmbeddable: true,
    isFeatured: false,
    playCount: 215,
  },
  {
    provider: 'SAMPLE_CC' as const,
    externalId: 'cc-007-open-cinema-video',
    mediaType: 'VIDEO' as const,
    title: 'Big Buck Bunny (Open CC Film Clip)',
    artistName: 'Blender Foundation',
    artistExternalId: 'artist-blender-foundation',
    albumTitle: 'Open Movie Project',
    category: 'Watch-Together',
    durationMs: 60000,
    artworkUrl: null,
    streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    externalUrl: 'https://peach.blender.org/',
    licenseInfo: 'Creative Commons Attribution 3.0',
    isEmbeddable: true,
    isFeatured: true,
    playCount: 510,
  },
];

export async function seedCatalog(): Promise<void> {
  for (const track of LEGAL_DEMO_TRACKS) {
    await prisma.mediaReference.upsert({
      where: {
        provider_externalId: {
          provider: track.provider,
          externalId: track.externalId,
        },
      },
      update: {
        title: track.title,
        category: track.category,
        isFeatured: track.isFeatured,
        streamUrl: track.streamUrl,
        licenseInfo: track.licenseInfo,
      },
      create: track,
    });
  }
}

if (require.main === module) {
  seedCatalog()
    .then(() => {
      console.log(`Seeded ${LEGAL_DEMO_TRACKS.length} legal demo media items cleanly.`);
    })
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
