import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { DROP_FOLDER_KEY, IGNORED_DROP_SOURCES_KEY } from '../../constants/music';
import { type ImportAudioAsset, type Track } from '../../types/music';
import { formatDirectoryScanWarning } from '../../utils/music/importHelpers';
import { type ImportAudioFilesResult } from '../../utils/music/musicImportPipeline';
import { errorMessage, isPickerCancelled } from '../../utils/music/musicUtils';

interface UseMusicDropFolderParams {
  isLoading: boolean;
  isImporting: boolean;
  isImportingRef: React.RefObject<boolean>;
  tracksRef: React.RefObject<Track[]>;
  trackSourceIndexRef: React.RefObject<{
    knownSourceUris: Set<string>;
    tracksBySourceUri: Map<string, Track>;
  }>;
  isPickingSystemMediaRef: React.RefObject<boolean>;
  importAudioFiles: (
    assets: ImportAudioAsset[],
    source: 'files' | 'folder',
    cleanup: { copiedFiles: File[]; savedWebFiles: string[]; createdWebUrls: string[] },
    options?: {
      showNotice?: boolean;
      copyToAppStorage?: boolean;
      deferMetadata?: boolean;
      onProgress?: (processed: number, total: number) => void;
    },
  ) => Promise<ImportAudioFilesResult>;
  scanDirectoryInBatches: (params: {
    root: Directory;
    shouldSkipUri?: (uri: string) => boolean;
    shouldStop: () => boolean;
    skipIosInternalFolders?: boolean;
    onFound?: () => void;
    onBatch: (batch: ImportAudioAsset[]) => Promise<void>;
  }) => Promise<{ directoryScanFailures: number; firstDirectoryScanError: string }>;
  setNotice: (message: string) => void;
}

export function useMusicDropFolder({
  isLoading,
  isImporting,
  isImportingRef,
  tracksRef,
  trackSourceIndexRef,
  isPickingSystemMediaRef,
  importAudioFiles,
  scanDirectoryInBatches,
  setNotice,
}: UseMusicDropFolderParams) {
  const [dropFolderUri, setDropFolderUri] = useState<string | null>(null);
  const [dropFolderReady, setDropFolderReady] = useState(false);
  const [ignoredDropSources, setIgnoredDropSources] = useState<string[]>([]);
  const ignoredDropSourcesRef = useRef<string[]>([]);
  const [isScanningDropFolder, setIsScanningDropFolder] = useState(false);
  const [dropFolderScanProgress, setDropFolderScanProgress] = useState<{
    phase: 'scanning' | 'importing';
    found: number;
    processed: number;
  } | null>(null);
  const [dropFolderScanRequest, setDropFolderScanRequest] = useState(0);

  const manualDropFolderScanPendingRef = useRef(false);
  const cancelMusicFolderScanRef = useRef(false);
  const dropFolderScanLockRef = useRef(false);
  const dropFolderScanQueuedRef = useRef(false);

  useEffect(() => {
    ignoredDropSourcesRef.current = ignoredDropSources;
  }, [ignoredDropSources]);

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(DROP_FOLDER_KEY),
      AsyncStorage.getItem(IGNORED_DROP_SOURCES_KEY),
    ])
      .then(([savedUri, savedIgnoredSources]) => {
        if (active && savedUri) setDropFolderUri(savedUri);
        if (savedIgnoredSources) {
          const parsed: unknown = JSON.parse(savedIgnoredSources);
          if (!Array.isArray(parsed) || !parsed.every((source) => typeof source === 'string')) {
            throw new Error('The saved ignored music files could not be read.');
          }
          if (active) {
            ignoredDropSourcesRef.current = parsed;
            setIgnoredDropSources(parsed);
          }
        }
      })
      .catch((error: unknown) => {
        if (active) setNotice(`Could not load music drop folder settings: ${errorMessage(error)}`);
      })
      .finally(() => {
        if (active) setDropFolderReady(true);
      });
    return () => {
      active = false;
    };
  }, [setNotice]);

  const requestDropFolderScan = useCallback(() => {
    if (!dropFolderScanLockRef.current && !isImportingRef.current) {
      setDropFolderScanRequest((request) => request + 1);
    } else {
      dropFolderScanQueuedRef.current = true;
    }
  }, [isImportingRef]);

  useEffect(() => {
    if (!isImporting && dropFolderScanQueuedRef.current && !dropFolderScanLockRef.current) {
      dropFolderScanQueuedRef.current = false;
      setDropFolderScanRequest((request) => request + 1);
    }
  }, [isImporting]);

  const triggerManualDropFolderScan = useCallback(() => {
    manualDropFolderScanPendingRef.current = true;
    setDropFolderScanProgress({ phase: 'scanning', found: 0, processed: 0 });
    setDropFolderScanRequest((request) => request + 1);
  }, []);

  const addIgnoredDropSources = useCallback(async (sourceUris: string[]) => {
    const ignoredSources = [...new Set([...ignoredDropSourcesRef.current, ...sourceUris])];
    await AsyncStorage.setItem(IGNORED_DROP_SOURCES_KEY, JSON.stringify(ignoredSources));
    ignoredDropSourcesRef.current = ignoredSources;
    setIgnoredDropSources(ignoredSources);
  }, []);

  const resetIgnoredDropSources = useCallback(() => {
    void AsyncStorage.removeItem(IGNORED_DROP_SOURCES_KEY)
      .then(() => {
        ignoredDropSourcesRef.current = [];
        setIgnoredDropSources([]);
        setNotice('Cleared ignored drop-folder tracks. Scan folder now to re-import removed files.');
      })
      .catch((error: unknown) => {
        setNotice(`Could not clear ignored folder tracks: ${errorMessage(error)}`);
      });
  }, [setNotice]);

  const cancelMusicFolderScan = useCallback(() => {
    cancelMusicFolderScanRef.current = true;
    setNotice('Stopping the scan after the current batch…');
  }, [setNotice]);

  const executeDirectoryScan = useCallback(
    async ({
      root,
      copyToAppStorage,
      skipIosInternalFolders,
      reportProgress,
      knownUris,
      isStillActive,
    }: {
      root: Directory;
      copyToAppStorage: boolean;
      skipIosInternalFolders: boolean;
      reportProgress: boolean;
      knownUris: Set<string>;
      isStillActive: () => boolean;
    }) => {
      let importedCount = 0;
      let failedCount = 0;
      let firstImportError = '';
      const scanMeta = await scanDirectoryInBatches({
        root,
        skipIosInternalFolders,
        shouldSkipUri: (uri) => {
          if (knownUris.has(uri)) return true;
          knownUris.add(uri);
          return false;
        },
        shouldStop: () => !isStillActive() || cancelMusicFolderScanRef.current,
        onFound: () => {
          if (reportProgress && isStillActive()) {
            setDropFolderScanProgress((progress) =>
              progress ? { ...progress, found: progress.found + 1 } : progress,
            );
          }
        },
        onBatch: async (batch) => {
          const cleanup = {
            copiedFiles: [] as File[],
            savedWebFiles: [] as string[],
            createdWebUrls: [] as string[],
          };
          let reportedInBatch = 0;
          try {
            const result = await importAudioFiles(batch, 'folder', cleanup, {
              copyToAppStorage,
              showNotice: false,
              deferMetadata: true,
              onProgress: () => {
                reportedInBatch += 1;
                if (reportProgress && isStillActive()) {
                  setDropFolderScanProgress((progress) =>
                    progress
                      ? { ...progress, phase: 'importing', processed: progress.processed + 1 }
                      : progress,
                  );
                }
              },
            });
            importedCount += result.importedCount;
            failedCount += result.failedCount;
            firstImportError ||= result.firstImportError;
          } catch (error) {
            failedCount += batch.length;
            firstImportError ||= errorMessage(error);
            for (const file of cleanup.copiedFiles) {
              if (!file.exists) continue;
              try {
                file.delete();
              } catch (cleanupError) {
                console.warn(`Could not clean up ${file.name}: ${errorMessage(cleanupError)}`);
              }
            }
          } finally {
            if (reportProgress && isStillActive()) {
              const unreported = batch.length - reportedInBatch;
              setDropFolderScanProgress((progress) =>
                progress
                  ? {
                      ...progress,
                      phase: 'scanning',
                      processed: progress.processed + Math.max(0, unreported),
                    }
                  : progress,
              );
            }
          }
        },
      });
      return {
        importedCount,
        failedCount,
        firstImportError,
        scanWarning: formatDirectoryScanWarning(
          scanMeta.directoryScanFailures,
          scanMeta.firstDirectoryScanError,
        ),
        directoryScanFailures: scanMeta.directoryScanFailures,
      };
    },
    [importAudioFiles, scanDirectoryInBatches],
  );

  const scanExistingMusicFolder = useCallback(async () => {
    if (dropFolderScanLockRef.current || isImportingRef.current) {
      setNotice('An import or folder scan is already running.');
      return;
    }
    try {
      isPickingSystemMediaRef.current = true;
      let selectedDirectory: Directory;
      try {
        selectedDirectory = await Directory.pickDirectoryAsync();
      } finally {
        isPickingSystemMediaRef.current = false;
      }
      if (dropFolderScanLockRef.current || isImportingRef.current) {
        setNotice('An import or folder scan is already running.');
        return;
      }
      dropFolderScanLockRef.current = true;
      dropFolderScanQueuedRef.current = false;
      cancelMusicFolderScanRef.current = false;
      setIsScanningDropFolder(true);
      setDropFolderScanProgress({ phase: 'scanning', found: 0, processed: 0 });
      setNotice('');

      void (async () => {
        try {
          const knownUris = new Set(
            tracksRef.current
              .filter((track) => !track.unavailable)
              .flatMap((track) => [track.sourceUri, track.uri].filter(Boolean) as string[]),
          );
          const { importedCount, failedCount, firstImportError, scanWarning } =
            await executeDirectoryScan({
              root: selectedDirectory,
              copyToAppStorage: false,
              skipIosInternalFolders: false,
              reportProgress: true,
              knownUris,
              isStillActive: () => true,
            });

          if (importedCount > 0 && ignoredDropSourcesRef.current.length > 0) {
            const { knownSourceUris } = trackSourceIndexRef.current;
            const nextIgnored = ignoredDropSourcesRef.current.filter(
              (uri) => !knownSourceUris.has(uri),
            );
            if (nextIgnored.length !== ignoredDropSourcesRef.current.length) {
              ignoredDropSourcesRef.current = nextIgnored;
              setIgnoredDropSources(nextIgnored);
              void AsyncStorage.setItem(IGNORED_DROP_SOURCES_KEY, JSON.stringify(nextIgnored)).catch(
                (persistError: unknown) => {
                  console.warn(`Could not update ignored music sources: ${errorMessage(persistError)}`);
                },
              );
            }
          }

          if (cancelMusicFolderScanRef.current) {
            setNotice(
              `Folder scan stopped. ${importedCount} ${
                importedCount === 1 ? 'song was' : 'songs were'
              } added${failedCount > 0 ? `; ${failedCount} could not be added${firstImportError ? ` (${firstImportError})` : ''}` : ''}.${scanWarning}`,
            );
          } else if (importedCount > 0 || failedCount > 0) {
            setNotice(
              `${importedCount} ${importedCount === 1 ? 'song was' : 'songs were'} added without copying audio into WaveDeck${
                failedCount > 0 ? `; ${failedCount} could not be added${firstImportError ? ` (${firstImportError})` : ''}` : ''
              }.${scanWarning}`,
            );
          } else {
            setNotice(`Folder scan complete. No new audio files were found.${scanWarning}`);
          }
        } catch (error) {
          setNotice(`Could not scan existing music folder: ${errorMessage(error)}`);
        } finally {
          setIsScanningDropFolder(false);
          setDropFolderScanProgress(null);
          dropFolderScanLockRef.current = false;
          if (dropFolderScanQueuedRef.current) {
            dropFolderScanQueuedRef.current = false;
            setDropFolderScanRequest((request) => request + 1);
          }
        }
      })();
    } catch (error) {
      if (!isPickerCancelled(error)) {
        setNotice(`Could not scan existing music folder: ${errorMessage(error)}`);
      }
    }
  }, [executeDirectoryScan, isImportingRef, isPickingSystemMediaRef, setNotice, trackSourceIndexRef, tracksRef]);

  const chooseDropFolder = useCallback(async () => {
    try {
      isPickingSystemMediaRef.current = true;
      let directory: Directory;
      try {
        directory = await Directory.pickDirectoryAsync(dropFolderUri ?? undefined);
      } finally {
        isPickingSystemMediaRef.current = false;
      }
      await AsyncStorage.setItem(DROP_FOLDER_KEY, directory.uri);
      setDropFolderUri(directory.uri);
      setNotice('Music folder connected. New songs copied there will be added in the background.');
    } catch (error) {
      if (!isPickerCancelled(error)) {
        setNotice(`Could not connect music folder: ${errorMessage(error)}`);
      }
    }
  }, [dropFolderUri, isPickingSystemMediaRef, setNotice]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !dropFolderReady || !dropFolderUri || isLoading) return;
    let watcher: { remove: () => void } | null = null;
    try {
      watcher = new Directory(dropFolderUri).watch(() => requestDropFolderScan(), { debounce: 1_500 });
    } catch {
      watcher = null;
    }
    const interval = setInterval(() => requestDropFolderScan(), 5 * 60_000);
    return () => {
      clearInterval(interval);
      watcher?.remove();
    };
  }, [dropFolderReady, dropFolderUri, isLoading, requestDropFolderScan]);

  useEffect(() => {
    if (Platform.OS === 'web' || isLoading || !dropFolderReady) return;
    if (Platform.OS === 'android' && !dropFolderUri) return;

    const isManualScan = manualDropFolderScanPendingRef.current;
    manualDropFolderScanPendingRef.current = false;
    if (isManualScan) {
      setDropFolderScanProgress({ phase: 'scanning', found: 0, processed: 0 });
    }

    let active = true;
    const scanDropFolder = async () => {
      if (dropFolderScanLockRef.current || isImportingRef.current) {
        if (isManualScan) manualDropFolderScanPendingRef.current = true;
        dropFolderScanQueuedRef.current = true;
        return;
      }
      dropFolderScanLockRef.current = true;
      dropFolderScanQueuedRef.current = false;
      cancelMusicFolderScanRef.current = false;
      setIsScanningDropFolder(true);
      try {
        const root = Platform.OS === 'ios'
          ? new Directory(Paths.document)
          : dropFolderUri
            ? new Directory(dropFolderUri)
            : null;
        if (!root) return;

        const knownUris = new Set([
          ...tracksRef.current.flatMap(
            (track) => [track.sourceUri, track.uri].filter(Boolean) as string[],
          ),
          ...ignoredDropSourcesRef.current,
        ]);
        const {
          importedCount,
          failedCount,
          firstImportError,
          scanWarning,
          directoryScanFailures,
        } = await executeDirectoryScan({
          root,
          copyToAppStorage: true,
          skipIosInternalFolders: true,
          reportProgress: isManualScan,
          knownUris,
          isStillActive: () => active,
        });
        if (!active) return;

        const trimmedWarning = scanWarning.trim();
        if (cancelMusicFolderScanRef.current) {
          setNotice(
            `Folder scan stopped. ${importedCount} ${
              importedCount === 1 ? 'song was' : 'songs were'
            } added${failedCount > 0 ? `; ${failedCount} could not be added${firstImportError ? ` (${firstImportError})` : ''}` : ''}.${trimmedWarning ? ` ${trimmedWarning}` : ''}`,
          );
        } else if (importedCount > 0 || failedCount > 0) {
          setNotice(
            [
              isManualScan ? 'Folder scan complete.' : '',
              importedCount > 0
                ? `${importedCount} new ${importedCount === 1 ? 'song was' : 'songs were'} added from the connected folder.`
                : '',
              failedCount > 0
                ? `${failedCount} ${failedCount === 1 ? 'file could' : 'files could'} not be added${firstImportError ? ` (${firstImportError})` : ''}.`
                : '',
              trimmedWarning,
            ]
              .filter(Boolean)
              .join(' '),
          );
        } else if (isManualScan || directoryScanFailures > 0) {
          setNotice(
            `Folder scan complete. No new audio files were found.${trimmedWarning ? ` ${trimmedWarning}` : ''}`,
          );
        }
      } catch (error) {
        if (active) setNotice(`Could not scan music drop folder: ${errorMessage(error)}`);
      } finally {
        if (active) {
          setIsScanningDropFolder(false);
          if (isManualScan) setDropFolderScanProgress(null);
        }
        dropFolderScanLockRef.current = false;
        if (dropFolderScanQueuedRef.current) {
          dropFolderScanQueuedRef.current = false;
          setDropFolderScanRequest((request) => request + 1);
        }
      }
    };

    void scanDropFolder();
    return () => {
      active = false;
    };
  }, [dropFolderReady, dropFolderScanRequest, dropFolderUri, executeDirectoryScan, isImportingRef, isLoading, setNotice, tracksRef]);

  return {
    dropFolderUri,
    ignoredDropSources,
    isScanningDropFolder,
    dropFolderScanProgress,
    requestDropFolderScan,
    triggerManualDropFolderScan,
    addIgnoredDropSources,
    resetIgnoredDropSources,
    cancelMusicFolderScan,
    scanExistingMusicFolder,
    chooseDropFolder,
  };
}
