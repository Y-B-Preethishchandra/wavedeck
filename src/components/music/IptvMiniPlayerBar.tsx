import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import { type BlurTargetView } from 'expo-blur';
import { type MusicStyles } from '../../styles/music/musicStyles';
import GlassSurface from '../common/GlassSurface';
import Pressable from '../common/TVFocusablePressable';

export interface IptvMiniState {
  channelName: string;
  group?: string;
  programmeTitle?: string;
  isPlaying: boolean;
  mediaType?: string;
  keepPlayingAcrossTabs: boolean;
}

export interface IptvMiniControlActions {
  togglePlayPause: () => void;
  pausePlayback: () => void;
  stopPlayback: () => void;
  toggleKeepAcrossTabs: () => void;
}

interface IptvMiniPlayerBarProps {
  miniState: IptvMiniState;
  isLightTheme: boolean;
  accentColor: string;
  styles: MusicStyles;
  blurTarget?: React.RefObject<React.ComponentRef<typeof BlurTargetView> | React.ComponentRef<typeof View> | null>;
  variant: 'dock' | 'settingsCard';
  bottomOffset?: number;
  onReturnToIptv: () => void;
  onTogglePlayPause: () => void;
  onToggleKeepAcrossTabs: () => void;
  onStopPlayback: () => void;
}

export function IptvMiniPlayerBar({
  miniState,
  isLightTheme,
  accentColor,
  styles,
  blurTarget,
  variant,
  bottomOffset = 0,
  onReturnToIptv,
  onTogglePlayPause,
  onToggleKeepAcrossTabs,
  onStopPlayback,
}: IptvMiniPlayerBarProps) {
  const isSettingsCard = variant === 'settingsCard';
  const containerStyle: ViewStyle[] = isSettingsCard
    ? [styles.settingsCard, { marginBottom: 14 }]
    : [styles.iptvMiniDock, { bottom: bottomOffset }];

  return (
    <GlassSurface
      blurTarget={blurTarget}
      light={isLightTheme}
      intensity={isSettingsCard ? 32 : 38}
      style={containerStyle}
      contentStyle={styles.iptvMiniDockContent}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Return to IPTV channel ${miniState.channelName}`}
        accessibilityHint={isSettingsCard ? 'Switches back to full IPTV view.' : undefined}
        onPress={onReturnToIptv}
        style={styles.iptvMiniInfo}
      >
        <Text style={styles.eyebrow}>
          {isSettingsCard
            ? miniState.isPlaying
              ? 'IPTV PLAYING IN BACKGROUND'
              : 'IPTV PAUSED'
            : miniState.isPlaying
              ? 'IPTV PLAYING'
              : 'IPTV PAUSED'}
        </Text>
        <Text numberOfLines={1} style={styles.miniTitle}>
          {miniState.channelName}
        </Text>
        {miniState.programmeTitle ? (
          <Text numberOfLines={1} style={styles.miniArtist}>
            {miniState.programmeTitle}
          </Text>
        ) : null}
      </Pressable>
      <View style={styles.iptvMiniActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={miniState.isPlaying ? 'Pause IPTV' : 'Play IPTV'}
          onPress={onTogglePlayPause}
          style={styles.batchButton}
        >
          <Text style={styles.batchButtonText}>
            {miniState.isPlaying ? 'Ⅱ' : '▶'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isSettingsCard
              ? miniState.keepPlayingAcrossTabs
                ? 'Pause IPTV when leaving IPTV tab'
                : 'Keep IPTV playing in background'
              : miniState.keepPlayingAcrossTabs
                ? 'Pause IPTV when leaving tab'
                : 'Keep IPTV playing in background'
          }
          accessibilityState={{ selected: miniState.keepPlayingAcrossTabs }}
          onPress={onToggleKeepAcrossTabs}
          style={[
            styles.batchButton,
            miniState.keepPlayingAcrossTabs && { borderColor: accentColor },
          ]}
        >
          <Text style={styles.batchButtonText}>BG</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isSettingsCard ? 'Stop IPTV playback' : 'Close IPTV mini player'}
          onPress={onStopPlayback}
          style={styles.batchButton}
        >
          <Text style={styles.batchButtonText}>{isSettingsCard ? '■' : '×'}</Text>
        </Pressable>
      </View>
    </GlassSurface>
  );
}
