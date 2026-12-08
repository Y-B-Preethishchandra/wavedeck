import { File } from 'expo-file-system';
import { useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import {
  METADATA_ENRICH_BATCH_SIZE,
  MUSIC_SCAN_BATCH_SIZE,
} from '../../constants/music';
import { type Track } from '../../types/music';
import {
  fallbackTrackMetadata,
  readTrackMetadata,
  TRACK_METADATA_VERSION,
} from '../../utils/music/audioMetadata';
import { yieldToUi } from '../../utils/music/importHelpers';
import { errorMessage } from '../../utils/music/musicUtils';

interface UseMetadataEnrichmentParams {
  tracksRef: React.RefObject<Track[]>;
  updateLibrary: (updater: (currentTracks: Track[]) => Track[]) => Promise<Track[]>;
  makeWebObjectUrl: (blob: Blob) => string;
  revokeWebObjectUrl: (uri: string) => void;
}

export function useMetadataEnrichment({
  tracksRef,
  updateLibrary,
  makeWebObjectUrl,
  revokeWebObjectUrl,
}: UseMetadataEnrichmentParams) {
  const metadataQueueRef = useRef<{ track: Track; metadataFile: File | Blob }[]>([]);
  const metadataWorkerRunningRef = useRef(false);

  const enqueueMetadataEnrichment = useCallback(
    (items: { track: Track; metadataFile: File | Blob }[]) => {
      if (items.length > 0) {
        const queuedIds = new Set(metadataQueueRef.current.map((item) => item.track.id));
        for (const item of items) {
          if (!queuedIds.has(item.track.id)) {
            metadataQueueRef.current.push(item);
            queuedIds.add(item.track.id);
          }
        }
      }
      if (metadataQueueRef.current.length === 0 || metadataWorkerRunningRef.current) return;
      metadataWorkerRunningRef.current = true;
      void (async () => {
        const enrichedBatch: Track[] = [];
        const flushBatch = async () => {
          if (enrichedBatch.length === 0) return;
          const toSave = enrichedBatch.splice(0, enrichedBatch.length);
          const byId = new Map(toSave.map((item) => [item.id, item]));
          try {
            await updateLibrary((currentTracks) =>
              currentTracks.map((current) => {
                const updated = byId.get(current.id);
                return updated ? { ...current, ...updated } : current;
              }),
            );
          } catch (error) {
            console.warn(`Could not save background metadata: ${errorMessage(error)}`);
          }
        };

        try {
          while (metadataQueueRef.current.length > 0) {
            const batch = metadataQueueRef.current.splice(0, METADATA_ENRICH_BATCH_SIZE);
            await Promise.all(
              batch.map(async ({ track, metadataFile }) => {
                const latestTrack = tracksRef.current.find((t) => t.id === track.id) ?? track;
                try {
                  const metadata = await readTrackMetadata(
                    metadataFile,
                    latestTrack,
                    latestTrack.id,
                    makeWebObjectUrl,
                  );
                  if (
                    Platform.OS === 'web' &&
                    metadata.artworkUri &&
                    latestTrack.artworkUri?.startsWith('blob:') &&
                    latestTrack.artworkUri !== metadata.artworkUri
                  ) {
                    revokeWebObjectUrl(latestTrack.artworkUri);
                  }
                  const overrides = latestTrack.metadataOverrides;
                  enrichedBatch.push({
                    ...latestTrack,
                    ...metadata,
                    lyrics: metadata.lyrics ?? latestTrack.lyrics,
                    ...(overrides
                      ? {
                          title: overrides.title?.trim() || metadata.title,
                          artist: overrides.artist?.trim() || metadata.artist,
                          album: overrides.album ?? metadata.album,
                          albumArtist: overrides.albumArtist ?? metadata.albumArtist,
                          composer: overrides.composer ?? metadata.composer,
                          genre: overrides.genre ?? metadata.genre,
                          year: overrides.year ?? latestTrack.year,
                          bpm: overrides.bpm ?? latestTrack.bpm,
                          trackNumber: overrides.trackNumber ?? latestTrack.trackNumber,
                          discNumber: overrides.discNumber ?? latestTrack.discNumber,
                          comments: overrides.comments ?? latestTrack.comments,
                        }
                      : {}),
                    artworkUri: metadata.artworkUri ?? latestTrack.artworkUri,
                  });
                } catch {
                  enrichedBatch.push({
                    ...latestTrack,
                    metadata:
                      latestTrack.metadata ??
                      fallbackTrackMetadata(metadataFile, latestTrack).metadata,
                    metadataVersion: TRACK_METADATA_VERSION,
                    metadataLoaded: true,
                  });
                }
              }),
            );
            if (enrichedBatch.length >= MUSIC_SCAN_BATCH_SIZE) {
              await flushBatch();
            }
            await yieldToUi();
          }
          await flushBatch();
        } finally {
          metadataWorkerRunningRef.current = false;
          if (metadataQueueRef.current.length > 0) {
            enqueueMetadataEnrichment([]);
          }
        }
      })();
    },
    [makeWebObjectUrl, revokeWebObjectUrl, tracksRef, updateLibrary],
  );

  return { enqueueMetadataEnrichment };
}
