import type { SubtitleTranslateTarget } from '../storage/iptvStorage';

export type SubtitleTranslationResult = {
  translatedText: string;
  engine: 'browser-ai' | 'offline-lexicon' | 'passthrough';
};

// Compact built-in offline phrase & dialogue lexicon for zero-network subtitle translation
// across English <-> Spanish, French, German, Portuguese, Italian.
const PHRASE_TRANSLATIONS: Record<string, Record<Exclude<SubtitleTranslateTarget, 'off'>, string>> = {
  'thank you': { en: 'thank you', es: 'gracias', fr: 'merci', de: 'danke', pt: 'obrigado', it: 'grazie' },
  'good morning': { en: 'good morning', es: 'buenos días', fr: 'bonjour', de: 'guten Morgen', pt: 'bom dia', it: 'buongiorno' },
  'good night': { en: 'good night', es: 'buenas noches', fr: 'bonne nuit', de: 'gute Nacht', pt: 'boa noite', it: 'buonanotte' },
  'i love you': { en: 'I love you', es: 'te quiero', fr: 'je t’aime', de: 'ich liebe dich', pt: 'eu te amo', it: 'ti amo' },
  'excuse me': { en: 'excuse me', es: 'disculpa', fr: 'excusez-moi', de: 'entschuldigung', pt: 'com licença', it: 'mi scusi' },
  "i don't know": { en: "I don't know", es: 'no lo sé', fr: 'je ne sais pas', de: 'ich weiß nicht', pt: 'não sei', it: 'non lo so' },
  'what happened': { en: 'what happened', es: 'qué pasó', fr: 'que s’est-il passé', de: 'was ist passiert', pt: 'o que aconteceu', it: 'cosa è successo' },
  'come here': { en: 'come here', es: 'ven aquí', fr: 'viens ici', de: 'komm her', pt: 'vem cá', it: 'vieni qui' },
  'let us go': { en: "let's go", es: 'vamos', fr: 'allons-y', de: 'gehen wir', pt: 'vamos', it: 'andiamo' },
  "let's go": { en: "let's go", es: 'vamos', fr: 'allons-y', de: 'gehen wir', pt: 'vamos', it: 'andiamo' },
  'breaking news': { en: 'breaking news', es: 'última hora', fr: 'dernière heure', de: 'eilmeldung', pt: 'última hora', it: 'ultima ora' },
  'coming up next': { en: 'coming up next', es: 'a continuación', fr: 'à suivre', de: 'als Nächstes', pt: 'a seguir', it: 'a seguire' },
};

const WORD_DICTIONARY_EN: Record<string, Partial<Record<Exclude<SubtitleTranslateTarget, 'off' | 'en'>, string>>> = {
  hello: { es: 'hola', fr: 'bonjour', de: 'hallo', pt: 'olá', it: 'ciao' },
  yes: { es: 'sí', fr: 'oui', de: 'ja', pt: 'sim', it: 'sì' },
  no: { es: 'no', fr: 'non', de: 'nein', pt: 'não', it: 'no' },
  please: { es: 'por favor', fr: 's’il vous plaît', de: 'bitte', pt: 'por favor', it: 'per favore' },
  sorry: { es: 'lo siento', fr: 'désolé', de: 'tut mir leid', pt: 'desculpa', it: 'scusa' },
  wait: { es: 'espera', fr: 'attends', de: 'warte', pt: 'espera', it: 'aspetta' },
  stop: { es: 'para', fr: 'arrête', de: 'stopp', pt: 'pare', it: 'ferma' },
  help: { es: 'ayuda', fr: 'aide', de: 'hilfe', pt: 'ajuda', it: 'aiuto' },
  today: { es: 'hoy', fr: 'aujourd’hui', de: 'heute', pt: 'hoje', it: 'oggi' },
  tonight: { es: 'esta noche', fr: 'ce soir', de: 'heute Abend', pt: 'hoje à noite', it: 'stasera' },
  tomorrow: { es: 'mañana', fr: 'demain', de: 'morgen', pt: 'amanhã', it: 'domani' },
  now: { es: 'ahora', fr: 'maintenant', de: 'jetzt', pt: 'agora', it: 'adesso' },
  live: { es: 'en vivo', fr: 'en direct', de: 'live', pt: 'ao vivo', it: 'in diretta' },
  news: { es: 'noticias', fr: 'actualités', de: 'Nachrichten', pt: 'notícias', it: 'notizie' },
  goal: { es: 'gol', fr: 'but', de: 'Tor', pt: 'gol', it: 'gol' },
  match: { es: 'partido', fr: 'match', de: 'Spiel', pt: 'jogo', it: 'partita' },
  team: { es: 'equipo', fr: 'équipe', de: 'Team', pt: 'equipe', it: 'squadra' },
  world: { es: 'mundo', fr: 'monde', de: 'Welt', pt: 'mundo', it: 'mondo' },
  time: { es: 'tiempo', fr: 'temps', de: 'Zeit', pt: 'tempo', it: 'tempo' },
  friend: { es: 'amigo', fr: 'ami', de: 'Freund', pt: 'amigo', it: 'amico' },
  family: { es: 'familia', fr: 'famille', de: 'Familie', pt: 'família', it: 'famiglia' },
  home: { es: 'casa', fr: 'maison', de: 'Zuhause', pt: 'casa', it: 'casa' },
  good: { es: 'bueno', fr: 'bon', de: 'gut', pt: 'bom', it: 'buono' },
  bad: { es: 'malo', fr: 'mauvais', de: 'schlecht', pt: 'mau', it: 'cattivo' },
  why: { es: 'por qué', fr: 'pourquoi', de: 'warum', pt: 'por quê', it: 'perché' },
  what: { es: 'qué', fr: 'quoi', de: 'was', pt: 'o que', it: 'cosa' },
  where: { es: 'dónde', fr: 'où', de: 'wo', pt: 'onde', it: 'dove' },
  who: { es: 'quién', fr: 'qui', de: 'wer', pt: 'quem', it: 'chi' },
  when: { es: 'cuándo', fr: 'quand', de: 'wann', pt: 'quando', it: 'quando' },
  welcome: { es: 'bienvenido', fr: 'bienvenue', de: 'willkommen', pt: 'bem-vindo', it: 'benvenuto' },
};

// Reverse lookup map (foreign word/phrase -> English) built once.
const FOREIGN_TO_EN = new Map<string, string>();
for (const [enKey, translations] of Object.entries(PHRASE_TRANSLATIONS)) {
  for (const [lang, val] of Object.entries(translations)) {
    if (lang !== 'en') FOREIGN_TO_EN.set(val.toLowerCase(), enKey);
  }
}
for (const [enWord, translations] of Object.entries(WORD_DICTIONARY_EN)) {
  for (const val of Object.values(translations)) {
    if (val) FOREIGN_TO_EN.set(val.toLowerCase(), enWord);
  }
}

const translationCache = new Map<string, SubtitleTranslationResult>();
type BrowserTranslatorInstance = { translate: (text: string) => Promise<string> };
const browserTranslatorPromises = new Map<string, Promise<BrowserTranslatorInstance | null>>();

function detectSimpleSourceLang(text: string): Exclude<SubtitleTranslateTarget, 'off'> {
  const lower = text.toLowerCase();
  if (/[ñ¿¡]|\b(hola|gracias|buenos|pero|como|está|qué)\b/.test(lower)) return 'es';
  if (/\b(bonjour|merci|avec|pour|c'est|mais|je|vous)\b/.test(lower)) return 'fr';
  if (/[äöüß]|\b(danke|und|ich|nicht|ist|mit|das)\b/.test(lower)) return 'de';
  if (/[ãõç]|\b(obrigado|não|com|para|você|está)\b/.test(lower)) return 'pt';
  if (/\b(grazie|ciao|perché|non|sono|questo|che)\b/.test(lower)) return 'it';
  return 'en';
}

async function tryBrowserOnDeviceTranslator(
  sourceLang: string,
  targetLang: string,
): Promise<BrowserTranslatorInstance | null> {
  const g = globalThis as typeof globalThis & {
    Translator?: {
      availability?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
      create?: (opts: { sourceLanguage: string; targetLanguage: string }) => Promise<BrowserTranslatorInstance>;
    };
  };
  if (!g.Translator?.create) return null;
  const key = `${sourceLang}->${targetLang}`;
  if (!browserTranslatorPromises.has(key)) {
    browserTranslatorPromises.set(
      key,
      (async () => {
        try {
          if (g.Translator?.availability) {
            const avail = await g.Translator.availability({
              sourceLanguage: sourceLang,
              targetLanguage: targetLang,
            });
            if (avail === 'unavailable') return null;
          }
          return await g.Translator!.create!({
            sourceLanguage: sourceLang,
            targetLanguage: targetLang,
          });
        } catch {
          return null;
        }
      })(),
    );
  }
  return browserTranslatorPromises.get(key) ?? null;
}

function translateOfflineLexicon(
  text: string,
  targetLang: Exclude<SubtitleTranslateTarget, 'off'>,
  sourceLang: Exclude<SubtitleTranslateTarget, 'off'>,
): string {
  if (sourceLang === targetLang) return text;
  let output = text;

  // 1) Replace known phrases first.
  for (const map of Object.values(PHRASE_TRANSLATIONS)) {
    const targetPhrase = map[targetLang];
    const sourcePhrase = map[sourceLang];
    if (!targetPhrase || !sourcePhrase) continue;
    const escaped = sourcePhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    output = output.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), targetPhrase);
  }
  if (output !== text) return output;

  // 2) Word-by-word lookup preserving punctuation and leading capitalization.
  return output.replace(/\p{L}+/gu, (word) => {
    const lower = word.toLowerCase();
    const enWord = sourceLang === 'en' ? lower : FOREIGN_TO_EN.get(lower);
    if (!enWord) return word;
    const replacement =
      targetLang === 'en'
        ? enWord
        : WORD_DICTIONARY_EN[enWord]?.[targetLang];
    if (!replacement) return word;
    if (word[0] && word[0] === word[0].toUpperCase()) {
      return replacement.charAt(0).toUpperCase() + replacement.slice(1);
    }
    return replacement;
  });
}

/** Translates subtitle cue text purely on-device (Browser AI Translator if available, else offline lexicon). */
export async function translateSubtitleCueOnDevice(
  text: string,
  targetLang: SubtitleTranslateTarget,
): Promise<SubtitleTranslationResult> {
  const trimmed = text.trim();
  if (!trimmed || targetLang === 'off') {
    return { translatedText: text, engine: 'passthrough' };
  }
  const cacheKey = `${targetLang}:${trimmed}`;
  const cached = translationCache.get(cacheKey);
  if (cached) return cached;

  const sourceLang = detectSimpleSourceLang(trimmed);
  if (sourceLang === targetLang) {
    return { translatedText: text, engine: 'passthrough' };
  }

  const browserTranslator = await tryBrowserOnDeviceTranslator(sourceLang, targetLang);
  if (browserTranslator) {
    try {
      const translatedText = await browserTranslator.translate(trimmed);
      const result: SubtitleTranslationResult = { translatedText, engine: 'browser-ai' };
      if (translationCache.size > 400) translationCache.clear();
      translationCache.set(cacheKey, result);
      return result;
    } catch {
      // Fall through cleanly to universal offline lexicon.
    }
  }

  const translatedText = translateOfflineLexicon(trimmed, targetLang, sourceLang);
  const result: SubtitleTranslationResult = {
    translatedText,
    engine: translatedText !== trimmed ? 'offline-lexicon' : 'passthrough',
  };
  if (translationCache.size > 400) translationCache.clear();
  translationCache.set(cacheKey, result);
  return result;
}
