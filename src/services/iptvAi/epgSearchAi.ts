import type { ScheduleSearchEntry } from '../../utils/iptv/guide';
import type { AiChannelCategory } from './channelClassifierAi';
import { type ChunkedWorkOptions, runChunkedWork } from './iptvAiBatchRunner';

export type ParsedChannelQueryIntent = {
  category?: AiChannelCategory;
  language?: string;
  country?: string;
  liveOnly?: boolean;
  residualQuery: string;
  hasIntent: boolean;
};

const INTENT_CATEGORY_TOKENS: Record<string, AiChannelCategory> = {
  sport: 'Sports',
  sports: 'Sports',
  football: 'Sports',
  soccer: 'Sports',
  news: 'News',
  movie: 'Movies',
  movies: 'Movies',
  cinema: 'Movies',
  film: 'Movies',
  series: 'Series',
  drama: 'Series',
  kids: 'Kids',
  cartoon: 'Kids',
  cartoons: 'Kids',
  anime: 'Kids',
  doc: 'Documentary',
  docs: 'Documentary',
  documentary: 'Documentary',
  documentaries: 'Documentary',
  music: 'Music',
  cooking: 'Lifestyle',
  food: 'Lifestyle',
  lifestyle: 'Lifestyle',
  entertainment: 'Entertainment',
};

const INTENT_LANGUAGE_TOKENS: Record<string, string> = {
  english: 'English',
  spanish: 'Spanish',
  espanol: 'Spanish',
  french: 'French',
  german: 'German',
  italian: 'Italian',
  portuguese: 'Portuguese',
  arabic: 'Arabic',
  hindi: 'Hindi',
};

const INTENT_COUNTRY_TOKENS: Record<string, string> = {
  us: 'US',
  usa: 'US',
  american: 'US',
  uk: 'UK',
  british: 'UK',
  canada: 'CA',
  canadian: 'CA',
  spain: 'ES',
  france: 'FR',
  germany: 'DE',
  italy: 'IT',
  brazil: 'BR',
  india: 'IN',
};

const CONCEPT_SYNONYMS: Record<string, string[]> = {
  space: ['cosmos', 'universe', 'nasa', 'astronomy', 'galaxy', 'planet', 'mars', 'rocket'],
  football: ['soccer', 'premier', 'uefa', 'champions', 'fifa', 'nfl', 'goal', 'match'],
  soccer: ['football', 'premier', 'uefa', 'champions', 'fifa', 'match'],
  cooking: ['chef', 'kitchen', 'recipe', 'baking', 'bake', 'food', 'culinary', 'restaurant'],
  food: ['cooking', 'chef', 'kitchen', 'recipe', 'culinary'],
  nature: ['wildlife', 'animals', 'planet', 'earth', 'ocean', 'forest', 'safari'],
  wildlife: ['nature', 'animals', 'safari', 'ocean', 'earth'],
  scifi: ['sci-fi', 'alien', 'future', 'cyber', 'space', 'robot'],
  crime: ['detective', 'murder', 'mystery', 'forensic', 'police', 'investigation'],
  comedy: ['funny', 'sitcom', 'standup', 'humor', 'laugh'],
  history: ['ancient', 'war', 'empire', 'civilization', 'biography'],
};

/** Parses natural-language phrases like "spanish news" or "live sports" into structured filters. */
export function parseNaturalChannelQuery(rawQuery: string): ParsedChannelQueryIntent {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length < 2) {
    return { residualQuery: rawQuery.trim(), hasIntent: false };
  }

  let category: AiChannelCategory | undefined;
  let language: string | undefined;
  let country: string | undefined;
  let liveOnly: boolean | undefined;
  const remaining: string[] = [];

  for (const token of tokens) {
    if (token === 'in' || token === 'from' || token === 'on' || token === 'shows') {
      continue;
    }
    if ((token === 'live' || token === 'now') && !liveOnly) {
      liveOnly = true;
      continue;
    }
    if (!category && INTENT_CATEGORY_TOKENS[token]) {
      category = INTENT_CATEGORY_TOKENS[token];
      continue;
    }
    if (!language && INTENT_LANGUAGE_TOKENS[token]) {
      language = INTENT_LANGUAGE_TOKENS[token];
      continue;
    }
    if (!country && INTENT_COUNTRY_TOKENS[token]) {
      country = INTENT_COUNTRY_TOKENS[token];
      continue;
    }
    remaining.push(token);
  }

  const hasIntent = Boolean(category || language || country || liveOnly);
  return {
    ...(category ? { category } : {}),
    ...(language ? { language } : {}),
    ...(country ? { country } : {}),
    ...(liveOnly ? { liveOnly } : {}),
    residualQuery: hasIntent ? remaining.join(' ') : rawQuery.trim(),
    hasIntent,
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/** Semantic BM25 + synonym expansion search over EPG programme entries. */
export function semanticSearchProgrammes<T extends ScheduleSearchEntry>(
  rawQuery: string,
  entries: readonly T[],
  limit = 60,
): T[] {
  const queryTokens = tokenize(rawQuery);
  if (queryTokens.length === 0) return entries.slice(0, limit);

  const expandedTerms = new Map<string, number>();
  for (const qt of queryTokens) {
    expandedTerms.set(qt, 1.0);
    for (const syn of CONCEPT_SYNONYMS[qt] ?? []) {
      if (!expandedTerms.has(syn)) expandedTerms.set(syn, 0.65);
    }
  }

  const docCount = entries.length || 1;
  const docFreq = new Map<string, number>();
  const tokenizedDocs = entries.map((entry) => {
    const tokens = tokenize(
      `${entry.programme.title} ${entry.programme.description ?? ''} ${entry.channel.name} ${entry.channel.group ?? ''}`,
    );
    const unique = new Set(tokens);
    for (const t of unique) {
      if (expandedTerms.has(t)) {
        docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
      }
    }
    return tokens;
  });

  const avgDocLen =
    tokenizedDocs.reduce((sum, doc) => sum + doc.length, 0) / docCount || 1;
  const k1 = 1.4;
  const b = 0.7;

  const scored: { entry: T; score: number }[] = [];
  const lowerRaw = rawQuery.trim().toLowerCase();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const doc = tokenizedDocs[i];
    const tf = new Map<string, number>();
    for (const t of doc) tf.set(t, (tf.get(t) ?? 0) + 1);

    let score = 0;
    for (const [term, queryWeight] of expandedTerms) {
      const freq = tf.get(term) ?? 0;
      if (freq > 0) {
        const df = docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
        const normTf = (freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * doc.length) / avgDocLen));
        score += idf * normTf * queryWeight;
      } else {
        // Substring / prefix bonus for partial words.
        for (const docToken of tf.keys()) {
          if (docToken.startsWith(term) || docToken.includes(term)) {
            score += 0.45 * queryWeight;
            break;
          }
        }
      }
    }

    if (entry.programme.title.toLowerCase().includes(lowerRaw)) {
      score += 2.0;
    }

    if (score > 0.15) {
      scored.push({ entry, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.entry);
}

/** Non-blocking chunked semantic BM25 search for large EPG datasets (15,000+ channels/shows). */
export async function semanticSearchProgrammesAsync<T extends ScheduleSearchEntry>(
  rawQuery: string,
  entries: readonly T[],
  options: ChunkedWorkOptions & { limit?: number } = {},
): Promise<{ results: T[]; aborted: boolean }> {
  const limit = options.limit ?? 60;
  if (entries.length <= 1_500 && !options.signal?.aborted) {
    return { results: semanticSearchProgrammes(rawQuery, entries, limit), aborted: false };
  }
  const queryTokens = tokenize(rawQuery);
  if (queryTokens.length === 0) {
    return { results: entries.slice(0, limit), aborted: false };
  }

  const expandedTerms = new Map<string, number>();
  for (const qt of queryTokens) {
    expandedTerms.set(qt, 1.0);
    for (const syn of CONCEPT_SYNONYMS[qt] ?? []) {
      if (!expandedTerms.has(syn)) expandedTerms.set(syn, 0.65);
    }
  }

  const docCount = entries.length || 1;
  const docFreq = new Map<string, number>();
  const tokenizedDocs: string[][] = new Array(entries.length);
  let totalTokens = 0;

  const pass1 = await runChunkedWork(
    entries,
    (entry, i) => {
      const tokens = tokenize(
        `${entry.programme.title} ${entry.programme.description ?? ''} ${entry.channel.name} ${entry.channel.group ?? ''}`,
      );
      tokenizedDocs[i] = tokens;
      totalTokens += tokens.length;
      const unique = new Set(tokens);
      for (const t of unique) {
        if (expandedTerms.has(t)) {
          docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
        }
      }
    },
    { batchSize: 1_000, frameBudgetMs: 8, ...options },
  );
  if (pass1.aborted) return { results: [], aborted: true };

  const avgDocLen = totalTokens / docCount || 1;
  const k1 = 1.4;
  const b = 0.7;
  const lowerRaw = rawQuery.trim().toLowerCase();
  const scored: { entry: T; score: number }[] = [];

  const pass2 = await runChunkedWork(
    entries,
    (entry, i) => {
      const doc = tokenizedDocs[i];
      const tf = new Map<string, number>();
      for (let j = 0; j < doc.length; j += 1) {
        const t = doc[j];
        tf.set(t, (tf.get(t) ?? 0) + 1);
      }
      let score = 0;
      for (const [term, queryWeight] of expandedTerms) {
        const freq = tf.get(term) ?? 0;
        if (freq > 0) {
          const df = docFreq.get(term) ?? 0;
          const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
          const normTf =
            (freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * doc.length) / avgDocLen));
          score += idf * normTf * queryWeight;
        } else {
          for (const docToken of tf.keys()) {
            if (docToken.startsWith(term) || docToken.includes(term)) {
              score += 0.45 * queryWeight;
              break;
            }
          }
        }
      }
      if (entry.programme.title.toLowerCase().includes(lowerRaw)) {
        score += 2.0;
      }
      if (score > 0.15) {
        scored.push({ entry, score });
      }
    },
    { batchSize: 1_000, frameBudgetMs: 8, ...options },
  );
  if (pass2.aborted) return { results: [], aborted: true };

  return {
    results: scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((item) => item.entry),
    aborted: false,
  };
}
