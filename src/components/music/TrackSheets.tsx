import { useState } from 'react';
import {
  Modal,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GlassSheetFrame } from '../common/GlassSurface';
import Pressable from '../common/TVFocusablePressable';
import type { Track } from '../../types/music';

type SheetStyles = {
  detailsBackdrop: ViewStyle;
  detailsSheet: ViewStyle;
  trackOptionsSheet: ViewStyle;
  detailsHeader: ViewStyle;
  detailsHeading: ViewStyle;
  eyebrow: TextStyle;
  detailsTitle: TextStyle;
  detailsClose: TextStyle;
  detailsList: ViewStyle;
  metadataRow: ViewStyle;
  metadataLabel: TextStyle;
  metadataValue: TextStyle;
  trackOptionsList: ViewStyle;
  trackOption: ViewStyle;
  buttonPressed: ViewStyle;
  trackOptionDestructive: ViewStyle;
  trackOptionText: TextStyle;
  trackOptionDestructiveText: TextStyle;
  buttonDisabled: ViewStyle;
};

type DetailsProps = {
  track: Track | null;
  styles: SheetStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  onClose: () => void;
  formatMetadataValue: (first: string, second: string) => number;
};

export function TrackDetailsSheet({
  track,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  formatMetadataValue,
}: DetailsProps) {
  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={track !== null}
    >
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        backdropStyle={styles.detailsBackdrop}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={styles.detailsSheet}
        visible={track !== null}
      >
        <SafeAreaView>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsHeading}>
              <Text style={styles.eyebrow}>TRACK INFORMATION</Text>
              <Text numberOfLines={1} style={styles.detailsTitle}>{track?.title}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close song details"
              onPress={onClose}
              hitSlop={10}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.detailsList} showsVerticalScrollIndicator={false}>
            {Object.entries(track?.metadata ?? {})
              .sort(([first], [second]) =>
                first === 'Title' ? -1 : second === 'Title' ? 1 :
                  first === 'Artist' ? -1 : second === 'Artist' ? 1 :
                    formatMetadataValue(first, second),
              )
              .map(([field, value]) => (
                <View key={field} style={styles.metadataRow}>
                  <Text style={styles.metadataLabel}>{field}</Text>
                  <Text selectable style={styles.metadataValue}>{value}</Text>
                </View>
              ))}
            {(track?.lyrics || track?.metadata?.Lyrics) && (
              <View style={styles.metadataRow}>
                <Text style={styles.metadataLabel}>Lyrics</Text>
                <Text selectable style={styles.metadataValue}>
                  {track.lyrics ?? track.metadata?.Lyrics}
                </Text>
              </View>
            )}
            {track?.aiAnalyzedAt !== undefined && (
              <View style={styles.metadataRow}>
                <Text style={styles.metadataLabel}>AI tags</Text>
                <Text selectable style={styles.metadataValue}>
                  {track.aiError
                    ? 'Could not analyze this audio file.'
                    : track.aiTags?.length
                      ? track.aiTags.map(({ category, label }) => `${category}: ${label}`).join(' · ')
                      : 'No confident tags found.'}
                </Text>
              </View>
            )}
            {track?.aiProfile && (
              <View style={styles.metadataRow}>
                <Text style={styles.metadataLabel}>AI audio profile</Text>
                <Text selectable style={styles.metadataValue}>
                  {[
                    track.aiProfile.detectedBpm !== undefined
                      ? `${track.aiProfile.detectedBpm} BPM`
                      : null,
                    track.aiProfile.keyLabel ? `Key: ${track.aiProfile.keyLabel}` : null,
                    track.aiProfile.energy !== undefined
                      ? `Energy: ${Math.round(track.aiProfile.energy * 100)}%`
                      : null,
                    track.aiProfile.estimatedLoudnessDb !== undefined
                      ? `Loudness adj: ${track.aiProfile.estimatedLoudnessDb > 0 ? '+' : ''}${track.aiProfile.estimatedLoudnessDb} dB`
                      : null,
                    track.aiProfile.recommendedEqPreset
                      ? `Suggested EQ: ${track.aiProfile.recommendedEqPreset}`
                      : null,
                    track.aiProfile.isSpokenWord
                      ? 'Spoken word'
                      : track.aiProfile.isInstrumental
                        ? 'Instrumental'
                        : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}

export function TrackOptionsSheet({
  track,
  playlistsReady,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  onRestore,
  onAddToQueue,
  onPlayNext,
  onPlaySimilarRadio,
  onPreviewHook,
  onToggleFavorite,
  onToggleRememberPosition,
  onOpenBookmarks,
  onManagePlaylists,
  onEditMetadata,
  onViewDetails,
  onChangeArtwork,
  onClearArtwork,
  onRemove,
}: {
  track: Track | null;
  playlistsReady: boolean;
  styles: SheetStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  onClose: () => void;
  onRestore: () => void;
  onAddToQueue: () => void;
  onPlayNext?: () => void;
  onPlaySimilarRadio?: () => void;
  onPreviewHook?: () => void;
  onToggleFavorite?: () => void;
  onToggleRememberPosition?: () => void;
  onOpenBookmarks?: () => void;
  onManagePlaylists: () => void;
  onEditMetadata: () => void;
  onViewDetails: () => void;
  onChangeArtwork: () => void;
  onClearArtwork: () => void;
  onRemove: () => void;
}) {
  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={track !== null}
    >
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        backdropStyle={styles.detailsBackdrop}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.detailsSheet, styles.trackOptionsSheet]}
        visible={track !== null}
      >
        <SafeAreaView>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsHeading}>
              <Text style={styles.eyebrow}>SONG OPTIONS</Text>
              <Text numberOfLines={1} style={styles.detailsTitle}>{track?.title}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close song options"
              onPress={onClose}
              hitSlop={10}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <View style={styles.trackOptionsList}>
            {track?.unavailable === true && (
              <Option label="Restore access / rescan" styles={styles} onPress={onRestore} />
            )}
            {onPlayNext && track?.unavailable !== true && (
              <Option label="Play next" styles={styles} onPress={onPlayNext} />
            )}
            {onPlaySimilarRadio && track?.unavailable !== true && (
              <Option label="Play similar radio (AI)" styles={styles} onPress={onPlaySimilarRadio} />
            )}
            {onPreviewHook &&
              track?.unavailable !== true &&
              track?.aiProfile?.highlightStartSec !== undefined && (
                <Option label="Preview 20s highlight" styles={styles} onPress={onPreviewHook} />
              )}
            {track?.unavailable !== true && (
              <Option label="Add to queue" styles={styles} onPress={onAddToQueue} />
            )}
            {onToggleFavorite && (
              <Option
                label={track?.favorite ? 'Remove from favorites' : 'Add to favorites'}
                styles={styles}
                onPress={onToggleFavorite}
              />
            )}
            {onToggleRememberPosition && (
              <Option
                label={
                  track?.rememberPosition
                    ? 'Remember playback position ✓'
                    : 'Remember playback position'
                }
                styles={styles}
                onPress={onToggleRememberPosition}
              />
            )}
            {onOpenBookmarks && (
              <Option
                label={`Bookmarks (${track?.bookmarks?.length ?? 0})`}
                styles={styles}
                onPress={onOpenBookmarks}
              />
            )}
            <Option
              label="Manage playlists"
              styles={styles}
              disabled={!playlistsReady}
              onPress={onManagePlaylists}
            />
            <Option label="Edit metadata" styles={styles} onPress={onEditMetadata} />
            <Option label="View information" styles={styles} onPress={onViewDetails} />
            <Option label="Change artwork" styles={styles} onPress={onChangeArtwork} />
            {track?.customArtworkUri && (
              <Option label="Clear custom artwork" styles={styles} onPress={onClearArtwork} />
            )}
            <Option
              label="Remove from library"
              styles={styles}
              destructive
              onPress={onRemove}
            />
          </View>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}

function Option({
  label,
  styles,
  destructive = false,
  disabled = false,
  onPress,
}: {
  label: string;
  styles: SheetStyles;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.trackOption,
        destructive && styles.trackOptionDestructive,
        pressed && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      <Text
        style={
          destructive ? styles.trackOptionDestructiveText : styles.trackOptionText
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function SleepTimerSheet({
  visible,
  selectedMinutes,
  sleepTimerEndsAt = null,
  stopAfterCurrentTrack = false,
  sleepTimerFadeOut = true,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  onSelect,
  onExtendTimer,
  onToggleStopAfterTrack,
  onToggleFadeOut,
}: {
  visible: boolean;
  selectedMinutes: number;
  sleepTimerEndsAt?: number | null;
  stopAfterCurrentTrack?: boolean;
  sleepTimerFadeOut?: boolean;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  styles: SheetStyles & {
    queueSheet: ViewStyle;
    playlistNameInput?: TextStyle;
  };
  onClose: () => void;
  onSelect: (minutes: number) => void;
  onExtendTimer?: (extraMinutes: number) => void;
  onToggleStopAfterTrack?: () => void;
  onToggleFadeOut?: () => void;
}) {
  const [customMinutes, setCustomMinutes] = useState('');
  const submitCustom = () => {
    const parsed = Number(customMinutes.trim());
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 360) return;
    setCustomMinutes('');
    onSelect(parsed);
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        backdropStyle={styles.detailsBackdrop}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.detailsSheet, styles.trackOptionsSheet]}
        visible={visible}
      >
        <SafeAreaView>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsHeading}>
              <Text style={styles.eyebrow}>PLAYBACK</Text>
              <Text style={styles.detailsTitle}>Sleep timer</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close sleep timer"
              onPress={onClose}
              hitSlop={10}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <View style={styles.trackOptionsList}>
            {sleepTimerEndsAt !== null && onExtendTimer && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Extend sleep timer by 5 minutes"
                onPress={() => {
                  onExtendTimer(5);
                  onClose();
                }}
                style={styles.trackOption}
              >
                <Text style={styles.trackOptionText}>+5 minutes</Text>
              </Pressable>
            )}
            {onToggleFadeOut && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ checked: sleepTimerFadeOut }}
                onPress={onToggleFadeOut}
                style={styles.trackOption}
              >
                <Text style={styles.trackOptionText}>
                  {sleepTimerFadeOut
                    ? '✓ Gentle 10s volume fade-out'
                    : 'Gentle 10s volume fade-out'}
                </Text>
              </Pressable>
            )}
            {onToggleStopAfterTrack && (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: stopAfterCurrentTrack }}
                onPress={onToggleStopAfterTrack}
                style={styles.trackOption}
              >
                <Text style={styles.trackOptionText}>
                  {stopAfterCurrentTrack ? '✓ Finish current song' : 'Finish current song'}
                </Text>
              </Pressable>
            )}
            {[0, 15, 30, 45, 60].map((minutes) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: selectedMinutes === minutes && !stopAfterCurrentTrack }}
                key={minutes}
                onPress={() => onSelect(minutes)}
                style={styles.trackOption}
              >
                <Text style={styles.trackOptionText}>
                  {minutes === 0
                    ? selectedMinutes === 0 && !stopAfterCurrentTrack
                      ? '✓ Off'
                      : 'Off'
                    : selectedMinutes === minutes
                      ? `✓ ${minutes} minutes`
                      : `${minutes} minutes`}
                </Text>
              </Pressable>
            ))}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <TextInput
                accessibilityLabel="Custom sleep timer minutes"
                keyboardType="number-pad"
                maxLength={3}
                onChangeText={setCustomMinutes}
                onSubmitEditing={submitCustom}
                placeholder="Custom minutes (1–360)"
                placeholderTextColor="#8892A0"
                style={[styles.trackOption, styles.trackOptionText, { flex: 1 }]}
                value={customMinutes}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Set custom sleep timer"
                onPress={submitCustom}
                style={[styles.trackOption, { paddingHorizontal: 18 }]}
              >
                <Text style={styles.trackOptionText}>SET</Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}
