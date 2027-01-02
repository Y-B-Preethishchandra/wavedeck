import React, { type ComponentRef, type RefObject } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { Directory } from 'expo-file-system';
import { type ThemeColors } from '../../constants/theme';
import { type MusicStyles } from '../../styles/music/musicStyles';
import { DockIcon } from '../common/DockIcon';
import GlassSurface from '../common/GlassSurface';
import Pressable from '../common/TVFocusablePressable';

interface MusicSettingsImportCardProps {
  ambientBlurTarget?: RefObject<ComponentRef<typeof View> | null>;
  notice: string;
  isLightTheme: boolean;
  isImporting: boolean;
  isLoading: boolean;
  isScanningDropFolder: boolean;
  importProgress: { processed: number; total: number | null; label: string } | null;
  dropFolderUri: string | null;
  dropFolderScanProgress: { phase: 'scanning' | 'importing'; found: number; processed: number } | null;
  ignoredDropSourcesCount: number;
  colors: ThemeColors;
  styles: MusicStyles;
  onImportSongs: () => void;
  onImportMusicFolder: () => void;
  onCancelMusicImport: () => void;
  onScanExistingMusicFolder: () => void;
  onCancelMusicFolderScan: () => void;
  onChooseDropFolder: () => void;
  onTriggerManualDropFolderScan: () => void;
  onResetIgnoredDropSources: () => void;
}

function getDirectoryDisplayName(uri: string): string {
  try {
    return new Directory(uri).name || uri;
  } catch {
    return uri;
  }
}

export function MusicSettingsImportCard({
  ambientBlurTarget,
  notice,
  isLightTheme,
  isImporting,
  isLoading,
  isScanningDropFolder,
  importProgress,
  dropFolderUri,
  dropFolderScanProgress,
  ignoredDropSourcesCount,
  colors,
  styles,
  onImportSongs,
  onImportMusicFolder,
  onCancelMusicImport,
  onScanExistingMusicFolder,
  onCancelMusicFolderScan,
  onChooseDropFolder,
  onTriggerManualDropFolderScan,
  onResetIgnoredDropSources,
}: MusicSettingsImportCardProps) {
  const importBusy = isImporting || isLoading || isScanningDropFolder;

  return (
    <GlassSurface
      blurTarget={ambientBlurTarget}
      light={isLightTheme}
      contentStyle={styles.settingsCardContent}
      intensity={28}
      style={[styles.settingsCard, styles.settingsImportCard]}
    >
      <Text style={styles.eyebrow}>MUSIC LIBRARY</Text>
      <Text style={styles.settingDescription}>
        Add songs and folders to your library.
      </Text>
      {notice.length > 0 && (
        <Text accessibilityRole="alert" style={styles.addMenuStatus}>
          {notice}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add music from files"
        accessibilityState={{ disabled: importBusy }}
        disabled={importBusy}
        onPress={onImportSongs}
        style={({ pressed }) => [
          styles.addMenuOption,
          pressed && styles.buttonPressed,
          importBusy && styles.buttonDisabled,
        ]}
      >
        <DockIcon name="files" color={colors.accent} />
        <Text style={styles.addMenuOptionText}>
          {isImporting ? 'Adding music…' : 'Add music from files'}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a music folder"
        accessibilityState={{ disabled: importBusy }}
        disabled={importBusy}
        onPress={onImportMusicFolder}
        style={({ pressed }) => [
          styles.addMenuOption,
          pressed && styles.buttonPressed,
          importBusy && styles.buttonDisabled,
        ]}
      >
        <DockIcon name="folder" color={colors.accent} />
        <Text style={styles.addMenuOptionText}>Import a music folder</Text>
      </Pressable>
      {isImporting && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop music import"
          onPress={onCancelMusicImport}
          style={({ pressed }) => [
            styles.addMenuOption,
            pressed && styles.buttonPressed,
          ]}
        >
          <View style={styles.scanButtonContent}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={styles.addMenuOptionText}>
              Stop {importProgress?.label.toLowerCase() ?? 'import'}
              {importProgress
                ? importProgress.total !== null
                  ? ` · ${importProgress.processed} of ${importProgress.total}`
                  : ` · ${importProgress.processed} added`
                : ''}
            </Text>
          </View>
        </Pressable>
      )}
      {Platform.OS !== 'web' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan existing folder for music without copying"
          accessibilityState={{ disabled: importBusy }}
          disabled={importBusy}
          onPress={onScanExistingMusicFolder}
          style={({ pressed }) => [
            styles.addMenuOption,
            pressed && styles.buttonPressed,
            importBusy && styles.buttonDisabled,
          ]}
        >
          <DockIcon name="folder" color={colors.accent} />
          <View style={styles.settingCopy}>
            <Text style={styles.addMenuOptionText}>
              Scan existing folder for music
            </Text>
            <Text style={styles.settingDescription}>
              Add tracks without copying audio into WaveDeck.
            </Text>
          </View>
        </Pressable>
      )}
      {isScanningDropFolder && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop music folder scan"
          onPress={onCancelMusicFolderScan}
          style={({ pressed }) => [
            styles.addMenuOption,
            pressed && styles.buttonPressed,
          ]}
        >
          <View style={styles.scanButtonContent}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={styles.addMenuOptionText}>
              Stop scanning
              {dropFolderScanProgress
                ? ` · ${dropFolderScanProgress.found} found`
                : ''}
            </Text>
          </View>
        </Pressable>
      )}
      {Platform.OS === 'android' && (
        <>
          <View style={styles.addMenuDivider} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={dropFolderUri ? 'Change music folder' : 'Set music folder'}
            accessibilityState={{ disabled: importBusy }}
            disabled={importBusy}
            onPress={onChooseDropFolder}
            style={({ pressed }) => [
              styles.addMenuOption,
              pressed && styles.buttonPressed,
              importBusy && styles.buttonDisabled,
            ]}
          >
            <DockIcon name="folder" color={colors.accent} />
            <Text style={styles.addMenuOptionText}>
              {dropFolderUri ? 'Change music folder' : 'Set music folder'}
            </Text>
          </Pressable>
          {dropFolderUri && (
            <>
              <Text numberOfLines={1} style={styles.addMenuStatus}>
                {isScanningDropFolder
                  ? dropFolderScanProgress?.phase === 'importing'
                    ? `Adding songs · ${dropFolderScanProgress.processed} of ${dropFolderScanProgress.found}`
                    : dropFolderScanProgress
                      ? `Scanning folder · ${dropFolderScanProgress.found} new ${
                          dropFolderScanProgress.found === 1
                            ? 'audio file'
                            : 'audio files'
                        } found`
                      : 'Scanning folder…'
                  : `Connected · ${getDirectoryDisplayName(dropFolderUri)}`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Scan music folder now"
                accessibilityState={{ disabled: importBusy }}
                disabled={importBusy}
                onPress={onTriggerManualDropFolderScan}
                style={({ pressed }) => [
                  styles.addMenuOption,
                  pressed && styles.buttonPressed,
                  importBusy && styles.buttonDisabled,
                ]}
              >
                {isScanningDropFolder ? (
                  <View style={styles.scanButtonContent}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    <Text style={styles.addMenuOptionText}>
                      {dropFolderScanProgress?.phase === 'importing'
                        ? 'Adding songs…'
                        : 'Scanning…'}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.addMenuOptionText}>Scan folder now</Text>
                )}
              </Pressable>
              {ignoredDropSourcesCount > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Reset ${ignoredDropSourcesCount} ignored folder songs`}
                  disabled={importBusy}
                  onPress={onResetIgnoredDropSources}
                  style={({ pressed }) => [
                    styles.addMenuOption,
                    pressed && styles.buttonPressed,
                    importBusy && styles.buttonDisabled,
                  ]}
                >
                  <Text style={styles.addMenuOptionText}>
                    Reset {ignoredDropSourcesCount} ignored folder{' '}
                    {ignoredDropSourcesCount === 1 ? 'song' : 'songs'}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </>
      )}
    </GlassSurface>
  );
}
