import type { Channel } from '../../utils/iptv/playlist';
import { type ChunkedWorkOptions, runChunkedWork } from './iptvAiBatchRunner';

export type AiChannelCategory =
  | 'Sports'
  | 'News'
  | 'Movies'
  | 'Series'
  | 'Kids'
  | 'Documentary'
  | 'Music'
  | 'Entertainment'
  | 'Lifestyle'
  | 'Religious';

export type ChannelAiClassification = {
  category: AiChannelCategory;
  confidence: number;
  inferredCountry?: string;
  inferredLanguage?: string;
};

const CATEGORY_RULES_COMPILED: {
  category: AiChannelCategory;
  globalPattern: RegExp;
  weight: number;
}[] = [
  {
    category: 'Sports',
    globalPattern:
      /\b(sport|sports|espn|fox\s*sports|bein|sky\s*sports|tsn|dazn|nba|nfl|mlb|nhl|ufc|f1|formula|golf|tennis|cricket|football|soccer|premier\s*league|motorsport|wrestling|boxing|deportes|deporte|fussball|eurosport)\b/gi,
    weight: 1.0,
  },
  {
    category: 'News',
    globalPattern:
      /\b(news|cnn|bbc\s*news|bbc\s*world|msnbc|cnbc|bloomberg|aljazeera|al\s*jazeera|euronews|sky\s*news|fox\s*news|france\s*24|dw\s*news|noticias|actualite|nachrichten|breaking|24\/7\s*news|weather)\b/gi,
    weight: 1.0,
  },
  {
    category: 'Movies',
    globalPattern:
      /\b(movie|movies|cinema|cine|film|films|hbo|cinemax|showtime|starz|tcm|hallmark|thriller|action\s*tv|sci-fi|horror|comedy\s*movies|peliculas|pelicula|kino)\b/gi,
    weight: 0.95,
  },
  {
    category: 'Kids',
    globalPattern:
      /\b(kids|cartoon|nick|nickelodeon|disney|junior|boomerang|pbs\s*kids|baby|cbbc|cbeebies|anime|infantil|kinder|jeunesse|toons)\b/gi,
    weight: 1.0,
  },
  {
    category: 'Documentary',
    globalPattern:
      /\b(doc|docs|documentary|discovery|nat\s*geo|national\s*geographic|history|science|animal\s*planet|smithsonian|cosmos|nova|nature|wildlife|crime\s*investigation|doku)\b/gi,
    weight: 0.95,
  },
  {
    category: 'Music',
    globalPattern:
      /\b(music|mtv|vh1|vevo|hits|radio|fm|jazz|rock|pop|hip\s*hop|classical|opera|concert|chillout|lounge|musica|musik)\b/gi,
    weight: 0.9,
  },
  {
    category: 'Lifestyle',
    globalPattern:
      /\b(food|cooking|kitchen|chef|hgtv|travel|fashion|tlc|home|garden|diy|health|fitness|auto|car|motor)\b/gi,
    weight: 0.85,
  },
  {
    category: 'Religious',
    globalPattern:
      /\b(gospel|faith|christian|church|quran|islam|catholic|ewtn|tbn|daystar|hope\s*channel|god\s*tv)\b/gi,
    weight: 1.0,
  },
  {
    category: 'Series',
    globalPattern:
      /\b(series|drama|sitcom|comedy\s*central|fx|amc|tnt|tbs|usa\s*network|syfy|novelas|telenovela)\b/gi,
    weight: 0.85,
  },
  {
    category: 'Entertainment',
    globalPattern:
      /\b(entertainment|abc|nbc|cbs|fox|bbc\s*one|bbc\s*two|itv|channel\s*4|bravo|e!|a&e|trutv|variety|general)\b/gi,
    weight: 0.7,
  },
];

const COUNTRY_HINT_RULES: { country: string; language?: string; pattern: RegExp }[] = [
  { country: 'US', language: 'English', pattern: /^(?:us|usa)\s*[:|\-/]|\[(?:us|usa)\]|\b(?:usa|espn|cnn|msnbc|cnbc|pbs|nbc|cbs|abc)\b/i },
  { country: 'UK', language: 'English', pattern: /^(?:uk|gb)\s*[:|\-/]|\[(?:uk|gb)\]|\b(?:bbc|itv|channel\s*4|sky\s*news)\b/i },
  { country: 'CA', language: 'English', pattern: /^(?:ca|can)\s*[:|\-/]|\[(?:ca|can)\]|\b(?:cbc|ctv|tsn|sportsnet)\b/i },
  { country: 'ES', language: 'Spanish', pattern: /^(?:es|esp|lat|mx)\s*[:|\-/]|\[(?:es|esp|lat|mx)\]|\b(?:espanol|español|noticias|deportes|telemundo|univision)\b/i },
  { country: 'FR', language: 'French', pattern: /^(?:fr|fra)\s*[:|\-/]|\[(?:fr|fra)\]|\b(?:france\s*24|tf1|m6|francais|français)\b/i },
  { country: 'DE', language: 'German', pattern: /^(?:de|deu|ger)\s*[:|\-/]|\[(?:de|deu|ger)\]|\b(?:ard|zdf|rtl|prosieben|deutsch|nachrichten)\b/i },
  { country: 'IT', language: 'Italian', pattern: /^(?:it|ita)\s*[:|\-/]|\[(?:it|ita)\]|\b(?:rai|mediaset|italiano)\b/i },
  { country: 'BR', language: 'Portuguese', pattern: /^(?:br|pt|bra)\s*[:|\-/]|\[(?:br|pt)\]|\b(?:globo|sbt|portugues|português)\b/i },
  { country: 'IN', language: 'Hindi', pattern: /^(?:in|ind)\s*[:|\-/]|\[(?:in|ind)\]|\b(?:hindi|bollywood|zee|star\s*plus|aaj\s*tak|ndtv)\b/i },
  { country: 'AE', language: 'Arabic', pattern: /^(?:ar|ara|ae|sa)\s*[:|\-/]|\[(?:ar|ara)\]|\b(?:arabic|mbc|rotana|al\s*jazeera)\b/i },
];

const baseChannelClassificationCache = new WeakMap<
  Pick<Channel, 'name' | 'group' | 'country' | 'language' | 'mediaType'>,
  ChannelAiClassification
>();

export function classifyIptvChannel(
  channel: Pick<Channel, 'name' | 'group' | 'country' | 'language' | 'mediaType'>,
  programmeTitle?: string,
  programmeDescription?: string,
): ChannelAiClassification {
  const hasProgrammeContext = Boolean(programmeTitle || programmeDescription);
  if (!hasProgrammeContext) {
    const cached = baseChannelClassificationCache.get(channel);
    if (cached) return cached;
  }

  const combined = hasProgrammeContext
    ? `${channel.name} ${channel.group ?? ''} ${programmeTitle ?? ''} ${programmeDescription ?? ''}`
    : `${channel.name} ${channel.group ?? ''}`;

  let bestCategory: AiChannelCategory =
    channel.mediaType === 'vod'
      ? 'Movies'
      : channel.mediaType === 'series'
        ? 'Series'
        : 'Entertainment';
  let bestScore = channel.mediaType === 'vod' || channel.mediaType === 'series' ? 0.65 : 0.35;

  for (let i = 0; i < CATEGORY_RULES_COMPILED.length; i += 1) {
    const rule = CATEGORY_RULES_COMPILED[i];
    rule.globalPattern.lastIndex = 0;
    let matchCount = 0;
    while (rule.globalPattern.exec(combined) !== null) {
      matchCount += 1;
      if (matchCount >= 3) break;
    }
    if (matchCount === 0) continue;
    const score = Math.min(0.99, 0.55 + matchCount * 0.18 * rule.weight);
    if (score > bestScore) {
      bestScore = score;
      bestCategory = rule.category;
    }
  }

  let inferredCountry = channel.country;
  let inferredLanguage = channel.language;
  if (!inferredCountry || !inferredLanguage) {
    for (let i = 0; i < COUNTRY_HINT_RULES.length; i += 1) {
      const hint = COUNTRY_HINT_RULES[i];
      if (hint.pattern.test(combined)) {
        inferredCountry ??= hint.country;
        inferredLanguage ??= hint.language;
        break;
      }
    }
  }

  const result: ChannelAiClassification = {
    category: bestCategory,
    confidence: Math.round(bestScore * 100) / 100,
    ...(inferredCountry ? { inferredCountry } : {}),
    ...(inferredLanguage ? { inferredLanguage } : {}),
  };
  if (!hasProgrammeContext && typeof channel === 'object' && channel !== null) {
    baseChannelClassificationCache.set(channel, result);
  }
  return result;
}

export function buildAiChannelCategoryMap(
  channels: readonly Channel[],
  liveTitleByChannelId?: ReadonlyMap<string, { title?: string; description?: string }>,
): {
  byChannelId: Map<string, ChannelAiClassification>;
  categoryCounts: { category: AiChannelCategory; count: number }[];
} {
  const byChannelId = new Map<string, ChannelAiClassification>();
  const counts = new Map<AiChannelCategory, number>();

  for (let i = 0; i < channels.length; i += 1) {
    const channel = channels[i];
    const prog = liveTitleByChannelId?.get(channel.id);
    const classification = classifyIptvChannel(channel, prog?.title, prog?.description);
    byChannelId.set(channel.id, classification);
    counts.set(classification.category, (counts.get(classification.category) ?? 0) + 1);
  }

  const categoryCounts = [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  return { byChannelId, categoryCounts };
}

/**
 * Chunked non-blocking channel classifier for 15,000+ channel playlists.
 * Yields between frame-budgeted slices and stops immediately if aborted.
 */
export async function buildAiChannelCategoryMapAsync(
  channels: readonly Channel[],
  liveTitleByChannelId?: ReadonlyMap<string, { title?: string; description?: string }>,
  options: ChunkedWorkOptions = {},
): Promise<{
  byChannelId: Map<string, ChannelAiClassification>;
  categoryCounts: { category: AiChannelCategory; count: number }[];
  aborted: boolean;
}> {
  if (channels.length <= 1_500 && !options.signal?.aborted) {
    return { ...buildAiChannelCategoryMap(channels, liveTitleByChannelId), aborted: false };
  }

  const byChannelId = new Map<string, ChannelAiClassification>();
  const counts = new Map<AiChannelCategory, number>();
  const { aborted } = await runChunkedWork(
    channels,
    (channel) => {
      const prog = liveTitleByChannelId?.get(channel.id);
      const classification = classifyIptvChannel(channel, prog?.title, prog?.description);
      byChannelId.set(channel.id, classification);
      counts.set(classification.category, (counts.get(classification.category) ?? 0) + 1);
    },
    { batchSize: 1_500, frameBudgetMs: 8, preferIdle: true, ...options },
  );

  if (aborted) {
    return { byChannelId: new Map(), categoryCounts: [], aborted: true };
  }

  const categoryCounts = [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  return { byChannelId, categoryCounts, aborted: false };
}
