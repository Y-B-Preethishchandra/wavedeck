import React, { type ComponentRef, type RefObject } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { type PlayerThemeId } from '../../constants/music';
import { PLAYER_THEME_SPECS, type ThemeColors, type ThemeMode } from '../../constants/theme';
import { type UseAppUpdateResult } from '../../hooks/useAppUpdate';
import { type MusicStyles } from '../../styles/music/musicStyles';
import { type Track } from '../../types/music';
import { supportsAndroidCommunicationDeviceRouting } from '../../utils/platformCompat';
import GlassSurface from '../common/GlassSurface';
import Pressable from '../common/TVFocusablePressable';
import { IptvMiniPlayerBar, type IptvMiniState } from './IptvMiniPlayerBar';
import { MusicSettingsAnalyticsSection } from './MusicSettingsAnalyticsSection';
import { MusicSettingsImportCard } from './MusicSettingsImportCard';
import { MusicSettingsUpdateCard } from './MusicSettingsUpdateCard';

interface MusicSettingsViewProps {
  ambientBlurTarget?: RefObject<ComponentRef<typeof View> | null>;
  theme: ThemeMode;
  isLightTheme: boolean;
  themeReady: boolean;
  isTvDevice: boolean;
  bottomPadding: number;
  colors: ThemeColors;
  styles: MusicStyles;
  notice: string;
  iptvMiniState: IptvMiniState | null;
  gaplessPlayback: boolean;
  replayGainEnabled: boolean;
  visualizerEnabled: boolean;
  skipIntervalSeconds: 15 | 30;
  crossfadeSeconds: number;
  crossfadeCurve?: 'linear' | 'equalPower';
  fadeOnPlayPause?: boolean;
  sleepTimerFadeOut?: boolean;
  playHistoryCount?: number;
  playerTheme: PlayerThemeId;
  audioRouteName: string;
  audioRoutePreference: 'systemDefault' | 'speaker' | 'earpiece';
  tracks: Track[];
  analyticsTracks: Track[];
  listeningHistorySummary: { week: number; month: number };
  analyticsRange: 'all' | 'month' | 'week';
  duplicateGroupCount: number;
  aiEnabled: boolean;
  autoEqEnabled?: boolean;
  iptvAiEnabled?: boolean;
  aiSettingsReady: boolean;
  aiAnalyzedCount: number;
  aiFailedCount: number;
  isAiAnalyzing: boolean;
  isAiReanalyzingAll: boolean;
  isImporting: boolean;
  isLoading: boolean;
  isScanningDropFolder: boolean;
  importProgress: { processed: number; total: number | null; label: string } | null;
  dropFolderUri: string | null;
  dropFolderScanProgress: { phase: 'scanning' | 'importing'; found: number; processed: number } | null;
  ignoredDropSourcesCount: number;
  onBackFromSettings: () => void;
  onReturnToIptvFromTv: () => void;
  onIptvTogglePlayPause: () => void;
  onIptvToggleKeepAcrossTabs: () => void;
  onIptvStopPlayback: () => void;
  onClearNotice: () => void;
  onToggleTheme: () => void;
  onToggleGaplessPlayback: () => void;
  onToggleReplayGain: () => void;
  onToggleVisualizer: () => void;
  onSkipIntervalChange: (step: 15 | 30) => void;
  onCrossfadeSecondsChange: (seconds: number) => void;
  onCrossfadeCurveChange?: (curve: 'linear' | 'equalPower') => void;
  onToggleFadeOnPlayPause?: () => void;
  onToggleSleepTimerFadeOut?: () => void;
  onClearPlayHistory?: () => void;
  onPlayerThemeChange: (theme: PlayerThemeId) => void;
  onAudioRoutePreferenceChange: (route: 'systemDefault' | 'speaker' | 'earpiece') => void;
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
  onToggleIptvAi?: () => void;
  onRetryFailedAiAnalysis: () => void;
  onReanalyzeAllTracks: () => void;
  onImportSongs: () => void;
  onImportMusicFolder: () => void;
  onCancelMusicImport: () => void;
  onScanExistingMusicFolder: () => void;
  onCancelMusicFolderScan: () => void;
  onChooseDropFolder: () => void;
  onTriggerManualDropFolderScan: () => void;
  onResetIgnoredDropSources: () => void;
  appUpdate: UseAppUpdateResult;
}

export function MusicSettingsView({
  ambientBlurTarget,
  theme,
  isLightTheme,
  themeReady,
  isTvDevice,
  bottomPadding,
  colors,
  styles,
  notice,
  iptvMiniState,
  gaplessPlayback,
  replayGainEnabled,
  visualizerEnabled,
  skipIntervalSeconds,
  crossfadeSeconds,
  crossfadeCurve = 'equalPower',
  fadeOnPlayPause = true,
  sleepTimerFadeOut = true,
  playHistoryCount = 0,
  playerTheme,
  audioRouteName,
  audioRoutePreference,
  tracks,
  analyticsTracks,
  listeningHistorySummary,
  analyticsRange,
  duplicateGroupCount,
  aiEnabled,
  autoEqEnabled = false,
  iptvAiEnabled = true,
  aiSettingsReady,
  aiAnalyzedCount,
  aiFailedCount,
  isAiAnalyzing,
  isAiReanalyzingAll,
  isImporting,
  isLoading,
  isScanningDropFolder,
  importProgress,
  dropFolderUri,
  dropFolderScanProgress,
  ignoredDropSourcesCount,
  onBackFromSettings,
  onReturnToIptvFromTv,
  onIptvTogglePlayPause,
  onIptvToggleKeepAcrossTabs,
  onIptvStopPlayback,
  onClearNotice,
  onToggleTheme,
  onToggleGaplessPlayback,
  onToggleReplayGain,
  onToggleVisualizer,
  onSkipIntervalChange,
  onCrossfadeSecondsChange,
  onCrossfadeCurveChange,
  onToggleFadeOnPlayPause,
  onToggleSleepTimerFadeOut,
  onClearPlayHistory,
  onPlayerThemeChange,
  onAudioRoutePreferenceChange,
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
  onToggleIptvAi,
  onRetryFailedAiAnalysis,
  onReanalyzeAllTracks,
  onImportSongs,
  onImportMusicFolder,
  onCancelMusicImport,
  onScanExistingMusicFolder,
  onCancelMusicFolderScan,
  onChooseDropFolder,
  onTriggerManualDropFolderScan,
  onResetIgnoredDropSources,
  appUpdate,
}: MusicSettingsViewProps) {
  return (
    <ScrollView
      contentContainerStyle={[
        styles.settingsContent,
        { paddingBottom: bottomPadding },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.topBar,
          (Platform.OS === 'ios' || isTvDevice) && styles.settingsTopBar,
        ]}
      >
        {(Platform.OS === 'ios' || isTvDevice) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isTvDevice ? 'Back to IPTV' : 'Back to library'}
            hasTVPreferredFocus={isTvDevice}
            onPress={onBackFromSettings}
            style={styles.screenBackButton}
          >
            <Text style={styles.screenBackText}>
              {isTvDevice ? '‹ BACK TO IPTV' : '‹ BACK'}
            </Text>
          </Pressable>
        )}
        <View style={styles.brandLockup}>
          <View style={styles.brandIcon}>
            <Text style={styles.brandIconText}>♫</Text>
          </View>
          <Text style={styles.brandName}>WAVEDECK</Text>
        </View>
      </View>
      <View style={styles.settingsHeading}>
        <Text style={styles.eyebrow}>PREFERENCES</Text>
        <Text style={styles.sectionTitle}>Settings</Text>
      </View>
      {isTvDevice && iptvMiniState && (
        <IptvMiniPlayerBar
          blurTarget={ambientBlurTarget}
          miniState={iptvMiniState}
          isLightTheme={isLightTheme}
          accentColor={colors.accent}
          styles={styles}
          variant="settingsCard"
          onReturnToIptv={onReturnToIptvFromTv}
          onTogglePlayPause={onIptvTogglePlayPause}
          onToggleKeepAcrossTabs={onIptvToggleKeepAcrossTabs}
          onStopPlayback={onIptvStopPlayback}
        />
      )}
      {notice.length > 0 && (
        <GlassSurface
          blurTarget={ambientBlurTarget}
          light={isLightTheme}
          contentStyle={styles.notice}
          intensity={28}
          style={styles.noticeGlass}
        >
          <Pressable onPress={onClearNotice} style={styles.noticeContent}>
            <Text style={styles.noticeText}>{notice}</Text>
            <Text style={styles.noticeClose}>×</Text>
          </Pressable>
        </GlassSurface>
      )}
      <GlassSurface
        blurTarget={ambientBlurTarget}
        light={isLightTheme}
        contentStyle={styles.settingsCardContent}
        intensity={28}
        style={styles.settingsCard}
      >
        <Text style={styles.eyebrow}>APPEARANCE</Text>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Theme</Text>
            <Text style={styles.settingDescription}>Choose your preferred appearance.</Text>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={`Switch to ${isLightTheme ? 'dark' : 'light'} mode`}
            accessibilityState={{ checked: isLightTheme, disabled: !themeReady }}
            disabled={!themeReady}
            onPress={onToggleTheme}
            style={[styles.themeToggle, !themeReady && styles.buttonDisabled]}
          >
            <Text style={styles.themeToggleIcon}>{isLightTheme ? '☾' : '☼'}</Text>
            <Text style={styles.themeToggleText}>{isLightTheme ? 'LIGHT' : 'DARK'}</Text>
          </Pressable>
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Player theme</Text>
            <Text style={styles.settingDescription}>Color theme and backdrop for player screens.</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
            {(Object.keys(PLAYER_THEME_SPECS) as PlayerThemeId[]).map((themeName) => {
              const spec = PLAYER_THEME_SPECS[themeName];
              const selected = playerTheme === themeName;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${spec.label} player theme`}
                  accessibilityState={{ selected }}
                  key={themeName}
                  onPress={() => onPlayerThemeChange(themeName)}
                  style={[
                    styles.filterChip,
                    { flexDirection: 'row', gap: 6 },
                    selected && {
                      backgroundColor: spec[isLightTheme ? 'light' : 'dark'].selectedSurface,
                      borderColor: spec[isLightTheme ? 'light' : 'dark'].selectedBorder,
                    },
                  ]}
                >
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: spec.swatch,
                      borderWidth: 1,
                      borderColor: 'rgba(0,0,0,0.2)',
                    }}
                  />
                  <Text
                    style={[
                      styles.filterChipText,
                      selected && {
                        color: spec[isLightTheme ? 'light' : 'dark'].accent,
                      },
                    ]}
                  >
                    {spec.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
        <View style={styles.settingsDivider} />
        <Text style={styles.eyebrow}>FEATURES</Text>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Gapless playback</Text>
            <Text style={styles.settingDescription}>Preload the next track for smoother transitions.</Text>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Gapless playback"
            accessibilityState={{ checked: gaplessPlayback }}
            onPress={onToggleGaplessPlayback}
            style={[styles.settingSwitch, { backgroundColor: gaplessPlayback ? colors.accent : colors.controlBorder }]}
          >
            <View style={[styles.settingSwitchKnob, { alignSelf: gaplessPlayback ? 'flex-end' : 'flex-start', backgroundColor: gaplessPlayback ? colors.ink : colors.primaryText }]} />
          </Pressable>
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>ReplayGain loudness</Text>
            <Text style={styles.settingDescription}>Normalize volume using embedded ReplayGain tags.</Text>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="ReplayGain loudness normalization"
            accessibilityState={{ checked: replayGainEnabled }}
            onPress={onToggleReplayGain}
            style={[styles.settingSwitch, { backgroundColor: replayGainEnabled ? colors.accent : colors.controlBorder }]}
          >
            <View style={[styles.settingSwitchKnob, { alignSelf: replayGainEnabled ? 'flex-end' : 'flex-start', backgroundColor: replayGainEnabled ? colors.ink : colors.primaryText }]} />
          </Pressable>
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Audio spectrum visualizer</Text>
            <Text style={styles.settingDescription}>Show real-time frequency bars in the Now Playing view.</Text>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Audio spectrum visualizer"
            accessibilityState={{ checked: visualizerEnabled }}
            onPress={onToggleVisualizer}
            style={[styles.settingSwitch, { backgroundColor: visualizerEnabled ? colors.accent : colors.controlBorder }]}
          >
            <View style={[styles.settingSwitchKnob, { alignSelf: visualizerEnabled ? 'flex-end' : 'flex-start', backgroundColor: visualizerEnabled ? colors.ink : colors.primaryText }]} />
          </Pressable>
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Skip interval (long-form)</Text>
            <Text style={styles.settingDescription}>Jump step in player and lock-screen controls.</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([15, 30] as const).map((step) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: skipIntervalSeconds === step }}
                key={step}
                onPress={() => onSkipIntervalChange(step)}
                style={[styles.filterChip, skipIntervalSeconds === step && styles.filterChipSelected]}
              >
                <Text style={[styles.filterChipText, skipIntervalSeconds === step && styles.filterChipTextSelected]}>
                  ±{step}s
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>End fade</Text>
            <Text style={styles.settingDescription}>Fade down before the next track starts.</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
            {[0, 3, 6, 9].map((seconds) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: crossfadeSeconds === seconds }}
                key={seconds}
                onPress={() => onCrossfadeSecondsChange(seconds)}
                style={[styles.filterChip, crossfadeSeconds === seconds && styles.filterChipSelected]}
              >
                <Text style={[styles.filterChipText, crossfadeSeconds === seconds && styles.filterChipTextSelected]}>
                  {seconds === 0 ? 'OFF' : `${seconds}s`}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
        {onCrossfadeCurveChange && crossfadeSeconds > 0 && (
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.settingTitle}>Crossfade curve</Text>
              <Text style={styles.settingDescription}>Equal-power keeps loudness steady during overlap.</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {([
                ['equalPower', 'Equal power'],
                ['linear', 'Linear'],
              ] as const).map(([curve, label]) => (
                <Pressable
                  key={curve}
                  accessibilityRole="button"
                  accessibilityState={{ selected: crossfadeCurve === curve }}
                  onPress={() => onCrossfadeCurveChange(curve)}
                  style={[styles.filterChip, crossfadeCurve === curve && styles.filterChipSelected]}
                >
                  <Text style={[styles.filterChipText, crossfadeCurve === curve && styles.filterChipTextSelected]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {onToggleFadeOnPlayPause && (
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.settingTitle}>Play/pause volume fade</Text>
              <Text style={styles.settingDescription}>Smoothly ramp volume on play and pause to avoid clicks.</Text>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Play/pause volume fade"
              accessibilityState={{ checked: fadeOnPlayPause }}
              onPress={onToggleFadeOnPlayPause}
              style={[styles.settingSwitch, { backgroundColor: fadeOnPlayPause ? colors.accent : colors.controlBorder }]}
            >
              <View style={[styles.settingSwitchKnob, { alignSelf: fadeOnPlayPause ? 'flex-end' : 'flex-start', backgroundColor: fadeOnPlayPause ? colors.ink : colors.primaryText }]} />
            </Pressable>
          </View>
        )}
        {onToggleSleepTimerFadeOut && (
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.settingTitle}>Sleep timer fade-out</Text>
              <Text style={styles.settingDescription}>Gently lower volume during the final 10 seconds.</Text>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Sleep timer fade-out"
              accessibilityState={{ checked: sleepTimerFadeOut }}
              onPress={onToggleSleepTimerFadeOut}
              style={[styles.settingSwitch, { backgroundColor: sleepTimerFadeOut ? colors.accent : colors.controlBorder }]}
            >
              <View style={[styles.settingSwitchKnob, { alignSelf: sleepTimerFadeOut ? 'flex-end' : 'flex-start', backgroundColor: sleepTimerFadeOut ? colors.ink : colors.primaryText }]} />
            </Pressable>
          </View>
        )}
        {onClearPlayHistory && playHistoryCount > 0 && (
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.settingTitle}>Play history ({playHistoryCount})</Text>
              <Text style={styles.settingDescription}>Clear chronological recently-played session entries.</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={onClearPlayHistory}
              style={styles.filterChip}
            >
              <Text style={styles.filterChipText}>CLEAR</Text>
            </Pressable>
          </View>
        )}
        {Platform.OS !== 'web' && (
          <View style={styles.settingRow}>
            <View style={styles.settingCopy}>
              <Text style={styles.settingTitle}>Audio output</Text>
              <Text numberOfLines={2} style={styles.settingDescription}>
                {audioRouteName} · System-managed Bluetooth and connected speakers
              </Text>
            </View>
          </View>
        )}
        {Platform.OS === 'android' &&
          (supportsAndroidCommunicationDeviceRouting(Platform.OS, Platform.Version) ? (
            <ScrollView
              accessibilityLabel="Android audio route"
              contentContainerStyle={styles.filterChips}
              horizontal
              showsHorizontalScrollIndicator={false}
            >
              {([
                ['systemDefault', 'System default'],
                ['speaker', 'Speaker'],
                ['earpiece', 'Earpiece'],
              ] as const).map(([route, label]) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: audioRoutePreference === route }}
                  key={route}
                  onPress={() => onAudioRoutePreferenceChange(route)}
                  style={[
                    styles.filterChip,
                    audioRoutePreference === route && styles.filterChipSelected,
                  ]}
                >
                  <Text style={[
                    styles.filterChipText,
                    audioRoutePreference === route && styles.filterChipTextSelected,
                  ]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Text style={styles.settingsNote}>
              Speaker / Earpiece routing requires Android 12 or later; using system default route.
            </Text>
          ))}
        <MusicSettingsAnalyticsSection
          tracks={tracks}
          analyticsTracks={analyticsTracks}
          listeningHistorySummary={listeningHistorySummary}
          analyticsRange={analyticsRange}
          duplicateGroupCount={duplicateGroupCount}
          aiEnabled={aiEnabled}
          autoEqEnabled={autoEqEnabled}
          aiSettingsReady={aiSettingsReady}
          aiAnalyzedCount={aiAnalyzedCount}
          aiFailedCount={aiFailedCount}
          isAiAnalyzing={isAiAnalyzing}
          isAiReanalyzingAll={isAiReanalyzingAll}
          colors={colors}
          styles={styles}
          onAnalyticsRangeChange={onAnalyticsRangeChange}
          onExportAnalytics={onExportAnalytics}
          onResetAnalytics={onResetAnalytics}
          onExportM3u8={onExportM3u8}
          onImportM3u8={onImportM3u8}
          onExportLibraryBackup={onExportLibraryBackup}
          onImportLibraryBackup={onImportLibraryBackup}
          onOpenDuplicateReview={onOpenDuplicateReview}
          onToggleAiFeatures={onToggleAiFeatures}
          onToggleAutoEq={onToggleAutoEq}
          onRetryFailedAiAnalysis={onRetryFailedAiAnalysis}
          onReanalyzeAllTracks={onReanalyzeAllTracks}
        />
      </GlassSurface>
      <GlassSurface
        blurTarget={ambientBlurTarget}
        light={isLightTheme}
        contentStyle={styles.settingsCardContent}
        intensity={28}
        style={[styles.settingsCard, styles.settingsImportCard]}
      >
        <Text style={styles.eyebrow}>IPTV</Text>
        {onToggleIptvAi && (
          <>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="IPTV AI features"
              accessibilityState={{ checked: iptvAiEnabled }}
              onPress={onToggleIptvAi}
              style={styles.settingRow}
            >
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>IPTV AI features</Text>
                <Text style={styles.settingDescription}>
                  On-device EPG matching, smart categories, failover ranking, For You guide, and subtitle translation. Turn off to save battery.
                </Text>
              </View>
              <View
                style={[
                  styles.settingSwitch,
                  { backgroundColor: iptvAiEnabled ? colors.accent : colors.controlBorder },
                ]}
              >
                <View
                  style={[
                    styles.settingSwitchKnob,
                    {
                      alignSelf: iptvAiEnabled ? 'flex-end' : 'flex-start',
                      backgroundColor: iptvAiEnabled ? colors.ink : colors.primaryText,
                    },
                  ]}
                />
              </View>
            </Pressable>
            <View style={styles.settingsDivider} />
          </>
        )}
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Shared appearance</Text>
            <Text style={styles.settingDescription}>
              The IPTV tab uses the {theme} theme selected above.
            </Text>
          </View>
        </View>
        <View style={styles.settingsDivider} />
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Playback output</Text>
            <Text style={styles.settingDescription}>
              IPTV follows the system media route. Choose Bluetooth from
              your device’s audio output controls.
              {Platform.OS === 'ios' ? ' Use AirPlay in the IPTV player.' : ''}
              {Platform.OS !== 'web'
                ? ' Cast with Chromecast from the IPTV player.'
                : ' Chromecast is available in native builds.'}
            </Text>
          </View>
        </View>
        <Text style={styles.settingsNote}>
          The music equalizer does not process IPTV video audio yet.
          AirPlay and Chromecast play the stream on the receiving device.
          Add playlists and guides in the IPTV tab.
        </Text>
      </GlassSurface>
      <MusicSettingsImportCard
        ambientBlurTarget={ambientBlurTarget}
        notice={notice}
        isLightTheme={isLightTheme}
        isImporting={isImporting}
        isLoading={isLoading}
        isScanningDropFolder={isScanningDropFolder}
        importProgress={importProgress}
        dropFolderUri={dropFolderUri}
        dropFolderScanProgress={dropFolderScanProgress}
        ignoredDropSourcesCount={ignoredDropSourcesCount}
        colors={colors}
        styles={styles}
        onImportSongs={onImportSongs}
        onImportMusicFolder={onImportMusicFolder}
        onCancelMusicImport={onCancelMusicImport}
        onScanExistingMusicFolder={onScanExistingMusicFolder}
        onCancelMusicFolderScan={onCancelMusicFolderScan}
        onChooseDropFolder={onChooseDropFolder}
        onTriggerManualDropFolderScan={onTriggerManualDropFolderScan}
        onResetIgnoredDropSources={onResetIgnoredDropSources}
      />
      <MusicSettingsUpdateCard
        ambientBlurTarget={ambientBlurTarget}
        isLightTheme={isLightTheme}
        colors={colors}
        styles={styles}
        appUpdate={appUpdate}
      />
    </ScrollView>
  );
}
