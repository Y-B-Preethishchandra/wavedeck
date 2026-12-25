import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type RefObject,
} from 'react';
import { View, type ViewStyle } from 'react-native';
import { type AudioContext, type AudioTagHandle } from 'react-native-audio-api';

import type { Track } from '../../types/music';
import { getAudioSlotPreload } from '../../utils/music/playbackState';

export interface WebAudioTagHandle extends AudioTagHandle {
  getMediaElement?: () => HTMLAudioElement | null;
}

interface WebAudioSlotProps {
  slot: 'a' | 'b';
  sourceUri: string;
  loop: boolean;
  playbackRate: number;
  preservesPitch: boolean;
  preload: 'auto' | 'metadata' | 'none';
  isActiveSlot: boolean;
  trackId: string;
  onEnded: () => void;
  onError: (error: Error) => void;
  onLoad: () => void;
  onPause: () => void;
  onPlay: () => void;
  onStatus: (
    trackId: string,
    status: { currentTime: number; duration: number; playing: boolean },
  ) => void;
}

function applyPreservesPitch(el: HTMLAudioElement, enabled: boolean) {
  const candidate = el as unknown as {
    preservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
    mozPreservesPitch?: boolean;
  };
  if (typeof candidate.preservesPitch === 'boolean') candidate.preservesPitch = enabled;
  else if (typeof candidate.webkitPreservesPitch === 'boolean') {
    candidate.webkitPreservesPitch = enabled;
  } else if (typeof candidate.mozPreservesPitch === 'boolean') {
    candidate.mozPreservesPitch = enabled;
  }
}

const WebAudioSlot = forwardRef<AudioTagHandle, WebAudioSlotProps>(function WebAudioSlot(
  {
    sourceUri,
    loop,
    playbackRate,
    preservesPitch,
    preload,
    isActiveSlot,
    trackId,
    onEnded,
    onError,
    onLoad,
    onPause,
    onPlay,
    onStatus,
  },
  ref,
) {
  const elRef = useRef<HTMLAudioElement | null>(null);
  const volumeRef = useRef(1);
  const mutedRef = useRef(false);
  const playingRef = useRef(false);

  const emitStatus = useCallback(() => {
    if (!isActiveSlot) return;
    const el = elRef.current;
    if (!el) return;
    const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    const currentTime = Number.isFinite(el.currentTime) && el.currentTime >= 0 ? el.currentTime : 0;
    onStatus(trackId, {
      currentTime,
      duration,
      playing: playingRef.current && !el.paused && !el.ended,
    });
  }, [isActiveSlot, onStatus, trackId]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.loop = loop;
    el.playbackRate = playbackRate;
    applyPreservesPitch(el, preservesPitch);
  }, [loop, playbackRate, preservesPitch]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.volume = volumeRef.current;
    el.muted = mutedRef.current;
  }, [sourceUri]);

  useImperativeHandle(
    ref,
    (): WebAudioTagHandle => ({
      play: () => {
        const el = elRef.current;
        if (!el) return;
        const result = el.play();
        if (result && typeof result.catch === 'function') {
          result.catch((err: unknown) => {
            if (err instanceof Error && err.name === 'AbortError') return;
            onError(err instanceof Error ? err : new Error('Playback could not start.'));
          });
        }
      },
      pause: () => {
        elRef.current?.pause();
      },
      seekToTime: (seconds: number) => {
        const el = elRef.current;
        if (!el) return;
        const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
        const next = duration > 0 ? Math.max(0, Math.min(seconds, duration)) : Math.max(0, seconds);
        el.currentTime = next;
        emitStatus();
      },
      setVolume: (next: number) => {
        const clamped = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 1;
        volumeRef.current = clamped;
        if (elRef.current) elRef.current.volume = clamped;
      },
      setMuted: (next: boolean) => {
        mutedRef.current = next;
        if (elRef.current) elRef.current.muted = next;
      },
      setPlaybackRate: (nextRate: number) => {
        if (elRef.current && Number.isFinite(nextRate) && nextRate > 0) {
          elRef.current.playbackRate = nextRate;
        }
      },
      getMediaElement: () => elRef.current,
    }),
    [emitStatus, onError],
  );

  return (
    <audio
      ref={elRef}
      src={sourceUri || undefined}
      loop={loop}
      preload={preload}
      onLoadedData={() => {
        const el = elRef.current;
        if (el) {
          el.playbackRate = playbackRate;
          applyPreservesPitch(el, preservesPitch);
        }
        onLoad();
        emitStatus();
      }}
      onDurationChange={emitStatus}
      onTimeUpdate={emitStatus}
      onPlay={() => {
        playingRef.current = true;
        onPlay();
        emitStatus();
      }}
      onPlaying={() => {
        playingRef.current = true;
        emitStatus();
      }}
      onWaiting={emitStatus}
      onPause={() => {
        playingRef.current = false;
        onPause();
        emitStatus();
      }}
      onEnded={() => {
        playingRef.current = false;
        emitStatus();
        onEnded();
      }}
      onError={() => {
        if (!sourceUri) return;
        playingRef.current = false;
        onError(new Error('Failed to load audio element source'));
      }}
    />
  );
});

export function AudioHost({
  track,
  incomingTrack,
  activeSlot,
  isRepeating,
  playbackSpeed,
  preservesPitch = true,
  gaplessPlayback,
  refA,
  refB,
  onEnded,
  onError,
  onLoad,
  onPause,
  onPlay,
  onStatus,
  style,
}: {
  track: Track;
  incomingTrack: Track | null;
  activeSlot: 'a' | 'b';
  audioContext: AudioContext | null;
  isRepeating: boolean;
  playbackSpeed: number;
  preservesPitch?: boolean;
  gaplessPlayback: boolean;
  refA: RefObject<AudioTagHandle | null>;
  refB: RefObject<AudioTagHandle | null>;
  onEnded: (trackId: string) => void;
  onError: (trackId: string, error: Error) => void;
  onLoad: (trackId: string, slot: 'a' | 'b') => void;
  onPause: (trackId: string) => void;
  onPlay: (trackId: string) => void;
  onStatus: (
    trackId: string,
    status: { currentTime: number; duration: number; playing: boolean },
  ) => void;
  style: ViewStyle;
}) {
  return (
    <View pointerEvents="none" style={style}>
      <WebAudioSlot
        key="audio-slot-a"
        slot="a"
        ref={refA}
        sourceUri={activeSlot === 'a' ? track.uri : incomingTrack?.uri ?? ''}
        loop={isRepeating}
        playbackRate={playbackSpeed}
        preservesPitch={preservesPitch}
        preload={getAudioSlotPreload(
          activeSlot === 'a',
          gaplessPlayback,
          activeSlot !== 'a' && incomingTrack !== null,
        )}
        isActiveSlot={activeSlot === 'a'}
        trackId={track.id}
        onEnded={() => {
          if (activeSlot === 'a') onEnded(track.id);
        }}
        onError={(error) => {
          if (activeSlot === 'a') onError(track.id, error);
        }}
        onLoad={() => {
          if (activeSlot === 'a') onLoad(track.id, 'a');
          else if (incomingTrack) onLoad(incomingTrack.id, 'a');
        }}
        onPause={() => {
          if (activeSlot === 'a') onPause(track.id);
        }}
        onPlay={() => {
          if (activeSlot === 'a') onPlay(track.id);
        }}
        onStatus={onStatus}
      />
      <WebAudioSlot
        key="audio-slot-b"
        slot="b"
        ref={refB}
        sourceUri={activeSlot === 'b' ? track.uri : incomingTrack?.uri ?? ''}
        loop={isRepeating}
        playbackRate={playbackSpeed}
        preservesPitch={preservesPitch}
        preload={getAudioSlotPreload(
          activeSlot === 'b',
          gaplessPlayback,
          activeSlot !== 'b' && incomingTrack !== null,
        )}
        isActiveSlot={activeSlot === 'b'}
        trackId={track.id}
        onEnded={() => {
          if (activeSlot === 'b') onEnded(track.id);
        }}
        onError={(error) => {
          if (activeSlot === 'b') onError(track.id, error);
        }}
        onLoad={() => {
          if (activeSlot === 'b') onLoad(track.id, 'b');
          else if (incomingTrack) onLoad(incomingTrack.id, 'b');
        }}
        onPause={() => {
          if (activeSlot === 'b') onPause(track.id);
        }}
        onPlay={() => {
          if (activeSlot === 'b') onPlay(track.id);
        }}
        onStatus={onStatus}
      />
    </View>
  );
}
