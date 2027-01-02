import React, { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { THEME_COLORS, type ThemeColors } from '../../../constants/theme';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import { type Playlist, type Track } from '../../../types/music';
import { formatTime } from '../../../utils/music/musicUtils';
import { inferNotificationTone } from '../../../utils/notificationTone';
import GlassSurface, { GlassAmbientBackdrop } from '../../common/GlassSurface';
import { InAppNotificationHost } from '../../common/InAppNotification';
import Pressable from '../../common/TVFocusablePressable';

interface DrivingModeModalProps {
  visible: boolean;
  track: Track | null;
  playback: { currentTime: number; duration: number; playing: boolean };
  skipIntervalSeconds: 15 | 30;
  playlists: Playlist[];
  colors: ThemeColors;
  styles: MusicStyles;
  onClose: () => void;
  onTogglePlayback: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleFavorite: () => void;
  onShuffleLibrary: () => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  notice?: string;
  onClearNotice?: () => void;
  reduceMotion?: boolean;
}

export function DrivingModeModal({
  visible,
  track,
  playback,
  skipIntervalSeconds,
  playlists,
  colors,
  styles,
  onClose,
  onTogglePlayback,
  onPrevious,
  onNext,
  onSeek,
  onToggleFavorite,
  onShuffleLibrary,
  onPlayPlaylist,
  notice = '',
  onClearNotice,
  reduceMotion = false,
}: DrivingModeModalProps) {
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const drivingBackdropRef = useRef<ComponentRef<typeof View> | null>(null);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof navigator === 'undefined') {
      return;
    }
    const nav = navigator as Navigator & {
      wakeLock?: {
        request?: (type: 'screen') => Promise<{ release?: () => Promise<void> }>;
      };
    };
    if (typeof nav.wakeLock?.request !== 'function') {
      return;
    }
    let cancelled = false;
    let sentinel: { release?: () => Promise<void> } | null = null;
    const acquire = () => {
      void nav.wakeLock
        ?.request?.('screen')
        .then((lock) => {
          if (cancelled) {
            void lock?.release?.().catch(() => undefined);
            return;
          }
          sentinel = lock;
          setWakeLockActive(true);
        })
        .catch(() => {
          if (!cancelled) setWakeLockActive(false);
        });
    };
    acquire();
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        acquire();
      }
    };
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      cancelled = true;
      setWakeLockActive(false);
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      void sentinel?.release?.().catch(() => undefined);
    };
  }, [visible]);

  const progressRatio =
    playback.duration > 0 ? Math.max(0, Math.min(1, playback.currentTime / playback.duration)) : 0;

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
      visible={visible}
    >
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B0C0E' }]}>
        <GlassAmbientBackdrop
          targetRef={drivingBackdropRef}
          backgroundColor="#0B0C0E"
          primaryGlowColor={colors.selectedSurface}
          secondaryGlowColor={colors.controlSurface}
        />
      </View>
      <SafeAreaView style={[drivingStyles.container, { backgroundColor: 'transparent' }]}>
        <View style={drivingStyles.header}>
          <View>
            <Text style={[styles.eyebrow, { color: colors.accent }]}>DRIVING MODE</Text>
            {visible && wakeLockActive && (
              <Text style={{ color: '#9BA3B2', fontSize: 10, marginTop: 2 }}>
                Screen wake lock active
              </Text>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exit driving mode"
            onPress={onClose}
            style={[drivingStyles.exitButton, { borderColor: colors.border }]}
          >
            <Text style={drivingStyles.exitText}>EXIT</Text>
          </Pressable>
        </View>

        <GlassSurface
          blurTarget={drivingBackdropRef}
          intensity={28}
          style={{ borderRadius: 22 }}
          contentStyle={[drivingStyles.trackBox, { padding: 18 }]}
        >
          <Text numberOfLines={2} style={drivingStyles.title}>
            {track ? track.title : 'Nothing playing'}
          </Text>
          <Text numberOfLines={1} style={drivingStyles.artist}>
            {track ? track.artist : 'Tap Shuffle or choose a playlist below'}
          </Text>
          <View style={drivingStyles.progressTrack}>
            <View
              style={[
                drivingStyles.progressFill,
                { width: `${progressRatio * 100}%`, backgroundColor: colors.accent },
              ]}
            />
          </View>
          <View style={drivingStyles.timeRow}>
            <Text style={drivingStyles.timeText}>{formatTime(playback.currentTime)}</Text>
            <Text style={drivingStyles.timeText}>{formatTime(playback.duration)}</Text>
          </View>
        </GlassSurface>

        <GlassSurface
          blurTarget={drivingBackdropRef}
          intensity={32}
          style={{ borderRadius: 28 }}
          contentStyle={[drivingStyles.primaryControls, { padding: 12 }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous track"
            onPress={onPrevious}
            style={drivingStyles.bigSecondaryBtn}
          >
            <Text style={drivingStyles.bigSecondaryGlyph}>|◀</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playback.playing ? 'Pause playback' : 'Resume playback'}
            onPress={onTogglePlayback}
            style={[drivingStyles.bigPlayBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={[drivingStyles.bigPlayGlyph, { color: '#0B0C0E' }]}>
              {playback.playing ? 'Ⅱ' : '▶'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next track"
            onPress={onNext}
            style={drivingStyles.bigSecondaryBtn}
          >
            <Text style={drivingStyles.bigSecondaryGlyph}>▶|</Text>
          </Pressable>
        </GlassSurface>

        <View style={drivingStyles.secondaryControls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Rewind ${skipIntervalSeconds} seconds`}
            onPress={() => onSeek(Math.max(0, playback.currentTime - skipIntervalSeconds))}
            style={drivingStyles.jumpBtn}
          >
            <Text style={drivingStyles.jumpText}>−{skipIntervalSeconds}s</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={track?.favorite ? 'Remove from favorites' : 'Add to favorites'}
            onPress={onToggleFavorite}
            disabled={!track}
            style={[
              drivingStyles.jumpBtn,
              track?.favorite && { borderColor: colors.accent },
            ]}
          >
            <Text
              style={[
                drivingStyles.jumpText,
                track?.favorite && { color: colors.accent },
              ]}
            >
              {track?.favorite ? '♥ FAVORITED' : '♡ FAVORITE'}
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
            style={drivingStyles.jumpBtn}
          >
            <Text style={drivingStyles.jumpText}>+{skipIntervalSeconds}s</Text>
          </Pressable>
        </View>

        <View style={drivingStyles.quickSection}>
          <Text style={drivingStyles.quickLabel}>QUICK SWITCH</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={drivingStyles.quickList}
          >
            <Pressable
              accessibilityRole="button"
              onPress={onShuffleLibrary}
              style={[drivingStyles.quickChip, { borderColor: colors.accent }]}
            >
              <Text style={[drivingStyles.quickChipText, { color: colors.accent }]}>
                ⤨ SHUFFLE ALL
              </Text>
            </Pressable>
            {playlists.map((playlist) => (
              <Pressable
                key={playlist.id}
                accessibilityRole="button"
                accessibilityLabel={`Play playlist ${playlist.name}`}
                onPress={() => onPlayPlaylist(playlist)}
                style={drivingStyles.quickChip}
              >
                <Text numberOfLines={1} style={drivingStyles.quickChipText}>
                  ▶ {playlist.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
        {onClearNotice && (
          <InAppNotificationHost
            blurTarget={drivingBackdropRef}
            colors={{
              ...THEME_COLORS.dark,
              accent: colors.accent,
              selectedSurface: colors.selectedSurface,
              selectedBorder: colors.selectedBorder,
            }}
            isLightTheme={false}
            items={
              notice
                ? [
                    {
                      key: 'driving-notice',
                      message: notice,
                      tone: inferNotificationTone(notice),
                      onDismiss: onClearNotice,
                    },
                  ]
                : []
            }
            reduceMotion={reduceMotion}
            topOffset={10}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

const drivingStyles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 22,
    paddingVertical: 16,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exitButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    backgroundColor: '#191C22',
  },
  exitText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  trackBox: {
    gap: 10,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  artist: {
    color: '#B5BCC8',
    fontSize: 19,
    fontWeight: '600',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#242933',
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    color: '#9BA3B2',
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  primaryControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  bigSecondaryBtn: {
    flex: 1,
    height: 92,
    borderRadius: 24,
    backgroundColor: '#191C22',
    borderWidth: 1,
    borderColor: '#313744',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigSecondaryGlyph: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
  },
  bigPlayBtn: {
    width: 118,
    height: 118,
    borderRadius: 59,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigPlayGlyph: {
    fontSize: 38,
    fontWeight: '900',
  },
  secondaryControls: {
    flexDirection: 'row',
    gap: 10,
  },
  jumpBtn: {
    flex: 1,
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: '#191C22',
    borderWidth: 1,
    borderColor: '#313744',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  jumpText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  quickSection: {
    gap: 10,
  },
  quickLabel: {
    color: '#8D95A5',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  quickList: {
    gap: 10,
    paddingRight: 10,
  },
  quickChip: {
    minHeight: 48,
    maxWidth: 200,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#191C22',
    borderWidth: 1,
    borderColor: '#313744',
    justifyContent: 'center',
  },
  quickChipText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
