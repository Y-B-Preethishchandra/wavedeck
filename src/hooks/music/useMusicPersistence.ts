import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  LIBRARY_KEY,
  MAX_PLAY_HISTORY_ENTRIES,
  PLAY_HISTORY_KEY,
  PLAYLISTS_KEY,
  SMART_PLAYLISTS_KEY,
  THEME_KEY,
} from '../../constants/music';
import { type ThemeMode } from '../../constants/theme';
import { withMusicStorageLock } from '../../services/musicAi/musicAi';
import {
  DEFAULT_SETTINGS as DEFAULT_IPTV_SETTINGS,
  parsePlayerSettings,
  SETTINGS_KEY as IPTV_SETTINGS_KEY,
  type PlayerSettings,
} from '../../services/storage/iptvStorage';
import { restoreMusicLibraryFromStorage } from '../../services/storage/musicLibraryRestore';
import {
  webArtworkUri,
  webCustomArtworkUri,
  webTrackUri,
} from '../../services/storage/webAudioLibrary';
import {
  type PlayHistoryEntry,
  type Playlist,
  type SmartPlaylist,
  type Track,
} from '../../types/music';
import { buildTrackSourceIndex } from '../../utils/music/importHelpers';
import { errorMessage, isPlaylist } from '../../utils/music/musicUtils';
import { isSmartPlaylist } from '../../utils/music/smartPlaylists';
import { useMetadataEnrichment } from './useMetadataEnrichment';

interface UseMusicPersistenceParams {
  setNotice: (message: string) => void;
  onReconcileQueue: (retainedTrackIds: Set<string>) => void;
}

export function useMusicPersistence({
  setNotice,
  onReconcileQueue,
}: UseMusicPersistenceParams) {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [themeReady, setThemeReady] = useState(false);
  const [iptvSettings, setIptvSettings] =
    useState<PlayerSettings>(DEFAULT_IPTV_SETTINGS);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistsReady, setPlaylistsReady] = useState(false);
  const [smartPlaylists, setSmartPlaylists] = useState<SmartPlaylist[]>([]);
  const [smartPlaylistsLoaded, setSmartPlaylistsLoaded] = useState(false);
  const [playHistory, setPlayHistory] = useState<PlayHistoryEntry[]>([]);
  const [playHistoryLoaded, setPlayHistoryLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const tracksRef = useRef<Track[]>([]);
  const libraryLoadFailedRef = useRef(false);
  const trackSourceIndexRef = useRef(buildTrackSourceIndex([]));
  const playlistsRef = useRef<Playlist[]>([]);
  const webObjectUrls = useRef(new Set<string>());
  const onReconcileQueueRef = useRef(onReconcileQueue);

  useEffect(() => {
    onReconcileQueueRef.current = onReconcileQueue;
  }, [onReconcileQueue]);

  useEffect(() => {
    tracksRef.current = tracks;
    trackSourceIndexRef.current = buildTrackSourceIndex(tracks);
  }, [tracks]);

  const updateIptvSettings = useCallback(
    (next: PlayerSettings) => {
      setIptvSettings(next);
      void AsyncStorage.setItem(IPTV_SETTINGS_KEY, JSON.stringify(next)).catch(
        (error: unknown) => setNotice(`Could not save IPTV settings: ${errorMessage(error)}`),
      );
    },
    [setNotice],
  );

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(IPTV_SETTINGS_KEY)
      .then((stored) => {
        if (!active) return;
        setIptvSettings(parsePlayerSettings(stored));
      })
      .catch((error: unknown) => {
        if (active) {
          setNotice(`Could not load IPTV settings: ${errorMessage(error)}`);
        }
      });
    return () => {
      active = false;
    };
  }, [setNotice]);

  const makeWebObjectUrl = useCallback((blob: Blob) => {
    const uri = URL.createObjectURL(blob);
    webObjectUrls.current.add(uri);
    return uri;
  }, []);

  const revokeWebObjectUrl = useCallback((uri: string) => {
    if (!webObjectUrls.current.delete(uri)) return;
    URL.revokeObjectURL(uri);
  }, []);

  const replaceTracksState = useCallback((updatedTracks: Track[]) => {
    tracksRef.current = updatedTracks;
    trackSourceIndexRef.current = buildTrackSourceIndex(updatedTracks);
    setTracks(updatedTracks);
  }, []);

  const saveLibrary = useCallback(
    (library: Track[]) =>
      AsyncStorage.setItem(
        LIBRARY_KEY,
        JSON.stringify(
          library.map((track) =>
            Platform.OS === 'web'
              ? {
                  ...track,
                  uri: track.uri.startsWith('blob:') ? webTrackUri(track.id) : track.uri,
                  artworkUri: track.artworkUri?.startsWith('blob:')
                    ? webArtworkUri(track.id)
                    : track.artworkUri,
                  customArtworkUri: track.customArtworkUri?.startsWith('blob:')
                    ? webCustomArtworkUri(track.id)
                    : track.customArtworkUri,
                }
              : track,
          ),
        ),
      ),
    [],
  );

  const updateLibrary = useCallback(
    (update: (currentTracks: Track[]) => Track[]) => {
      const persist = withMusicStorageLock(async () => {
        if (libraryLoadFailedRef.current) {
          throw new Error('Cannot modify the music library while saved data could not be loaded.');
        }
        const currentTracks = tracksRef.current;
        const updatedTracks = update(currentTracks);
        if (updatedTracks === currentTracks) return currentTracks;
        await saveLibrary(updatedTracks);
        replaceTracksState(updatedTracks);
        return updatedTracks;
      });
      return persist;
    },
    [replaceTracksState, saveLibrary],
  );

  const persistImportedTracks = useCallback(
    (importedTracks: Track[]) =>
      updateLibrary((currentTracks) => {
        const tracksById = new Map(currentTracks.map((track) => [track.id, track]));
        for (const track of importedTracks) tracksById.set(track.id, track);
        return [...tracksById.values()];
      }),
    [updateLibrary],
  );

  const savePlaylists = useCallback(
    (nextPlaylists: Playlist[]) =>
      AsyncStorage.setItem(PLAYLISTS_KEY, JSON.stringify(nextPlaylists)),
    [],
  );

  const replacePlaylistsState = useCallback((nextPlaylists: Playlist[]) => {
    playlistsRef.current = nextPlaylists;
    setPlaylists(nextPlaylists);
  }, []);

  const updatePlaylists = useCallback(
    (update: (currentPlaylists: Playlist[]) => Playlist[]) => {
      const save = withMusicStorageLock(async () => {
        const updatedPlaylists = update(playlistsRef.current);
        if (updatedPlaylists === playlistsRef.current) return;
        await savePlaylists(updatedPlaylists);
        replacePlaylistsState(updatedPlaylists);
      });
      return save;
    },
    [replacePlaylistsState, savePlaylists],
  );

  const { enqueueMetadataEnrichment } = useMetadataEnrichment({
    tracksRef,
    updateLibrary,
    makeWebObjectUrl,
    revokeWebObjectUrl,
  });

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark') {
          if (active) setTheme(saved);
        }
      })
      .catch((error: unknown) => {
        if (active) setNotice(`Could not load appearance setting: ${errorMessage(error)}`);
      })
      .finally(() => {
        if (active) setThemeReady(true);
      });
    return () => {
      active = false;
    };
  }, [setNotice]);

  useEffect(() => {
    if (!themeReady) return;
    void AsyncStorage.setItem(THEME_KEY, theme).catch((error: unknown) => {
      setNotice(`Could not save appearance setting: ${errorMessage(error)}`);
    });
  }, [setNotice, theme, themeReady]);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(SMART_PLAYLISTS_KEY)
      .then((saved) => {
        if (!active || !saved) return;
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setSmartPlaylists(parsed.filter(isSmartPlaylist));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setSmartPlaylistsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!smartPlaylistsLoaded) return;
    void AsyncStorage.setItem(SMART_PLAYLISTS_KEY, JSON.stringify(smartPlaylists)).catch(
      () => undefined,
    );
  }, [smartPlaylists, smartPlaylistsLoaded]);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(PLAY_HISTORY_KEY)
      .then((saved) => {
        if (!active || !saved) return;
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (item): item is PlayHistoryEntry =>
              typeof item === 'object' &&
              item !== null &&
              typeof (item as Partial<PlayHistoryEntry>).trackId === 'string' &&
              typeof (item as Partial<PlayHistoryEntry>).playedAt === 'number' &&
              Number.isFinite((item as Partial<PlayHistoryEntry>).playedAt),
          );
          setPlayHistory(valid.slice(0, MAX_PLAY_HISTORY_ENTRIES));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setPlayHistoryLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!playHistoryLoaded) return;
    void AsyncStorage.setItem(PLAY_HISTORY_KEY, JSON.stringify(playHistory)).catch(
      () => undefined,
    );
  }, [playHistory, playHistoryLoaded]);

  const recordPlayHistory = useCallback((trackId: string) => {
    const now = Date.now();
    setPlayHistory((current) => {
      const top = current[0];
      if (top && top.trackId === trackId && now - top.playedAt < 5_000) {
        return current;
      }
      return [{ trackId, playedAt: now }, ...current].slice(0, MAX_PLAY_HISTORY_ENTRIES);
    });
  }, []);

  const clearPlayHistory = useCallback(() => {
    setPlayHistory([]);
  }, []);

  useEffect(() => {
    let active = true;
    let loadSucceeded = false;
    const load = withMusicStorageLock(async () => {
      const saved = await AsyncStorage.getItem(PLAYLISTS_KEY);
      if (!saved) {
        loadSucceeded = true;
        return;
      }
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) {
        throw new Error('Your saved playlists could not be read.');
      }
      loadSucceeded = true;
      if (active) {
        const loadedPlaylists = parsed.filter(isPlaylist);
        replacePlaylistsState(loadedPlaylists);
      }
    });
    void load
      .catch((error: unknown) => {
        if (active) setNotice(`Could not load playlists: ${errorMessage(error)}`);
      })
      .finally(() => {
        if (active && loadSucceeded) setPlaylistsReady(true);
      });
    return () => {
      active = false;
    };
  }, [replacePlaylistsState, setNotice]);

  useEffect(() => {
    let active = true;
    void restoreMusicLibraryFromStorage({ makeWebObjectUrl, saveLibrary })
      .then((result) => {
        libraryLoadFailedRef.current = false;
        if (active) {
          replaceTracksState(result.retainedTracks);
          onReconcileQueueRef.current(
            new Set(result.retainedTracks.map((track) => track.id)),
          );
          for (const msg of result.notices) {
            setNotice(msg);
          }
          if (result.pendingMetadataItems.length > 0) {
            enqueueMetadataEnrichment(result.pendingMetadataItems);
          }
        } else if (Platform.OS === 'web') {
          result.retainedTracks.forEach((track) => {
            if (result.migratedTrackIds.has(track.id)) {
              revokeWebObjectUrl(track.uri);
              if (track.artworkUri?.startsWith('blob:')) revokeWebObjectUrl(track.artworkUri);
              if (track.customArtworkUri?.startsWith('blob:')) {
                revokeWebObjectUrl(track.customArtworkUri);
              }
            }
          });
        }
      })
      .catch((error: unknown) => {
        libraryLoadFailedRef.current = true;
        if (active) setNotice(`Could not load your music library: ${errorMessage(error)}`);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [enqueueMetadataEnrichment, makeWebObjectUrl, replaceTracksState, revokeWebObjectUrl, saveLibrary, setNotice]);

  useEffect(
    () => () => {
      webObjectUrls.current.forEach((uri) => URL.revokeObjectURL(uri));
      webObjectUrls.current.clear();
    },
    [],
  );

  return {
    theme,
    setTheme,
    themeReady,
    iptvSettings,
    setIptvSettings,
    updateIptvSettings,
    tracks,
    tracksRef,
    trackSourceIndexRef,
    replaceTracksState,
    playlists,
    playlistsRef,
    playlistsReady,
    replacePlaylistsState,
    smartPlaylists,
    setSmartPlaylists,
    playHistory,
    setPlayHistory,
    recordPlayHistory,
    clearPlayHistory,
    isLoading,
    makeWebObjectUrl,
    revokeWebObjectUrl,
    saveLibrary,
    updateLibrary,
    persistImportedTracks,
    savePlaylists,
    updatePlaylists,
    enqueueMetadataEnrichment,
  };
}
