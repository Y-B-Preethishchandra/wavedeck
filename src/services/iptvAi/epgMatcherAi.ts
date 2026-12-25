import type { GuideChannel } from '../../utils/iptv/guide';
import type { Channel } from '../../utils/iptv/playlist';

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

export function stripChannelNoiseTags(raw: string): string {
  const folded = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return folded
    .replace(NOISE_PREFIX_RE, ' ')
    .replace(BRACKETED_NOISE_RE, ' ')
    .replace(TIMESHIFT_RE, ' ')
    .replace(NOISE_TAG_RE, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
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

/** Suggests top XMLTV guide channels for an IPTV channel using on-device fuzzy matching. */
export function suggestGuideChannelMatches(
  channel: Pick<Channel, 'name' | 'tvgId' | 'country'>,
  guideChannels: readonly GuideChannel[],
  limit = 6,
): EpgMatchSuggestion[] {
  if (guideChannels.length === 0) return [];
  const suggestions: EpgMatchSuggestion[] = [];
  for (const guideChannel of guideChannels) {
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

  for (const channel of channels) {
    if (nextOverrides[channel.id] || hasExactOrNormalMatch(channel)) continue;
    const top = suggestGuideChannelMatches(channel, guideChannels, 1)[0];
    if (top && top.confidence >= minConfidence) {
      nextOverrides[channel.id] = top.key;
      linkedCount += 1;
    }
  }

  return { nextOverrides, linkedCount };
}
