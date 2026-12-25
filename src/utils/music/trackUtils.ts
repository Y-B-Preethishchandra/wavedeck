import type {
  ImportAudioAsset,
  LrcLine,
  Playlist,
  Track,
  TrackBookmark,
} from '../../types/music';

const AUDIO_FILE_EXTENSIONS = new Set([
  'aac',
  'amr',
  'aiff',
  'aif',
  'aifc',
  'caf',
  'flac',
  'm4a',
  'm4b',
  'mp3',
  'mp4',
  'oga',
  'ogg',
  'opus',
  '3gp',
  '3g2',
  'wav',
]);

const METADATA_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

const AUDIO_EXTENSION_BY_MIME: Record<string, string> = {
  'application/ogg': '.ogg',
  'audio/aac': '.aac',
  'audio/aiff': '.aiff',
  'audio/amr': '.amr',
  'audio/flac': '.flac',
  'audio/m4a': '.m4a',
  'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/ogg': '.ogg',
  'audio/opus': '.opus',
  'audio/wav': '.wav',
  'audio/wave': '.wav',
  'audio/x-aac': '.aac',
  'audio/x-aiff': '.aiff',
  'audio/x-caf': '.caf',
  'audio/x-flac': '.flac',
  'audio/x-m4a': '.m4a',
  'audio/x-wav': '.wav',
  'audio/3gpp': '.3gp',
  'audio/3gpp2': '.3g2',
};

export function isAudioFileName(name: string): boolean {
  const extension = name.split('.').pop()?.toLowerCase();
  return extension !== undefined && AUDIO_FILE_EXTENSIONS.has(extension);
}

/**
 * Strips Android SAF volume prefixes (such as `primary:` or `home:`) and
 * ensures extensionless MIME-identified audio files carry a usable extension.
 */
export function normalizeImportedFileName(rawName: string, mimeType?: string): string {
  const stripped = rawName
    .trim()
    .replace(/^(?:primary|home|[0-9a-f]{4}-[0-9a-f]{4}):/i, '')
    .trim();
  const baseName = stripped || rawName.trim() || 'audio';
  if (isAudioFileName(baseName)) return baseName;
  const normalizedMime = mimeType?.split(';', 1)[0]?.trim().toLowerCase();
  const extension = normalizedMime ? AUDIO_EXTENSION_BY_MIME[normalizedMime] : undefined;
  return extension && !baseName.includes('.') ? `${baseName}${extension}` : baseName;
}

export function isAudioAsset(asset: ImportAudioAsset): boolean {
  return (
    asset.mimeType?.toLowerCase().startsWith('audio/') === true ||
    isAudioFileName(asset.name)
  );
}

export function getTrackArtworkUri(track: Track): string | undefined {
  return track.customArtworkUri ?? track.artworkUri;
}

export function monotonicWallTime(): number {
  if (typeof globalThis.performance?.now === 'function') {
    return globalThis.performance.now();
  }
  return Date.now();
}

export function epochTime(): number {
  return Date.now();
}

export function isTrackBookmark(value: unknown): value is TrackBookmark {
  if (typeof value !== 'object' || value === null) return false;
  const bookmark = value as Partial<TrackBookmark>;
  return (
    typeof bookmark.id === 'string' &&
    typeof bookmark.label === 'string' &&
    typeof bookmark.position === 'number' &&
    Number.isFinite(bookmark.position) &&
    bookmark.position >= 0 &&
    typeof bookmark.createdAt === 'number' &&
    Number.isFinite(bookmark.createdAt)
  );
}

const METADATA_OVERRIDE_STRING_KEYS = new Set([
  'title',
  'artist',
  'album',
  'albumArtist',
  'composer',
  'genre',
  'year',
  'comments',
]);

const METADATA_OVERRIDE_INT_LIMITS: Record<string, { min: number; max: number }> = {
  bpm: { min: 1, max: 300 },
  trackNumber: { min: 1, max: 999 },
  discNumber: { min: 1, max: 999 },
};

function isValidMetadataOverrides(value: unknown): value is Track['metadataOverrides'] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (item === undefined) continue;
    if (METADATA_OVERRIDE_STRING_KEYS.has(key)) {
      if (typeof item !== 'string') return false;
      continue;
    }
    const limits = METADATA_OVERRIDE_INT_LIMITS[key];
    if (limits) {
      if (typeof item !== 'number' || !Number.isInteger(item) || item < limits.min || item > limits.max) {
        return false;
      }
      continue;
    }
    return false;
  }
  return true;
}

export function sanitizeMetadataOverrides(
  value: unknown,
): Track['metadataOverrides'] | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const cleaned: NonNullable<Track['metadataOverrides']> = {};
  if (typeof raw.title === 'string' && raw.title.trim()) cleaned.title = raw.title.trim();
  if (typeof raw.artist === 'string' && raw.artist.trim()) cleaned.artist = raw.artist.trim();
  if (typeof raw.album === 'string' && raw.album.trim()) cleaned.album = raw.album.trim();
  if (typeof raw.albumArtist === 'string' && raw.albumArtist.trim()) cleaned.albumArtist = raw.albumArtist.trim();
  if (typeof raw.composer === 'string' && raw.composer.trim()) cleaned.composer = raw.composer.trim();
  if (typeof raw.genre === 'string' && raw.genre.trim()) cleaned.genre = raw.genre.trim();
  if (typeof raw.year === 'string' && /^(19|20)\d{2}$/.test(raw.year.trim())) {
    cleaned.year = raw.year.trim();
  }
  if (typeof raw.comments === 'string' && raw.comments.trim()) cleaned.comments = raw.comments.trim();
  for (const [key, limits] of Object.entries(METADATA_OVERRIDE_INT_LIMITS)) {
    const candidate = raw[key];
    if (
      typeof candidate === 'number' &&
      Number.isInteger(candidate) &&
      candidate >= limits.min &&
      candidate <= limits.max
    ) {
      (cleaned as Record<string, unknown>)[key] = candidate;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

const finiteNonNegative = (item: unknown): item is number =>
  typeof item === 'number' && Number.isFinite(item) && item >= 0;

const optionalFiniteNonNegative = (item: unknown): item is number | undefined =>
  item === undefined || finiteNonNegative(item);

const optionalBoundedNumber = (
  item: unknown,
  min: number,
  max: number,
): boolean =>
  item === undefined ||
  (typeof item === 'number' && Number.isFinite(item) && item >= min && item <= max);

export function isValidMusicAiProfile(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const profile = value as Record<string, unknown>;
  if (!optionalBoundedNumber(profile.detectedBpm, 1, 300)) return false;
  if (!optionalBoundedNumber(profile.estimatedLoudnessDb, -30, 24)) return false;
  if (!optionalBoundedNumber(profile.energy, 0, 1)) return false;
  if (!optionalBoundedNumber(profile.brightness, 0, 1)) return false;
  if (!optionalBoundedNumber(profile.bassRatio, 0, 1)) return false;
  if (!optionalBoundedNumber(profile.midRatio, 0, 1)) return false;
  if (!optionalBoundedNumber(profile.trebleRatio, 0, 1)) return false;
  if (profile.keyLabel !== undefined && typeof profile.keyLabel !== 'string') return false;
  if (!optionalBoundedNumber(profile.keyIndex, 0, 23)) return false;
  if (profile.recommendedEqPreset !== undefined && typeof profile.recommendedEqPreset !== 'string') {
    return false;
  }
  if (profile.isSpokenWord !== undefined && typeof profile.isSpokenWord !== 'boolean') return false;
  if (profile.isInstrumental !== undefined && typeof profile.isInstrumental !== 'boolean') {
    return false;
  }
  if (!optionalBoundedNumber(profile.speechScore, 0, 1)) return false;
  if (!optionalBoundedNumber(profile.musicScore, 0, 1)) return false;
  if (!optionalFiniteNonNegative(profile.introSilenceSec)) return false;
  if (!optionalFiniteNonNegative(profile.outroSilenceSec)) return false;
  if (!optionalFiniteNonNegative(profile.highlightStartSec)) return false;
  if (profile.audioFingerprint !== undefined && typeof profile.audioFingerprint !== 'string') {
    return false;
  }
  if (
    profile.embedding !== undefined &&
    (!Array.isArray(profile.embedding) ||
      profile.embedding.length > 256 ||
      !profile.embedding.every((v) => typeof v === 'number' && Number.isFinite(v)))
  ) {
    return false;
  }
  return true;
}

export function isTrack(value: unknown): value is Track {
  if (typeof value !== 'object' || value === null) return false;
  const track = value as Partial<Track>;
  return (
    typeof track.id === 'string' &&
    track.id.trim().length > 0 &&
    typeof track.uri === 'string' &&
    track.uri.trim().length > 0 &&
    (track.sourceUri === undefined || typeof track.sourceUri === 'string') &&
    typeof track.fileName === 'string' &&
    typeof track.title === 'string' &&
    typeof track.artist === 'string' &&
    (track.unavailable === undefined || typeof track.unavailable === 'boolean') &&
    (track.unavailableReason === undefined ||
      track.unavailableReason === 'missing' ||
      track.unavailableReason === 'permission' ||
      track.unavailableReason === 'unsupported') &&
    (track.favorite === undefined || typeof track.favorite === 'boolean') &&
    (track.bookmarks === undefined ||
      (Array.isArray(track.bookmarks) && track.bookmarks.every(isTrackBookmark))) &&
    (track.rememberPosition === undefined || typeof track.rememberPosition === 'boolean') &&
    optionalFiniteNonNegative(track.resumePosition) &&
    (track.replayGainDb === undefined ||
      (typeof track.replayGainDb === 'number' &&
        Number.isFinite(track.replayGainDb) &&
        track.replayGainDb >= -30 &&
        track.replayGainDb <= 24)) &&
    (track.artworkUri === undefined || typeof track.artworkUri === 'string') &&
    (track.customArtworkUri === undefined || typeof track.customArtworkUri === 'string') &&
    optionalFiniteNonNegative(track.duration) &&
    (track.lyrics === undefined || typeof track.lyrics === 'string') &&
    optionalFiniteNonNegative(track.playCount) &&
    optionalFiniteNonNegative(track.lastPlayedAt) &&
    optionalFiniteNonNegative(track.listeningSeconds) &&
    (track.dailyListening === undefined ||
      (typeof track.dailyListening === 'object' &&
        track.dailyListening !== null &&
        Object.values(track.dailyListening).every(finiteNonNegative))) &&
    optionalFiniteNonNegative(track.completedCount) &&
    optionalFiniteNonNegative(track.skippedCount) &&
    optionalFiniteNonNegative(track.firstPlayedAt) &&
    (track.metadata === undefined ||
      (typeof track.metadata === 'object' &&
        track.metadata !== null &&
        Object.values(track.metadata).every((item) => typeof item === 'string'))) &&
    optionalFiniteNonNegative(track.metadataVersion) &&
    (track.album === undefined || typeof track.album === 'string') &&
    (track.albumArtist === undefined || typeof track.albumArtist === 'string') &&
    (track.composer === undefined || typeof track.composer === 'string') &&
    (track.genre === undefined || typeof track.genre === 'string') &&
    (track.year === undefined || typeof track.year === 'string') &&
    (track.bpm === undefined || (finiteNonNegative(track.bpm) && track.bpm <= 300)) &&
    (track.trackNumber === undefined || (Number.isInteger(track.trackNumber) && track.trackNumber > 0 && track.trackNumber <= 999)) &&
    (track.discNumber === undefined || (Number.isInteger(track.discNumber) && track.discNumber > 0 && track.discNumber <= 999)) &&
    (track.comments === undefined || typeof track.comments === 'string') &&
    (track.metadataOverrides === undefined || isValidMetadataOverrides(track.metadataOverrides)) &&
    (track.metadataLoaded === undefined || typeof track.metadataLoaded === 'boolean') &&
    (track.aiTags === undefined ||
      (Array.isArray(track.aiTags) &&
        track.aiTags.every(
          (tag) =>
            typeof tag === 'object' &&
            tag !== null &&
            (tag.category === 'genre' || tag.category === 'mood' || tag.category === 'theme') &&
            typeof tag.label === 'string' &&
            typeof tag.score === 'number' &&
            Number.isFinite(tag.score) &&
            tag.score >= 0,
        ))) &&
    (track.aiProfile === undefined || isValidMusicAiProfile(track.aiProfile)) &&
    optionalFiniteNonNegative(track.aiAnalyzedAt) &&
    optionalFiniteNonNegative(track.aiAnalysisVersion) &&
    (track.aiError === undefined || typeof track.aiError === 'string') &&
    finiteNonNegative(track.addedAt)
  );
}

export function isPlaylist(value: unknown): value is Playlist {
  if (typeof value !== 'object' || value === null) return false;
  const playlist = value as Partial<Playlist>;
  return (
    typeof playlist.id === 'string' &&
    playlist.id.trim().length > 0 &&
    typeof playlist.name === 'string' &&
    playlist.name.trim().length > 0 &&
    Array.isArray(playlist.trackIds) &&
    playlist.trackIds.every((id) => typeof id === 'string') &&
    finiteNonNegative(playlist.createdAt) &&
    finiteNonNegative(playlist.updatedAt) &&
    (playlist.generatedByAi === undefined || typeof playlist.generatedByAi === 'boolean')
  );
}

export function trackDetails(fileName: string): { title: string; artist: string } {
  const name = fileName.replace(/\.[^.]+$/, '');
  const separator = name.match(/\s[-–—]\s/);
  if (!separator || separator.index === undefined) {
    return { title: name || fileName, artist: 'Unknown artist' };
  }
  return {
    artist: name.slice(0, separator.index).trim() || 'Unknown artist',
    title: name.slice(separator.index + separator[0].length).trim() || name,
  };
}

export function shuffleTracks(tracksToShuffle: Track[]): Track[] {
  const shuffled = [...tracksToShuffle];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function isPickerCancelled(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  return (
    error.code === 'ERR_CANCELED' ||
    error.code === 'ERR_DOCUMENT_PICKER_CANCELED' ||
    error.code === 'DOCUMENT_PICKER_CANCELED'
  );
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const wholeSeconds = Math.floor(seconds);
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const remainder = (wholeSeconds % 60).toString().padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${remainder}`;
  }
  const minutesOnly = Math.floor(wholeSeconds / 60);
  return `${minutesOnly}:${remainder}`;
}

export function compareMetadataValues(first: string, second: string): number {
  return METADATA_COLLATOR.compare(first, second);
}

/**
 * Parses `[mm:ss.xx]` LRC timestamps into sorted timed lyric entries.
 */
export function parseLrcLyrics(lyricsText: string | undefined): LrcLine[] {
  if (!lyricsText) return [];
  const entries: LrcLine[] = [];
  const tagPattern = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const rawLine of lyricsText.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(tagPattern)];
    if (matches.length === 0) continue;
    const text = rawLine.replace(tagPattern, '').trim();
    if (!text) continue;
    for (const match of matches) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      if (seconds >= 60) continue;
      const fracRaw = match[3] ?? '0';
      const fraction =
        fracRaw.length === 3
          ? Number(fracRaw) / 1000
          : fracRaw.length === 2
            ? Number(fracRaw) / 100
            : Number(fracRaw) / 10;
      const time = minutes * 60 + seconds + fraction;
      if (Number.isFinite(time) && time >= 0) {
        entries.push({ time, text });
      }
    }
  }
  return entries.sort((first, second) => first.time - second.time);
}

export function findActiveLrcIndex(lines: LrcLine[], currentTime: number): number {
  if (lines.length === 0 || !Number.isFinite(currentTime) || currentTime < 0) {
    return -1;
  }
  let activeIndex = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].time <= currentTime + 0.05) {
      activeIndex = index;
    } else {
      break;
    }
  }
  return activeIndex;
}

export function parseReplayGainDb(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(-24, Math.min(18, value));
  }
  if (typeof value !== 'string') return undefined;
  const match = /([+-]?\d+(?:\.\d+)?)\s*(?:db)?/i.exec(value.trim());
  if (!match) return undefined;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(-24, Math.min(18, parsed));
}

export function replayGainToLinear(db: number | undefined): number {
  if (db === undefined || !Number.isFinite(db)) return 1;
  return Math.max(0.05, Math.min(4, Math.pow(10, db / 20)));
}

export function insertTrackNextInQueue(
  queue: Track[],
  currentTrackId: string | null,
  track: Track,
): Track[] {
  if (track.unavailable === true) return queue;
  const filtered = queue.filter((item) => item.id !== track.id && item.unavailable !== true);
  if (!currentTrackId) return [track, ...filtered];
  const currentIndex = filtered.findIndex((item) => item.id === currentTrackId);
  if (currentIndex < 0) return [track, ...filtered];
  return [
    ...filtered.slice(0, currentIndex + 1),
    track,
    ...filtered.slice(currentIndex + 1),
  ];
}

export function normalizeAbLoopBounds(
  pointA: number | null,
  pointB: number | null,
  duration: number,
): { a: number; b: number } | null {
  if (
    pointA === null ||
    pointB === null ||
    !Number.isFinite(pointA) ||
    !Number.isFinite(pointB)
  ) {
    return null;
  }
  const maxEnd = duration > 0 ? duration : Math.max(pointA, pointB);
  const clampedA = Math.max(0, Math.min(pointA, maxEnd));
  const clampedB = Math.max(0, Math.min(pointB, maxEnd));
  const a = Math.min(clampedA, clampedB);
  const b = Math.max(clampedA, clampedB);
  if (b - a < 0.25) return null;
  return { a, b };
}

const TRACK_METADATA_KEY_MAP: {
  overrideKey: keyof NonNullable<Track['metadataOverrides']>;
  metadataKey: string;
}[] = [
  { overrideKey: 'title', metadataKey: 'Title' },
  { overrideKey: 'artist', metadataKey: 'Artist' },
  { overrideKey: 'album', metadataKey: 'Album' },
  { overrideKey: 'albumArtist', metadataKey: 'Album artist' },
  { overrideKey: 'composer', metadataKey: 'Composer' },
  { overrideKey: 'genre', metadataKey: 'Genre' },
  { overrideKey: 'year', metadataKey: 'Date' },
  { overrideKey: 'trackNumber', metadataKey: 'Track' },
  { overrideKey: 'discNumber', metadataKey: 'Disc' },
  { overrideKey: 'bpm', metadataKey: 'BPM' },
  { overrideKey: 'comments', metadataKey: 'Comment' },
];

export function syncTrackMetadataRecord(
  existing: Record<string, string> | undefined,
  fields: Partial<NonNullable<Track['metadataOverrides']>>,
  { clearMissing = false }: { clearMissing?: boolean } = {},
): Record<string, string> | undefined {
  const next: Record<string, string> = { ...(existing ?? {}) };
  for (const { overrideKey, metadataKey } of TRACK_METADATA_KEY_MAP) {
    if (!(overrideKey in fields)) continue;
    const raw = fields[overrideKey];
    const normalized =
      typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
    if (normalized) {
      next[metadataKey] = normalized;
    } else if (clearMissing) {
      delete next[metadataKey];
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

export function mergeTrackMetadataWithOverrides<T extends Partial<Track>>(
  current: Track,
  extracted: T,
): Track {
  const overrides = current.metadataOverrides;
  if (!overrides) {
    return {
      ...current,
      ...extracted,
    };
  }
  const mergedMetadata = syncTrackMetadataRecord(
    extracted.metadata ?? current.metadata,
    overrides,
  );
  return {
    ...current,
    ...extracted,
    title: overrides.title?.trim() || extracted.title || current.title,
    artist: overrides.artist?.trim() || extracted.artist || current.artist,
    album: overrides.album ?? extracted.album ?? current.album,
    albumArtist: overrides.albumArtist ?? extracted.albumArtist ?? current.albumArtist,
    composer: overrides.composer ?? extracted.composer ?? current.composer,
    genre: overrides.genre ?? extracted.genre ?? current.genre,
    year: overrides.year ?? extracted.year ?? current.year,
    bpm: overrides.bpm ?? extracted.bpm ?? current.bpm,
    trackNumber: overrides.trackNumber ?? extracted.trackNumber ?? current.trackNumber,
    discNumber: overrides.discNumber ?? extracted.discNumber ?? current.discNumber,
    comments: overrides.comments ?? extracted.comments ?? current.comments,
    ...(mergedMetadata ? { metadata: mergedMetadata } : {}),
  };
}
