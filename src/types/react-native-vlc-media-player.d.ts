declare module "react-native-vlc-media-player" {
  import type { Component, ComponentType, Ref } from "react";
  import type { StyleProp, ViewStyle } from "react-native";

  export type VlcTrack = { id: number; name: string };

  export type VlcLoadEvent = {
    duration?: number;
    audioTracks?: VlcTrack[];
    textTracks?: VlcTrack[];
  };

  export type VlcProgressEvent = {
    currentTime: number;
    position: number;
    duration: number;
    remainingTime: number;
  };

  export type VlcSnapshotEvent = {
    success: boolean;
    path?: string;
    error?: string;
  };

  export type VlcNativeComponentInstance = Component & {
    startRecording: (path: string) => void;
    stopRecording: () => void;
    snapshot: (path: string) => void;
    seek: (pos: number) => void;
    stopPlayer: () => void;
  };

  export const VLCPlayer: ComponentType<{
    ref?: Ref<VlcNativeComponentInstance>;
    source: {
      uri: string;
      headers?: Record<string, string>;
      initOptions?: string[];
    };
    style: StyleProp<ViewStyle>;
    paused: boolean;
    autoplay: boolean;
    resizeMode?: "contain" | "cover" | "fill";
    videoAspectRatio?: "16:9" | "1:1" | "4:3" | "3:2" | "21:9" | "9:16";
    autoAspectRatio?: boolean;
    rate?: number;
    seek?: number;
    subtitleUri?: string;
    audioTrack?: number;
    textTrack?: number;
    muted?: boolean;
    volume?: number;
    onError: () => void;
    onLoad: (info?: VlcLoadEvent) => void;
    onProgress?: (event: VlcProgressEvent) => void;
    onBuffering: () => void;
    onPlaying: () => void;
    onPaused: () => void;
    onStopped: () => void;
    onEnd?: () => void;
    onRecordingCreated?: (recordingPath: string) => void;
    onSnapshot?: (event: VlcSnapshotEvent) => void;
  }>;
}
