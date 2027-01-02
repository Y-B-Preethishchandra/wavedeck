import Slider from '@react-native-community/slider';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
  type EdgeInsets,
} from 'react-native-safe-area-context';

import GlassSurface, { GlassAmbientBackdrop } from '../../common/GlassSurface';
import { InAppNotificationHost } from '../../common/InAppNotification';
import Pressable from '../../common/TVFocusablePressable';
import { FINE_PLAYBACK_SPEEDS, type PlayerThemeId } from '../../../constants/music';
import { getPlayerThemePalette, type ThemeMode } from '../../../constants/theme';
import { createMusicPlayerStyles } from '../../../styles/music/musicPlayerStyles';
import type { LrcLine, Track } from '../../../types/music';
import { getTrackArtworkUri } from '../../../utils/music/musicUtils';
import { inferNotificationTone } from '../../../utils/notificationTone';
import {
  computeNowPlayingLayout,
  SPECTRUM_BAR_COUNT,
} from '../../../utils/music/nowPlayingLayout';
import MusicCastControls from '../MusicCastControls';
import { Artwork, ProgressBar } from '../PlaybackPrimitives';
import {
  NowPlayingFeatureStrip,
  NowPlayingStopButton,
  NowPlayingTransport,
} from './NowPlayingControls';
import { NowPlayingLyricsAndBookmarks } from './NowPlayingLyricsAndBookmarks';
import { nowPlayingExtraStyles, type NowPlayingStyles } from './nowPlayingStyles';

const HORIZONTAL_STRIP_STYLE: ViewStyle = {
  flexGrow: 0,
  flexShrink: 0,
  width: '100%',
};

type NowPlayingSheetProps = {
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
  playerTheme: PlayerThemeId;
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
  notice?: string;
  onClearNotice?: () => void;
};

export function NowPlayingSheet(props: NowPlayingSheetProps) {
  const rootInsets = useSafeAreaInsets();
  const { visible, track, onClose } = props;

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
      visible={visible && track !== null}
    >
      <SafeAreaProvider>
        <NowPlayingSheetContent {...props} rootInsets={rootInsets} />
      </SafeAreaProvider>
    </Modal>
  );
}

function NowPlayingSheetContent({
  visible,
  track,
  theme,
  isLight,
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
  notice = '',
  onClearNotice,
  rootInsets,
}: NowPlayingSheetProps & { rootInsets: EdgeInsets }) {
  const modalInsets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const playerBackdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const [measuredBodyHeight, setMeasuredBodyHeight] = useState<number | null>(null);
  const [showLyrics, setShowLyrics] = useState(false);
  const [spectrumState, setSpectrumState] = useState<{
    bars: number[];
    peaks: number[];
  }>(() => ({
    bars: Array.from({ length: SPECTRUM_BAR_COUNT }, () => 0.06),
    peaks: Array.from({ length: SPECTRUM_BAR_COUNT }, () => 0.06),
  }));

  useEffect(() => {
    if (!visible || !visualizerEnabled || !playback.playing) {
      return;
    }
    let frameId = 0;
    let lastTick = 0;
    let initialized = false;
    const sample = (now: number) => {
      if (!initialized || now - lastTick >= 33) {
        lastTick = now;
        const firstFrame = !initialized;
        initialized = true;
        const nextBins = getSpectrumBins?.();
        setSpectrumState((prev) => {
          const targets =
            nextBins && nextBins.length > 0
              ? nextBins
              : Array.from({ length: SPECTRUM_BAR_COUNT }, () => 0.06);
          const bars = targets.map((target, index) => {
            const prevLevel = firstFrame ? 0.06 : (prev.bars[index] ?? 0.06);
            const rate = target >= prevLevel ? 0.72 : 0.36;
            return Math.min(1, Math.max(0.06, prevLevel + (target - prevLevel) * rate));
          });
          const peaks = bars.map((level, index) => {
            const prevPeak = firstFrame ? 0.06 : (prev.peaks[index] ?? 0.06);
            return level >= prevPeak ? level : Math.max(level, prevPeak - 0.025);
          });
          return { bars, peaks };
        });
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
    () => getPlayerThemePalette(playerTheme, theme),
    [playerTheme, theme],
  );
  const playerStyles = useMemo<NowPlayingStyles>(() => {
    const themedPlayer = createMusicPlayerStyles(palette);
    return {
      ...styles,
      ...themedPlayer,
      eyebrow: {
        ...styles.eyebrow,
        color: palette.accent,
      },
      filterChipSelected: {
        ...styles.filterChipSelected,
        backgroundColor: palette.selectedSurface,
        borderColor: palette.selectedBorder,
      },
      filterChipTextSelected: {
        ...styles.filterChipTextSelected,
        color: palette.accent,
      },
    };
  }, [palette, styles]);
  const hasAnyLyrics = lrcLines.length > 0 || Boolean(track?.lyrics?.trim());
  const topInset = Math.max(modalInsets.top, rootInsets.top);
  const bottomInset = Math.max(modalInsets.bottom, rootInsets.bottom);
  const leftInset = Math.max(modalInsets.left, rootInsets.left);
  const rightInset = Math.max(modalInsets.right, rootInsets.right);
  const hasFeatureStrip = Boolean(
    onSetLoopA ||
      onAddBookmark ||
      hasAnyLyrics ||
      onToggleVisualizer ||
      onToggleRememberPosition ||
      onSkipIntervalChange ||
      onPlaySimilarRadio,
  );
  const fallbackBodyHeight = Math.max(240, windowHeight - topInset - bottomInset - 54);
  const availableBodyHeight = measuredBodyHeight ?? fallbackBodyHeight;
  const layout = useMemo(
    () =>
      computeNowPlayingLayout({
        availableHeight: availableBodyHeight,
        screenWidth: Math.max(240, windowWidth - leftInset - rightInset),
        maxArtworkSize: artworkSize,
        hasAlbumSubline: Boolean(track && (track.album || track.year)),
        hasVisualizer: visualizerEnabled,
        hasFeatureStrip,
        hasBookmarks: Boolean(track?.bookmarks && track.bookmarks.length > 0),
        hasBookmarkInput: bookmarkPromptOpen && Boolean(onAddBookmark),
        hasLyricsOpen: showLyrics && hasAnyLyrics,
        hasUpNext: Boolean(upNextTrack),
        hasStopButton: Boolean(onStopPlayback),
      }),
    [
      artworkSize,
      availableBodyHeight,
      bookmarkPromptOpen,
      hasAnyLyrics,
      hasFeatureStrip,
      leftInset,
      onAddBookmark,
      onStopPlayback,
      rightInset,
      showLyrics,
      track,
      upNextTrack,
      visualizerEnabled,
      windowWidth,
    ],
  );
  const speedChipStyle: ViewStyle = {
    minHeight: layout.chipHeight,
    paddingHorizontal: layout.chipHeight < 30 ? 10 : 12,
  };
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
  const spectrumInnerHeight = Math.max(16, layout.spectrumHeight - 8);

  return (
    <View
      style={[
        playerStyles.playerScreen,
        {
          borderTopColor: palette.accent,
          borderTopWidth: 2,
          paddingTop: topInset,
          paddingBottom: bottomInset,
          paddingLeft: leftInset,
          paddingRight: rightInset,
        },
      ]}
    >
      <GlassAmbientBackdrop
        targetRef={playerBackdropRef}
        backgroundColor={palette.background}
        primaryGlowColor={palette.ambientTint}
        secondaryGlowColor={palette.selectedSurface}
      />
      <View
        style={[
          playerStyles.playerTopBar,
          {
            minHeight: layout.topBarMinHeight,
            paddingHorizontal: layout.topBarHorizontalPadding,
            backgroundColor: palette.headerTint,
          },
        ]}
      >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to library"
            onPress={onClose}
            hitSlop={12}
          >
            <Text style={playerStyles.closePlayer}>‹</Text>
          </Pressable>
          <View style={playerStyles.playerTopCopy}>
            <Text style={playerStyles.eyebrow}>NOW PLAYING</Text>
            <Text style={playerStyles.playerTopTitle}>FROM YOUR LIBRARY</Text>
          </View>
          <View style={playerStyles.playerTopActions}>
            {onToggleFavorite && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  track?.favorite ? 'Remove from favorites' : 'Add to favorites'
                }
                accessibilityState={{ selected: track?.favorite === true }}
                onPress={onToggleFavorite}
                style={playerStyles.queueButton}
              >
                <Text
                  style={[
                    playerStyles.equalizerButtonIcon,
                    track?.favorite === true && { color: palette.accent },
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
              style={playerStyles.queueButton}
            >
              <Text style={playerStyles.equalizerButtonIcon}>{sleepTimerEndsAt ? '◷' : '○'}</Text>
              {sleepTimerEndsAt && (
                <Text style={playerStyles.queueButtonCount}>{sleepTimerRemainingMinutes}</Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open queue, ${playbackQueueLength} songs`}
              onPress={onOpenQueue}
              style={playerStyles.queueButton}
            >
              <Text style={playerStyles.equalizerButtonIcon}>☷</Text>
              <Text style={playerStyles.queueButtonCount}>{playbackQueueLength}</Text>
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
              style={playerStyles.equalizerButton}
            >
              <Text style={playerStyles.equalizerButtonIcon}>♫</Text>
            </Pressable>
            {onOpenDrivingMode && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open driving mode"
                onPress={onOpenDrivingMode}
                style={playerStyles.queueButton}
              >
                <Text style={playerStyles.equalizerButtonIcon}>◎</Text>
              </Pressable>
            )}
            {track && onOpenTrackOptions && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`More options for ${track.title}`}
                onPress={() => onOpenTrackOptions(track)}
                style={playerStyles.queueButton}
              >
                <Text style={playerStyles.equalizerButtonIcon}>⋯</Text>
              </Pressable>
            )}
            {track && (
              <MusicCastControls
                trackId={track.id}
                trackTitle={track.title}
                trackArtist={track.artist}
                trackAlbum={track.album}
                trackUri={track.uri}
                tintColor={palette.accent}
                onNotice={onNotice}
              />
            )}
          </View>
        </View>

        <View
          onLayout={(event) => {
            const nextHeight = Math.floor(event.nativeEvent.layout.height);
            if (nextHeight > 0 && Math.abs(nextHeight - (measuredBodyHeight ?? 0)) > 1) {
              setMeasuredBodyHeight(nextHeight);
            }
          }}
          style={[
            playerStyles.playerContent,
            {
              flex: 1,
              justifyContent: 'space-between',
              paddingHorizontal: layout.horizontalPadding,
              paddingTop: layout.verticalPaddingTop,
              paddingBottom: layout.verticalPaddingBottom,
              gap: layout.verticalGap,
            },
          ]}
        >
          {track && layout.showArtwork && (
            <View {...(Platform.isTV ? {} : artworkPanResponder.panHandlers)}>
              <GlassSurface
                blurTarget={playerBackdropRef}
                light={isLight}
                contentStyle={playerStyles.artworkFrameContent}
                intensity={30}
                style={[
                  playerStyles.artworkFrame,
                  {
                    padding: layout.artworkFramePadding,
                    borderColor: palette.selectedBorder,
                  },
                ]}
              >
                <Artwork
                  seed={track.id}
                  size={Math.max(40, layout.artworkSize - layout.artworkFramePadding * 2)}
                  uri={getTrackArtworkUri(track)}
                  styles={playerStyles}
                />
              </GlassSurface>
            </View>
          )}
          <View style={[playerStyles.nowPlayingInfo, { marginTop: 0 }]}>
            <Text
              numberOfLines={layout.titleMaxLines}
              style={[
                playerStyles.nowPlayingTitle,
                { fontSize: layout.titleFontSize, lineHeight: layout.titleLineHeight },
              ]}
            >
              {track?.title}
            </Text>
            {track && onGoToArtist ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open artist ${track.artist}`}
                onPress={() => onGoToArtist(track)}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    playerStyles.nowPlayingArtist,
                    {
                      fontSize: layout.artistFontSize,
                      marginTop: layout.artistMarginTop,
                      textDecorationLine: 'underline',
                    },
                  ]}
                >
                  {track.artist}
                </Text>
              </Pressable>
            ) : (
              <Text
                numberOfLines={1}
                style={[
                  playerStyles.nowPlayingArtist,
                  { fontSize: layout.artistFontSize, marginTop: layout.artistMarginTop },
                ]}
              >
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
                  style={[
                    nowPlayingExtraStyles.albumSubline,
                    { marginTop: layout.albumMarginTop, color: palette.muted },
                  ]}
                >
                  {[track.album, track.year].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
            )}
          </View>

          <View
            style={[
              playerStyles.volumeControl,
              { marginTop: 0, marginBottom: 0, height: layout.volumeHeight },
            ]}
          >
            <Text style={playerStyles.volumeIcon}>−</Text>
            <Slider
              accessibilityLabel={
                Platform.OS === 'web' ? 'Playback volume' : 'System media volume'
              }
              maximumTrackTintColor={palette.border}
              maximumValue={1}
              minimumTrackTintColor={palette.accent}
              minimumValue={0}
              onValueChange={onVolumeChange}
              style={playerStyles.volumeSlider}
              thumbTintColor={palette.accent}
              value={playerVolume}
            />
            <Text style={playerStyles.volumeValue}>{Math.round(playerVolume * 100)}%</Text>
          </View>

          <GlassSurface
            blurTarget={playerBackdropRef}
            light={isLight}
            contentStyle={[playerStyles.playerProgress, { padding: layout.progressPadding }]}
            intensity={26}
            style={[playerStyles.progressGlass, { marginTop: 0 }]}
          >
            <ProgressBar
              currentTime={playback.currentTime}
              duration={playback.duration}
              draggable
              onSeek={onSeek}
              styles={playerStyles}
            />
          </GlassSurface>

          <NowPlayingTransport
            blurTarget={playerBackdropRef}
            isLight={isLight}
            palette={palette}
            styles={playerStyles}
            playback={playback}
            skipIntervalSeconds={skipIntervalSeconds}
            isShuffling={isShuffling}
            isRepeating={isRepeating}
            isRepeatAll={isRepeatAll}
            layout={layout}
            showStopButton={false}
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
          />

          {visualizerEnabled && (
            <GlassSurface
              blurTarget={playerBackdropRef}
              light={isLight}
              intensity={22}
              style={[
                nowPlayingExtraStyles.spectrumCard,
                { marginBottom: 0, borderColor: palette.selectedBorder },
              ]}
              contentStyle={[
                nowPlayingExtraStyles.spectrumContent,
                { height: layout.spectrumHeight },
              ]}
            >
              {spectrumState.bars.map((level, index) => {
                const activeLevel = playback.playing ? level : 0.06;
                const peakLevel = playback.playing ? (spectrumState.peaks[index] ?? level) : 0.06;
                const barHeight = Math.max(2, Math.round(activeLevel * spectrumInnerHeight));
                const peakBottom = Math.min(
                  spectrumInnerHeight - 2,
                  Math.max(barHeight, Math.round(peakLevel * spectrumInnerHeight) - 2),
                );
                return (
                  <View
                    key={index}
                    style={[
                      nowPlayingExtraStyles.spectrumBarColumn,
                      { height: spectrumInnerHeight },
                    ]}
                  >
                    <View
                      style={[
                        nowPlayingExtraStyles.spectrumBar,
                        {
                          height: barHeight,
                          backgroundColor: palette.accent,
                          opacity: playback.playing ? 0.52 + activeLevel * 0.48 : 0.25,
                        },
                      ]}
                    />
                    {playback.playing && peakLevel > 0.12 && (
                      <View
                        style={[
                          nowPlayingExtraStyles.spectrumPeakCap,
                          {
                            bottom: peakBottom,
                            backgroundColor: palette.accent,
                            opacity: 0.9,
                          },
                        ]}
                      />
                    )}
                  </View>
                );
              })}
            </GlassSurface>
          )}

          <ScrollView
            accessibilityLabel="Playback speed"
            contentContainerStyle={[playerStyles.filterChips, { paddingBottom: 0 }]}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={HORIZONTAL_STRIP_STYLE}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease playback speed by 0.05x"
              onPress={() =>
                onPlaybackSpeedChange(
                  Math.max(0.5, Math.round((playbackSpeed - 0.05) * 100) / 100),
                )
              }
              style={[playerStyles.filterChip, speedChipStyle]}
            >
              <Text style={playerStyles.filterChipText}>−.05</Text>
            </Pressable>
            {FINE_PLAYBACK_SPEEDS.map((speed) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: Math.abs(playbackSpeed - speed) < 0.01 }}
                key={speed}
                onPress={() => onPlaybackSpeedChange(speed)}
                style={[
                  playerStyles.filterChip,
                  speedChipStyle,
                  Math.abs(playbackSpeed - speed) < 0.01 && playerStyles.filterChipSelected,
                ]}
              >
                <Text
                  style={[
                    playerStyles.filterChipText,
                    Math.abs(playbackSpeed - speed) < 0.01 &&
                      playerStyles.filterChipTextSelected,
                  ]}
                >
                  {speed}x
                </Text>
              </Pressable>
            ))}
            {!FINE_PLAYBACK_SPEEDS.some((s) => Math.abs(s - playbackSpeed) < 0.01) && (
              <View
                style={[
                  playerStyles.filterChip,
                  speedChipStyle,
                  playerStyles.filterChipSelected,
                ]}
              >
                <Text
                  style={[playerStyles.filterChipText, playerStyles.filterChipTextSelected]}
                >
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
              style={[playerStyles.filterChip, speedChipStyle]}
            >
              <Text style={playerStyles.filterChipText}>+.05</Text>
            </Pressable>
            {onTogglePreservesPitch && (
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: preservesPitch }}
                accessibilityLabel={
                  preservesPitch ? 'Pitch lock enabled' : 'Varispeed pitch shift enabled'
                }
                onPress={onTogglePreservesPitch}
                style={[
                  playerStyles.filterChip,
                  speedChipStyle,
                  !preservesPitch && playerStyles.filterChipSelected,
                ]}
              >
                <Text
                  style={[
                    playerStyles.filterChipText,
                    !preservesPitch && playerStyles.filterChipTextSelected,
                  ]}
                >
                  {preservesPitch ? 'Pitch Lock' : 'Varispeed'}
                </Text>
              </Pressable>
            )}
          </ScrollView>

          <NowPlayingFeatureStrip
            track={track}
            styles={playerStyles}
            abLoop={abLoop}
            hasAnyLyrics={hasAnyLyrics}
            lrcCount={lrcLines.length}
            showLyrics={showLyrics}
            bookmarkPromptOpen={bookmarkPromptOpen}
            skipIntervalSeconds={skipIntervalSeconds}
            visualizerEnabled={visualizerEnabled}
            chipHeight={layout.chipHeight}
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
            blurTarget={playerBackdropRef}
            track={track}
            isLight={isLight}
            accentColor={palette.accent}
            palette={palette}
            styles={playerStyles}
            playback={playback}
            hasAnyLyrics={hasAnyLyrics}
            showLyrics={showLyrics}
            lrcLines={lrcLines}
            activeLrcIndex={activeLrcIndex}
            reduceMotion={reduceMotion}
            bookmarkPromptOpen={bookmarkPromptOpen}
            bookmarkLabelDraft={bookmarkLabelDraft}
            chipHeight={layout.chipHeight}
            lyricsMaxHeight={layout.lyricsMaxHeight}
            onBookmarkLabelDraftChange={setBookmarkLabelDraft}
            onCloseBookmarkPrompt={() => setBookmarkPromptOpen(false)}
            onAddBookmark={onAddBookmark}
            onDeleteBookmark={onDeleteBookmark}
            onSeek={onSeek}
          />

          {upNextTrack && (
            <GlassSurface
              blurTarget={playerBackdropRef}
              light={isLight}
              intensity={22}
              style={[
                nowPlayingExtraStyles.upNextCard,
                { marginBottom: 0, borderColor: palette.controlBorder },
              ]}
              contentStyle={[
                nowPlayingExtraStyles.upNextContent,
                { paddingVertical: layout.upNextPaddingVertical },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Up next: ${upNextTrack.title} by ${upNextTrack.artist}. Open queue.`}
                onPress={onOpenQueue}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
              >
                <Text style={[nowPlayingExtraStyles.upNextLabel, { color: palette.accent }]}>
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

          {onStopPlayback && (
            <NowPlayingStopButton
              palette={palette}
              onStopPlayback={onStopPlayback}
              paddingVertical={layout.stopPaddingVertical}
            />
          )}

          <View style={[playerStyles.playerFooter, { marginTop: 0 }]}>
            <Text style={playerStyles.localFileGlyph}>▣</Text>
            <Text style={playerStyles.localFileText}>PLAYING FROM THIS DEVICE</Text>
          </View>
        </View>
        {onClearNotice && (
          <InAppNotificationHost
            blurTarget={playerBackdropRef}
            colors={palette}
            isLightTheme={isLight}
            items={
              notice
                ? [
                    {
                      key: 'player-notice',
                      message: notice,
                      tone: inferNotificationTone(notice),
                      onDismiss: onClearNotice,
                    },
                  ]
                : []
            }
            reduceMotion={reduceMotion}
            topOffset={topInset + 8}
          />
        )}
      </View>
  );
}
