import type { Channel } from '../../utils/iptv/playlist';
import { stripChannelNoiseTags } from './epgMatcherAi';
import { type ChunkedWorkOptions, runChunkedWork } from './iptvAiBatchRunner';

export const STREAM_STATS_KEY = '@iptv-player/ai-stream-stats';

export type StreamReliabilityStat = {
  successes: number;
  failures: number;
  avgStartupMs: number;
  lastUpdatedAt: number;
};

export type StreamReliabilityMap = Record<string, StreamReliabilityStat>;

async function getAsyncStorage() {
  const mod = await import('@react-native-async-storage/async-storage');
  return mod.default;
}

export function computeStreamReliabilityScore(
  stat: StreamReliabilityStat | undefined,
): number {
  if (!stat) return 0.55;
  const total = stat.successes + stat.failures;
  if (total === 0) return 0.55;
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
  const entries = Object.entries(next);
  if (entries.length > 400) {
    entries.sort((a, b) => b[1].lastUpdatedAt - a[1].lastUpdatedAt);
    const trimmed = Object.fromEntries(entries.slice(0, 400));
    await AsyncStorage.setItem(STREAM_STATS_KEY, JSON.stringify(trimmed)).catch(() => undefined);
    return trimmed;
  }
  await AsyncStorage.setItem(STREAM_STATS_KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}

export type ClusteredChannel = Channel & { mirrorCount?: number };

const qualityBadgeRe = /\b(fhd|uhd|4k|hd)\b/i;

function finalizeMirrorGroup(group: readonly Channel[]): ClusteredChannel {
  if (group.length === 1) return group[0];
  const primary =
    group.find((c) => !c.streamError && qualityBadgeRe.test(c.name)) ??
    group.find((c) => !c.streamError) ??
    group[0];
  const seen = new Set<string>([primary.url]);
  const uniqueFallbacks: string[] = [];
  for (let i = 0; i < group.length; i += 1) {
    const c = group[i];
    if (!seen.has(c.url)) {
      seen.add(c.url);
      uniqueFallbacks.push(c.url);
    }
    const fbs = c.fallbackUrls;
    if (fbs) {
      for (let j = 0; j < fbs.length; j += 1) {
        const fb = fbs[j];
        if (!seen.has(fb)) {
          seen.add(fb);
          uniqueFallbacks.push(fb);
        }
      }
    }
  }
  return {
    ...primary,
    fallbackUrls: uniqueFallbacks.length > 0 ? uniqueFallbacks : primary.fallbackUrls,
    mirrorCount: group.length,
  };
}

/** Groups duplicate/mirror channels (e.g. ESPN HD / ESPN FHD / ESPN Backup) into unified feeds. */
export function clusterMirrorChannels(channels: readonly Channel[]): ClusteredChannel[] {
  const groups = new Map<string, Channel[]>();

  for (let i = 0; i < channels.length; i += 1) {
    const ch = channels[i];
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
    const list = groups.get(key);
    if (list) list.push(ch);
    else groups.set(key, [ch]);
  }

  const clustered: ClusteredChannel[] = [];
  for (const group of groups.values()) {
    clustered.push(finalizeMirrorGroup(group));
  }
  return clustered;
}

/** Non-blocking chunked mirror clustering for 15,000+ channel playlists. */
export async function clusterMirrorChannelsAsync(
  channels: readonly Channel[],
  options: ChunkedWorkOptions = {},
): Promise<{ clustered: ClusteredChannel[]; aborted: boolean }> {
  if (channels.length <= 2_000 && !options.signal?.aborted) {
    return { clustered: clusterMirrorChannels(channels), aborted: false };
  }

  const groups = new Map<string, Channel[]>();
  const { aborted } = await runChunkedWork(
    channels,
    (ch) => {
      if ((ch.mediaType ?? 'live') !== 'live') {
        groups.set(`single:${ch.id}`, [ch]);
        return;
      }
      const baseName = stripChannelNoiseTags(ch.name);
      if (!baseName) {
        groups.set(`single:${ch.id}`, [ch]);
        return;
      }
      const key = `live:${ch.sourceId}:${baseName}`;
      const list = groups.get(key);
      if (list) list.push(ch);
      else groups.set(key, [ch]);
    },
    { batchSize: 2_000, frameBudgetMs: 8, preferIdle: true, ...options },
  );

  if (aborted) return { clustered: [], aborted: true };

  const groupValues = [...groups.values()];
  const clustered: ClusteredChannel[] = [];
  const finalizeRes = await runChunkedWork(
    groupValues,
    (group) => {
      clustered.push(finalizeMirrorGroup(group));
    },
    { batchSize: 2_000, frameBudgetMs: 8, preferIdle: true, ...options },
  );

  return finalizeRes.aborted
    ? { clustered: [], aborted: true }
    : { clustered, aborted: false };
}
