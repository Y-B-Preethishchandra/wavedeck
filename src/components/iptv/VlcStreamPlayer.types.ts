import type { StyleProp, ViewStyle } from "react-native";
import type {
  VideoAspectRatioPreset,
  VlcNetworkCachingMs,
} from "../../services/storage/iptvStorage";

export type VlcStreamPlayerHandle = {
  startRecording: (directoryPath: string) => void;
  stopRecording: () => void;
  snapshot: (filePath: string) => void;
  seekToFraction: (fraction: number) => void;
};

export type VlcStreamPlayerProps = {
  uri: string;
  playbackOptions?: {
    headers?: Record<string, string>;
    referrer?: string;
    userAgent?: string;
  };
  paused: boolean;
  retryKey: number;
  resizeMode?: "contain" | "cover" | "fill";
  aspectRatioPreset?: VideoAspectRatioPreset;
  playbackRate?: number;
  selectedAudioTrackId?: number;
  selectedTextTrackId?: number;
  externalSubtitleUri?: string;
  networkCachingMs?: VlcNetworkCachingMs;
  hardwareDecoding?: boolean;
  deinterlace?: boolean;
  audioDelayMs?: number;
  subtitleDelayMs?: number;
  muted?: boolean;
  volume?: number;
  style: StyleProp<ViewStyle>;
  onError: (message: string) => void;
  onLoading: (loading: boolean) => void;
  onPlaying: (playing: boolean) => void;
  onProgress?: (currentTimeSec: number, durationSec: number) => void;
  onEnd?: () => void;
  onAudioTracksLoaded?: (tracks: { id: number; name: string }[]) => void;
  onTextTracksLoaded?: (tracks: { id: number; name: string }[]) => void;
  onRecordingCreated?: (recordingPath: string) => void;
  onSnapshot?: (event: { success: boolean; path?: string; error?: string }) => void;
};
