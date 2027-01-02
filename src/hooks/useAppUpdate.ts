import Constants from 'expo-constants';
import { Directory, DownloadTask, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Share } from 'react-native';
import packageJson from '../../package.json';
import {
  GITHUB_RELEASES_PAGE_URL,
  type GitHubReleaseAsset,
  type GitHubReleaseInfo,
  checkForGitHubUpdate,
  compareVersions,
  normalizeVersionTag,
  sanitizeDownloadFilename,
} from '../utils/appUpdate';
import { errorMessage } from '../utils/music/musicUtils';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'upToDate'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export interface DownloadProgressState {
  bytesWritten: number;
  totalBytes: number;
}

export interface UseAppUpdateResult {
  status: AppUpdateStatus;
  currentVersion: string;
  release: GitHubReleaseInfo | null;
  asset: GitHubReleaseAsset | null;
  progress: DownloadProgressState | null;
  downloadedFileUri: string | null;
  downloadedFileLabel: string | null;
  errorMessage: string | null;
  lastCheckedAt: number | null;
  checkForUpdate: () => Promise<void>;
  downloadAndApplyUpdate: () => Promise<void>;
  installDownloadedUpdate: () => Promise<void>;
  shareDownloadedIpa: () => Promise<void>;
  cancelDownload: () => void;
  openReleasePage: () => Promise<void>;
}

const ANDROID_APK_MIME_TYPE = 'application/vnd.android.package-archive';

function resolveCurrentAppVersion(): string {
  const releaseTag = process.env.EXPO_PUBLIC_RELEASE_TAG;
  if (typeof releaseTag === 'string' && releaseTag.trim().length > 0) {
    return normalizeVersionTag(releaseTag);
  }
  const expoVersion = Constants.expoConfig?.version;
  if (typeof expoVersion === 'string' && expoVersion.trim().length > 0) {
    return normalizeVersionTag(expoVersion);
  }
  if (typeof packageJson.version === 'string' && packageJson.version.trim().length > 0) {
    return normalizeVersionTag(packageJson.version);
  }
  return '1.0.0';
}

function isCancellationError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    const record = error as { name?: unknown; message?: unknown };
    if (record.name === 'AbortError') return true;
    if (
      typeof record.message === 'string' &&
      /cancel|abort/i.test(record.message)
    ) {
      return true;
    }
  }
  return false;
}

interface UseAppUpdateParams {
  setNotice?: (message: string) => void;
}

/**
 * Checks GitHub Releases for newer WaveDeck versions and handles platform-specific
 * update delivery (APK download & install on Android; IPA download to Files/Downloads on iOS).
 */
export function useAppUpdate({ setNotice }: UseAppUpdateParams = {}): UseAppUpdateResult {
  const currentVersion = resolveCurrentAppVersion();
  const [status, setStatus] = useState<AppUpdateStatus>('idle');
  const [release, setRelease] = useState<GitHubReleaseInfo | null>(null);
  const [asset, setAsset] = useState<GitHubReleaseAsset | null>(null);
  const [progress, setProgress] = useState<DownloadProgressState | null>(null);
  const [downloadedFileUri, setDownloadedFileUri] = useState<string | null>(null);
  const [downloadedFileLabel, setDownloadedFileLabel] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);

  const isMountedRef = useRef(true);
  const statusRef = useRef<AppUpdateStatus>('idle');
  const checkAbortRef = useRef<AbortController | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const downloadTaskRef = useRef<DownloadTask | null>(null);
  const userCancelledDownloadRef = useRef(false);

  const updateStatus = useCallback((next: AppUpdateStatus) => {
    statusRef.current = next;
    if (isMountedRef.current) {
      setStatus(next);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      checkAbortRef.current?.abort();
      userCancelledDownloadRef.current = true;
      downloadAbortRef.current?.abort();
      downloadTaskRef.current?.cancel();
      downloadTaskRef.current = null;
    };
  }, []);

  const checkForUpdate = useCallback(async () => {
    if (
      statusRef.current === 'checking' ||
      statusRef.current === 'downloading' ||
      statusRef.current === 'installing'
    ) {
      return;
    }

    checkAbortRef.current?.abort();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    checkAbortRef.current = controller;

    updateStatus('checking');
    setUpdateError(null);

    try {
      const result = await checkForGitHubUpdate(currentVersion, Platform.OS, {
        signal: controller?.signal,
      });
      if (!isMountedRef.current || controller?.signal.aborted) return;

      const sameDownloadedRelease =
        release?.tagName === result.release.tagName &&
        downloadedFileUri !== null &&
        Platform.OS !== 'web' &&
        new File(downloadedFileUri).exists;

      setRelease(result.release);
      setAsset(result.asset);
      setLastCheckedAt(Date.now());
      if (!sameDownloadedRelease) {
        setDownloadedFileUri(null);
        setDownloadedFileLabel(null);
        setProgress(null);
      }

      if (result.status === 'updateAvailable') {
        updateStatus(sameDownloadedRelease ? 'downloaded' : 'available');
        setNotice?.(`Update available: ${result.release.tagName}`);
      } else {
        updateStatus('upToDate');
        setNotice?.(`WaveDeck is up to date (v${result.currentVersion}).`);
      }
    } catch (error) {
      if (!isMountedRef.current || controller?.signal.aborted || isCancellationError(error)) {
        return;
      }
      const msg = errorMessage(error);
      updateStatus('error');
      setUpdateError(msg);
      setNotice?.(`Update check failed: ${msg}`);
    } finally {
      if (checkAbortRef.current === controller) {
        checkAbortRef.current = null;
      }
    }
  }, [currentVersion, downloadedFileUri, release, setNotice, updateStatus]);

  const installApkFile = useCallback(
    async (apkFile: File) => {
      if (Platform.OS !== 'android') return;
      updateStatus('installing');
      setUpdateError(null);
      try {
        await apkFile.preview({ mimeType: ANDROID_APK_MIME_TYPE });
        if (!isMountedRef.current) return;
        updateStatus('downloaded');
        setNotice?.('Android installer opened. Follow the prompt to update WaveDeck.');
      } catch (error) {
        if (!isMountedRef.current) return;
        const msg = errorMessage(error);
        updateStatus('downloaded');
        setUpdateError(
          `Could not open Android installer: ${msg}. Ensure "Install unknown apps" is allowed for WaveDeck.`,
        );
        setNotice?.(`Could not open installer: ${msg}`);
      }
    },
    [setNotice, updateStatus],
  );

  const installDownloadedUpdate = useCallback(async () => {
    if (
      Platform.OS !== 'android' ||
      !downloadedFileUri ||
      statusRef.current === 'installing' ||
      statusRef.current === 'downloading'
    ) {
      return;
    }
    const apkFile = new File(downloadedFileUri);
    if (!apkFile.exists) {
      updateStatus(
        release && compareVersions(release.version, currentVersion) > 0 ? 'available' : 'idle',
      );
      setDownloadedFileUri(null);
      setDownloadedFileLabel(null);
      setUpdateError('Downloaded APK was cleared from cache. Download it again.');
      return;
    }
    await installApkFile(apkFile);
  }, [currentVersion, downloadedFileUri, installApkFile, release, updateStatus]);

  const shareDownloadedIpa = useCallback(async () => {
    if (Platform.OS !== 'ios' || !downloadedFileUri) return;
    try {
      await Share.share({
        url: downloadedFileUri,
        title: downloadedFileLabel ?? 'WaveDeck.ipa',
      });
    } catch (error) {
      const msg = errorMessage(error);
      setNotice?.(`Could not share IPA: ${msg}`);
    }
  }, [downloadedFileLabel, downloadedFileUri, setNotice]);

  const openReleasePage = useCallback(async () => {
    const url = release?.htmlUrl ?? GITHUB_RELEASES_PAGE_URL;
    try {
      await Linking.openURL(url);
    } catch (error) {
      setNotice?.(`Could not open release page: ${errorMessage(error)}`);
    }
  }, [release?.htmlUrl, setNotice]);

  const cancelDownload = useCallback(() => {
    userCancelledDownloadRef.current = true;
    downloadAbortRef.current?.abort();
    downloadTaskRef.current?.cancel();
  }, []);

  const downloadAndApplyUpdate = useCallback(async () => {
    if (
      !release ||
      statusRef.current === 'downloading' ||
      statusRef.current === 'installing' ||
      statusRef.current === 'checking'
    ) {
      return;
    }

    if (Platform.OS === 'web') {
      await openReleasePage();
      return;
    }

    if (!asset) {
      const platformLabel = Platform.OS === 'android' ? 'APK' : 'IPA';
      const msg = `Release ${release.tagName} does not include an ${platformLabel} asset.`;
      updateStatus('error');
      setUpdateError(msg);
      setNotice?.(msg);
      return;
    }

    userCancelledDownloadRef.current = false;
    downloadAbortRef.current?.abort();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    downloadAbortRef.current = controller;

    updateStatus('downloading');
    setUpdateError(null);
    setProgress({ bytesWritten: 0, totalBytes: asset.size || -1 });

    let destinationFile: File | null = null;
    let task: DownloadTask | null = null;

    try {
      let targetDir: Directory;
      let fallbackName: string;
      let savedLabel: string;

      if (Platform.OS === 'android') {
        targetDir = Paths.cache;
        fallbackName = `WaveDeck-${release.version || 'update'}.apk`;
        savedLabel = sanitizeDownloadFilename(asset.name, fallbackName);
      } else {
        targetDir = new Directory(Paths.document, 'Downloads');
        if (!targetDir.exists) {
          targetDir.create({ intermediates: true, idempotent: true });
        }
        fallbackName = `WaveDeck-${release.version || 'update'}.ipa`;
        const cleanName = sanitizeDownloadFilename(asset.name, fallbackName);
        savedLabel = `Files › On My iPhone › WaveDeck › Downloads › ${cleanName}`;
      }

      const fileName = sanitizeDownloadFilename(asset.name, fallbackName);
      destinationFile = new File(targetDir, fileName);
      if (destinationFile.exists) {
        destinationFile.delete();
      }

      task = File.createDownloadTask(asset.browserDownloadUrl, destinationFile, {
        headers: {
          'User-Agent': `WaveDeck/${currentVersion}`,
        },
        ...(Platform.OS === 'ios' ? { sessionType: 'foreground' as const } : {}),
        signal: controller?.signal,
        onProgress: ({ bytesWritten, totalBytes }) => {
          if (!isMountedRef.current) return;
          setProgress({
            bytesWritten,
            totalBytes: totalBytes > 0 ? totalBytes : asset.size || -1,
          });
        },
      });
      downloadTaskRef.current = task;

      const downloaded = await task.downloadAsync();
      if (!isMountedRef.current) return;
      if (!downloaded || !downloaded.exists || downloaded.size <= 0) {
        throw new Error('Downloaded update file is empty or missing.');
      }

      setDownloadedFileUri(downloaded.uri);
      setDownloadedFileLabel(savedLabel);
      setProgress({ bytesWritten: downloaded.size, totalBytes: downloaded.size });

      if (Platform.OS === 'android') {
        updateStatus('downloaded');
        await installApkFile(downloaded);
      } else {
        updateStatus('downloaded');
        setNotice?.(`Downloaded ${fileName} to WaveDeck/Downloads in the Files app.`);
      }
    } catch (error) {
      if (destinationFile?.exists) {
        try {
          destinationFile.delete();
        } catch {
          // Best-effort cleanup of incomplete download.
        }
      }
      if (!isMountedRef.current) return;
      if (userCancelledDownloadRef.current || isCancellationError(error)) {
        updateStatus('available');
        setProgress(null);
        setNotice?.('Update download canceled.');
        return;
      }
      const msg = errorMessage(error);
      updateStatus('error');
      setUpdateError(msg);
      setNotice?.(`Update download failed: ${msg}`);
    } finally {
      if (downloadTaskRef.current === task) {
        downloadTaskRef.current = null;
      }
      task?.release();
      if (downloadAbortRef.current === controller) {
        downloadAbortRef.current = null;
      }
    }
  }, [asset, currentVersion, installApkFile, openReleasePage, release, setNotice, updateStatus]);

  return {
    status,
    currentVersion,
    release,
    asset,
    progress,
    downloadedFileUri,
    downloadedFileLabel,
    errorMessage: updateError,
    lastCheckedAt,
    checkForUpdate,
    downloadAndApplyUpdate,
    installDownloadedUpdate,
    shareDownloadedIpa,
    cancelDownload,
    openReleasePage,
  };
}
