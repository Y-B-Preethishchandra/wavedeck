import React, { type ComponentRef, type RefObject } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { type ThemeColors } from '../../constants/theme';
import { type UseAppUpdateResult } from '../../hooks/useAppUpdate';
import { type MusicStyles } from '../../styles/music/musicStyles';
import { compareVersions, formatBytes } from '../../utils/appUpdate';
import GlassSurface from '../common/GlassSurface';
import { InAppStatusNotice } from '../common/InAppNotification';
import Pressable from '../common/TVFocusablePressable';

interface MusicSettingsUpdateCardProps {
  ambientBlurTarget?: RefObject<ComponentRef<typeof View> | null>;
  isLightTheme: boolean;
  colors: ThemeColors;
  styles: MusicStyles;
  appUpdate: UseAppUpdateResult;
}

export function MusicSettingsUpdateCard({
  ambientBlurTarget,
  isLightTheme,
  colors,
  styles,
  appUpdate,
}: MusicSettingsUpdateCardProps) {
  const {
    status,
    currentVersion,
    release,
    asset,
    progress,
    downloadedFileUri,
    downloadedFileLabel,
    storedUpdateSizeBytes,
    storedUpdateCount,
    errorMessage,
    checkForUpdate,
    downloadAndApplyUpdate,
    installDownloadedUpdate,
    shareDownloadedIpa,
    deleteDownloadedUpdate,
    cancelDownload,
    openReleasePage,
  } = appUpdate;

  const isChecking = status === 'checking';
  const isDownloading = status === 'downloading';
  const isInstalling = status === 'installing';
  const isBusy = isChecking || isDownloading || isInstalling;
  const hasStoredUpdateFile =
    Platform.OS !== 'web' && (status === 'downloaded' || storedUpdateCount > 0);
  const storedSizeLabel =
    storedUpdateSizeBytes > 0 ? ` (${formatBytes(storedUpdateSizeBytes)})` : '';
  const hasNewerRelease =
    release !== null && compareVersions(release.version, currentVersion) > 0;
  const canDownloadUpdate =
    Platform.OS !== 'web' &&
    asset !== null &&
    (status === 'available' ||
      (status === 'error' && hasNewerRelease && downloadedFileUri === null));

  const progressRatio =
    progress && progress.totalBytes > 0
      ? Math.max(0, Math.min(1, progress.bytesWritten / progress.totalBytes))
      : null;

  let statusDescription = 'Check GitHub Releases for a newer version of WaveDeck.';
  if (isChecking) {
    statusDescription = 'Checking GitHub Releases for updates…';
  } else if (status === 'upToDate' && release) {
    statusDescription = `You are on the latest release (${release.tagName}).`;
  } else if (status === 'available' && release) {
    const sizeSuffix = asset && asset.size > 0 ? ` · ${formatBytes(asset.size)}` : '';
    if (Platform.OS === 'android') {
      statusDescription = asset
        ? `New release ${release.tagName} is available${sizeSuffix}. Download the APK to update.`
        : `New release ${release.tagName} is available, but no APK asset was attached.`;
    } else if (Platform.OS === 'ios') {
      statusDescription = asset
        ? `New release ${release.tagName} is available${sizeSuffix}. Download the IPA to your Downloads folder.`
        : `New release ${release.tagName} is available, but no IPA asset was attached.`;
    } else {
      statusDescription = `New release ${release.tagName} is available on GitHub.`;
    }
  } else if (isDownloading) {
    const written = Math.max(0, progress?.bytesWritten ?? 0);
    const total = progress?.totalBytes ?? -1;
    const downloadedStr = formatBytes(written);
    const totalStr = total > 0 ? ` / ${formatBytes(total)}` : '';
    const pctValue =
      progressRatio !== null
        ? written >= total
          ? 100
          : Math.min(99, Math.floor(progressRatio * 100))
        : null;
    const pctStr = pctValue !== null ? ` (${pctValue}%)` : '';
    statusDescription = `Downloading ${asset?.name ?? 'update'}… ${downloadedStr}${totalStr}${pctStr}`;
  } else if (isInstalling) {
    statusDescription = 'Opening Android package installer…';
  } else if (status === 'downloaded') {
    const downloadedSizeSuffix =
      progress && progress.bytesWritten > 0
        ? ` (${formatBytes(progress.bytesWritten)})`
        : storedSizeLabel;
    if (Platform.OS === 'android') {
      statusDescription = `${downloadedFileLabel ?? 'WaveDeck.apk'} downloaded${downloadedSizeSuffix}. Tap Install update if the installer did not open.`;
    } else {
      statusDescription = `Downloaded${downloadedSizeSuffix} to ${downloadedFileLabel ?? 'Files › On My iPhone › WaveDeck › Downloads'}.`;
    }
  } else if (status === 'error') {
    statusDescription = 'Could not complete update.';
  }

  return (
    <GlassSurface
      blurTarget={ambientBlurTarget}
      light={isLightTheme}
      contentStyle={styles.settingsCardContent}
      intensity={28}
      style={[styles.settingsCard, styles.settingsImportCard]}
    >
      <Text style={styles.eyebrow}>APP UPDATES</Text>
      <View style={styles.settingRow}>
        <View style={styles.settingCopy}>
          <Text style={styles.settingTitle}>WaveDeck v{currentVersion}</Text>
          <Text style={styles.settingDescription}>{statusDescription}</Text>
        </View>
      </View>

      {release && (status === 'available' || status === 'downloaded') && release.body.length > 0 && (
        <Text numberOfLines={4} style={[styles.settingsNote, localStyles.releaseNotes]}>
          {release.body}
        </Text>
      )}

      {hasStoredUpdateFile && status !== 'downloaded' && !isDownloading && (
        <Text style={[styles.settingsNote, localStyles.releaseNotes]}>
          {storedUpdateCount === 1
            ? `Downloaded update file on disk${storedSizeLabel}.`
            : `${storedUpdateCount} downloaded update files on disk${storedSizeLabel}.`}
        </Text>
      )}

      {errorMessage && (
        <InAppStatusNotice
          blurTarget={ambientBlurTarget}
          colors={colors}
          isLightTheme={isLightTheme}
          message={errorMessage}
          style={localStyles.errorNote}
          tone="error"
        />
      )}

      {isDownloading && (
        <View style={[localStyles.progressTrack, { backgroundColor: colors.controlBorder }]}>
          <View
            style={[
              localStyles.progressFill,
              {
                backgroundColor: colors.accent,
                width: progressRatio !== null ? `${Math.round(progressRatio * 100)}%` : '35%',
              },
            ]}
          />
        </View>
      )}

      <View style={localStyles.actionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Check for update"
          accessibilityState={{ disabled: isBusy }}
          disabled={isBusy}
          onPress={() => void checkForUpdate()}
          style={({ pressed }) => [
            styles.aiRetryButton,
            pressed && styles.buttonPressed,
            isBusy && styles.buttonDisabled,
          ]}
        >
          <View style={styles.scanButtonContent}>
            {isChecking && <ActivityIndicator size="small" color={colors.accent} />}
            <Text style={styles.aiRetryButtonText}>
              {isChecking ? 'Checking…' : release ? 'Check again' : 'Check for update'}
            </Text>
          </View>
        </Pressable>

        {canDownloadUpdate && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              Platform.OS === 'android'
                ? 'Download and install update'
                : 'Download IPA to Downloads'
            }
            onPress={() => void downloadAndApplyUpdate()}
            style={({ pressed }) => [
              localStyles.primaryButton,
              { backgroundColor: colors.accent },
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={[localStyles.primaryButtonText, { color: colors.ink }]}>
              {status === 'error'
                ? 'Retry download'
                : Platform.OS === 'android'
                  ? 'Download & update'
                  : 'Download IPA'}
            </Text>
          </Pressable>
        )}

        {isDownloading && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel update download"
            onPress={cancelDownload}
            style={({ pressed }) => [
              styles.aiRetryButton,
              pressed && styles.buttonPressed,
            ]}
          >
            <View style={styles.scanButtonContent}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={styles.aiRetryButtonText}>Cancel</Text>
            </View>
          </Pressable>
        )}

        {status === 'downloaded' && Platform.OS === 'android' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Install downloaded update"
            onPress={() => void installDownloadedUpdate()}
            style={({ pressed }) => [
              localStyles.primaryButton,
              { backgroundColor: colors.accent },
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={[localStyles.primaryButtonText, { color: colors.ink }]}>
              Install update
            </Text>
          </Pressable>
        )}

        {status === 'downloaded' && Platform.OS === 'ios' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save IPA to Files or share"
            onPress={() => void shareDownloadedIpa()}
            style={({ pressed }) => [
              localStyles.primaryButton,
              { backgroundColor: colors.accent },
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={[localStyles.primaryButtonText, { color: colors.ink }]}>
              Save to Files / Share
            </Text>
          </Pressable>
        )}

        {hasStoredUpdateFile && !isDownloading && !isInstalling && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete downloaded update file${storedSizeLabel}`}
            onPress={() => void deleteDownloadedUpdate()}
            style={({ pressed }) => [
              localStyles.deleteButton,
              {
                backgroundColor: colors.errorSurface,
                borderColor: colors.error,
              },
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={[localStyles.deleteButtonText, { color: colors.error }]}>
              Delete update file{storedSizeLabel}
            </Text>
          </Pressable>
        )}

        {(release || status === 'error') && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open GitHub releases"
            onPress={() => void openReleasePage()}
            style={({ pressed }) => [
              styles.filterChip,
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={styles.filterChipText}>GitHub Releases</Text>
          </Pressable>
        )}
      </View>
    </GlassSurface>
  );
}

const localStyles = StyleSheet.create({
  releaseNotes: {
    marginTop: 2,
    marginBottom: 10,
  },
  errorNote: {
    marginTop: 2,
    marginBottom: 10,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: 12,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  primaryButtonText: {
    fontSize: 11,
    fontWeight: '800',
  },
  deleteButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  deleteButtonText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
