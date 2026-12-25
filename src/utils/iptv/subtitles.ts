import { parseHlsMediaPlaylist } from "./hlsParser";

export type SubtitleCue = {
  startSec: number;
  endSec: number;
  text: string;
};

function parseTimestampToSeconds(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  const parts = normalized.split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  let hours = 0;
  let minutes = 0;
  let seconds = 0;
  if (parts.length === 3) {
    hours = Number.parseInt(parts[0], 10);
    minutes = Number.parseInt(parts[1], 10);
    seconds = Number.parseFloat(parts[2]);
  } else {
    minutes = Number.parseInt(parts[0], 10);
    seconds = Number.parseFloat(parts[1]);
  }
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds;
}

export function parseSubtitleText(contents: string): SubtitleCue[] {
  const cleaned = contents.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const blocks = cleaned.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trimEnd()).filter(Boolean);
    if (lines.length === 0) continue;
    const first = lines[0].trim();
    if (first === "WEBVTT" || first.startsWith("NOTE")) continue;

    let timeLineIndex = lines.findIndex((line) => line.includes("-->"));
    if (timeLineIndex < 0) continue;

    const timeLine = lines[timeLineIndex];
    const [rawStart, rawEndPart] = timeLine.split("-->");
    if (!rawStart || !rawEndPart) continue;
    const rawEnd = rawEndPart.trim().split(/\s+/)[0] ?? "";
    const startSec = parseTimestampToSeconds(rawStart);
    const endSec = parseTimestampToSeconds(rawEnd);
    if (startSec === null || endSec === null || endSec <= startSec) continue;

    const text = lines
      .slice(timeLineIndex + 1)
      .join("\n")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (text) {
      cues.push({ startSec, endSec, text });
    }
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

export function findActiveSubtitleCue(
  cues: readonly SubtitleCue[],
  currentTimeSec: number,
  delayMs = 0,
): string {
  if (cues.length === 0 || !Number.isFinite(currentTimeSec)) return "";
  const adjustedTime = currentTimeSec - delayMs / 1000;
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cue = cues[mid];
    if (adjustedTime < cue.startSec) {
      hi = mid - 1;
    } else if (adjustedTime > cue.endSec) {
      lo = mid + 1;
    } else {
      return cue.text;
    }
  }
  return "";
}

/**
 * Fetches sidecar WebVTT subtitle cues from an HLS master playlist when advertised
 * via `#EXT-X-MEDIA:TYPE=SUBTITLES` and parses them for JS overlay & AI translation.
 */
export async function fetchHlsSidecarSubtitles(
  streamUrl: string,
  headers?: Record<string, string>,
): Promise<{ label: string; uri: string; cues: SubtitleCue[] } | null> {
  if (!/^https?:\/\//i.test(streamUrl)) return null;
  const masterRes = await fetch(streamUrl, { headers });
  if (!masterRes.ok) return null;
  const masterText = await masterRes.text();
  if (!masterText.includes("#EXTM3U")) return null;
  const parsedMaster = parseHlsMediaPlaylist(masterText, streamUrl);
  const track = parsedMaster.subtitleTracks[0];
  if (!track) return null;

  const subRes = await fetch(track.uri, { headers });
  if (!subRes.ok) return null;
  const subText = await subRes.text();
  if (!subText.includes("#EXTM3U")) {
    const cues = parseSubtitleText(subText);
    return cues.length > 0 ? { label: track.name, uri: track.uri, cues } : null;
  }

  const parsedSub = parseHlsMediaPlaylist(subText, track.uri);
  const allCues: SubtitleCue[] = [];
  for (const seg of parsedSub.segments.slice(0, 8)) {
    try {
      const segRes = await fetch(seg.uri, { headers });
      if (!segRes.ok) continue;
      const segText = await segRes.text();
      allCues.push(...parseSubtitleText(segText));
    } catch {
      // Skip individual failing subtitle segments
    }
  }
  if (allCues.length === 0) return null;
  allCues.sort((a, b) => a.startSec - b.startSec);
  return { label: track.name, uri: track.uri, cues: allCues };
}
