import * as DocumentPicker from 'expo-document-picker';
import { Directory, File } from 'expo-file-system';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { MUSIC_SCAN_BATCH_SIZE } from '../../constants/music';
import { type ImportAudioAsset, type Track } from '../../types/music';
import {
  formatDirectoryScanWarning,
  pickWebAudioFolder,
  yieldToUi,
} from '../../utils/music/importHelpers';
import {
  importAudioFilesPipeline,
  scanMusicDirectoryBatches,
  type ImportAudioFilesResult,
} from '../../utils/music/musicImportPipeline';
import {
  errorMessage,
  isAudioAsset,
  isPickerCancelled,
  normalizeImportedFileName,
} from '../../utils/music/musicUtils';

interface UseMusicImportParams {
  tracksRef: React.RefObject<Track[]>;
  trackSourceIndexRef: React.RefObject<{
    knownSourceUris: Set<string>;
    tracksBySourceUri: Map<string, Track>;
  }>;
  isPickingSystemMediaRef: React.RefObject<boolean>;
  makeWebObjectUrl: (blob: Blob) => string;
  revokeWebObjectUrl: (uri: string) => void;
  persistImportedTracks: (importedTracks: Track[]) => Promise<Track[]>;
  enqueueMetadataEnrichment: (items: { track: Track; metadataFile: File | Blob }[]) => void;
  setNotice: (message: string) => void;
}

export function useMusicImport({
  tracksRef,
  trackSourceIndexRef,
  isPickingSystemMediaRef,
  makeWebObjectUrl,
  revokeWebObjectUrl,
  persistImportedTracks,
  enqueueMetadataEnrichment,
  setNotice,
}: UseMusicImportParams) {
  const [isImporting, setIsImporting] = useState(false);
  const isImportingRef = useRef(false);
  const importPickerActiveRef = useRef(false);
  const cancelMusicImportRef = useRef(false);
  const [importProgress, setImportProgress] = useState<{
    processed: number;
    total: number | null;
    label: string;
  } | null>(null);

  const importAudioFiles = useCallback(
    (
      assets: ImportAudioAsset[],
      source: 'files' | 'folder',
      cleanup: { copiedFiles: File[]; savedWebFiles: string[]; createdWebUrls: string[] },
      options?: {
        showNotice?: boolean;
        copyToAppStorage?: boolean;
        deferMetadata?: boolean;
        onProgress?: (processed: number, total: number) => void;
        onEnrichedTracks?: (tracks: Track[]) => void;
      },
    ): Promise<ImportAudioFilesResult> => {
      const { knownSourceUris, tracksBySourceUri } = trackSourceIndexRef.current;
      return importAudioFilesPipeline(
        assets,
        source,
        cleanup,
        {
          knownSourceUris,
          tracksBySourceUri,
          makeWebObjectUrl,
          revokeWebObjectUrl,
          persistImportedTracks,
          enqueueMetadataEnrichment,
          setNotice,
        },
        options,
      );
    },
    [
      enqueueMetadataEnrichment,
      makeWebObjectUrl,
      persistImportedTracks,
      revokeWebObjectUrl,
      setNotice,
      trackSourceIndexRef,
    ],
  );

  const scanDirectoryInBatches = scanMusicDirectoryBatches;

  const cancelMusicImport = useCallback(() => {
    cancelMusicImportRef.current = true;
    setNotice('Stopping the music import after the current batch…');
  }, [setNotice]);

  const runAssetBatchImport = useCallback(
    async (
      selectedAssets: ImportAudioAsset[],
      source: 'files' | 'folder',
      label: string,
    ) => {
      isImportingRef.current = true;
      cancelMusicImportRef.current = false;
      setIsImporting(true);
      setImportProgress({ processed: 0, total: selectedAssets.length, label });

      const cleanup = {
        copiedFiles: [] as File[],
        savedWebFiles: [] as string[],
        createdWebUrls: [] as string[],
      };
      let importedCount = 0;
      let failedCount = 0;
      let firstImportError = '';
      try {
        for (let offset = 0; offset < selectedAssets.length; offset += MUSIC_SCAN_BATCH_SIZE) {
          if (cancelMusicImportRef.current) break;
          const batch = selectedAssets.slice(offset, offset + MUSIC_SCAN_BATCH_SIZE);
          const batchResult = await importAudioFiles(batch, source, cleanup, {
            showNotice: false,
            deferMetadata: true,
            onProgress: (processed) => {
              setImportProgress({
                processed: Math.min(selectedAssets.length, offset + processed),
                total: selectedAssets.length,
                label,
              });
            },
          });
          importedCount += batchResult.importedCount;
          failedCount += batchResult.failedCount;
          firstImportError ||= batchResult.firstImportError;
          await yieldToUi();
        }

        if (cancelMusicImportRef.current) {
          setNotice(
            `${source === 'folder' ? 'Folder import' : 'Import'} stopped. ${importedCount} ${
              importedCount === 1 ? 'song' : 'songs'
            } ${source === 'folder' ? 'imported' : 'added'}.`,
          );
        } else if (importedCount === 0 && failedCount > 0) {
          setNotice(`Could not add songs: ${firstImportError}`);
        } else {
          const baseMessage =
            source === 'folder'
              ? `${importedCount} ${importedCount === 1 ? 'song' : 'songs'} imported from the folder.`
              : importedCount === 1
                ? '1 song added to your offline library.'
                : `${importedCount} songs added to your offline library.`;
          setNotice(
            failedCount > 0
              ? `${baseMessage} ${failedCount} ${
                  failedCount === 1 ? 'file could' : 'files could'
                } not be added${firstImportError ? ` (${firstImportError})` : ''}.`
              : baseMessage,
          );
        }
      } catch (error) {
        setNotice(`Could not import ${source === 'folder' ? 'folder' : 'songs'}: ${errorMessage(error)}`);
      } finally {
        isImportingRef.current = false;
        setIsImporting(false);
        setImportProgress(null);
      }
    },
    [importAudioFiles, setNotice],
  );

  const importSongs = useCallback(async () => {
    if (isImportingRef.current || isImporting || importPickerActiveRef.current) return;
    setNotice('');
    try {
      importPickerActiveRef.current = true;
      isPickingSystemMediaRef.current = true;
      let result: DocumentPicker.DocumentPickerResult;
      try {
        result = await DocumentPicker.getDocumentAsync({
          type: '*/*',
          multiple: true,
          copyToCacheDirectory: Platform.OS === 'ios',
        });
      } finally {
        isPickingSystemMediaRef.current = false;
        importPickerActiveRef.current = false;
      }
      if (result.canceled || result.assets.length === 0) return;

      const selectedAssets: ImportAudioAsset[] = result.assets.map(({ name, uri, file, mimeType }) => ({
        name: normalizeImportedFileName(name, mimeType),
        uri,
        file,
        mimeType,
      }));
      const supportedAssets = selectedAssets.filter(isAudioAsset);
      if (supportedAssets.length === 0) {
        setNotice('No supported audio files were selected.');
        return;
      }
      if (isImportingRef.current) {
        setNotice('Another import is already in progress.');
        return;
      }
      void runAssetBatchImport(supportedAssets, 'files', 'Adding songs');
    } catch (error) {
      if (!isPickerCancelled(error)) {
        setNotice(`Could not import songs: ${errorMessage(error)}`);
      }
    }
  }, [isImporting, isPickingSystemMediaRef, runAssetBatchImport, setNotice]);

  const importMusicFolder = useCallback(async () => {
    if (isImportingRef.current || isImporting || importPickerActiveRef.current) return;
    setNotice('');
    try {
      if (Platform.OS === 'web') {
        importPickerActiveRef.current = true;
        let selectedAssets: ImportAudioAsset[] | null;
        try {
          selectedAssets = await pickWebAudioFolder();
        } finally {
          importPickerActiveRef.current = false;
        }
        if (!selectedAssets) return;
        if (selectedAssets.length === 0) {
          setNotice('No supported audio files were found in that folder.');
          return;
        }
        if (isImportingRef.current) {
          setNotice('Another import is already in progress.');
          return;
        }
        void runAssetBatchImport(selectedAssets, 'folder', 'Importing folder');
        return;
      }

      importPickerActiveRef.current = true;
      isPickingSystemMediaRef.current = true;
      let selectedDirectory: Directory;
      try {
        selectedDirectory = await Directory.pickDirectoryAsync();
      } finally {
        isPickingSystemMediaRef.current = false;
        importPickerActiveRef.current = false;
      }
      if (isImportingRef.current) {
        setNotice('Another import is already in progress.');
        return;
      }
      isImportingRef.current = true;
      cancelMusicImportRef.current = false;
      setIsImporting(true);
      setImportProgress({ processed: 0, total: null, label: 'Importing folder' });

      void (async () => {
        const cleanup = {
          copiedFiles: [] as File[],
          savedWebFiles: [] as string[],
          createdWebUrls: [] as string[],
        };
        let importedCount = 0;
        let failedCount = 0;
        let firstImportError = '';
        let foundCount = 0;
        const knownUris = new Set(
          tracksRef.current
            .filter((track) => !track.unavailable)
            .flatMap((track) => [track.sourceUri, track.uri].filter(Boolean) as string[]),
        );
        try {
          const { directoryScanFailures, firstDirectoryScanError } = await scanDirectoryInBatches({
            root: selectedDirectory,
            shouldSkipUri: (uri) => {
              if (knownUris.has(uri)) return true;
              knownUris.add(uri);
              return false;
            },
            shouldStop: () => cancelMusicImportRef.current,
            onFound: () => {
              foundCount += 1;
              setImportProgress((current) =>
                current ? { ...current, total: foundCount } : current,
              );
            },
            onBatch: async (batch) => {
              try {
                const batchResult = await importAudioFiles(batch, 'folder', cleanup, {
                  showNotice: false,
                  deferMetadata: true,
                });
                importedCount += batchResult.importedCount;
                failedCount += batchResult.failedCount;
                firstImportError ||= batchResult.firstImportError;
              } catch (error) {
                failedCount += batch.length;
                firstImportError ||= errorMessage(error);
              } finally {
                setImportProgress((current) =>
                  current
                    ? { ...current, processed: current.processed + batch.length }
                    : current,
                );
              }
            },
          });

          const scanWarning = formatDirectoryScanWarning(
            directoryScanFailures,
            firstDirectoryScanError,
          ).trim();
          if (cancelMusicImportRef.current) {
            setNotice(
              [
                `Folder import stopped. ${importedCount} ${
                  importedCount === 1 ? 'song' : 'songs'
                } imported.`,
                scanWarning,
              ]
                .filter(Boolean)
                .join(' '),
            );
          } else if (importedCount === 0 && failedCount === 0) {
            setNotice(
              ['No supported audio files were found in that folder.', scanWarning]
                .filter(Boolean)
                .join(' '),
            );
          } else if (importedCount === 0 && failedCount > 0) {
            setNotice(`Could not add songs: ${firstImportError}`);
          } else {
            setNotice(
              [
                `${importedCount} ${importedCount === 1 ? 'song' : 'songs'} imported from the folder.`,
                failedCount > 0
                  ? `${failedCount} ${
                      failedCount === 1 ? 'file could' : 'files could'
                    } not be added${firstImportError ? ` (${firstImportError})` : ''}.`
                  : '',
                scanWarning,
              ]
                .filter(Boolean)
                .join(' '),
            );
          }
        } catch (error) {
          setNotice(`Could not import folder: ${errorMessage(error)}`);
        } finally {
          isImportingRef.current = false;
          setIsImporting(false);
          setImportProgress(null);
        }
      })();
    } catch (error) {
      if (!isPickerCancelled(error)) {
        setNotice(`Could not import folder: ${errorMessage(error)}`);
      }
    }
  }, [
    importAudioFiles,
    isImporting,
    isPickingSystemMediaRef,
    runAssetBatchImport,
    scanDirectoryInBatches,
    setNotice,
    tracksRef,
  ]);

  return {
    isImporting,
    isImportingRef,
    importProgress,
    importAudioFiles,
    scanDirectoryInBatches,
    cancelMusicImport,
    importSongs,
    importMusicFolder,
  };
}
