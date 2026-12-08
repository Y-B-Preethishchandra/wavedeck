import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { removeWebAudio } from '../../services/storage/webAudioLibrary';
import { type Track } from '../../types/music';

export async function cleanupRemovedTracksFiles(
  targets: Track[],
  updatedTracks: Track[],
  revokeWebObjectUrl: (uri: string) => void,
): Promise<void> {
  const retainedArtworkUris = new Set(
    updatedTracks.flatMap(
      (item) => [item.artworkUri, item.customArtworkUri].filter(Boolean) as string[],
    ),
  );
  for (const track of targets) {
    if (Platform.OS === 'web') {
      await removeWebAudio(track.id);
      revokeWebObjectUrl(track.uri);
      if (track.artworkUri && !retainedArtworkUris.has(track.artworkUri)) {
        revokeWebObjectUrl(track.artworkUri);
      }
      if (track.customArtworkUri && !retainedArtworkUris.has(track.customArtworkUri)) {
        revokeWebObjectUrl(track.customArtworkUri);
      }
    } else {
      if (
        track.uri !== track.sourceUri &&
        !updatedTracks.some((item) => item.uri === track.uri)
      ) {
        const file = new File(track.uri);
        if (file.exists) file.delete();
      }
      if (track.artworkUri && !retainedArtworkUris.has(track.artworkUri)) {
        const artworkFile = new File(track.artworkUri);
        if (artworkFile.exists) artworkFile.delete();
      }
      if (track.customArtworkUri && !retainedArtworkUris.has(track.customArtworkUri)) {
        const customArtworkFile = new File(track.customArtworkUri);
        if (customArtworkFile.exists) customArtworkFile.delete();
      }
    }
  }
}
