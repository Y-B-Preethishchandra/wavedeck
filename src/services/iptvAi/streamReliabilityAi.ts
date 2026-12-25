import type { Channel } from '../../utils/iptv/playlist';
import { stripChannelNoiseTags } from './epgMatcherAi';

async function getAsyncStorage() {
  const mod = await import('@react-native-async-storage/async-storage');
  return mod.default;
}

export const STREAM_STATS_KEY = '@iptv-player/ai-stream-stats';

export type StreamReliabilityStat = {
  successes: number;
  failures: number;
  avgStartupMs: number;
  lastUpdatedAt: number;
};

export type StreamReliabilityMap = Record<string, StreamReliabilityStat>;

export function computeStreamReliabilityScore(
  stat: StreamReliabilityStat | undefined,
): number {
  if (!stat) return 0.55; // Neutral optimism for untested streams.
  const total = stat.successes + stat.failures;
  if (total === 0) return 0.55;
  // Laplace-smoothed empirical success rate minus latency penalty.
  const successRate = (stat.successes + 1) / (total + 2);
  const latencyPenalty = Math.min(0.15, (stat.avgStartupMs / 10_000) * 0.15);
  return Math.max(0, Math.min(1, successRate - latencyPenalty));
}

export function rankStreamUrlsByReliability(
  urls: readonly string[],
  stats: StreamReliabilityMap,
): string[] {
  if (urls.length <= 1) return [...urls];
  return urls
    .map((url, idx) => ({
      url,
      idx,
      score: computeStreamReliabilityScore(stats[url]),
    }))
    .sort((a, b) => b.score - a.score || a.idx - b.idx)
    .map((item) => item.url);
}

export async function loadStreamReliabilityStats(): Promise<StreamReliabilityMap> {
  try {
    const AsyncStorage = await getAsyncStorage();
    const raw = await AsyncStorage.getItem(STREAM_STATS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return parsed as StreamReliabilityMap;
  } catch {
    return {};
  }
}

export async function recordStreamReliabilityOutcome(
  url: string,
  outcome: { success: boolean; startupMs?: number },
): Promise<StreamReliabilityMap> {
  const stats = await loadStreamReliabilityStats();
  const prev = stats[url] ?? {
    successes: 0,
    failures: 0,
    avgStartupMs: 1200,
    lastUpdatedAt: 0,
  };
  const nextCount = prev.successes + prev.failures + 1;
  const nextAvgMs =
    outcome.success && typeof outcome.startupMs === 'number' && Number.isFinite(outcome.startupMs)
      ? Math.round((prev.avgStartupMs * prev.successes + outcome.startupMs) / (prev.successes + 1))
      : prev.avgStartupMs;

  const next: StreamReliabilityMap = {
    ...stats,
    [url]: {
      successes: prev.successes + (outcome.success ? 1 : 0),
      failures: prev.failures + (outcome.success ? 0 : 1),
      avgStartupMs: nextAvgMs,
      lastUpdatedAt: Date.now(),
    },
  };

  const AsyncStorage = await getAsyncStorage();
  // Bound stored URL entries to the 400 most recently updated streams.
  const entries = Object.entries(next);
  if (entries.length > 400) {
    entries.sort((a, b) => b[1].lastUpdatedAt - a[1].lastUpdatedAt);
    const trimmed = Object.fromEntries(entries.slice(0, 400));
    await AsyncStorage.setItem(STREAM_STATS_KEY, JSON.stringify(trimmed)).catch(() => undefined);
    return trimmed;
  }
  await AsyncStorage.setItem(STREAM_STATS_KEY, JSON.stringify(next)).catch(() => undefined);
  void nextCount;
  return next;
}

export type ClusteredChannel = Channel & { mirrorCount?: number };

/** Groups duplicate/mirror channels (e.g. ESPN HD / ESPN FHD / ESPN Backup) into unified feeds. */
export function clusterMirrorChannels(channels: readonly Channel[]): ClusteredChannel[] {
  const groups = new Map<string, Channel[]>();

  for (const ch of channels) {
    if ((ch.mediaType ?? 'live') !== 'live') {
      groups.set(`single:${ch.id}`, [ch]);
      continue;
    }
    const baseName = stripChannelNoiseTags(ch.name);
    if (!baseName) {
      groups.set(`single:${ch.id}`, [ch]);
      continue;
    }
    const key = `live:${ch.sourceId}:${baseName}`;
    const list = groups.get(key) ?? [];
    list.push(ch);
    groups.set(key, list);
  }

  const clustered: ClusteredChannel[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      clustered.push(group[0]);
      continue;
    }
    const primary =
      group.find((c) => !c.streamError && /\b(fhd|uhd|4k|hd)\b/i.test(c.name)) ??
      group.find((c) => !c.streamError) ??
      group[0];
    const allFallbacks = [
      primary.url,
      ...(primary.fallbackUrls ?? []),
      ...group.flatMap((c) => [c.url, ...(c.fallbackUrls ?? [])]),
    ];
    const uniqueFallbacks = [...new Set(allFallbacks)].filter((u) => u !== primary.url);
    clustered.push({
      ...primary,
      fallbackUrls: uniqueFallbacks.length > 0 ? uniqueFallbacks : primary.fallbackUrls,
      mirrorCount: group.length,
    });
  }
  return clustered;
}
