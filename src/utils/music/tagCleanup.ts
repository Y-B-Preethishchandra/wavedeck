import type { Track } from '../../types/music';
import { sanitizeMetadataOverrides, syncTrackMetadataRecord } from './trackUtils';

export type BatchTagCleanupAction = 'trim' | 'titleCase' | 'parseFilename';

const MINOR_TITLE_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'from',
  'in',
  'into',
  'nor',
  'of',
  'on',
  'or',
  'over',
  'per',
  'the',
  'to',
  'via',
  'with',
]);

/** Converts whitespace-normalized text into clean Title Case while preserving acronyms. */
export function toSmartTitleCase(input: string): string {
  const trimmed = input.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const words = trimmed.split(' ');
  return words
    .map((word, index) => {
      if (word.length > 1 && word === word.toUpperCase() && /^[A-Z0-9&]+$/.test(word)) {
        return word;
      }
      const lower = word.toLocaleLowerCase();
      if (index > 0 && index < words.length - 1 && MINOR_TITLE_WORDS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toLocaleUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/** Extracts optional track number, artist, and title from a local audio filename. */
export function parseFilenameTags(fileName: string): {
  trackNumber?: number;
  artist?: string;
  title?: string;
} {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  if (!base) return {};

  let working = base;
  let trackNumber: number | undefined;
  const prefixMatch = /^\s*(\d{1,3})\s*(?:[-._)\]]|\s)+\s*(.+)$/.exec(working);
  if (prefixMatch) {
    const parsedNum = Number(prefixMatch[1]);
    if (Number.isInteger(parsedNum) && parsedNum >= 1 && parsedNum <= 999) {
      trackNumber = parsedNum;
      working = prefixMatch[2].trim();
    }
  }

  const dashMatch = /^(.+?)\s[-–—]\s(.+)$/.exec(working);
  if (dashMatch) {
    const artist = dashMatch[1].trim();
    const title = dashMatch[2].trim();
    return {
      ...(trackNumber !== undefined ? { trackNumber } : {}),
      ...(artist ? { artist } : {}),
      ...(title ? { title } : {}),
    };
  }

  return {
    ...(trackNumber !== undefined ? { trackNumber } : {}),
    ...(working ? { title: working } : {}),
  };
}

/** Applies a metadata cleanup action to a single Track without modifying source files. */
export function applyBatchTagCleanup(track: Track, action: BatchTagCleanupAction): Track {
  const patch: NonNullable<Track['metadataOverrides']> = {};

  if (action === 'trim') {
    const clean = (value: string | undefined) =>
      value === undefined ? undefined : value.trim().replace(/\s+/g, ' ');
    const title = clean(track.title);
    const artist = clean(track.artist);
    const album = clean(track.album);
    const albumArtist = clean(track.albumArtist);
    const composer = clean(track.composer);
    const genre = clean(track.genre);
    if (title && title !== track.title) patch.title = title;
    if (artist && artist !== track.artist) patch.artist = artist;
    if (album !== undefined && album !== track.album) patch.album = album;
    if (albumArtist !== undefined && albumArtist !== track.albumArtist) patch.albumArtist = albumArtist;
    if (composer !== undefined && composer !== track.composer) patch.composer = composer;
    if (genre !== undefined && genre !== track.genre) patch.genre = genre;
  } else if (action === 'titleCase') {
    const title = toSmartTitleCase(track.title);
    const artist = toSmartTitleCase(track.artist);
    const album = track.album ? toSmartTitleCase(track.album) : undefined;
    const genre = track.genre ? toSmartTitleCase(track.genre) : undefined;
    if (title && title !== track.title) patch.title = title;
    if (artist && artist !== track.artist) patch.artist = artist;
    if (album && album !== track.album) patch.album = album;
    if (genre && genre !== track.genre) patch.genre = genre;
  } else if (action === 'parseFilename') {
    const parsed = parseFilenameTags(track.fileName);
    if (parsed.title) patch.title = parsed.title;
    if (parsed.artist) patch.artist = parsed.artist;
    if (parsed.trackNumber !== undefined && track.trackNumber === undefined) {
      patch.trackNumber = parsed.trackNumber;
    }
  }

  if (Object.keys(patch).length === 0) return track;

  const nextOverrides = sanitizeMetadataOverrides({
    ...(track.metadataOverrides ?? {}),
    ...patch,
  });
  const nextMetadata = syncTrackMetadataRecord(track.metadata, nextOverrides ?? patch);
  return {
    ...track,
    title: patch.title ?? track.title,
    artist: patch.artist ?? track.artist,
    album: patch.album ?? track.album,
    albumArtist: patch.albumArtist ?? track.albumArtist,
    composer: patch.composer ?? track.composer,
    genre: patch.genre ?? track.genre,
    trackNumber: patch.trackNumber ?? track.trackNumber,
    metadata: nextMetadata,
    metadataOverrides: nextOverrides,
  };
}
