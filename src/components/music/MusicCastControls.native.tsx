import { useEffect, useRef } from 'react';
import { CastButton, MediaStreamType, useRemoteMediaClient } from 'react-native-google-cast';
import { type MusicCastControlsProps } from './MusicCastControls';

function isHttpAudioUrl(uri: string | null | undefined): uri is string {
  return typeof uri === 'string' && /^https?:\/\//i.test(uri.trim());
}

export default function MusicCastControls({
  trackId,
  trackTitle,
  trackArtist,
  trackAlbum,
  trackUri,
  tintColor,
  onNotice,
}: MusicCastControlsProps) {
  const client = useRemoteMediaClient();
  const lastCastKeyRef = useRef<string | null>(null);
  const onNoticeRef = useRef(onNotice);

  useEffect(() => {
    onNoticeRef.current = onNotice;
  }, [onNotice]);

  useEffect(() => {
    if (!client || !trackId || !trackUri) {
      lastCastKeyRef.current = null;
      return;
    }
    const key = `${trackId}:${trackUri}`;
    if (lastCastKeyRef.current === key) return;
    lastCastKeyRef.current = key;

    if (!isHttpAudioUrl(trackUri)) {
      onNoticeRef.current?.(
        'Chromecast supports network URLs; use Bluetooth or AirPlay for local device files.',
      );
      return;
    }

    void client
      .loadMedia({
        autoplay: true,
        mediaInfo: {
          contentUrl: trackUri,
          contentType: 'audio/mpeg',
          streamType: MediaStreamType.BUFFERED,
          metadata: {
            type: 'musicTrack',
            title: trackTitle ?? 'WaveDeck Track',
            artist: trackArtist ?? 'Unknown artist',
            albumTitle: trackAlbum ?? undefined,
          },
        },
      })
      .catch(() => {
        onNoticeRef.current?.('Could not load this track on the Chromecast receiver.');
      });
  }, [client, trackAlbum, trackArtist, trackId, trackTitle, trackUri]);

  return (
    <CastButton
      accessibilityLabel="Cast audio to Chromecast"
      style={{ width: 24, height: 24, tintColor }}
    />
  );
}
