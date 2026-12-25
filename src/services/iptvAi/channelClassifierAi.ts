import type { Channel } from '../../utils/iptv/playlist';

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

const CATEGORY_PATTERNS: { category: AiChannelCategory; pattern: RegExp; weight: number }[] = [
  {
    category: 'Sports',
    pattern:
      /\b(sport|sports|espn|fox\s*sports|bein|sky\s*sports|tsn|dazn|nba|nfl|mlb|nhl|ufc|f1|formula|golf|tennis|cricket|football|soccer|premier\s*league|motorsport|wrestling|boxing|deportes|deporte|fussball|eurosport)\b/i,
    weight: 1.0,
  },
  {
    category: 'News',
    pattern:
      /\b(news|cnn|bbc\s*news|bbc\s*world|msnbc|cnbc|bloomberg|aljazeera|al\s*jazeera|euronews|sky\s*news|fox\s*news|france\s*24|dw\s*news|noticias|actualite|nachrichten|breaking|24\/7\s*news|weather)\b/i,
    weight: 1.0,
  },
  {
    category: 'Movies',
    pattern:
      /\b(movie|movies|cinema|cine|film|films|hbo|cinemax|showtime|starz|tcm|hallmark|thriller|action\s*tv|sci-fi|horror|comedy\s*movies|peliculas|pelicula|kino)\b/i,
    weight: 0.95,
  },
  {
    category: 'Kids',
    pattern:
      /\b(kids|cartoon|nick|nickelodeon|disney|junior|boomerang|pbs\s*kids|baby|cbbc|cbeebies|anime|infantil|kinder|jeunesse|toons)\b/i,
    weight: 1.0,
  },
  {
    category: 'Documentary',
    pattern:
      /\b(doc|docs|documentary|discovery|nat\s*geo|national\s*geographic|history|science|animal\s*planet|smithsonian|cosmos|nova|nature|wildlife|crime\s*investigation|doku)\b/i,
    weight: 0.95,
  },
  {
    category: 'Music',
    pattern:
      /\b(music|mtv|vh1|vevo|hits|radio|fm|jazz|rock|pop|hip\s*hop|classical|opera|concert|chillout|lounge|musica|musik)\b/i,
    weight: 0.9,
  },
  {
    category: 'Lifestyle',
    pattern:
      /\b(food|cooking|kitchen|chef|hgtv|travel|fashion|tlc|home|garden|diy|health|fitness|auto|car|motor)\b/i,
    weight: 0.85,
  },
  {
    category: 'Religious',
    pattern:
      /\b(gospel|faith|christian|church|quran|islam|catholic|ewtn|tbn|daystar|hope\s*channel|god\s*tv)\b/i,
    weight: 1.0,
  },
  {
    category: 'Series',
    pattern:
      /\b(series|drama|sitcom|comedy\s*central|fx|amc|tnt|tbs|usa\s*network|syfy|novelas|telenovela)\b/i,
    weight: 0.85,
  },
  {
    category: 'Entertainment',
    pattern:
      /\b(entertainment|abc|nbc|cbs|fox|bbc\s*one|bbc\s*two|itv|channel\s*4|bravo|e!|a&e|trutv|variety|general)\b/i,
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

export function classifyIptvChannel(
  channel: Pick<Channel, 'name' | 'group' | 'country' | 'language' | 'mediaType'>,
  programmeTitle?: string,
  programmeDescription?: string,
): ChannelAiClassification {
  const combined = `${channel.name} ${channel.group ?? ''} ${programmeTitle ?? ''} ${programmeDescription ?? ''}`;

  let bestCategory: AiChannelCategory =
    channel.mediaType === 'vod'
      ? 'Movies'
      : channel.mediaType === 'series'
        ? 'Series'
        : 'Entertainment';
  let bestScore = channel.mediaType === 'vod' || channel.mediaType === 'series' ? 0.65 : 0.35;

  for (const rule of CATEGORY_PATTERNS) {
    const matches = combined.match(new RegExp(rule.pattern.source, 'gi'));
    if (!matches) continue;
    const score = Math.min(0.99, 0.55 + matches.length * 0.18 * rule.weight);
    if (score > bestScore) {
      bestScore = score;
      bestCategory = rule.category;
    }
  }

  let inferredCountry = channel.country;
  let inferredLanguage = channel.language;
  if (!inferredCountry || !inferredLanguage) {
    for (const hint of COUNTRY_HINT_RULES) {
      if (hint.pattern.test(combined)) {
        inferredCountry ??= hint.country;
        inferredLanguage ??= hint.language;
        break;
      }
    }
  }

  return {
    category: bestCategory,
    confidence: Math.round(bestScore * 100) / 100,
    ...(inferredCountry ? { inferredCountry } : {}),
    ...(inferredLanguage ? { inferredLanguage } : {}),
  };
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

  for (const channel of channels) {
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
