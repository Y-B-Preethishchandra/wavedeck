import { Directory, File } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { DIRECTORY_ENTRY_BATCH_SIZE } from '../../constants/music';
import { type EqualizerSettings } from '../../types/equalizer';
import { type ImportAudioAsset, type Track } from '../../types/music';
import { withTimeout } from '../withTimeout';
import {
  errorMessage,
  isAudioAsset,
  normalizeImportedFileName,
  replayGainToLinear,
} from './musicUtils';
import { computeEffectiveTrackVolume } from './playbackState';

export const yieldToUi = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

export function effectiveTrackVolume(
  baseVolume: number,
  track: Track | null | undefined,
  replayGainEnabled: boolean,
  webGraphConnected = false,
): number {
  const clamped = Math.max(0, Math.min(1, baseVolume));
  if (Platform.OS !== 'web' || !replayGainEnabled || webGraphConnected) return clamped;
  return Math.min(clamped, computeEffectiveTrackVolume(clamped, track, replayGainEnabled));
}

export function extractAudioEntryAsset(entry: File): ImportAudioAsset | null {
  let mimeType: string | undefined;
  let rawName = '';
  let entryUri = '';
  try {
    entryUri = entry.uri;
    rawName = entry.name;
  } catch {
    return null;
  }
  try {
    mimeType = entry.type || undefined;
  } catch {
    mimeType = undefined;
  }
  const name = normalizeImportedFileName(rawName, mimeType);
  if (!isAudioAsset({ name, mimeType })) return null;
  return {
    name,
    uri: entryUri,
    sourceUri: entryUri,
    mimeType,
  };
}

export async function copySourceFileToDestination(sourceUri: string, destination: File): Promise<void> {
  if (!sourceUri.includes('#')) {
    try {
      const sourceFile = new File(sourceUri);
      await sourceFile.copy(destination);
      return;
    } catch {
      if (destination.exists) {
        try {
          destination.delete();
        } catch {
          // Best-effort cleanup before legacy fallback copy.
        }
      }
      // Fall back to legacy ContentResolver/stream copy when SAF metadata is incomplete.
    }
  }
  await FileSystemLegacy.copyAsync({
    from: sourceUri,
    to: destination.uri,
  });
}

export type DirectoryScanEntry =
  | { entry: File | Directory }
  | { error: string };

export function buildTrackSourceIndex(tracks: Track[]) {
  const knownSourceUris = new Set<string>();
  const tracksBySourceUri = new Map<string, Track>();
  for (const track of tracks) {
    if (track.sourceUri) {
      knownSourceUris.add(track.sourceUri);
      tracksBySourceUri.set(track.sourceUri, track);
    }
    if (track.uri) knownSourceUris.add(track.uri);
  }
  return { knownSourceUris, tracksBySourceUri };
}

export async function* listDirectoryEntries(
  directory: Directory,
): AsyncGenerator<DirectoryScanEntry> {
  await yieldToUi();
  if (Platform.OS === 'android' && directory.uri.startsWith('content://')) {
    try {
      const childUris = await withTimeout(
        FileSystemLegacy.StorageAccessFramework.readDirectoryAsync(directory.uri),
        15_000,
        'Reading folder contents timed out.',
      );
      for (let offset = 0; offset < childUris.length; offset += DIRECTORY_ENTRY_BATCH_SIZE) {
        for (const uri of childUris.slice(offset, offset + DIRECTORY_ENTRY_BATCH_SIZE)) {
          try {
            let info: { exists: boolean; isDirectory?: boolean } | null = null;
            try {
              info = await FileSystemLegacy.getInfoAsync(uri);
            } catch {
              info = null;
            }
            if (info?.exists && info.isDirectory) {
              yield { entry: new Directory(uri) };
            } else if (info?.exists && !info.isDirectory) {
              yield { entry: new File(uri) };
            } else {
              let isDirectory = false;
              try {
                await FileSystemLegacy.StorageAccessFramework.readDirectoryAsync(uri);
                isDirectory = true;
              } catch {
                isDirectory = false;
              }
              yield { entry: isDirectory ? new Directory(uri) : new File(uri) };
            }
          } catch (entryError) {
            yield { error: errorMessage(entryError) };
          }
          await yieldToUi();
        }
      }
      return;
    } catch (safError) {
      if (safError instanceof Error && safError.message.includes('timed out')) {
        yield { error: errorMessage(safError) };
        return;
      }
      // Fall through to Directory.list() below if StorageAccessFramework fails.
      console.warn(`SAF directory listing fallback failed: ${errorMessage(safError)}`);
    }
  }

  try {
    const entries = directory.list();
    for (let offset = 0; offset < entries.length; offset += DIRECTORY_ENTRY_BATCH_SIZE) {
      for (const entry of entries.slice(offset, offset + DIRECTORY_ENTRY_BATCH_SIZE)) {
        yield { entry };
      }
      await yieldToUi();
    }
    return;
  } catch (error) {
    yield { error: errorMessage(error) };
  }
}

export function formatMetadataScanWarning(failures: number, firstError: string): string {
  if (failures === 0) return '';
  return ` Tags could not be read for ${failures} ${
    failures === 1 ? 'file' : 'files'
  }; filename details were used${firstError ? ` (${firstError})` : ''}.`;
}

export function formatDirectoryScanWarning(failures: number, firstError: string): string {
  if (failures === 0) return '';
  return ` ${failures} folder item${failures === 1 ? '' : 's'} could not be inspected${
    firstError ? ` (${firstError})` : ''
  }.`;
}

export function formatMetadataPersistenceWarning(error: string): string {
  return error ? ` Audio details could not be saved: ${error}.` : '';
}

export function computeCombinedPreampGain(
  track: Track | null | undefined,
  replayGainEnabled: boolean,
  eqSettings: EqualizerSettings,
): number {
  const effectiveReplayDb = track?.replayGainDb ?? track?.aiProfile?.estimatedLoudnessDb;
  const replayFactor = replayGainEnabled ? replayGainToLinear(effectiveReplayDb) : 1;
  const manualPreampDb = eqSettings.enabled ? (eqSettings.preampDb ?? 0) : 0;
  const manualFactor = manualPreampDb !== 0 ? replayGainToLinear(manualPreampDb) : 1;
  return Math.max(0.05, Math.min(4, replayFactor * manualFactor));
}

export function pickWebAudioFolder(): Promise<ImportAudioAsset[] | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'none';
    input.setAttribute('webkitdirectory', '');

    if (!('webkitdirectory' in input)) {
      reject(new Error('Folder selection is not supported by this browser.'));
      return;
    }

    document.body.appendChild(input);
    let settled = false;
    let focusFallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const cleanup = () => {
      if (focusFallbackTimer !== null) {
        clearTimeout(focusFallbackTimer);
        focusFallbackTimer = null;
      }
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('focus', onWindowFocus);
      }
      input.remove();
    };
    const onChange = () => {
      if (settled) return;
      settled = true;
      const assets = Array.from(input.files ?? [])
        .map((file) => ({
          name: file.name,
          mimeType: file.type,
          sourceUri: file.webkitRelativePath ? `folder:${file.webkitRelativePath}` : undefined,
          file,
        }))
        .filter(isAudioAsset);
      cleanup();
      resolve(assets);
    };
    const onCancel = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    };
    // Older browsers (Safari < 16.4, Chrome < 113) lack the input 'cancel' event;
    // detect cancellation shortly after window regains focus without a 'change' event.
    const onWindowFocus = () => {
      if (focusFallbackTimer !== null) clearTimeout(focusFallbackTimer);
      focusFallbackTimer = setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          onCancel();
        }
      }, 400);
    };

    input.addEventListener('change', onChange, { once: true });
    input.addEventListener('cancel', onCancel, { once: true });
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('focus', onWindowFocus);
    }
    input.click();
  });
}
