import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useCallback } from 'react';
import { Alert, Platform } from 'react-native';
import { type PlayerThemeId } from '../../constants/music';
import { type ThemeMode } from '../../constants/theme';
import { type PlayerSettings } from '../../services/storage/iptvStorage';
import { type EqualizerSettings } from '../../types/equalizer';
import {
  type CustomEqualizerPreset,
  type PlayHistoryEntry,
  type Playlist,
  type SmartPlaylist,
  type Track,
} from '../../types/music';
import { parseUnifiedBackupPayload } from '../../utils/backup';
import { errorMessage, isPickerCancelled } from '../../utils/music/musicUtils';
import { readBlobAsText } from '../../utils/platformCompat';
import {
  applyUnifiedBackupPayload,
  prepareUnifiedBackupExport,
  shareJsonBackupFile,
} from '../../utils/music/unifiedBackupActions';
import { useMusicAnalyticsAndM3u } from './useMusicAnalyticsAndM3u';

interface UseMusicBackupAndAnalyticsParams {
  tracks: Track[];
  tracksRef: React.RefObject<Track[]>;
  playlistsRef: React.RefObject<Playlist[]>;
  smartPlaylists: SmartPlaylist[];
  setSmartPlaylists: React.Dispatch<React.SetStateAction<SmartPlaylist[]>>;
  customEqPresets: CustomEqualizerPreset[];
  setCustomEqPresets: React.Dispatch<React.SetStateAction<CustomEqualizerPreset[]>>;
  playHistory?: PlayHistoryEntry[];
  setPlayHistory?: React.Dispatch<React.SetStateAction<PlayHistoryEntry[]>>;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  playerTheme: PlayerThemeId;
  setPlayerTheme: (theme: PlayerThemeId) => void;
  gaplessPlayback: boolean;
  setGaplessPlayback: (val: boolean) => void;
  crossfadeSeconds: number;
  setCrossfadeSeconds: (val: number) => void;
  crossfadeCurve?: 'linear' | 'equalPower';
  setCrossfadeCurve?: (val: 'linear' | 'equalPower') => void;
  fadeOnPlayPause?: boolean;
  setFadeOnPlayPause?: (val: boolean) => void;
  sleepTimerFadeOut?: boolean;
  setSleepTimerFadeOut?: (val: boolean) => void;
  replayGainEnabled: boolean;
  setReplayGainEnabled: (val: boolean) => void;
  audioRoutePreference: 'systemDefault' | 'speaker' | 'earpiece';
  setAudioRoutePreference: (val: 'systemDefault' | 'speaker' | 'earpiece') => void;
  skipIntervalSeconds: 15 | 30;
  setSkipIntervalSeconds: (val: 15 | 30) => void;
  preservesPitch?: boolean;
  setPreservesPitch?: (val: boolean) => void;
  visualizerEnabled: boolean;
  setVisualizerEnabled: (val: boolean) => void;
  equalizerSettings: EqualizerSettings;
  applyEqualizerSettings: (settings: EqualizerSettings) => void;
  aiEnabled: boolean;
  setAiEnabled: (val: boolean) => void;
  autoEqEnabled?: boolean;
  setAutoEqEnabled?: (val: boolean) => void;
  setIptvSettings: (settings: PlayerSettings) => void;
  onIptvRestored: () => void;
  isPickingSystemMediaRef: React.RefObject<boolean>;
  updateLibrary: (updater: (current: Track[]) => Track[]) => Promise<Track[]>;
  updatePlaylists: (updater: (current: Playlist[]) => Playlist[]) => Promise<void>;
  syncActiveTrackSnapshots: (tracks: Track[]) => void;
  setNotice: (message: string) => void;
}

export function useMusicBackupAndAnalytics({
  tracks,
  tracksRef,
  playlistsRef,
  smartPlaylists,
  setSmartPlaylists,
  customEqPresets,
  setCustomEqPresets,
  playHistory,
  setPlayHistory,
  theme,
  setTheme,
  playerTheme,
  setPlayerTheme,
  gaplessPlayback,
  setGaplessPlayback,
  crossfadeSeconds,
  setCrossfadeSeconds,
  crossfadeCurve,
  setCrossfadeCurve,
  fadeOnPlayPause,
  setFadeOnPlayPause,
  sleepTimerFadeOut,
  setSleepTimerFadeOut,
  replayGainEnabled,
  setReplayGainEnabled,
  audioRoutePreference,
  setAudioRoutePreference,
  skipIntervalSeconds,
  setSkipIntervalSeconds,
  preservesPitch,
  setPreservesPitch,
  visualizerEnabled,
  setVisualizerEnabled,
  equalizerSettings,
  applyEqualizerSettings,
  aiEnabled,
  setAiEnabled,
  autoEqEnabled,
  setAutoEqEnabled,
  setIptvSettings,
  onIptvRestored,
  isPickingSystemMediaRef,
  updateLibrary,
  updatePlaylists,
  syncActiveTrackSnapshots,
  setNotice,
}: UseMusicBackupAndAnalyticsParams) {
  const analyticsAndM3u = useMusicAnalyticsAndM3u({
    tracks,
    tracksRef,
    playlistsRef,
    isPickingSystemMediaRef,
    updateLibrary,
    updatePlaylists,
    setNotice,
  });

  const exportLibraryBackup = useCallback(async () => {
    try {
      const { hasXtreamPassword, createBackupJson } = await prepareUnifiedBackupExport({
        tracks: tracksRef.current,
        playlists: playlistsRef.current,
        smartPlaylists,
        customEqPresets,
        playHistory,
        theme,
        playerTheme,
        gaplessPlayback,
        crossfadeSeconds,
        crossfadeCurve,
        fadeOnPlayPause,
        sleepTimerFadeOut,
        replayGainEnabled,
        audioRoutePreference,
        skipIntervalSeconds,
        preservesPitch,
        visualizerEnabled,
        equalizerSettings,
        aiEnabled,
        autoEqEnabled,
      });

      const writeBackupExport = async (includeXtreamCredentials: boolean) => {
        const content = createBackupJson(includeXtreamCredentials);
        await shareJsonBackupFile(content, 'wavedeck-backup.json');
        setNotice(
          hasXtreamPassword && !includeXtreamCredentials
            ? 'Unified backup exported with Xtream passwords redacted.'
            : hasXtreamPassword
              ? 'Unified backup exported (includes Xtream credentials — store file securely).'
              : 'Unified WaveDeck backup (Music, IPTV & Settings) exported.',
        );
      };

      if (hasXtreamPassword) {
        if (Platform.OS === 'web') {
          const includeCredentials = globalThis.confirm(
            'Your IPTV sources contain Xtream Codes passwords.\n\nPress OK to include passwords in the exported JSON file, or Cancel to redact passwords.',
          );
          await writeBackupExport(includeCredentials);
          return;
        }
        Alert.alert(
          'Xtream credentials in backup',
          'Your IPTV sources include Xtream Codes passwords. Export full credentials or redact passwords?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Redact passwords',
              onPress: () => {
                void writeBackupExport(false).catch((err: unknown) =>
                  setNotice(`Could not export backup: ${errorMessage(err)}`),
                );
              },
            },
            {
              text: 'Include credentials',
              onPress: () => {
                void writeBackupExport(true).catch((err: unknown) =>
                  setNotice(`Could not export backup: ${errorMessage(err)}`),
                );
              },
            },
          ],
        );
        return;
      }

      await writeBackupExport(true);
    } catch (error) {
      setNotice(`Could not export backup: ${errorMessage(error)}`);
    }
  }, [
    aiEnabled,
    audioRoutePreference,
    autoEqEnabled,
    crossfadeCurve,
    crossfadeSeconds,
    customEqPresets,
    equalizerSettings,
    fadeOnPlayPause,
    gaplessPlayback,
    playHistory,
    playerTheme,
    playlistsRef,
    preservesPitch,
    replayGainEnabled,
    setNotice,
    skipIntervalSeconds,
    sleepTimerFadeOut,
    smartPlaylists,
    theme,
    tracksRef,
    visualizerEnabled,
  ]);

  const importLibraryBackup = useCallback(async () => {
    try {
      isPickingSystemMediaRef.current = true;
      let result: DocumentPicker.DocumentPickerResult;
      try {
        result = await DocumentPicker.getDocumentAsync({
          type: ['application/json', '*/*'],
          multiple: false,
          copyToCacheDirectory: true,
        });
      } finally {
        isPickingSystemMediaRef.current = false;
      }
      if (result.canceled || result.assets.length === 0) return;
      const asset = result.assets[0];
      const text =
        Platform.OS === 'web' && asset.file
          ? await readBlobAsText(asset.file)
          : await new File(asset.uri).text();
      const backup = parseUnifiedBackupPayload(text);

      const { matchedTracksCount, restoredPlaylistsCount, iptvRestored } =
        await applyUnifiedBackupPayload(backup, {
          updateLibrary,
          syncActiveTrackSnapshots,
          updatePlaylists,
          setSmartPlaylists,
          setCustomEqPresets,
          setPlayHistory,
          setTheme,
          setPlayerTheme,
          setGaplessPlayback,
          setCrossfadeSeconds,
          setCrossfadeCurve,
          setFadeOnPlayPause,
          setSleepTimerFadeOut,
          setReplayGainEnabled,
          setAudioRoutePreference,
          setSkipIntervalSeconds,
          setPreservesPitch,
          setVisualizerEnabled,
          applyEqualizerSettings,
          setAiEnabled,
          setAutoEqEnabled,
          setIptvSettings,
          onIptvRestored,
        });

      setNotice(
        `Backup restored: updated ${matchedTracksCount} tracks, added ${restoredPlaylistsCount} playlists${
          iptvRestored ? ', and restored IPTV & app settings' : ''
        }${
          backup.fromNewerVersion
            ? ' (created by a newer WaveDeck version; unsupported fields were skipped)'
            : ''
        }.`,
      );
    } catch (error) {
      if (!isPickerCancelled(error)) {
        setNotice(`Could not restore backup: ${errorMessage(error)}`);
      }
    }
  }, [
    applyEqualizerSettings,
    isPickingSystemMediaRef,
    onIptvRestored,
    setAiEnabled,
    setAudioRoutePreference,
    setAutoEqEnabled,
    setCrossfadeCurve,
    setCrossfadeSeconds,
    setCustomEqPresets,
    setFadeOnPlayPause,
    setGaplessPlayback,
    setIptvSettings,
    setNotice,
    setPlayHistory,
    setPlayerTheme,
    setPreservesPitch,
    setReplayGainEnabled,
    setSkipIntervalSeconds,
    setSleepTimerFadeOut,
    setSmartPlaylists,
    setTheme,
    setVisualizerEnabled,
    syncActiveTrackSnapshots,
    updateLibrary,
    updatePlaylists,
  ]);

  return {
    ...analyticsAndM3u,
    exportLibraryBackup,
    importLibraryBackup,
  };
}
