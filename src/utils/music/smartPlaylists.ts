import type {
  SmartPlaylist,
  SmartPlaylistRule,
  SmartPlaylistRuleField,
  SmartPlaylistSortBy,
  Track,
} from '../../types/music';

export const SMART_PLAYLIST_SORT_OPTIONS: {
  id: SmartPlaylistSortBy;
  label: string;
}[] = [
  { id: 'default', label: 'Library order' },
  { id: 'addedAt', label: 'Date added' },
  { id: 'name', label: 'Title' },
  { id: 'artist', label: 'Artist' },
  { id: 'playCount', label: 'Play count' },
  { id: 'lastPlayedAt', label: 'Recently played' },
  { id: 'bpm', label: 'BPM' },
  { id: 'energy', label: 'AI Energy' },
  { id: 'random', label: 'Random' },
];

export const SMART_PLAYLIST_FIELDS: {
  field: SmartPlaylistRuleField;
  label: string;
  kind: 'text' | 'number' | 'flag';
  placeholder?: string;
}[] = [
  { field: 'favorite', label: 'Favorites only', kind: 'flag' },
  { field: 'unplayed', label: 'Unplayed songs', kind: 'flag' },
  { field: 'neverSkipped', label: 'Never skipped', kind: 'flag' },
  { field: 'spokenWord', label: 'AI Spoken Word / Podcast', kind: 'flag' },
  { field: 'instrumental', label: 'AI Instrumental', kind: 'flag' },
  { field: 'recentDays', label: 'Added within N days', kind: 'number', placeholder: '14' },
  { field: 'minBpm', label: 'Minimum BPM', kind: 'number', placeholder: '120' },
  { field: 'maxBpm', label: 'Maximum BPM', kind: 'number', placeholder: '100' },
  { field: 'minEnergy', label: 'Min AI Energy (0–100)', kind: 'number', placeholder: '60' },
  { field: 'maxEnergy', label: 'Max AI Energy (0–100)', kind: 'number', placeholder: '40' },
  { field: 'minPlays', label: 'Minimum plays', kind: 'number', placeholder: '5' },
  { field: 'genre', label: 'Genre contains', kind: 'text', placeholder: 'Rock / Electronic' },
  { field: 'artist', label: 'Artist contains', kind: 'text', placeholder: 'Artist name' },
  { field: 'album', label: 'Album contains', kind: 'text', placeholder: 'Album title' },
  { field: 'mood', label: 'AI mood contains', kind: 'text', placeholder: 'Chill / Energetic' },
  { field: 'theme', label: 'AI theme contains', kind: 'text', placeholder: 'Workout / Night' },
  { field: 'key', label: 'AI musical key contains', kind: 'text', placeholder: 'C maj / A min' },
  { field: 'title', label: 'Title contains', kind: 'text', placeholder: 'Keyword' },
];

export const DEFAULT_SMART_PLAYLISTS: SmartPlaylist[] = [
  {
    id: 'smart-recently-added',
    name: 'Recently Added (14d)',
    matchAll: true,
    rules: [{ field: 'recentDays', value: 14 }],
    limit: 50,
    builtIn: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'smart-unplayed',
    name: 'Unplayed Gems',
    matchAll: true,
    rules: [{ field: 'unplayed', value: true }],
    builtIn: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'smart-high-bpm',
    name: 'High Energy (120+ BPM)',
    matchAll: true,
    rules: [{ field: 'minBpm', value: 120 }],
    builtIn: true,
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'smart-loyal-favorites',
    name: 'Never-Skipped Favorites',
    matchAll: true,
    rules: [
      { field: 'favorite', value: true },
      { field: 'neverSkipped', value: true },
    ],
    builtIn: true,
    createdAt: 0,
    updatedAt: 0,
  },
];

export function isSmartPlaylist(value: unknown): value is SmartPlaylist {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<SmartPlaylist>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.matchAll === 'boolean' &&
    Array.isArray(candidate.rules) &&
    candidate.rules.length > 0 &&
    candidate.rules.every(
      (rule) =>
        typeof rule === 'object' &&
        rule !== null &&
        typeof rule.field === 'string' &&
        rule.field.trim().length > 0 &&
        (rule.value === undefined ||
          typeof rule.value === 'string' ||
          typeof rule.value === 'number' ||
          typeof rule.value === 'boolean'),
    ) &&
    (candidate.limit === undefined ||
      (typeof candidate.limit === 'number' && Number.isFinite(candidate.limit) && candidate.limit > 0)) &&
    (candidate.sortBy === undefined || typeof candidate.sortBy === 'string') &&
    (candidate.sortDirection === undefined ||
      candidate.sortDirection === 'ascending' ||
      candidate.sortDirection === 'descending') &&
    typeof candidate.createdAt === 'number' &&
    Number.isFinite(candidate.createdAt) &&
    typeof candidate.updatedAt === 'number' &&
    Number.isFinite(candidate.updatedAt)
  );
}

function normalizedText(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLocaleLowerCase() : '';
}

function finiteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export function matchesSmartRule(track: Track, rule: SmartPlaylistRule, now: number): boolean {
  const query = normalizedText(rule.value);
  const num = finiteNumber(rule.value);
  switch (rule.field) {
    case 'genre': {
      if (!query) return false;
      const explicit = normalizedText(track.genre).includes(query);
      const ai = (track.aiTags ?? []).some(
        (tag) => tag.category === 'genre' && tag.label.toLocaleLowerCase().includes(query),
      );
      return explicit || ai;
    }
    case 'artist':
      return Boolean(query) && normalizedText(track.artist).includes(query);
    case 'album':
      return Boolean(query) && normalizedText(track.album).includes(query);
    case 'title':
      return Boolean(query) && normalizedText(track.title).includes(query);
    case 'mood':
      return Boolean(query) && (track.aiTags ?? []).some(
        (tag) => tag.category === 'mood' && tag.label.toLocaleLowerCase().includes(query),
      );
    case 'theme':
      return Boolean(query) && (track.aiTags ?? []).some(
        (tag) => tag.category === 'theme' && tag.label.toLocaleLowerCase().includes(query),
      );
    case 'favorite':
      return rule.value === false ? track.favorite !== true : track.favorite === true;
    case 'unplayed':
      return rule.value === false ? (track.playCount ?? 0) > 0 : (track.playCount ?? 0) === 0;
    case 'neverSkipped':
      return (track.skippedCount ?? 0) === 0;
    case 'recentDays': {
      const days = num !== undefined && num > 0 ? num : 14;
      return track.addedAt >= now - days * 86_400_000;
    }
    case 'minBpm': {
      const bpm = track.bpm ?? track.aiProfile?.detectedBpm;
      return typeof bpm === 'number' && num !== undefined && bpm >= num;
    }
    case 'maxBpm': {
      const bpm = track.bpm ?? track.aiProfile?.detectedBpm;
      return typeof bpm === 'number' && num !== undefined && bpm <= num;
    }
    case 'minPlays':
      return (track.playCount ?? 0) >= (num ?? 1);
    case 'key':
      return Boolean(query) && normalizedText(track.aiProfile?.keyLabel).includes(query);
    case 'spokenWord':
      return rule.value === false
        ? track.aiProfile?.isSpokenWord !== true
        : track.aiProfile?.isSpokenWord === true;
    case 'instrumental':
      return rule.value === false
        ? track.aiProfile?.isInstrumental !== true
        : track.aiProfile?.isInstrumental === true;
    case 'minEnergy': {
      if (typeof track.aiProfile?.energy !== 'number' || num === undefined) return false;
      const threshold = num > 1 ? num / 100 : num;
      return track.aiProfile.energy >= threshold;
    }
    case 'maxEnergy': {
      if (typeof track.aiProfile?.energy !== 'number' || num === undefined) return false;
      const threshold = num > 1 ? num / 100 : num;
      return track.aiProfile.energy <= threshold;
    }
    default:
      return false;
  }
}

function sortSmartPlaylistTracks(
  tracks: Track[],
  sortBy: SmartPlaylistSortBy | undefined,
  sortDirection: 'ascending' | 'descending' = 'descending',
): Track[] {
  if (!sortBy || sortBy === 'default') return tracks;
  if (sortBy === 'random') {
    const shuffled = [...tracks];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }
  const dir = sortDirection === 'ascending' ? 1 : -1;
  return [...tracks].sort((first, second) => {
    switch (sortBy) {
      case 'name':
        return first.title.localeCompare(second.title) * dir;
      case 'artist':
        return (
          first.artist.localeCompare(second.artist) * dir ||
          first.title.localeCompare(second.title)
        );
      case 'addedAt':
        return (first.addedAt - second.addedAt) * dir;
      case 'playCount':
        return ((first.playCount ?? 0) - (second.playCount ?? 0)) * dir;
      case 'lastPlayedAt':
        return ((first.lastPlayedAt ?? 0) - (second.lastPlayedAt ?? 0)) * dir;
      case 'bpm':
        return (
          ((first.bpm ?? first.aiProfile?.detectedBpm ?? 0) -
            (second.bpm ?? second.aiProfile?.detectedBpm ?? 0)) *
          dir
        );
      case 'energy':
        return ((first.aiProfile?.energy ?? 0) - (second.aiProfile?.energy ?? 0)) * dir;
      default:
        return 0;
    }
  });
}

export function evaluateSmartPlaylist(
  playlist: SmartPlaylist,
  tracks: readonly Track[],
  now = Date.now(),
): Track[] {
  const filtered = tracks.filter((track) => {
    if (track.unavailable) return false;
    return playlist.matchAll
      ? playlist.rules.every((rule) => matchesSmartRule(track, rule, now))
      : playlist.rules.some((rule) => matchesSmartRule(track, rule, now));
  });
  const sorted = sortSmartPlaylistTracks(filtered, playlist.sortBy, playlist.sortDirection);
  return playlist.limit && playlist.limit > 0 ? sorted.slice(0, playlist.limit) : sorted;
}

export function duplicateSmartPlaylistAsCustom(
  source: SmartPlaylist,
  now = Date.now(),
): SmartPlaylist {
  return {
    ...source,
    id: `smart-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: `${source.name} (Copy)`,
    builtIn: false,
    rules: source.rules.map((rule) => ({ ...rule })),
    createdAt: now,
    updatedAt: now,
  };
}

export function pickBestDuplicateKeeper(group: readonly Track[]): Track {
  return [...group].sort((first, second) => {
    if ((first.unavailable === true) !== (second.unavailable === true)) {
      return first.unavailable ? 1 : -1;
    }
    if ((first.favorite === true) !== (second.favorite === true)) {
      return first.favorite ? -1 : 1;
    }
    const playDiff = (second.playCount ?? 0) - (first.playCount ?? 0);
    if (playDiff !== 0) return playDiff;
    const listenDiff = (second.listeningSeconds ?? 0) - (first.listeningSeconds ?? 0);
    if (listenDiff !== 0) return listenDiff;
    return first.addedAt - second.addedAt;
  })[0];
}
