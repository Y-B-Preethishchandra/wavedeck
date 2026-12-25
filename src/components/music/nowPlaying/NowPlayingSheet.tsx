import Slider from '@react-native-community/slider';
import { useEffect, useMemo, useState } from 'react';
import { Modal, PanResponder, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import GlassSurface from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';
import { FINE_PLAYBACK_SPEEDS } from '../../../constants/music';
import { THEME_COLORS, type ThemeMode } from '../../../constants/theme';
import type { LrcLine, Track } from '../../../types/music';
import { getTrackArtworkUri } from '../../../utils/music/musicUtils';
import MusicCastControls from '../MusicCastControls';
import { Artwork, ProgressBar } from '../PlaybackPrimitives';
import { NowPlayingFeatureStrip, NowPlayingTransport } from './NowPlayingControls';
import { NowPlayingLyricsAndBookmarks } from './NowPlayingLyricsAndBookmarks';
import { nowPlayingExtraStyles, type NowPlayingStyles } from './nowPlayingStyles';

export function NowPlayingSheet({
  visible,
  track,
  isLight,
  colors,
  styles,
  artworkSize,
  playerTheme,
  playback,
  playbackSpeed,
  preservesPitch = true,
  playerVolume,
  isShuffling,
  isRepeating,
  isRepeatAll,
  sleepTimerEndsAt,
  sleepTimerRemainingMinutes,
  playbackQueueLength,
  equalizerLoaded,
  onClose,
  onOpenSleepTimer,
  onOpenQueue,
  onOpenEqualizer,
  onSeek,
  onVolumeChange,
  onPlaybackSpeedChange,
  onTogglePreservesPitch,
  onToggleShuffle,
  onPrevious,
  onPreviousPressIn,
  onPreviousLongPress,
  onNext,
  onNextPressIn,
  onNextLongPress,
  onPressOut,
  onTogglePlayback,
  onStopPlayback,
  onRepeatChange,
  onToggleFavorite,
  abLoop,
  onSetLoopA,
  onSetLoopB,
  onClearAbLoop,
  onAddBookmark,
  onDeleteBookmark,
  lrcLines = [],
  activeLrcIndex = -1,
  skipIntervalSeconds = 15,
  onSkipIntervalChange,
  onToggleRememberPosition,
  visualizerEnabled = false,
  onToggleVisualizer,
  getSpectrumBins,
  upNextTrack = null,
  reduceMotion = false,
  onGoToArtist,
  onGoToAlbum,
  onOpenTrackOptions,
  onOpenDrivingMode,
  onPlaySimilarRadio,
  onPreviewHook,
  onApplyAiEq,
  onNotice,
}: {
  visible: boolean;
  track: Track | null;
  theme: ThemeMode;
  isLight: boolean;
  colors: {
    accent: string;
    border: string;
  };
  styles: NowPlayingStyles;
  artworkSize: number;
  playerTheme: 'lime' | 'violet' | 'sunset' | 'ocean';
  playback: { currentTime: number; duration: number; playing: boolean };
  playbackSpeed: number;
  preservesPitch?: boolean;
  playerVolume: number;
  isShuffling: boolean;
  isRepeating: boolean;
  isRepeatAll: boolean;
  sleepTimerEndsAt: number | null;
  sleepTimerRemainingMinutes: number;
  playbackQueueLength: number;
  equalizerLoaded: boolean;
  onClose: () => void;
  onOpenSleepTimer: () => void;
  onOpenQueue: () => void;
  onOpenEqualizer: () => void;
  onSeek: (position: number) => void;
  onVolumeChange: (value: number) => void;
  onPlaybackSpeedChange: (speed: number) => void;
  onTogglePreservesPitch?: () => void;
  onToggleShuffle: () => void;
  onPrevious: () => void;
  onPreviousPressIn: () => void;
  onPreviousLongPress: () => void;
  onNext: () => void;
  onNextPressIn: () => void;
  onNextLongPress: () => void;
  onPressOut: () => void;
  onTogglePlayback: () => void;
  onStopPlayback?: () => void;
  onRepeatChange: () => void;
  onToggleFavorite?: () => void;
  abLoop?: { a: number | null; b: number | null; active: boolean };
  onSetLoopA?: () => void;
  onSetLoopB?: () => void;
  onClearAbLoop?: () => void;
  onAddBookmark?: (label?: string) => void;
  onDeleteBookmark?: (id: string) => void;
  lrcLines?: LrcLine[];
  activeLrcIndex?: number;
  skipIntervalSeconds?: 15 | 30;
  onSkipIntervalChange?: (seconds: 15 | 30) => void;
  onToggleRememberPosition?: () => void;
  visualizerEnabled?: boolean;
  onToggleVisualizer?: () => void;
  getSpectrumBins?: () => number[];
  upNextTrack?: Track | null;
  reduceMotion?: boolean;
  onGoToArtist?: (track: Track) => void;
  onGoToAlbum?: (track: Track) => void;
  onOpenTrackOptions?: (track: Track) => void;
  onOpenDrivingMode?: () => void;
  onPlaySimilarRadio?: () => void;
  onPreviewHook?: () => void;
  onApplyAiEq?: () => void;
  onNotice?: (message: string) => void;
}) {
  const [showLyrics, setShowLyrics] = useState(false);
  const [spectrumBins, setSpectrumBins] = useState<number[]>(() =>
    Array.from({ length: 16 }, () => 0.12),
  );

  useEffect(() => {
    if (!visible || !visualizerEnabled || !playback.playing) {
      return;
    }
    let frameId = 0;
    let lastTick = 0;
    const sample = (now: number) => {
      if (now - lastTick >= 60) {
        lastTick = now;
        const nextBins = getSpectrumBins?.();
        if (nextBins && nextBins.length > 0) {
          setSpectrumBins(nextBins);
        } else {
          setSpectrumBins(
            Array.from({ length: 16 }, (_, idx) => {
              const wave = Math.sin(now / 190 + idx * 0.65) * 0.35 + 0.45;
              const detail = Math.cos(now / 110 + idx * 1.1) * 0.2;
              return Math.min(1, Math.max(0.08, wave + detail));
            }),
          );
        }
      }
      frameId = requestAnimationFrame(sample);
    };
    frameId = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(frameId);
  }, [getSpectrumBins, playback.playing, visible, visualizerEnabled]);

  const bookmarkContextKey = `${track?.id ?? ''}:${visible ? '1' : '0'}`;
  const [bookmarkPromptState, setBookmarkPromptState] = useState<{
    key: string;
    open: boolean;
    draft: string;
  }>({ key: '', open: false, draft: '' });

  const bookmarkPromptOpen =
    bookmarkPromptState.key === bookmarkContextKey && bookmarkPromptState.open;
  const bookmarkLabelDraft =
    bookmarkPromptState.key === bookmarkContextKey ? bookmarkPromptState.draft : '';

  const setBookmarkPromptOpen = (updater: boolean | ((open: boolean) => boolean)) => {
    setBookmarkPromptState((prev) => {
      const currentOpen = prev.key === bookmarkContextKey ? prev.open : false;
      const currentDraft = prev.key === bookmarkContextKey ? prev.draft : '';
      const nextOpen = typeof updater === 'function' ? updater(currentOpen) : updater;
      return {
        key: bookmarkContextKey,
        open: nextOpen,
        draft: currentDraft,
      };
    });
  };
  const setBookmarkLabelDraft = (draft: string) => {
    setBookmarkPromptState((prev) => ({
      key: bookmarkContextKey,
      open: prev.key === bookmarkContextKey ? prev.open : false,
      draft,
    }));
  };

  const palette = useMemo(
    () => THEME_COLORS[isLight ? 'light' : 'dark'],
    [isLight],
  );
  const hasAnyLyrics = lrcLines.length > 0 || Boolean(track?.lyrics?.trim());
  const artworkPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          !Platform.isTV && (Math.abs(gesture.dx) > 18 || gesture.dy > 20),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 52 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.2) {
            onClose();
            return;
          }
          if (gesture.dx < -48 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2) {
            onNext();
            return;
          }
          if (gesture.dx > 48 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2) {
            onPrevious();
          }
        },
      }),
    [onClose, onNext, onPrevious],
  );
  const playerThemes = {
    lime: '#D6F36A',
    violet: '#A99AE8',
    sunset: '#E39C76',
    ocean: '#7FC9B9',
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
      visible={visible && track !== null}
    >
      <SafeAreaView
        style={[
          styles.playerScreen,
          { borderTopColor: playerThemes[playerTheme], borderTopWidth: 2 },
        ]}
      >
        <View style={styles.playerTopBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to library"
            onPress={onClose}
            hitSlop={12}
          >
            <Text style={styles.closePlayer}>‹</Text>
          </Pressable>
          <View style={styles.playerTopCopy}>
            <Text style={styles.eyebrow}>NOW PLAYING</Text>
            <Text style={styles.playerTopTitle}>FROM YOUR LIBRARY</Text>
          </View>
          <View style={styles.playerTopActions}>
            {onToggleFavorite && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  track?.favorite ? 'Remove from favorites' : 'Add to favorites'
                }
                accessibilityState={{ selected: track?.favorite === true }}
                onPress={onToggleFavorite}
                style={styles.queueButton}
              >
                <Text
                  style={[
                    styles.equalizerButtonIcon,
                    track?.favorite === true && { color: colors.accent },
                  ]}
                >
                  {track?.favorite ? '♥' : '♡'}
                </Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sleepTimerEndsAt ? 'Change sleep timer' : 'Set sleep timer'}
              onPress={onOpenSleepTimer}
              style={styles.queueButton}
            >
              <Text style={styles.equalizerButtonIcon}>{sleepTimerEndsAt ? '◷' : '○'}</Text>
              {sleepTimerEndsAt && (
                <Text style={styles.queueButtonCount}>{sleepTimerRemainingMinutes}</Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open queue, ${playbackQueueLength} songs`}
              onPress={onOpenQueue}
              style={styles.queueButton}
            >
              <Text style={styles.equalizerButtonIcon}>☷</Text>
              <Text style={styles.queueButtonCount}>{playbackQueueLength}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                Platform.OS === 'web' && !equalizerLoaded
                  ? 'Equalizer is loading'
                  : 'Open equalizer'
              }
              accessibilityState={{ disabled: !equalizerLoaded }}
              disabled={!equalizerLoaded}
              onPress={onOpenEqualizer}
              style={styles.equalizerButton}
            >
              <Text style={styles.equalizerButtonIcon}>♫</Text>
            </Pressable>
            {onOpenDrivingMode && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open driving mode"
                onPress={onOpenDrivingMode}
                style={styles.queueButton}
              >
                <Text style={styles.equalizerButtonIcon}>◎</Text>
              </Pressable>
            )}
            {track && onOpenTrackOptions && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`More options for ${track.title}`}
                onPress={() => onOpenTrackOptions(track)}
                style={styles.queueButton}
              >
                <Text style={styles.equalizerButtonIcon}>⋯</Text>
              </Pressable>
            )}
            {track && (
              <MusicCastControls
                trackId={track.id}
                trackTitle={track.title}
                trackArtist={track.artist}
                trackAlbum={track.album}
                trackUri={track.uri}
                tintColor={colors.accent}
                onNotice={onNotice}
              />
            )}
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.playerContent}
          showsVerticalScrollIndicator={false}
        >
          {track && (
            <View {...(Platform.isTV ? {} : artworkPanResponder.panHandlers)}>
              <GlassSurface
                light={isLight}
                contentStyle={styles.artworkFrameContent}
                intensity={30}
                style={styles.artworkFrame}
              >
                <Artwork
                  seed={track.id}
                  size={artworkSize - 18}
                  uri={getTrackArtworkUri(track)}
                  styles={styles}
                />
              </GlassSurface>
            </View>
          )}
          <View style={styles.nowPlayingInfo}>
            <Text numberOfLines={2} style={styles.nowPlayingTitle}>
              {track?.title}
            </Text>
            {track && onGoToArtist ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open artist ${track.artist}`}
                onPress={() => onGoToArtist(track)}
              >
                <Text numberOfLines={1} style={[styles.nowPlayingArtist, { textDecorationLine: 'underline' }]}>
                  {track.artist}
                </Text>
              </Pressable>
            ) : (
              <Text numberOfLines={1} style={styles.nowPlayingArtist}>
                {track?.artist}
              </Text>
            )}
            {track && (track.album || track.year) && (
              <Pressable
                accessibilityRole="button"
                disabled={!track.album || !onGoToAlbum}
                onPress={() => {
                  if (track.album) onGoToAlbum?.(track);
                }}
              >
                <Text
                  numberOfLines={1}
                  style={[nowPlayingExtraStyles.albumSubline, { color: palette.muted }]}
                >
                  {[track.album, track.year].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
            )}
          </View>

          {visualizerEnabled && (
            <GlassSurface
              light={isLight}
              intensity={22}
              style={[nowPlayingExtraStyles.spectrumCard, { borderColor: palette.controlBorder }]}
              contentStyle={nowPlayingExtraStyles.spectrumContent}
            >
              {spectrumBins.map((level, index) => (
                <View
                  key={index}
                  style={[
                    nowPlayingExtraStyles.spectrumBar,
                    {
                      height: Math.max(4, Math.round((playback.playing ? level : 0.12) * 34)),
                      backgroundColor: colors.accent,
                      opacity: playback.playing ? 0.55 + level * 0.45 : 0.28,
                    },
                  ]}
                />
              ))}
            </GlassSurface>
          )}

          <GlassSurface
            light={isLight}
            contentStyle={styles.playerProgress}
            intensity={26}
            style={styles.progressGlass}
          >
            <ProgressBar
              currentTime={playback.currentTime}
              duration={playback.duration}
              draggable
              onSeek={onSeek}
              styles={styles}
            />
          </GlassSurface>
          <View style={styles.volumeControl}>
            <Text style={styles.volumeIcon}>−</Text>
            <Slider
              accessibilityLabel={
                Platform.OS === 'web' ? 'Playback volume' : 'System media volume'
              }
              maximumTrackTintColor={colors.border}
              maximumValue={1}
              minimumTrackTintColor={colors.accent}
              minimumValue={0}
              onValueChange={onVolumeChange}
              style={styles.volumeSlider}
              value={playerVolume}
            />
            <Text style={styles.volumeValue}>{Math.round(playerVolume * 100)}%</Text>
          </View>
          <ScrollView
            accessibilityLabel="Playback speed"
            contentContainerStyle={styles.filterChips}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease playback speed by 0.05x"
              onPress={() =>
                onPlaybackSpeedChange(
                  Math.max(0.5, Math.round((playbackSpeed - 0.05) * 100) / 100),
                )
              }
              style={styles.filterChip}
            >
              <Text style={styles.filterChipText}>−.05</Text>
            </Pressable>
            {FINE_PLAYBACK_SPEEDS.map((speed) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: Math.abs(playbackSpeed - speed) < 0.01 }}
                key={speed}
                onPress={() => onPlaybackSpeedChange(speed)}
                style={[
                  styles.filterChip,
                  Math.abs(playbackSpeed - speed) < 0.01 && styles.filterChipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    Math.abs(playbackSpeed - speed) < 0.01 && styles.filterChipTextSelected,
                  ]}
                >
                  {speed}x
                </Text>
              </Pressable>
            ))}
            {!FINE_PLAYBACK_SPEEDS.some((s) => Math.abs(s - playbackSpeed) < 0.01) && (
              <View style={[styles.filterChip, styles.filterChipSelected]}>
                <Text style={[styles.filterChipText, styles.filterChipTextSelected]}>
                  {playbackSpeed.toFixed(2)}x
                </Text>
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase playback speed by 0.05x"
              onPress={() =>
                onPlaybackSpeedChange(
                  Math.min(2, Math.round((playbackSpeed + 0.05) * 100) / 100),
                )
              }
              style={styles.filterChip}
            >
              <Text style={styles.filterChipText}>+.05</Text>
            </Pressable>
            {onTogglePreservesPitch && (
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: preservesPitch }}
                accessibilityLabel={
                  preservesPitch ? 'Pitch lock enabled' : 'Varispeed pitch shift enabled'
                }
                onPress={onTogglePreservesPitch}
                style={[styles.filterChip, !preservesPitch && styles.filterChipSelected]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    !preservesPitch && styles.filterChipTextSelected,
                  ]}
                >
                  {preservesPitch ? 'Pitch Lock' : 'Varispeed'}
                </Text>
              </Pressable>
            )}
          </ScrollView>

          <NowPlayingFeatureStrip
            track={track}
            styles={styles}
            abLoop={abLoop}
            hasAnyLyrics={hasAnyLyrics}
            lrcCount={lrcLines.length}
            showLyrics={showLyrics}
            bookmarkPromptOpen={bookmarkPromptOpen}
            skipIntervalSeconds={skipIntervalSeconds}
            visualizerEnabled={visualizerEnabled}
            onSetLoopA={onSetLoopA}
            onSetLoopB={onSetLoopB}
            onClearAbLoop={onClearAbLoop}
            onToggleBookmarkPrompt={
              onAddBookmark
                ? () => {
                    setBookmarkPromptOpen((open) => !open);
                    setBookmarkLabelDraft('');
                  }
                : undefined
            }
            onToggleLyrics={() => setShowLyrics((value) => !value)}
            onToggleVisualizer={onToggleVisualizer}
            onToggleRememberPosition={onToggleRememberPosition}
            onSkipIntervalChange={onSkipIntervalChange}
            onPlaySimilarRadio={onPlaySimilarRadio}
            onPreviewHook={onPreviewHook}
            onApplyAiEq={onApplyAiEq}
          />

          <NowPlayingLyricsAndBookmarks
            track={track}
            isLight={isLight}
            accentColor={colors.accent}
            palette={palette}
            styles={styles}
            playback={playback}
            hasAnyLyrics={hasAnyLyrics}
            showLyrics={showLyrics}
            lrcLines={lrcLines}
            activeLrcIndex={activeLrcIndex}
            reduceMotion={reduceMotion}
            bookmarkPromptOpen={bookmarkPromptOpen}
            bookmarkLabelDraft={bookmarkLabelDraft}
            onBookmarkLabelDraftChange={setBookmarkLabelDraft}
            onCloseBookmarkPrompt={() => setBookmarkPromptOpen(false)}
            onAddBookmark={onAddBookmark}
            onDeleteBookmark={onDeleteBookmark}
            onSeek={onSeek}
          />

          {upNextTrack && (
            <GlassSurface
              light={isLight}
              intensity={22}
              style={[nowPlayingExtraStyles.upNextCard, { borderColor: palette.controlBorder }]}
              contentStyle={nowPlayingExtraStyles.upNextContent}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Up next: ${upNextTrack.title} by ${upNextTrack.artist}. Open queue.`}
                onPress={onOpenQueue}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
              >
                <Text style={[nowPlayingExtraStyles.upNextLabel, { color: colors.accent }]}>
                  UP NEXT
                </Text>
                <Text
                  numberOfLines={1}
                  style={[nowPlayingExtraStyles.upNextText, { color: palette.primaryText }]}
                >
                  {upNextTrack.title} · {upNextTrack.artist}
                </Text>
              </Pressable>
            </GlassSurface>
          )}

          <NowPlayingTransport
            isLight={isLight}
            palette={palette}
            styles={styles}
            playback={playback}
            skipIntervalSeconds={skipIntervalSeconds}
            isShuffling={isShuffling}
            isRepeating={isRepeating}
            isRepeatAll={isRepeatAll}
            onToggleShuffle={onToggleShuffle}
            onPrevious={onPrevious}
            onPreviousPressIn={onPreviousPressIn}
            onPreviousLongPress={onPreviousLongPress}
            onNext={onNext}
            onNextPressIn={onNextPressIn}
            onNextLongPress={onNextLongPress}
            onPressOut={onPressOut}
            onSeek={onSeek}
            onTogglePlayback={onTogglePlayback}
            onRepeatChange={onRepeatChange}
            onStopPlayback={onStopPlayback}
          />

          <View style={styles.playerFooter}>
            <Text style={styles.localFileGlyph}>▣</Text>
            <Text style={styles.localFileText}>PLAYING FROM THIS DEVICE</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
