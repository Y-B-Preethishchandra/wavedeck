import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type MusicStyles } from '../../../styles/music/musicStyles';
import { type Track } from '../../../types/music';
import { pickBestDuplicateKeeper } from '../../../utils/music/smartPlaylists';
import { GlassSheetFrame } from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';

interface DuplicateReviewModalProps {
  groups: Track[][];
  resolvingGroupKeys: Set<string>;
  styles: MusicStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  onClose: () => void;
  onAutoPrune: () => void;
  onKeepTrack: (keeper: Track, group: Track[]) => void;
}

export function DuplicateReviewModal({
  groups,
  resolvingGroupKeys,
  styles,
  isLightTheme = false,
  accentGlowColor,
  onClose,
  onAutoPrune,
  onKeepTrack,
}: DuplicateReviewModalProps) {
  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible={groups.length > 0}
    >
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        backdropStyle={styles.detailsBackdrop}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.detailsSheet, styles.queueSheet]}
        visible={groups.length > 0}
      >
        <SafeAreaView style={{ flex: 1 }}>
          <View style={styles.detailsHeader}>
            <View style={styles.detailsHeading}>
              <Text style={styles.eyebrow}>DUPLICATE REVIEW</Text>
              <Text style={styles.detailsTitle}>
                {groups.length} groups
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Auto-keep best version across all duplicate groups"
              onPress={onAutoPrune}
              style={[styles.batchButton, { marginRight: 10 }]}
            >
              <Text style={styles.batchButtonText}>AUTO-KEEP BEST</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close duplicate review"
              onPress={onClose}
            >
              <Text style={styles.detailsClose}>×</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.queueList}>
            {groups.map((group) => {
              const groupKey = group.map((track) => track.id).join('|');
              const isResolving = resolvingGroupKeys.has(groupKey);
              const recommended = pickBestDuplicateKeeper(group);
              const isAudioFingerprintMatch =
                new Set(group.map((t) => t.sourceUri ?? t.title)).size > 1;
              return (
                <View key={groupKey} style={styles.trackCard}>
                  {isAudioFingerprintMatch && (
                    <Text style={[styles.eyebrow, { marginBottom: 6 }]}>
                      AI AUDIO FINGERPRINT MATCH
                    </Text>
                  )}
                  {group.map((track) => (
                    <View key={track.id} style={styles.trackRow}>
                      <View style={styles.trackInfo}>
                        <Text numberOfLines={1} style={styles.trackTitle}>
                          {track.id === recommended.id ? '★ ' : ''}
                          {track.title}
                        </Text>
                        <Text numberOfLines={1} style={styles.trackArtist}>
                          {track.artist} · {track.album ? `${track.album} · ` : ''}
                          {track.playCount ?? 0} plays · {track.fileName}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Keep ${track.title}`}
                        accessibilityState={{ disabled: isResolving }}
                        disabled={isResolving}
                        onPress={() => onKeepTrack(track, group)}
                        style={isResolving ? [styles.trackOption, { opacity: 0.5 }] : styles.trackOption}
                      >
                        <Text style={styles.trackOptionText}>KEEP</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </GlassSheetFrame>
    </Modal>
  );
}
