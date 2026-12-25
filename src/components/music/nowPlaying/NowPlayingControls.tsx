import { ScrollView, Text } from 'react-native';

import GlassSurface from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';
import type { ThemeColors } from '../../../constants/theme';
import type { Track } from '../../../types/music';
import { formatTime } from '../../../utils/music/musicUtils';
import { nowPlayingExtraStyles, type NowPlayingStyles } from './nowPlayingStyles';

export function NowPlayingFeatureStrip({
  track,
  styles,
  abLoop,
  hasAnyLyrics,
  lrcCount,
  showLyrics,
  bookmarkPromptOpen,
  skipIntervalSeconds,
  visualizerEnabled,
  onSetLoopA,
  onSetLoopB,
  onClearAbLoop,
  onToggleBookmarkPrompt,
  onToggleLyrics,
  onToggleVisualizer,
  onToggleRememberPosition,
  onSkipIntervalChange,
  onPlaySimilarRadio,
  onPreviewHook,
  onApplyAiEq,
}: {
  track: Track | null;
  styles: NowPlayingStyles;
  abLoop?: { a: number | null; b: number | null; active: boolean };
  hasAnyLyrics: boolean;
  lrcCount: number;
  showLyrics: boolean;
  bookmarkPromptOpen: boolean;
  skipIntervalSeconds: 15 | 30;
  visualizerEnabled: boolean;
  onSetLoopA?: () => void;
  onSetLoopB?: () => void;
  onClearAbLoop?: () => void;
  onToggleBookmarkPrompt?: () => void;
  onToggleLyrics: () => void;
  onToggleVisualizer?: () => void;
  onToggleRememberPosition?: () => void;
  onSkipIntervalChange?: (seconds: 15 | 30) => void;
  onPlaySimilarRadio?: () => void;
  onPreviewHook?: () => void;
  onApplyAiEq?: () => void;
}) {
  if (
    !onSetLoopA &&
    !onToggleBookmarkPrompt &&
    !hasAnyLyrics &&
    !onToggleVisualizer &&
    !onToggleRememberPosition &&
    !onSkipIntervalChange &&
    !onPlaySimilarRadio
  ) {
    return null;
  }

  return (
    <ScrollView
      accessibilityLabel="Loop, bookmarks, visualizer, long-form, and lyrics controls"
      contentContainerStyle={styles.filterChips}
      horizontal
      showsHorizontalScrollIndicator={false}
    >
      {onToggleVisualizer && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visualizerEnabled ? 'Hide audio spectrum visualizer' : 'Show audio spectrum visualizer'}
          accessibilityState={{ selected: visualizerEnabled }}
          onPress={onToggleVisualizer}
          style={[styles.filterChip, visualizerEnabled && styles.filterChipSelected]}
        >
          <Text style={[styles.filterChipText, visualizerEnabled && styles.filterChipTextSelected]}>
            Spectrum
          </Text>
        </Pressable>
      )}
      {onToggleRememberPosition && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            track?.rememberPosition
              ? 'Disable remember playback position for this track'
              : 'Enable remember playback position for this track'
          }
          accessibilityState={{ selected: track?.rememberPosition === true }}
          onPress={onToggleRememberPosition}
          style={[styles.filterChip, track?.rememberPosition && styles.filterChipSelected]}
        >
          <Text
            style={[
              styles.filterChipText,
              track?.rememberPosition && styles.filterChipTextSelected,
            ]}
          >
            {track?.rememberPosition ? '✓ Resume Pos' : 'Resume Pos'}
          </Text>
        </Pressable>
      )}
      {onSkipIntervalChange && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Skip interval ${skipIntervalSeconds} seconds. Tap to switch.`}
          onPress={() => onSkipIntervalChange(skipIntervalSeconds === 15 ? 30 : 15)}
          style={styles.filterChip}
        >
          <Text style={styles.filterChipText}>±{skipIntervalSeconds}s</Text>
        </Pressable>
      )}
      {onSetLoopA && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Set A-B loop start"
          onPress={onSetLoopA}
          style={[
            styles.filterChip,
            abLoop?.a !== null && abLoop?.a !== undefined && styles.filterChipSelected,
          ]}
        >
          <Text
            style={[
              styles.filterChipText,
              abLoop?.a !== null &&
                abLoop?.a !== undefined &&
                styles.filterChipTextSelected,
            ]}
          >
            {abLoop?.a !== null && abLoop?.a !== undefined
              ? `A: ${formatTime(abLoop.a)}`
              : 'Loop A'}
          </Text>
        </Pressable>
      )}
      {onSetLoopB && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Set A-B loop end"
          onPress={onSetLoopB}
          style={[
            styles.filterChip,
            abLoop?.b !== null && abLoop?.b !== undefined && styles.filterChipSelected,
          ]}
        >
          <Text
            style={[
              styles.filterChipText,
              abLoop?.b !== null &&
                abLoop?.b !== undefined &&
                styles.filterChipTextSelected,
            ]}
          >
            {abLoop?.b !== null && abLoop?.b !== undefined
              ? `B: ${formatTime(abLoop.b)}`
              : 'Loop B'}
          </Text>
        </Pressable>
      )}
      {onClearAbLoop && (abLoop?.a !== null || abLoop?.b !== null) && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear A-B loop"
          onPress={onClearAbLoop}
          style={styles.filterChip}
        >
          <Text style={styles.filterChipText}>Clear A-B</Text>
        </Pressable>
      )}
      {onToggleBookmarkPrompt && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bookmark current timestamp"
          accessibilityState={{ expanded: bookmarkPromptOpen }}
          onPress={onToggleBookmarkPrompt}
          style={[styles.filterChip, bookmarkPromptOpen && styles.filterChipSelected]}
        >
          <Text
            style={[
              styles.filterChipText,
              bookmarkPromptOpen && styles.filterChipTextSelected,
            ]}
          >
            + Bookmark
          </Text>
        </Pressable>
      )}
      {onPlaySimilarRadio && track && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Play similar radio queue"
          onPress={onPlaySimilarRadio}
          style={styles.filterChip}
        >
          <Text style={styles.filterChipText}>Similar Radio</Text>
        </Pressable>
      )}
      {onPreviewHook && track?.aiProfile?.highlightStartSec !== undefined && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Jump to 20 second highlight hook"
          onPress={onPreviewHook}
          style={styles.filterChip}
        >
          <Text style={styles.filterChipText}>20s Hook</Text>
        </Pressable>
      )}
      {onApplyAiEq && track?.aiProfile?.recommendedEqPreset && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Apply recommended AI equalizer ${track.aiProfile.recommendedEqPreset}`}
          onPress={onApplyAiEq}
          style={styles.filterChip}
        >
          <Text style={styles.filterChipText}>
            AI EQ: {track.aiProfile.recommendedEqPreset}
          </Text>
        </Pressable>
      )}
      {hasAnyLyrics && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: showLyrics }}
          onPress={onToggleLyrics}
          style={[styles.filterChip, showLyrics && styles.filterChipSelected]}
        >
          <Text
            style={[
              styles.filterChipText,
              showLyrics && styles.filterChipTextSelected,
            ]}
          >
            {lrcCount > 0 ? `Lyrics (${lrcCount})` : 'Lyrics'}
          </Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

export function NowPlayingTransport({
  isLight,
  palette,
  styles,
  playback,
  skipIntervalSeconds,
  isShuffling,
  isRepeating,
  isRepeatAll,
  onToggleShuffle,
  onPrevious,
  onPreviousPressIn,
  onPreviousLongPress,
  onNext,
  onNextPressIn,
  onNextLongPress,
  onPressOut,
  onSeek,
  onTogglePlayback,
  onRepeatChange,
  onStopPlayback,
}: {
  isLight: boolean;
  palette: ThemeColors;
  styles: NowPlayingStyles;
  playback: { currentTime: number; duration: number; playing: boolean };
  skipIntervalSeconds: 15 | 30;
  isShuffling: boolean;
  isRepeating: boolean;
  isRepeatAll: boolean;
  onToggleShuffle: () => void;
  onPrevious: () => void;
  onPreviousPressIn: () => void;
  onPreviousLongPress: () => void;
  onNext: () => void;
  onNextPressIn: () => void;
  onNextLongPress: () => void;
  onPressOut: () => void;
  onSeek: (position: number) => void;
  onTogglePlayback: () => void;
  onRepeatChange: () => void;
  onStopPlayback?: () => void;
}) {
  return (
    <>
      <GlassSurface
        light={isLight}
        contentStyle={styles.controls}
        intensity={30}
        style={styles.controlsGlass}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle shuffle"
          accessibilityState={{ checked: isShuffling }}
          onPress={onToggleShuffle}
          style={styles.sideControl}
        >
          <Text style={[styles.controlGlyph, isShuffling && styles.selectedControl]}>
            ⤨
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous song"
          accessibilityHint="Hold to rewind the current song."
          onPressIn={onPreviousPressIn}
          onLongPress={onPreviousLongPress}
          onPressOut={onPressOut}
          onPress={onPrevious}
          style={styles.skipButton}
        >
          <Text style={styles.skipGlyph}>|◀</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Rewind ${skipIntervalSeconds} seconds`}
          onPress={() => onSeek(Math.max(0, playback.currentTime - skipIntervalSeconds))}
          style={nowPlayingExtraStyles.jumpButton}
        >
          <Text style={[nowPlayingExtraStyles.jumpGlyph, { color: palette.primaryText }]}>
            −{skipIntervalSeconds}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playback.playing ? 'Pause' : 'Play'}
          onPress={onTogglePlayback}
          style={styles.mainPlayButton}
        >
          <Text style={styles.mainPlayGlyph}>
            {playback.playing ? 'Ⅱ' : '▶'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Forward ${skipIntervalSeconds} seconds`}
          onPress={() =>
            onSeek(
              playback.duration > 0
                ? Math.min(playback.duration, playback.currentTime + skipIntervalSeconds)
                : playback.currentTime + skipIntervalSeconds,
            )
          }
          style={nowPlayingExtraStyles.jumpButton}
        >
          <Text style={[nowPlayingExtraStyles.jumpGlyph, { color: palette.primaryText }]}>
            +{skipIntervalSeconds}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next song"
          accessibilityHint="Hold to fast-forward the current song."
          onPressIn={onNextPressIn}
          onLongPress={onNextLongPress}
          onPressOut={onPressOut}
          onPress={onNext}
          style={styles.skipButton}
        >
          <Text style={styles.skipGlyph}>▶|</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isRepeating
              ? 'Repeat one; press for repeat all'
              : isRepeatAll
                ? 'Repeat all; press to turn repeat off'
                : 'Repeat off; press for repeat one'
          }
          onPress={onRepeatChange}
          style={styles.sideControl}
        >
          <Text
            style={[
              styles.controlGlyph,
              (isRepeating || isRepeatAll) && styles.selectedControl,
            ]}
          >
            {isRepeating ? '↻1' : isRepeatAll ? '↻∞' : '↻'}
          </Text>
        </Pressable>
      </GlassSurface>

      {onStopPlayback && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop playback"
          accessibilityHint="Stops playback and dismisses playback notifications."
          onPress={onStopPlayback}
          style={[
            nowPlayingExtraStyles.stopButton,
            {
              backgroundColor: palette.controlSurface,
              borderColor: palette.controlBorder,
            },
          ]}
        >
          <Text style={[nowPlayingExtraStyles.stopButtonText, { color: palette.primaryText }]}>
            ■ Stop playback
          </Text>
        </Pressable>
      )}
    </>
  );
}
