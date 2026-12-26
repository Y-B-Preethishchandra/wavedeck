import type { VideoPlayer } from 'expo-video';
import type { MutableRefObject } from 'react';
import type { PlayerMenuKind } from '../constants/iptv';
import type { PlayerSettings } from '../services/storage/iptvStorage';
import type { Channel } from '../utils/iptv/playlist';
import type { SourceCustomHeaders } from '../utils/iptv/playlistTypes';

export type PlaybackOverride = {
  channelId: string;
  mode: 'vlc' | 'native';
  url: string;
  candidateIndex: number;
};

export interface EpisodePlayback {
  channelId: string;
  episodeId: string;
  title: string;
  url: string;
}

export interface UseIptvPlayerEngineParams {
  active: boolean;
  isOffline: boolean;
  selectedChannel: Channel | null;
  selectedSourceKey: string | null;
  sourceCustomHeaders?: SourceCustomHeaders;
  defaultUserAgent?: string;
  isPlaybackActiveHere: boolean;
  activeEpisodePlayback: EpisodePlayback | null;
  isCasting: boolean;
  setIsCasting: (casting: boolean) => void;
  stopCastRef: MutableRefObject<(() => void) | null>;
  settingsRef: MutableRefObject<PlayerSettings>;
  aiEnabled?: boolean;
  aiAutoLevelAudio?: boolean;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  selectChannel: (channelId: string | null) => void;
  setNotice: (message: string) => void;
  setPlayerMenu: (menu: PlayerMenuKind) => void;
  setIsPlayerFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  onPlaybackEnded?: () => void;
}

export interface UseIptvRetryAndFailoverParams {
  active: boolean;
  isOffline: boolean;
  isCasting: boolean;
  isUsingVlc: boolean;
  isSmartFailoverEnabled?: () => boolean;
  selectedChannel: Channel | null;
  status: string;
  playbackErrorMessage?: string;
  playbackOverride: PlaybackOverride | null;
  setPlaybackOverride: (override: PlaybackOverride | null) => void;
  playerRef: MutableRefObject<VideoPlayer>;
  nativeStatusRef: MutableRefObject<string>;
  vlcDesiredPlayingRef: MutableRefObject<boolean>;
  nativeDesiredPlayingRef: MutableRefObject<boolean>;
  systemPausedNativeRef: MutableRefObject<boolean>;
  setVlcError: (error: string) => void;
  setVlcIsPlaying: (playing: boolean) => void;
  setVlcIsLoading: (loading: boolean) => void;
  setIsRetrying: (retrying: boolean) => void;
  setRecoveryMessage: (message: string) => void;
  activateVlcCandidate: (
    channel: Channel,
    url: string,
    candidateIndex: number,
    recoveryMessageText: string,
    opts?: { bumpRetryKey?: boolean },
  ) => boolean;
}
