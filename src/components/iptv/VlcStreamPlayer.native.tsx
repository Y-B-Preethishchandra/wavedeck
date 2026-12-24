import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { VLCPlayer, type VlcNativeComponentInstance } from "react-native-vlc-media-player";
import type { VlcStreamPlayerHandle, VlcStreamPlayerProps } from "./VlcStreamPlayer.types";

const VlcStreamPlayer = forwardRef<VlcStreamPlayerHandle, VlcStreamPlayerProps>(
  function VlcStreamPlayer(
    {
      uri,
      playbackOptions,
      paused,
      retryKey,
      resizeMode = "contain",
      aspectRatioPreset = "auto",
      playbackRate = 1,
      selectedAudioTrackId,
      selectedTextTrackId,
      externalSubtitleUri,
      networkCachingMs = 1500,
      hardwareDecoding = true,
      deinterlace = false,
      audioDelayMs = 0,
      subtitleDelayMs = 0,
      muted,
      volume,
      style,
      onError,
      onLoading,
      onPlaying,
      onProgress,
      onEnd,
      onAudioTracksLoaded,
      onTextTracksLoaded,
      onRecordingCreated,
      onSnapshot,
    },
    ref,
  ) {
    const vlcRef = useRef<VlcNativeComponentInstance | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        startRecording: (directoryPath: string) => {
          vlcRef.current?.startRecording(directoryPath);
        },
        stopRecording: () => {
          vlcRef.current?.stopRecording();
        },
        snapshot: (filePath: string) => {
          vlcRef.current?.snapshot(filePath);
        },
        seekToFraction: (fraction: number) => {
          const clamped = Math.max(0, Math.min(1, fraction));
          vlcRef.current?.seek(clamped);
        },
      }),
      [],
    );

    const source = useMemo(() => {
      const headers = { ...(playbackOptions?.headers ?? {}) };
      if (playbackOptions?.referrer) headers.Referer = playbackOptions.referrer;
      if (playbackOptions?.userAgent) headers["User-Agent"] = playbackOptions.userAgent;
      const initOptions: string[] = [
        `--network-caching=${networkCachingMs}`,
        ...(hardwareDecoding ? ["--avcodec-hw=any"] : ["--avcodec-hw=none"]),
        ...(deinterlace ? ["--deinterlace=1", "--deinterlace-mode=yadif"] : []),
        ...(audioDelayMs !== 0 ? [`--audio-desync=${audioDelayMs}`] : []),
        ...(subtitleDelayMs !== 0 ? [`--sub-delay=${Math.round(subtitleDelayMs / 100)}`] : []),
        ...(playbackOptions?.referrer
          ? [`--http-referrer=${playbackOptions.referrer}`]
          : []),
        ...(playbackOptions?.userAgent
          ? [`--http-user-agent=${playbackOptions.userAgent}`]
          : []),
      ];
      return {
        uri,
        headers,
        initOptions,
      };
    }, [
      audioDelayMs,
      deinterlace,
      hardwareDecoding,
      networkCachingMs,
      playbackOptions,
      subtitleDelayMs,
      uri,
    ]);

    const loadingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const terminalAttemptRef = useRef(false);

    useEffect(() => {
      terminalAttemptRef.current = false;
      if (paused) {
        if (loadingTimer.current) clearTimeout(loadingTimer.current);
        loadingTimer.current = null;
        onLoading(false);
        return;
      }
      onLoading(true);
      if (loadingTimer.current) clearTimeout(loadingTimer.current);
      loadingTimer.current = setTimeout(() => {
        loadingTimer.current = null;
        if (terminalAttemptRef.current) return;
        terminalAttemptRef.current = true;
        onLoading(false);
        onPlaying(false);
        onError("VLC timed out while opening this stream.");
      }, 15_000);
      return () => {
        if (loadingTimer.current) clearTimeout(loadingTimer.current);
        loadingTimer.current = null;
      };
    }, [onError, onLoading, onPlaying, paused, retryKey, uri]);

    const videoAspectRatio = aspectRatioPreset !== "auto" ? aspectRatioPreset : undefined;

    return (
      <VLCPlayer
        ref={vlcRef}
        key={`${uri}:${retryKey}:${networkCachingMs}:${hardwareDecoding ? 1 : 0}:${deinterlace ? 1 : 0}:${audioDelayMs}:${subtitleDelayMs}`}
        source={source}
        style={style}
        paused={paused}
        autoplay={!paused}
        resizeMode={resizeMode}
        autoAspectRatio={aspectRatioPreset === "auto"}
        videoAspectRatio={videoAspectRatio}
        rate={playbackRate}
        audioTrack={selectedAudioTrackId}
        textTrack={selectedTextTrackId}
        subtitleUri={externalSubtitleUri}
        muted={muted}
        volume={volume}
        onError={() => {
          if (loadingTimer.current) clearTimeout(loadingTimer.current);
          loadingTimer.current = null;
          if (terminalAttemptRef.current) return;
          terminalAttemptRef.current = true;
          onLoading(false);
          onPlaying(false);
          onError("VLC could not play this stream.");
        }}
        onLoad={(info) => {
          onLoading(true);
          if (onAudioTracksLoaded) {
            onAudioTracksLoaded(info?.audioTracks ?? []);
          }
          if (onTextTracksLoaded) {
            onTextTracksLoaded(info?.textTracks ?? []);
          }
        }}
        onProgress={(event) => {
          onProgress?.(event.currentTime / 1000, event.duration / 1000);
        }}
        onBuffering={() => onLoading(true)}
        onPlaying={() => {
          if (loadingTimer.current) clearTimeout(loadingTimer.current);
          loadingTimer.current = null;
          onLoading(false);
          onPlaying(true);
        }}
        onPaused={() => {
          onLoading(false);
          onPlaying(false);
        }}
        onStopped={() => {
          onLoading(false);
          onPlaying(false);
        }}
        onEnd={() => {
          onLoading(false);
          onPlaying(false);
          onEnd?.();
        }}
        onRecordingCreated={onRecordingCreated}
        onSnapshot={onSnapshot}
      />
    );
  },
);

export default VlcStreamPlayer;
