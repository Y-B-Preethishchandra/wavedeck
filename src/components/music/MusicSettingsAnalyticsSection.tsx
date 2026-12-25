import React, { useMemo } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { type ThemeColors } from '../../constants/theme';
import { type MusicStyles } from '../../styles/music/musicStyles';
import { type Track } from '../../types/music';
import { formatTime } from '../../utils/music/musicUtils';
import reviewHelpers from '../../utils/reviewHelpers.cjs';
import Pressable from '../common/TVFocusablePressable';

interface MusicSettingsAnalyticsSectionProps {
  tracks: Track[];
  analyticsTracks: Track[];
  listeningHistorySummary: { week: number; month: number };
  analyticsRange: 'all' | 'month' | 'week';
  duplicateGroupCount: number;
  aiEnabled: boolean;
  autoEqEnabled?: boolean;
  aiSettingsReady: boolean;
  aiAnalyzedCount: number;
  aiFailedCount: number;
  isAiAnalyzing: boolean;
  isAiReanalyzingAll: boolean;
  colors: ThemeColors;
  styles: MusicStyles;
  onAnalyticsRangeChange: (range: 'all' | 'month' | 'week') => void;
  onExportAnalytics: () => void;
  onResetAnalytics: () => void;
  onExportM3u8: () => void;
  onImportM3u8: () => void;
  onExportLibraryBackup: () => void;
  onImportLibraryBackup: () => void;
  onOpenDuplicateReview: () => void;
  onToggleAiFeatures: () => void;
  onToggleAutoEq?: () => void;
  onRetryFailedAiAnalysis: () => void;
  onReanalyzeAllTracks: () => void;
}

export function MusicSettingsAnalyticsSection({
  tracks,
  analyticsTracks,
  listeningHistorySummary,
  analyticsRange,
  duplicateGroupCount,
  aiEnabled,
  autoEqEnabled = false,
  aiSettingsReady,
  aiAnalyzedCount,
  aiFailedCount,
  isAiAnalyzing,
  isAiReanalyzingAll,
  colors,
  styles,
  onAnalyticsRangeChange,
  onExportAnalytics,
  onResetAnalytics,
  onExportM3u8,
  onImportM3u8,
  onExportLibraryBackup,
  onImportLibraryBackup,
  onOpenDuplicateReview,
  onToggleAiFeatures,
  onToggleAutoEq,
  onRetryFailedAiAnalysis,
  onReanalyzeAllTracks,
}: MusicSettingsAnalyticsSectionProps) {
  const {
    totalListeningSeconds,
    totalPlayCount,
    topTrack,
    completed,
    skipped,
    completionRate,
    topAlbum,
    topArtist,
  } = useMemo(() => {
    const nextTotalSeconds = analyticsTracks.reduce(
      (total, track) => total + (track.listeningSeconds ?? 0),
      0,
    );
    const nextTotalPlays = analyticsTracks.reduce(
      (total, track) => total + (track.playCount ?? 0),
      0,
    );
    const nextTopTrack = [...analyticsTracks].sort(
      (first, second) =>
        (second.listeningSeconds ?? 0) - (first.listeningSeconds ?? 0) ||
        (second.playCount ?? 0) - (first.playCount ?? 0),
    )[0];
    const nextCompleted = analyticsTracks.reduce(
      (total, track) => total + (track.completedCount ?? 0),
      0,
    );
    const nextSkipped = analyticsTracks.reduce(
      (total, track) => total + (track.skippedCount ?? 0),
      0,
    );
    const nextCompletionRate = reviewHelpers.completionRate(nextCompleted, nextSkipped);

    const albumTotals = new Map<string, { plays: number; seconds: number }>();
    const artistTotals = new Map<string, { plays: number; seconds: number }>();
    for (const track of analyticsTracks) {
      const album = track.album?.trim() || 'Unknown album';
      const albumEntry = albumTotals.get(album) ?? { plays: 0, seconds: 0 };
      albumEntry.plays += track.playCount ?? 0;
      albumEntry.seconds += track.listeningSeconds ?? 0;
      albumTotals.set(album, albumEntry);

      const artist = track.artist.trim() || 'Unknown artist';
      const artistEntry = artistTotals.get(artist) ?? { plays: 0, seconds: 0 };
      artistEntry.plays += track.playCount ?? 0;
      artistEntry.seconds += track.listeningSeconds ?? 0;
      artistTotals.set(artist, artistEntry);
    }

    const nextTopAlbum = [...albumTotals.entries()].sort(
      (first, second) =>
        second[1].seconds - first[1].seconds || second[1].plays - first[1].plays,
    )[0];
    const nextTopArtist = [...artistTotals.entries()].sort(
      (first, second) =>
        second[1].seconds - first[1].seconds || second[1].plays - first[1].plays,
    )[0];

    return {
      totalListeningSeconds: nextTotalSeconds,
      totalPlayCount: nextTotalPlays,
      topTrack: nextTopTrack,
      completed: nextCompleted,
      skipped: nextSkipped,
      completionRate: nextCompletionRate,
      topAlbum: nextTopAlbum,
      topArtist: nextTopArtist,
    };
  }, [analyticsTracks]);

  return (
    <>
      <View style={styles.settingRow}>
        <View style={styles.settingCopy}>
          <Text style={styles.settingTitle}>Listening stats</Text>
          <Text style={styles.settingDescription}>
            {formatTime(totalListeningSeconds).replace(/^/, '')} listened · {totalPlayCount} plays
          </Text>
        </View>
      </View>
      <View style={styles.settingRow}>
        <View style={styles.settingCopy}>
          <Text style={styles.settingTitle}>Listening history</Text>
          <Text style={styles.settingDescription}>
            7 days: {formatTime(listeningHistorySummary.week)} · 30 days: {formatTime(listeningHistorySummary.month)}
          </Text>
        </View>
      </View>
      <ScrollView
        accessibilityLabel="Listening analytics range"
        contentContainerStyle={styles.filterChips}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {([
          ['all', 'All time'],
          ['month', '30 days'],
          ['week', '7 days'],
        ] as const).map(([range, label]) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: analyticsRange === range }}
            key={range}
            onPress={() => onAnalyticsRangeChange(range)}
            style={[styles.filterChip, analyticsRange === range && styles.filterChipSelected]}
          >
            <Text style={[
              styles.filterChipText,
              analyticsRange === range && styles.filterChipTextSelected,
            ]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {topTrack ? (
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Top track</Text>
            <Text numberOfLines={2} style={styles.settingDescription}>
              {topTrack.title} · {topTrack.playCount ?? 0} plays · {formatTime(topTrack.listeningSeconds ?? 0)}
            </Text>
          </View>
        </View>
      ) : null}
      <View style={styles.settingRow}>
        <View style={styles.settingCopy}>
          <Text style={styles.settingTitle}>Completion / skips</Text>
          <Text style={styles.settingDescription}>
            {completed} completed · {skipped} skipped · {completionRate}% completion
          </Text>
        </View>
      </View>
      {topAlbum ? (
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Top album</Text>
            <Text numberOfLines={2} style={styles.settingDescription}>
              {topAlbum[0]} · {topAlbum[1].plays} plays · {formatTime(topAlbum[1].seconds)}
            </Text>
          </View>
        </View>
      ) : null}
      {topArtist ? (
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Top artist</Text>
            <Text numberOfLines={2} style={styles.settingDescription}>
              {topArtist[0]} · {topArtist[1].plays} plays · {formatTime(topArtist[1].seconds)}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>No listening history</Text>
            <Text style={styles.settingDescription}>Play a song to populate analytics.</Text>
          </View>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Export listening analytics"
        onPress={onExportAnalytics}
        style={({ pressed }) => [styles.addMenuOption, pressed && styles.buttonPressed]}
      >
        <Text style={styles.addMenuOptionText}>Export listening analytics (JSON)</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reset listening analytics"
        onPress={onResetAnalytics}
        style={({ pressed }) => [styles.addMenuOption, pressed && styles.buttonPressed]}
      >
        <Text style={styles.addMenuOptionText}>Reset listening analytics</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Export library as M3U8"
        onPress={onExportM3u8}
        style={({ pressed }) => [styles.addMenuOption, pressed && styles.buttonPressed]}
      >
        <Text style={styles.addMenuOptionText}>Export library playlist (.m3u8)</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Import M3U8 playlist"
        onPress={onImportM3u8}
        style={({ pressed }) => [styles.addMenuOption, pressed && styles.buttonPressed]}
      >
        <Text style={styles.addMenuOptionText}>Import M3U/M3U8 playlist</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Export library backup"
        onPress={onExportLibraryBackup}
        style={({ pressed }) => [styles.addMenuOption, pressed && styles.buttonPressed]}
      >
        <Text style={styles.addMenuOptionText}>Export library backup (JSON)</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Restore library backup"
        onPress={onImportLibraryBackup}
        style={({ pressed }) => [styles.addMenuOption, pressed && styles.buttonPressed]}
      >
        <Text style={styles.addMenuOptionText}>Restore library backup (JSON)</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Review ${duplicateGroupCount} duplicate groups`}
        onPress={onOpenDuplicateReview}
        style={({ pressed }) => [styles.addMenuOption, pressed && styles.buttonPressed]}
      >
        <Text style={styles.addMenuOptionText}>
          Review duplicates ({duplicateGroupCount} groups)
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="AI features"
        accessibilityState={{
          checked: aiEnabled,
          disabled: !aiSettingsReady,
        }}
        disabled={!aiSettingsReady}
        onPress={onToggleAiFeatures}
        style={[styles.settingRow, !aiSettingsReady && styles.buttonDisabled]}
      >
        <View style={styles.settingCopy}>
          <Text style={styles.settingTitle}>AI features</Text>
          <Text style={styles.settingDescription}>
            On-device genre, mood, BPM, key, loudness, and smart mix analysis.
          </Text>
        </View>
        <View
          style={[
            styles.settingSwitch,
            { backgroundColor: aiEnabled ? colors.accent : colors.controlBorder },
          ]}
        >
          <View
            style={[
              styles.settingSwitchKnob,
              {
                alignSelf: aiEnabled ? 'flex-end' : 'flex-start',
                backgroundColor: aiEnabled ? colors.ink : colors.primaryText,
              },
            ]}
          />
        </View>
      </Pressable>
      {aiEnabled && onToggleAutoEq && (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="AI Auto-EQ"
          accessibilityState={{ checked: autoEqEnabled }}
          onPress={onToggleAutoEq}
          style={styles.settingRow}
        >
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>AI Auto-EQ</Text>
            <Text style={styles.settingDescription}>
              Automatically apply the recommended equalizer preset for each analyzed song.
            </Text>
          </View>
          <View
            style={[
              styles.settingSwitch,
              { backgroundColor: autoEqEnabled ? colors.accent : colors.controlBorder },
            ]}
          >
            <View
              style={[
                styles.settingSwitchKnob,
                {
                  alignSelf: autoEqEnabled ? 'flex-end' : 'flex-start',
                  backgroundColor: autoEqEnabled ? colors.ink : colors.primaryText,
                },
              ]}
            />
          </View>
        </Pressable>
      )}
      <Text style={styles.settingsNote}>
        {aiEnabled
          ? `${aiAnalyzedCount} of ${tracks.length} songs analyzed${
              isAiAnalyzing ? ' · analyzing next song' : ''
            }${aiFailedCount > 0 ? ` · ${aiFailedCount} could not be read` : ''}.`
          : 'Off by default. Audio is analyzed on this device only (iOS, Android, and Web).'}
      </Text>
      {aiEnabled && aiFailedCount > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Retry analysis for ${aiFailedCount} failed songs`}
          disabled={isAiAnalyzing}
          onPress={onRetryFailedAiAnalysis}
          style={({ pressed }) => [
            styles.aiRetryButton,
            pressed && styles.buttonPressed,
            isAiAnalyzing && styles.buttonDisabled,
          ]}
        >
          <Text style={styles.aiRetryButtonText}>Retry failed songs</Text>
        </Pressable>
      )}
      {aiEnabled && tracks.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reanalyze all songs"
          accessibilityState={{
            disabled: isAiAnalyzing || isAiReanalyzingAll,
          }}
          disabled={isAiAnalyzing || isAiReanalyzingAll}
          onPress={onReanalyzeAllTracks}
          style={({ pressed }) => [
            styles.aiRetryButton,
            pressed && styles.buttonPressed,
            (isAiAnalyzing || isAiReanalyzingAll) && styles.buttonDisabled,
          ]}
        >
          <Text style={styles.aiRetryButtonText}>
            {isAiReanalyzingAll ? 'Analyzing all songs…' : 'Reanalyze all songs'}
          </Text>
        </Pressable>
      )}
      {aiEnabled && (
        <Text style={styles.settingsNote}>
          {Platform.OS === 'web'
            ? 'Runs gently in-browser using Web Audio and the bundled YAMNet TFLite model.'
            : 'OS background runs are best-effort. YAMNet + DSP run completely on-device.'}
        </Text>
      )}
    </>
  );
}
