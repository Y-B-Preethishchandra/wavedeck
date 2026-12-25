import { withTimeout } from '../withTimeout';

export interface OnlineMetadataMatch {
  album?: string;
  year?: string;
  artworkUrl?: string;
  lyrics?: string;
  sourceSummary: string;
}

const LOOKUP_TIMEOUT_MS = 9_000;
const USER_AGENT = 'WaveDeck/1.0 (https://github.com/wavedeck)';

/**
 * Opt-in user-initiated metadata lookup via LRCLIB (lyrics) and MusicBrainz/Cover Art Archive (album & cover art).
 * Never invoked automatically in the background.
 */
export async function lookupOnlineTrackMetadata({
  title,
  artist,
  album,
  duration,
}: {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
}): Promise<OnlineMetadataMatch> {
  const cleanTitle = title.trim();
  const cleanArtist =
    artist.trim() && artist.trim().toLocaleLowerCase() !== 'unknown artist'
      ? artist.trim()
      : '';
  if (!cleanTitle) {
    throw new Error('Track title is required before looking up tags.');
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const signal = controller?.signal;
  const result: OnlineMetadataMatch = { sourceSummary: '' };
  const sources: string[] = [];

  const tasks: Promise<void>[] = [];

  // 1. LRCLIB synced/plain lyrics lookup
  tasks.push(
    (async () => {
      try {
        const queryEntries: [string, string][] = [['track_name', cleanTitle]];
        if (cleanArtist) queryEntries.push(['artist_name', cleanArtist]);
        if (album?.trim()) queryEntries.push(['album_name', album.trim()]);
        if (typeof duration === 'number' && duration > 0) {
          queryEntries.push(['duration', String(Math.round(duration))]);
        }
        const queryString = queryEntries
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
          .join('&');
        const response = await fetch(`https://lrclib.net/api/get?${queryString}`, {
          headers: { 'User-Agent': USER_AGENT },
          signal,
        });
        if (response.ok) {
          const data = (await response.json()) as {
            syncedLyrics?: unknown;
            plainLyrics?: unknown;
          };
          const synced =
            typeof data.syncedLyrics === 'string' ? data.syncedLyrics.trim() : '';
          const plain =
            typeof data.plainLyrics === 'string' ? data.plainLyrics.trim() : '';
          if (synced || plain) {
            result.lyrics = synced || plain;
            sources.push('LRCLIB');
          }
        }
      } catch {
        // Ignore individual provider failure so other lookup can still succeed.
      }
    })(),
  );

  // 2. MusicBrainz + Cover Art Archive lookup
  tasks.push(
    (async () => {
      try {
        const queryParts = [`recording:"${cleanTitle.replace(/"/g, '')}"`];
        if (cleanArtist) {
          queryParts.push(`artist:"${cleanArtist.replace(/"/g, '')}"`);
        }
        const mbUrl = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(
          queryParts.join(' AND '),
        )}&fmt=json&limit=3`;
        const mbRes = await fetch(mbUrl, {
          headers: {
            Accept: 'application/json',
            'User-Agent': USER_AGENT,
          },
          signal,
        });
        if (!mbRes.ok) return;
        const payload = (await mbRes.json()) as {
          recordings?: {
            releases?: { id?: string; title?: string; date?: string }[];
          }[];
        };
        const releases = payload.recordings?.[0]?.releases ?? [];
        const release = releases.find((item) => typeof item.id === 'string' && item.id.length > 0);
        if (!release?.id) return;
        if (typeof release.title === 'string' && release.title.trim()) {
          result.album = release.title.trim();
        }
        if (typeof release.date === 'string') {
          const yearMatch = /^((?:19|20)\d{2})/.exec(release.date.trim());
          if (yearMatch) result.year = yearMatch[1];
        }
        const coverUrl = `https://coverartarchive.org/release/${encodeURIComponent(release.id)}/front-500`;
        const coverCheck = await fetch(coverUrl, {
          method: 'HEAD',
          signal,
        }).catch(() => null);
        if (coverCheck && coverCheck.ok) {
          result.artworkUrl = coverCheck.url || coverUrl;
        } else {
          // Fallback GET check on platforms where HEAD isn't redirected cleanly
          const getCheck = await fetch(coverUrl, { signal }).catch(() => null);
          if (getCheck && getCheck.ok) {
            result.artworkUrl = getCheck.url || coverUrl;
          }
        }
        if (result.album || result.year || result.artworkUrl) {
          sources.push('MusicBrainz');
        }
      } catch {
        // Ignore individual provider failure.
      }
    })(),
  );

  await withTimeout(
    Promise.all(tasks),
    LOOKUP_TIMEOUT_MS,
    'Metadata lookup timed out.',
    () => controller?.abort(),
  );

  result.sourceSummary = sources.join(' + ');
  return result;
}
