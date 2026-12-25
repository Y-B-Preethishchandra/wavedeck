import { type DockIconName } from '../components/common/DockIcon';
import { type EqualizerSettings } from '../types/equalizer';
import { type BrowseMode, type SortMode } from '../types/music';

export const LIBRARY_KEY = 'soundroom.library.v1';
export const MUSIC_LIBRARY_SCHEMA_KEY = 'soundroom.library-schema.v1';
export const MUSIC_LIBRARY_SCHEMA_VERSION = 1;
export const PLAYLISTS_KEY = 'soundroom.playlists.v1';
export const EQUALIZER_KEY = 'soundroom.equalizer.v1';
export const CUSTOM_EQ_PRESETS_KEY = 'soundroom.eq-presets.v1';
export const THEME_KEY = 'soundroom.theme.v1';
export const PLAYBACK_SETTINGS_KEY = 'soundroom.playback-settings.v1';
export const REPEAT_MODE_KEY = 'soundroom.repeat-mode.v1';
export const SLEEP_TIMER_KEY = 'soundroom.sleep-timer.v1';
export const PLAYER_THEME_KEY = 'soundroom.player-theme.v1';
export const PLAYBACK_SESSION_KEY = 'soundroom.playback-session.v1';
export const PLAY_HISTORY_KEY = 'soundroom.play-history.v1';
export const PLAYBACK_SPEED_KEY = 'soundroom.playback-speed.v1';
export const AUDIO_ROUTE_KEY = 'soundroom.audio-route.v1';
export const DROP_FOLDER_KEY = 'soundroom.drop-folder.v1';
export const IGNORED_DROP_SOURCES_KEY = 'soundroom.ignored-drop-sources.v1';
export const MUSIC_FOLDER = 'soundroom-audio';
export const ARTWORK_FOLDER = 'soundroom-artwork';
export const MUSIC_SCAN_BATCH_SIZE = 4;
export const DIRECTORY_ENTRY_BATCH_SIZE = 32;
export const METADATA_ENRICH_BATCH_SIZE = 2;
export const MAX_PLAY_HISTORY_ENTRIES = 200;

export const FINE_PLAYBACK_SPEEDS = [0.5, 0.75, 0.85, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;

export const PLAYER_THEMES = {
  lime: '#D6F36A',
  violet: '#A99AE8',
  sunset: '#E39C76',
  ocean: '#7FC9B9',
} as const;

export type PlayerThemeId = keyof typeof PLAYER_THEMES;

export const DEFAULT_EQUALIZER: EqualizerSettings = {
  enabled: true,
  bands: [0, 0, 0, 0, 0],
  preampDb: 0,
  mono: false,
  balance: 0,
};

export const SMART_PLAYLISTS_KEY = 'soundroom.smart-playlists.v1';

export const BROWSE_MODES: { id: BrowseMode; label: string; icon: DockIconName }[] = [
  { id: 'songs', label: 'Songs', icon: 'songs' },
  { id: 'recent', label: 'Recent', icon: 'genres' },
  { id: 'mostPlayed', label: 'Most Played', icon: 'genres' },
  { id: 'albums', label: 'Albums', icon: 'albums' },
  { id: 'artists', label: 'Artists', icon: 'artists' },
  { id: 'composers', label: 'Composers', icon: 'composers' },
  { id: 'genres', label: 'Genres', icon: 'genres' },
  { id: 'moods', label: 'Moods', icon: 'genres' },
  { id: 'themes', label: 'Themes', icon: 'genres' },
  { id: 'playlists', label: 'Playlists', icon: 'playlists' },
];

export const BROWSE_MENU_MODES = BROWSE_MODES.filter((mode) => mode.id !== 'playlists');

export const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: 'name', label: 'Name' },
  { id: 'artist', label: 'Artist' },
  { id: 'album', label: 'Album' },
  { id: 'albumArtist', label: 'Album artist' },
  { id: 'composer', label: 'Composer' },
  { id: 'genre', label: 'Genre' },
  { id: 'year', label: 'Year / date' },
  { id: 'track', label: 'Track' },
  { id: 'disc', label: 'Disc' },
  { id: 'bpm', label: 'BPM' },
  { id: 'dateAdded', label: 'Date added' },
];

export const LISTENING_FLUSH_INTERVAL_SECONDS = 30;
