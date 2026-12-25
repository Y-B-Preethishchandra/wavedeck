import type { ScheduleSearchEntry } from '../../utils/iptv/guide';

async function getAsyncStorage() {
  const mod = await import('@react-native-async-storage/async-storage');
  return mod.default;
}

export const WATCH_HABITS_KEY = '@iptv-player/ai-watch-habits';

export type WatchHabitEvent = {
  channelId: string;
  channelName: string;
  group?: string;
  programmeTitle?: string;
  hour: number;
  dayOfWeek: number;
  watchedAt: number;
};

export type RecommendedProgrammeEntry = ScheduleSearchEntry & {
  recommendationScore: number;
  reason: string;
};

export async function loadWatchHabits(): Promise<WatchHabitEvent[]> {
  try {
    const AsyncStorage = await getAsyncStorage();
    const raw = await AsyncStorage.getItem(WATCH_HABITS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is WatchHabitEvent =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Partial<WatchHabitEvent>).channelId === 'string' &&
        typeof (item as Partial<WatchHabitEvent>).hour === 'number' &&
        typeof (item as Partial<WatchHabitEvent>).watchedAt === 'number',
    );
  } catch {
    return [];
  }
}

export async function recordIptvWatchHabit(event: {
  channelId: string;
  channelName: string;
  group?: string;
  programmeTitle?: string;
  timestamp?: number;
}): Promise<WatchHabitEvent[]> {
  const ts = event.timestamp ?? Date.now();
  const date = new Date(ts);
  const existing = await loadWatchHabits();
  const latest = existing[existing.length - 1];
  // Deduplicate rapid channel switches within 45 seconds on the same channel.
  if (latest && latest.channelId === event.channelId && ts - latest.watchedAt < 45_000) {
    return existing;
  }
  const next: WatchHabitEvent[] = [
    ...existing.slice(-249),
    {
      channelId: event.channelId,
      channelName: event.channelName,
      ...(event.group ? { group: event.group } : {}),
      ...(event.programmeTitle ? { programmeTitle: event.programmeTitle } : {}),
      hour: date.getHours(),
      dayOfWeek: date.getDay(),
      watchedAt: ts,
    },
  ];
  const AsyncStorage = await getAsyncStorage();
  await AsyncStorage.setItem(WATCH_HABITS_KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}

/** Scores live & upcoming EPG programmes for personalized "For You" & reminder/DVR prompts. */
export function recommendProgrammesForUser(
  entries: readonly ScheduleSearchEntry[],
  habits: readonly WatchHabitEvent[],
  {
    recentChannelIds = [],
    favoriteChannelIds = [],
    watchlistKeywords = [],
    nowMs = Date.now(),
    limit = 30,
  }: {
    recentChannelIds?: readonly string[];
    favoriteChannelIds?: readonly string[];
    watchlistKeywords?: readonly string[];
    nowMs?: number;
    limit?: number;
  } = {},
): RecommendedProgrammeEntry[] {
  const nowDate = new Date(nowMs);
  const currentHour = nowDate.getHours();
  const currentDay = nowDate.getDay();

  const favoriteSet = new Set(favoriteChannelIds);
  const recentRank = new Map(recentChannelIds.map((id, idx) => [id, idx]));
  const normalizedKeywords = watchlistKeywords
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  const channelHabitCounts = new Map<string, number>();
  const groupHabitCounts = new Map<string, number>();
  const titleTokens = new Map<string, number>();
  const timeMatchByChannel = new Map<string, number>();

  for (const h of habits) {
    channelHabitCounts.set(h.channelId, (channelHabitCounts.get(h.channelId) ?? 0) + 1);
    if (h.group) {
      const gKey = h.group.toLowerCase();
      groupHabitCounts.set(gKey, (groupHabitCounts.get(gKey) ?? 0) + 1);
    }
    const hourDiff = Math.min(
      Math.abs(h.hour - currentHour),
      24 - Math.abs(h.hour - currentHour),
    );
    if (hourDiff <= 2) {
      const dayBonus = h.dayOfWeek === currentDay ? 1.4 : 1.0;
      timeMatchByChannel.set(
        h.channelId,
        (timeMatchByChannel.get(h.channelId) ?? 0) + dayBonus,
      );
    }
    if (h.programmeTitle) {
      for (const word of h.programmeTitle.toLowerCase().split(/\W+/)) {
        if (word.length >= 4) {
          titleTokens.set(word, (titleTokens.get(word) ?? 0) + 1);
        }
      }
    }
  }

  const recommendations: RecommendedProgrammeEntry[] = [];
  for (const entry of entries) {
    let score = 0;
    let reason = 'Popular right now';
    const reasons: { score: number; text: string }[] = [];

    if (favoriteSet.has(entry.channel.id)) {
      score += 2.2;
      reasons.push({ score: 2.2, text: 'Favorite channel' });
    }
    const recIdx = recentRank.get(entry.channel.id);
    if (recIdx !== undefined) {
      const recScore = Math.max(0.4, 1.6 - recIdx * 0.12);
      score += recScore;
      reasons.push({ score: recScore, text: 'Recently watched' });
    }
    const chHabits = channelHabitCounts.get(entry.channel.id) ?? 0;
    if (chHabits > 0) {
      const hScore = Math.min(2.4, chHabits * 0.55);
      score += hScore;
      reasons.push({ score: hScore, text: 'Watched often' });
    }
    const timeHits = timeMatchByChannel.get(entry.channel.id) ?? 0;
    if (timeHits > 0) {
      const tScore = Math.min(1.8, timeHits * 0.65);
      score += tScore;
      reasons.push({ score: tScore, text: 'Usually watched at this hour' });
    }
    if (entry.channel.group) {
      const gHits = groupHabitCounts.get(entry.channel.group.toLowerCase()) ?? 0;
      if (gHits > 0) score += Math.min(1.0, gHits * 0.2);
    }

    const combinedText = `${entry.programme.title} ${entry.programme.description ?? ''}`.toLowerCase();
    for (const kw of normalizedKeywords) {
      if (combinedText.includes(kw)) {
        score += 2.5;
        reasons.push({ score: 2.5, text: `Matches "${kw}"` });
        break;
      }
    }

    let tokenOverlap = 0;
    for (const word of entry.programme.title.toLowerCase().split(/\W+/)) {
      if (word.length >= 4 && (titleTokens.get(word) ?? 0) >= 2) {
        tokenOverlap += 0.7;
      }
    }
    if (tokenOverlap > 0) {
      const capped = Math.min(2.0, tokenOverlap);
      score += capped;
      reasons.push({ score: capped, text: 'Similar to shows you watch' });
    }

    if (entry.programme.start <= nowMs && entry.programme.stop > nowMs) {
      score += 0.5;
    }

    if (score > 0.3) {
      reasons.sort((a, b) => b.score - a.score);
      reason = reasons[0]?.text ?? reason;
      recommendations.push({
        ...entry,
        recommendationScore: Math.round(score * 100) / 100,
        reason,
      });
    }
  }

  return recommendations
    .sort((a, b) => b.recommendationScore - a.recommendationScore || a.programme.start - b.programme.start)
    .slice(0, limit);
}
