import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import {
  ARTWORK_FOLDER,
  MUSIC_FOLDER,
  MUSIC_SCAN_BATCH_SIZE,
} from '../../constants/music';
import { removeWebAudio, saveWebAudio } from '../../services/storage/webAudioLibrary';
import { type ImportAudioAsset, type Track } from '../../types/music';
import { fallbackTrackMetadata, readTrackMetadata } from './audioMetadata';
import {
  copySourceFileToDestination,
  extractAudioEntryAsset,
  listDirectoryEntries,
  yieldToUi,
} from './importHelpers';
import {
  errorMessage,
  isAudioAsset,
  mergeTrackMetadataWithOverrides,
  normalizeImportedFileName,
  trackDetails,
} from './musicUtils';

export interface ImportAudioFilesResult {
  importedCount: number;
  failedCount: number;
  firstImportError: string;
  metadataReadFailures: number;
  firstMetadataReadError: string;
}

export async function importAudioFilesPipeline(
  assets: ImportAudioAsset[],
  source: 'files' | 'folder',
  cleanup: {
    copiedFiles: File[];
    savedWebFiles: string[];
    createdWebUrls: string[];
  },
  deps: {
    knownSourceUris: Set<string>;
    tracksBySourceUri: Map<string, Track>;
    makeWebObjectUrl: (blob: Blob) => string;
    revokeWebObjectUrl: (uri: string) => void;
    persistImportedTracks: (importedTracks: Track[]) => Promise<Track[]>;
    enqueueMetadataEnrichment: (items: { track: Track; metadataFile: File | Blob }[]) => void;
    setNotice: (message: string) => void;
  },
  options: {
    showNotice?: boolean;
    copyToAppStorage?: boolean;
    deferMetadata?: boolean;
    onProgress?: (processed: number, total: number) => void;
    onEnrichedTracks?: (tracks: Track[]) => void;
  } = {},
): Promise<ImportAudioFilesResult> {
  const {
    showNotice = true,
    copyToAppStorage = true,
    deferMetadata = true,
    onProgress,
    onEnrichedTracks,
  } = options;
  const { knownSourceUris, tracksBySourceUri } = deps;

  const unavailableTracksBySourceUri = new Map<string, Track>();
  if (Platform.OS !== 'web') {
    for (const asset of assets) {
      if (!asset.sourceUri || unavailableTracksBySourceUri.has(asset.sourceUri)) continue;
      const track = tracksBySourceUri.get(asset.sourceUri);
      if (!track) continue;
      try {
        if (!new File(track.uri).exists) {
          unavailableTracksBySourceUri.set(asset.sourceUri, track);
        }
      } catch (error) {
        unavailableTracksBySourceUri.set(asset.sourceUri, track);
        console.warn(
          `Could not check whether ${track.fileName} is available: ${errorMessage(error)}`,
        );
      }
    }
  }

  const audioAssets = assets
    .map((asset) => ({
      ...asset,
      name: normalizeImportedFileName(asset.name, asset.mimeType),
    }))
    .filter(
      (asset) =>
        isAudioAsset(asset) &&
        (!asset.sourceUri ||
          !knownSourceUris.has(asset.sourceUri) ||
          unavailableTracksBySourceUri.has(asset.sourceUri)),
    );

  if (audioAssets.length === 0) {
    if (showNotice) {
      deps.setNotice(
        source === 'folder'
          ? 'No supported audio files were found in that folder.'
          : 'No supported audio files were selected.',
      );
    }
    return {
      importedCount: 0,
      failedCount: 0,
      firstImportError: '',
      metadataReadFailures: 0,
      firstMetadataReadError: '',
    };
  }

  const musicDirectory =
    Platform.OS === 'web' || !copyToAppStorage
      ? null
      : new Directory(Paths.document, MUSIC_FOLDER);
  musicDirectory?.create({ intermediates: true, idempotent: true });

  type PreparedAudioTrack = {
    track: Track;
    metadataFile: File | Blob | null;
    name: string;
  };
  const importedTracks: Track[] = [];
  const pendingMetadataItems: { track: Track; metadataFile: File | Blob }[] = [];
  let metadataReadFailures = 0;
  let firstMetadataReadError = '';
  let importFailures = 0;
  let firstImportError = '';
  let metadataPersistenceError = '';
  let processedCount = 0;

  for (let offset = 0; offset < audioAssets.length; offset += MUSIC_SCAN_BATCH_SIZE) {
    const batch = audioAssets.slice(offset, offset + MUSIC_SCAN_BATCH_SIZE);
    const batchPrepared: PreparedAudioTrack[] = [];
    await Promise.all(
      batch.map(async (asset, batchIndex) => {
        const assetIndex = offset + batchIndex;
        const fallback = trackDetails(asset.name);
        const unavailableTrack = asset.sourceUri
          ? unavailableTracksBySourceUri.get(asset.sourceUri)
          : undefined;
        const id = unavailableTrack?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const addedAt = unavailableTrack?.addedAt ?? Date.now() + assetIndex;
        let savedWebAudioId: string | null = null;
        let createdWebUrl: string | null = null;
        let copiedFile: File | null = null;
        try {
          let importedTrack: Track;
          let metadataFile: File | Blob | null = null;
          if (Platform.OS === 'web') {
            if (!asset.file) {
              throw new Error(`The browser could not access ${asset.name}. Please choose it again.`);
            }
            await saveWebAudio(id, asset.file);
            savedWebAudioId = id;
            const uri = deps.makeWebObjectUrl(asset.file);
            createdWebUrl = uri;
            metadataFile = asset.file;
            const fallbackMeta = fallbackTrackMetadata(asset.file, fallback, !deferMetadata);
            importedTrack = unavailableTrack
              ? {
                  ...unavailableTrack,
                  unavailable: false,
                  unavailableReason: undefined,
                  id,
                  uri,
                  fileName: asset.name,
                  sourceUri: asset.sourceUri,
                  title: unavailableTrack.title || fallbackMeta.title,
                  artist: unavailableTrack.artist || fallbackMeta.artist,
                  metadata: unavailableTrack.metadata ?? fallbackMeta.metadata,
                  addedAt,
                }
              : {
                  id,
                  uri,
                  fileName: asset.name,
                  sourceUri: asset.sourceUri,
                  ...fallbackMeta,
                  addedAt,
                };
          } else {
            if (!asset.uri) {
              throw new Error(`The selected audio file ${asset.name} is not available.`);
            }
            let trackUri = asset.uri;
            let sourceFileForMetadata: File | null = null;
            if (copyToAppStorage) {
              const safeName = asset.name.replace(/[\\/:*?"<>|#?%]/g, '_') || 'audio';
              const destination = new File(musicDirectory!, `${id}-${safeName}`);
              copiedFile = destination;
              await copySourceFileToDestination(asset.uri, destination);
              trackUri = destination.uri;
              sourceFileForMetadata = destination;
            } else {
              sourceFileForMetadata = new File(asset.uri);
              trackUri = asset.uri;
            }
            metadataFile = sourceFileForMetadata;
            const fallbackMeta = fallbackTrackMetadata(
              sourceFileForMetadata,
              fallback,
              !deferMetadata,
            );
            importedTrack = unavailableTrack
              ? {
                  ...unavailableTrack,
                  unavailable: false,
                  unavailableReason: undefined,
                  id,
                  uri: trackUri,
                  fileName: asset.name,
                  sourceUri: copyToAppStorage ? asset.sourceUri : trackUri,
                  title: unavailableTrack.title || fallbackMeta.title,
                  artist: unavailableTrack.artist || fallbackMeta.artist,
                  metadata: unavailableTrack.metadata ?? fallbackMeta.metadata,
                  addedAt,
                }
              : {
                  id,
                  uri: trackUri,
                  fileName: asset.name,
                  sourceUri: copyToAppStorage ? asset.sourceUri : trackUri,
                  ...fallbackMeta,
                  addedAt,
                };
          }

          batchPrepared.push({ track: importedTrack, metadataFile, name: asset.name });
          if (copiedFile) cleanup.copiedFiles.push(copiedFile);
          if (savedWebAudioId) cleanup.savedWebFiles.push(savedWebAudioId);
          if (createdWebUrl) cleanup.createdWebUrls.push(createdWebUrl);
        } catch (error) {
          importFailures += 1;
          firstImportError ||= `${asset.name}: ${errorMessage(error)}`;
          console.warn(`Could not add ${asset.name}: ${errorMessage(error)}`);
          if (createdWebUrl) deps.revokeWebObjectUrl(createdWebUrl);
          if (savedWebAudioId) {
            try {
              await removeWebAudio(savedWebAudioId);
            } catch (cleanupError) {
              console.warn(`Could not clean up ${asset.name}: ${errorMessage(cleanupError)}`);
            }
          }
          if (copiedFile?.exists) {
            try {
              copiedFile.delete();
            } catch (cleanupError) {
              console.warn(`Could not clean up ${asset.name}: ${errorMessage(cleanupError)}`);
            }
          }
        } finally {
          processedCount += 1;
          onProgress?.(processedCount, audioAssets.length);
        }
      }),
    );

    if (batchPrepared.length > 0) {
      const batchTracks = batchPrepared.map(({ track }) => track);
      await deps.persistImportedTracks(batchTracks);
      importedTracks.push(...batchTracks);
      if (deferMetadata && !onEnrichedTracks) {
        for (const item of batchPrepared) {
          if (item.metadataFile) {
            pendingMetadataItems.push({ track: item.track, metadataFile: item.metadataFile });
          }
        }
      } else {
        const enrichedTracks: Track[] = [];
        await Promise.all(
          batchPrepared.map(async ({ track, metadataFile, name }) => {
            if (!metadataFile) return;
            try {
              const metadata = await readTrackMetadata(
                metadataFile,
                track,
                track.id,
                deps.makeWebObjectUrl,
                cleanup.copiedFiles,
              );
              if (
                Platform.OS === 'web' &&
                metadata.artworkUri &&
                track.artworkUri?.startsWith('blob:') &&
                track.artworkUri !== metadata.artworkUri
              ) {
                deps.revokeWebObjectUrl(track.artworkUri);
              }
              enrichedTracks.push(
                mergeTrackMetadataWithOverrides(track, {
                  ...metadata,
                  lyrics: metadata.lyrics ?? track.lyrics,
                  artworkUri: metadata.artworkUri ?? track.artworkUri,
                }),
              );
            } catch (error) {
              metadataReadFailures += 1;
              firstMetadataReadError ||= `${name}: ${errorMessage(error)}`;
              console.warn(`Could not read audio tags for ${name}: ${errorMessage(error)}`);
            }
          }),
        );
        if (enrichedTracks.length > 0) {
          if (onEnrichedTracks) {
            onEnrichedTracks(enrichedTracks);
          } else {
            try {
              await deps.persistImportedTracks(enrichedTracks);
            } catch (error) {
              metadataPersistenceError ||= errorMessage(error);
            }
          }
        }
      }
    }
    await yieldToUi();
  }

  if (pendingMetadataItems.length > 0) {
    deps.enqueueMetadataEnrichment(pendingMetadataItems);
  }

  if (importedTracks.length === 0 && importFailures > 0) {
    if (showNotice) deps.setNotice(`Could not add songs: ${firstImportError}`);
    return {
      importedCount: 0,
      failedCount: importFailures,
      firstImportError,
      metadataReadFailures,
      firstMetadataReadError,
    };
  }

  const songCount = importedTracks.length;
  const importMessage = !copyToAppStorage
    ? `${songCount} ${songCount === 1 ? 'song was' : 'songs were'} added without copying audio into WaveDeck.`
    : source === 'folder'
      ? `${songCount} ${songCount === 1 ? 'song' : 'songs'} imported from the folder.`
      : songCount === 1
        ? '1 song added to your offline library.'
        : `${songCount} songs added to your offline library.`;
  if (showNotice) {
    deps.setNotice(
      [
        importMessage,
        importFailures > 0
          ? `${importFailures} ${importFailures === 1 ? 'file could not' : 'files could'} not be added${
              firstImportError ? ` (${firstImportError})` : ''
            }.`
          : '',
        metadataPersistenceError ? `Metadata changes could not be saved: ${metadataPersistenceError}` : '',
        metadataReadFailures > 0
          ? `Tags could not be read for ${metadataReadFailures} ${
              metadataReadFailures === 1 ? 'file' : 'files'
            }; filename details were used where possible${
              firstMetadataReadError ? ` (${firstMetadataReadError})` : ''
            }.`
          : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
  }
  return {
    importedCount: importedTracks.length,
    failedCount: importFailures,
    firstImportError,
    metadataReadFailures,
    firstMetadataReadError,
  };
}

export async function scanMusicDirectoryBatches({
  root,
  shouldSkipUri,
  shouldStop,
  skipIosInternalFolders = false,
  onFound,
  onBatch,
}: {
  root: Directory;
  shouldSkipUri?: (uri: string) => boolean;
  shouldStop: () => boolean;
  skipIosInternalFolders?: boolean;
  onFound?: () => void;
  onBatch: (batch: ImportAudioAsset[]) => Promise<void>;
}) {
  const pendingDirectories = [root];
  const visitedDirectories = new Set([root.uri]);
  const assets: ImportAudioAsset[] = [];
  let directoryScanFailures = 0;
  let firstDirectoryScanError = '';

  scanLoop: while (pendingDirectories.length > 0) {
    if (shouldStop()) break;
    const directory = pendingDirectories.pop()!;
    try {
      for await (const result of listDirectoryEntries(directory)) {
        if (shouldStop()) break scanLoop;
        if ('error' in result) {
          directoryScanFailures += 1;
          firstDirectoryScanError ||= result.error;
          continue;
        }
        const entry = result.entry;
        if (entry instanceof Directory) {
          if (
            skipIosInternalFolders &&
            Platform.OS === 'ios' &&
            directory.uri === root.uri &&
            [MUSIC_FOLDER, ARTWORK_FOLDER].includes(entry.name)
          ) {
            continue;
          }
          if (!visitedDirectories.has(entry.uri)) {
            visitedDirectories.add(entry.uri);
            pendingDirectories.push(entry);
          }
        } else {
          if (shouldSkipUri?.(entry.uri)) continue;
          const asset = extractAudioEntryAsset(entry);
          if (!asset) continue;
          assets.push(asset);
          onFound?.();
          if (assets.length >= MUSIC_SCAN_BATCH_SIZE) {
            await onBatch(assets.splice(0, assets.length));
          }
        }
      }
    } catch (error) {
      directoryScanFailures += 1;
      firstDirectoryScanError ||= errorMessage(error);
    }
    await yieldToUi();
  }

  if (assets.length > 0 && !shouldStop()) {
    await onBatch(assets.splice(0, assets.length));
  }

  return { directoryScanFailures, firstDirectoryScanError };
}
