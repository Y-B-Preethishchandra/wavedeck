import type {
  BrowseMode,
  CollectionMode,
  LibraryGroup,
  SortMode,
  Track,
} from '../../types/music';

const METADATA_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

const NUMERIC_SORT_MODES = new Set<SortMode>(['track', 'disc', 'bpm', 'year']);

function leadingSortNumber(value: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)/.exec(value);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function compareSortValues(
  first: string,
  second: string,
  sortMode: SortMode,
  sortDirection: 'ascending' | 'descending',
): number {
  const firstTrimmed = first.trim();
  const secondTrimmed = second.trim();
  if (!firstTrimmed && !secondTrimmed) return 0;
  if (!firstTrimmed) return 1;
  if (!secondTrimmed) return -1;

  let comparison = 0;
  if (NUMERIC_SORT_MODES.has(sortMode)) {
    const firstNum = leadingSortNumber(firstTrimmed);
    const secondNum = leadingSortNumber(secondTrimmed);
    if (firstNum !== null && secondNum !== null && firstNum !== secondNum) {
      comparison = firstNum - secondNum;
    } else if (firstNum !== null && secondNum === null) {
      comparison = -1;
    } else if (firstNum === null && secondNum !== null) {
      comparison = 1;
    } else {
      comparison = METADATA_COLLATOR.compare(firstTrimmed, secondTrimmed);
    }
  } else {
    comparison = METADATA_COLLATOR.compare(firstTrimmed, secondTrimmed);
  }
  return comparison * (sortDirection === 'ascending' ? 1 : -1);
}

export function trackSortValue(track: Track, sortMode: SortMode): string {
  if (sortMode.startsWith('metadata:')) {
    return track.metadata?.[sortMode.slice('metadata:'.length)] ?? '';
  }
  switch (sortMode) {
    case 'name': return track.title;
    case 'artist': return track.artist;
    case 'album': return track.album ?? track.metadata?.Album ?? '';
    case 'albumArtist': return track.albumArtist ?? track.metadata?.['Album artist'] ?? '';
    case 'composer': return track.composer ?? track.metadata?.Composer ?? '';
    case 'genre':
      return (
        track.genre?.trim() ||
        track.metadata?.Genre?.trim() ||
        track.aiTags?.find((tag) => tag.category === 'genre')?.label ||
        ''
      );
    case 'year': return track.year ?? track.metadata?.Date ?? '';
    case 'track': return track.trackNumber?.toString() ?? track.metadata?.Track ?? '';
    case 'disc': return track.discNumber?.toString() ?? track.metadata?.Disc ?? '';
    case 'bpm':
      return (
        track.bpm?.toString() ??
        track.metadata?.BPM ??
        track.aiProfile?.detectedBpm?.toString() ??
        ''
      );
    case 'playlistOrder': return '';
    case 'albumOrder': return '';
    case 'dateAdded': return '';
    default: return track.metadata?.[sortMode] ?? '';
  }
}

export function groupSortValue(
  group: LibraryGroup,
  sortMode: SortMode,
  browseMode: BrowseMode,
): string {
  if (sortMode.startsWith('metadata:')) {
    return group.metadata[sortMode.slice('metadata:'.length)] ?? '';
  }
  if (sortMode === 'dateAdded') return '';
  if (sortMode === 'name') return group.title;
  const representative = group.tracks[0];
  switch (sortMode) {
    case 'artist':
      if (browseMode === 'albums') return group.subtitle;
      if (browseMode === 'artists') return group.title;
      return representative?.artist ?? group.metadata.Artist ?? '';
    case 'album':
      if (browseMode === 'albums') return group.title;
      return representative?.album ?? group.metadata.Album ?? '';
    case 'albumArtist':
      return representative?.albumArtist ?? group.metadata['Album artist'] ?? (browseMode === 'albums' ? group.subtitle : '');
    case 'composer':
      if (browseMode === 'composers') return group.title;
      return representative?.composer ?? group.metadata.Composer ?? '';
    case 'genre':
      if (browseMode === 'genres') return group.title;
      return representative?.genre ?? group.metadata.Genre ?? '';
    case 'year':
      return representative?.year ?? group.metadata.Date ?? '';
    case 'track':
      return representative?.trackNumber?.toString() ?? group.metadata.Track ?? '';
    case 'disc':
      return representative?.discNumber?.toString() ?? group.metadata.Disc ?? '';
    case 'bpm':
      return representative?.bpm?.toString() ?? group.metadata.BPM ?? '';
    default:
      return group.metadata[sortMode] ?? '';
  }
}

export function groupDetails(
  track: Track,
  mode: CollectionMode,
): { id: string; title: string; subtitle: string } | null {
  const aiCategory =
    mode === 'genres'
      ? 'genre'
      : mode === 'moods'
        ? 'mood'
        : mode === 'themes'
          ? 'theme'
          : null;
  const aiTag =
    aiCategory &&
    track.aiTags
      ?.filter((tag) => tag.category === aiCategory)
      .sort((first, second) => second.score - first.score)[0];
  if ((mode === 'moods' || mode === 'themes') && !aiTag) return null;

  const title = (() => {
    switch (mode) {
      case 'albums':
        return track.album?.trim() || 'Unknown album';
      case 'artists':
        return track.artist.trim() || 'Unknown artist';
      case 'composers':
        return track.composer?.trim() || 'Unknown composer';
      case 'genres':
        return track.genre?.trim() || track.metadata?.Genre?.trim() || aiTag?.label || 'Unknown genre';
      case 'moods':
      case 'themes':
        return aiTag?.label ?? '';
    }
  })();
  const albumArtist =
    track.albumArtist?.trim() || track.artist.trim() || 'Unknown artist';
  const identity =
    mode === 'albums'
      ? [mode, title.toLocaleLowerCase(), albumArtist.toLocaleLowerCase()]
      : [mode, title.toLocaleLowerCase()];

  return {
    id: JSON.stringify(identity),
    title,
    subtitle: mode === 'albums' ? albumArtist : '',
  };
}

export function parseLocalDayTimestamp(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const dateOfMonth = Number(match[3]);
  const parsed = new Date(year, month - 1, dateOfMonth);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== dateOfMonth
  ) {
    return null;
  }
  return parsed.getTime();
}

function safeDecodeUriComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizedBasename(value: string): string {
  const withoutQuery = safeDecodeUriComponent(value.trim())
    .replace(/\\/g, '/')
    .split(/[?#]/)[0]
    .toLocaleLowerCase();
  return withoutQuery.split('/').pop() ?? withoutQuery;
}

export type M3uMatchResult =
  | { track: Track; matchType: 'sourceUri' | 'uri' | 'fileName' | 'basename' | 'extinf'; ambiguous: false }
  | { track: undefined; matchType: 'ambiguous'; ambiguous: true; candidates: Track[] }
  | { track: undefined; matchType: 'none'; ambiguous: false };

function normalizedTrackDisplayTitle(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

export function matchM3uLibraryEntryDetailed(
  entry: string,
  tracks: Track[],
  extinfTitle?: string,
): M3uMatchResult {
  const trimmed = entry.trim();
  if (!trimmed) return { track: undefined, matchType: 'none', ambiguous: false };

  const rawLower = trimmed.toLocaleLowerCase();
  const decodedLower = safeDecodeUriComponent(trimmed).toLocaleLowerCase();
  const rawName = rawLower.replace(/\\/g, '/').split(/[?#]/)[0].split('/').pop() ?? rawLower;
  const decodedName = normalizedBasename(trimmed);

  const bySource = tracks.find((track) => {
    const source = track.sourceUri?.toLocaleLowerCase();
    return source === rawLower || source === decodedLower;
  });
  if (bySource) return { track: bySource, matchType: 'sourceUri', ambiguous: false };

  const byUri = tracks.find((track) => {
    const uri = track.uri.toLocaleLowerCase();
    return uri === rawLower || uri === decodedLower;
  });
  if (byUri) return { track: byUri, matchType: 'uri', ambiguous: false };

  const exactFileMatches = tracks.filter((track) => {
    const fileName = track.fileName.toLocaleLowerCase();
    return fileName === rawLower || fileName === decodedLower;
  });
  if (exactFileMatches.length === 1) {
    return { track: exactFileMatches[0], matchType: 'fileName', ambiguous: false };
  }

  const basenameMatches = exactFileMatches.length > 1
    ? exactFileMatches
    : tracks.filter((track) => {
        const fileName = track.fileName.toLocaleLowerCase();
        const sourceBasename = track.sourceUri ? normalizedBasename(track.sourceUri) : '';
        return (
          (rawName.length > 0 && fileName === rawName) ||
          (decodedName.length > 0 && fileName === decodedName) ||
          (decodedName.length > 0 && sourceBasename === decodedName)
        );
      });

  if (basenameMatches.length === 1) {
    return { track: basenameMatches[0], matchType: 'basename', ambiguous: false };
  }

  if (basenameMatches.length > 1) {
    const normalizedHint = extinfTitle ? normalizedTrackDisplayTitle(extinfTitle) : '';
    if (normalizedHint) {
      const hintMatches = basenameMatches.filter((track) => {
        const combined = normalizedTrackDisplayTitle(`${track.artist} - ${track.title}`);
        const titleOnly = normalizedTrackDisplayTitle(track.title);
        return combined === normalizedHint || titleOnly === normalizedHint;
      });
      if (hintMatches.length === 1) {
        return { track: hintMatches[0], matchType: 'extinf', ambiguous: false };
      }
    }
    return {
      track: undefined,
      matchType: 'ambiguous',
      ambiguous: true,
      candidates: basenameMatches,
    };
  }

  return { track: undefined, matchType: 'none', ambiguous: false };
}

export function matchM3uLibraryEntry(
  entry: string,
  tracks: Track[],
): Track | undefined {
  const result = matchM3uLibraryEntryDetailed(entry, tracks);
  if (result.track) return result.track;
  return result.matchType === 'ambiguous' ? result.candidates[0] : undefined;
}

