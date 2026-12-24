export function parseHlsMediaPlaylist(
  manifestText: string,
  manifestUrl: string,
): {
  isMaster: boolean;
  variantUrl?: string;
  segments: { uri: string; duration: number; sequence?: number }[];
  targetDurationSec: number;
} {
  const lines = manifestText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let isMaster = false;
  let bestBandwidth = -1;
  let variantUrl: string | undefined;
  let targetDurationSec = 4;
  let nextDuration = 4;
  let mediaSequence = 0;
  const segments: { uri: string; duration: number; sequence?: number }[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith("#EXT-X-STREAM-INF:")) {
      isMaster = true;
      const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
      const bw = bwMatch ? Number.parseInt(bwMatch[1], 10) : 0;
      const nextLine = lines[i + 1];
      if (nextLine && !nextLine.startsWith("#") && bw >= bestBandwidth) {
        bestBandwidth = bw;
        try {
          variantUrl = new URL(nextLine, manifestUrl).href;
        } catch {
          // ignore malformed variant URI
        }
      }
      continue;
    }
    if (line.startsWith("#EXT-X-TARGETDURATION:")) {
      const parsed = Number.parseFloat(line.slice("#EXT-X-TARGETDURATION:".length));
      if (Number.isFinite(parsed) && parsed > 0) targetDurationSec = parsed;
      continue;
    }
    if (line.startsWith("#EXT-X-MEDIA-SEQUENCE:")) {
      const parsed = Number.parseInt(line.slice("#EXT-X-MEDIA-SEQUENCE:".length), 10);
      if (Number.isFinite(parsed)) mediaSequence = parsed;
      continue;
    }
    if (line.startsWith("#EXTINF:")) {
      const raw = line.slice("#EXTINF:".length).split(",")[0];
      const parsed = Number.parseFloat(raw);
      nextDuration = Number.isFinite(parsed) && parsed > 0 ? parsed : 4;
      continue;
    }
    if (!line.startsWith("#")) {
      try {
        const resolved = new URL(line, manifestUrl).href;
        segments.push({
          uri: resolved,
          duration: nextDuration,
          sequence: mediaSequence + segments.length,
        });
      } catch {
        // skip invalid segment URL
      }
    }
  }

  return { isMaster, variantUrl, segments, targetDurationSec };
}
