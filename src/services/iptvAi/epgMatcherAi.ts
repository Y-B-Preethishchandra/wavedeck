import type { GuideChannel } from '../../utils/iptv/guide';
import type { Channel } from '../../utils/iptv/playlist';
import { type ChunkedWorkOptions, runChunkedWork } from './iptvAiBatchRunner';

export type EpgMatchSuggestion = {
  guideChannel: GuideChannel;
  key: string;
  confidence: number;
  reason: string;
};

const NOISE_PREFIX_RE = /^(?:[a-z]{2,3}\s*[:|\-/]\s*|\[\s*[a-z]{2,3}\s*\]\s*)/i;
const NOISE_TAG_RE =
  /\b(?:uhd|fhd|hd|sd|4k|8k|hevc|h264|h265|60fps|50fps|raw|vip|backup|bak|alt|main|east|west|feed|tv)\b/gi;
const TIMESHIFT_RE = /(?:\s*[+-]\s*[1-9]\b|\(\s*[+-]\s*[1-9]\s*\))/g;
const BRACKETED_NOISE_RE = /\[[^\]]*\]|\([^)]*\)/g;

const stripCache = new Map<string, string>();

export function stripChannelNoiseTags(raw: string): string {
  const cached = stripCache.get(raw);
  if (cached !== undefined) return cached;

  const folded = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const result = folded
    .replace(NOISE_PREFIX_RE, ' ')
    .replace(BRACKETED_NOISE_RE, ' ')
    .replace(TIMESHIFT_RE, ' ')
    .replace(NOISE_TAG_RE, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

  if (stripCache.size > 10_000) stripCache.clear();
  stripCache.set(raw, result);
  return result;
}

function jaroWinkler(s1: string, s2: string): number {
  if (s1 === s2) return 1;
  if (!s1 || !s2) return 0;
  const maxDist = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
  const matched1 = new Uint8Array(s1.length);
  const matched2 = new Uint8Array(s2.length);
  let matches = 0;

  for (let i = 0; i < s1.length; i += 1) {
    const start = Math.max(0, i - maxDist);
    const end = Math.min(s2.length - 1, i + maxDist);
    for (let j = start; j <= end; j += 1) {
      if (matched2[j] || s1[i] !== s2[j]) continue;
      matched1[i] = 1;
      matched2[j] = 1;
      matches += 1;
      break;
    }
  }
  if (matches === 0) return 0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < s1.length; i += 1) {
    if (!matched1[i]) continue;
    while (!matched2[k]) k += 1;
    if (s1[i] !== s2[k]) transpositions += 1;
    k += 1;
  }

  const jaro =
    (matches / s1.length + matches / s2.length + (matches - transpositions / 2) / matches) /
    3;
  let prefix = 0;
  const maxPrefix = Math.min(4, s1.length, s2.length);
  while (prefix < maxPrefix && s1[prefix] === s2[prefix]) prefix += 1;
  return jaro + prefix * 0.1 * (1 - jaro);
}

function charTrigrams(text: string): Set<string> {
  const padded = `  ${text}  `;
  const set = new Set<string>();
  for (let i = 0; i <= padded.length - 3; i += 1) {
    set.add(padded.slice(i, i + 3));
  }
  return set;
}

function tokenJaccard(a: string, b: string): number {
  const ta = new Set(a.split(' ').filter(Boolean));
  const tb = new Set(b.split(' ').filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) {
    if (tb.has(t)) inter += 1;
  }
  return inter / (ta.size + tb.size - inter);
}

function trigramCosine(a: string, b: string): number {
  const ga = charTrigrams(a);
  const gb = charTrigrams(b);
  if (ga.size === 0 || gb.size === 0) return 0;
  let inter = 0;
  for (const g of ga) {
    if (gb.has(g)) inter += 1;
  }
  return inter / Math.sqrt(ga.size * gb.size);
}

export function computeEpgSimilarity(
  channel: Pick<Channel, 'name' | 'tvgId' | 'country'>,
  guideChannel: GuideChannel,
): { confidence: number; reason: string } {
  const cleanChannelName = stripChannelNoiseTags(channel.name);
  const cleanGuideName = stripChannelNoiseTags(guideChannel.name);
  const cleanTvgId = channel.tvgId ? stripChannelNoiseTags(channel.tvgId) : '';
  const cleanGuideId = stripChannelNoiseTags(guideChannel.id);

  let bestScore = 0;
  let reason = 'Name similarity';

  if (cleanChannelName && cleanGuideName) {
    const jw = jaroWinkler(cleanChannelName, cleanGuideName);
    const tri = trigramCosine(cleanChannelName, cleanGuideName);
    const tok = tokenJaccard(cleanChannelName, cleanGuideName);
    const nameScore = jw * 0.4 + tri * 0.35 + tok * 0.25;
    if (nameScore > bestScore) {
      bestScore = nameScore;
      reason = cleanChannelName === cleanGuideName ? 'Normalized name match' : 'Fuzzy name match';
    }
  }

  if (cleanTvgId && cleanGuideId) {
    const idJw = jaroWinkler(cleanTvgId, cleanGuideId);
    const idTri = trigramCosine(cleanTvgId, cleanGuideId);
    const idScore = idJw * 0.5 + idTri * 0.5;
    if (idScore > bestScore) {
      bestScore = idScore;
      reason = 'TVG ID similarity';
    }
  }

  if (channel.country) {
    const cc = channel.country.trim().toLowerCase();
    const idLower = guideChannel.id.toLowerCase();
    if (cc.length >= 2 && (idLower.endsWith(`.${cc}`) || idLower.includes(`.${cc}@`))) {
      bestScore = Math.min(1, bestScore + 0.08);
    }
  }

  return {
    confidence: Math.round(Math.max(0, Math.min(1, bestScore)) * 100) / 100,
    reason,
  };
}

export type GuideMatchIndex = {
  guideChannels: readonly GuideChannel[];
  byStrippedName: Map<string, GuideChannel[]>;
  byStrippedId: Map<string, GuideChannel[]>;
  byToken: Map<string, GuideChannel[]>;
  byTrigram: Map<string, GuideChannel[]>;
};

/** Pre-indexes guide channels by stripped name/ID, tokens, and trigrams for O(1)/O(k) lookup at 15k+ scale. */
export function buildGuideMatchIndex(guideChannels: readonly GuideChannel[]): GuideMatchIndex {
  const byStrippedName = new Map<string, GuideChannel[]>();
  const byStrippedId = new Map<string, GuideChannel[]>();
  const byToken = new Map<string, GuideChannel[]>();
  const byTrigram = new Map<string, GuideChannel[]>();

  const pushMap = (map: Map<string, GuideChannel[]>, key: string, gc: GuideChannel) => {
    if (!key) return;
    const list = map.get(key);
    if (list) list.push(gc);
    else map.set(key, [gc]);
  };

  for (let i = 0; i < guideChannels.length; i += 1) {
    const gc = guideChannels[i];
    const cleanName = stripChannelNoiseTags(gc.name);
    const cleanId = stripChannelNoiseTags(gc.id);
    pushMap(byStrippedName, cleanName, gc);
    pushMap(byStrippedId, cleanId, gc);

    const seenTokens = new Set<string>();
    for (const token of cleanName.split(' ')) {
      if (token.length >= 2 && !seenTokens.has(token)) {
        seenTokens.add(token);
        pushMap(byToken, token, gc);
      }
    }
    for (const token of cleanId.split(' ')) {
      if (token.length >= 2 && !seenTokens.has(token)) {
        seenTokens.add(token);
        pushMap(byToken, token, gc);
      }
    }

    if (cleanName.length >= 3) {
      const tris = charTrigrams(cleanName);
      for (const tri of tris) {
        const list = byTrigram.get(tri);
        if (list) {
          if (list.length < 40) list.push(gc);
        } else {
          byTrigram.set(tri, [gc]);
        }
      }
    }
  }

  return { guideChannels, byStrippedName, byStrippedId, byToken, byTrigram };
}

function selectCandidateGuideChannels(
  channel: Pick<Channel, 'name' | 'tvgId'>,
  index: GuideMatchIndex,
  maxCandidates = 30,
): GuideChannel[] {
  const cleanName = stripChannelNoiseTags(channel.name);
  const cleanId = channel.tvgId ? stripChannelNoiseTags(channel.tvgId) : '';

  const exactId = cleanId ? index.byStrippedId.get(cleanId) : undefined;
  if (exactId && exactId.length > 0) return exactId;
  const exactName = cleanName ? index.byStrippedName.get(cleanName) : undefined;
  if (exactName && exactName.length > 0) return exactName;

  const scores = new Map<GuideChannel, number>();
  const bump = (list: GuideChannel[] | undefined, weight: number) => {
    if (!list) return;
    for (let i = 0; i < list.length; i += 1) {
      const gc = list[i];
      scores.set(gc, (scores.get(gc) ?? 0) + weight);
    }
  };

  if (cleanName) {
    for (const token of cleanName.split(' ')) {
      if (token.length >= 2) bump(index.byToken.get(token), 3);
    }
    for (const tri of charTrigrams(cleanName)) {
      bump(index.byTrigram.get(tri), 1);
    }
  }
  if (cleanId) {
    for (const token of cleanId.split(' ')) {
      if (token.length >= 2) bump(index.byToken.get(token), 2);
    }
  }

  if (scores.size === 0) return [];
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxCandidates)
    .map(([gc]) => gc);
}

/** Suggests top XMLTV guide channels for an IPTV channel using on-device fuzzy matching. */
export function suggestGuideChannelMatches(
  channel: Pick<Channel, 'name' | 'tvgId' | 'country'>,
  guideChannelsOrIndex: readonly GuideChannel[] | GuideMatchIndex,
  limit = 6,
): EpgMatchSuggestion[] {
  const candidates = Array.isArray(guideChannelsOrIndex)
    ? guideChannelsOrIndex.length > 250
      ? selectCandidateGuideChannels(channel, buildGuideMatchIndex(guideChannelsOrIndex))
      : guideChannelsOrIndex
    : selectCandidateGuideChannels(channel, guideChannelsOrIndex as GuideMatchIndex);

  if (candidates.length === 0) return [];
  const suggestions: EpgMatchSuggestion[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const guideChannel = candidates[i];
    const { confidence, reason } = computeEpgSimilarity(channel, guideChannel);
    if (confidence < 0.45) continue;
    suggestions.push({
      guideChannel,
      key: `${guideChannel.sourceId}:${guideChannel.id}`,
      confidence,
      reason,
    });
  }
  return suggestions
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit);
}

/** Batch-links unmatched channels to high-confidence XMLTV guide channels. */
export function autoLinkHighConfidenceEpgMatches(
  channels: readonly Channel[],
  guideChannels: readonly GuideChannel[],
  existingOverrides: Readonly<Record<string, string>>,
  hasExactOrNormalMatch: (channel: Channel) => boolean,
  minConfidence = 0.78,
): { nextOverrides: Record<string, string>; linkedCount: number } {
  const nextOverrides = { ...existingOverrides };
  let linkedCount = 0;
  if (guideChannels.length === 0) return { nextOverrides, linkedCount };

  const index = buildGuideMatchIndex(guideChannels);
  for (let i = 0; i < channels.length; i += 1) {
    const channel = channels[i];
    if (nextOverrides[channel.id] || hasExactOrNormalMatch(channel)) continue;
    const top = suggestGuideChannelMatches(channel, index, 1)[0];
    if (top && top.confidence >= minConfidence) {
      nextOverrides[channel.id] = top.key;
      linkedCount += 1;
    }
  }

  return { nextOverrides, linkedCount };
}

/** Non-blocking async version of `autoLinkHighConfidenceEpgMatches` for 15,000+ channels. */
export async function autoLinkHighConfidenceEpgMatchesAsync(
  channels: readonly Channel[],
  guideChannels: readonly GuideChannel[],
  existingOverrides: Readonly<Record<string, string>>,
  hasExactOrNormalMatch: (channel: Channel) => boolean,
  options: ChunkedWorkOptions & { minConfidence?: number } = {},
): Promise<{ nextOverrides: Record<string, string>; linkedCount: number; aborted: boolean }> {
  const minConfidence = options.minConfidence ?? 0.78;
  const nextOverrides = { ...existingOverrides };
  let linkedCount = 0;
  if (guideChannels.length === 0 || channels.length === 0) {
    return { nextOverrides, linkedCount, aborted: false };
  }

  const index = buildGuideMatchIndex(guideChannels);
  const { aborted } = await runChunkedWork(
    channels,
    (channel) => {
      if (nextOverrides[channel.id] || hasExactOrNormalMatch(channel)) return;
      const top = suggestGuideChannelMatches(channel, index, 1)[0];
      if (top && top.confidence >= minConfidence) {
        nextOverrides[channel.id] = top.key;
        linkedCount += 1;
      }
    },
    { batchSize: 400, frameBudgetMs: 8, preferIdle: true, ...options },
  );

  return { nextOverrides, linkedCount, aborted };
}
