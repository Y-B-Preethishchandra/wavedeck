import {
  MUSIC_AI_CLASSES,
  type MusicAiCategory,
  type MusicAiTag,
} from '../../types/musicAi';

export const MUSIC_AI_MODEL_SAMPLE_RATE = 16_000;
export const MUSIC_AI_MAX_ANALYSIS_DURATION_SECONDS = 5 * 60;

const TAG_SCORE_THRESHOLDS: Record<MusicAiCategory, number> = {
  genre: 0.08,
  mood: 0.005,
  theme: 0.005,
};

export function getSampleOffsets(length: number, sampleCount: number): number[] {
  const lastOffset = Math.max(0, length - sampleCount);
  return [...new Set([0, Math.floor(lastOffset / 2), lastOffset])];
}

export function extractTagsFromScores(
  scores: readonly number[],
  classCount: number,
): MusicAiTag[] {
  const candidates = MUSIC_AI_CLASSES
    .filter(({ classIndex }) => classIndex < classCount)
    .map(({ classIndex, category, label }) => ({
      category,
      label,
      score: scores[classIndex] ?? 0,
    }))
    .filter(({ category, score }) => score >= TAG_SCORE_THRESHOLDS[category])
    .sort((first, second) => second.score - first.score);
  const categories: MusicAiTag['category'][] = ['genre', 'mood', 'theme'];
  return categories
    .flatMap((category) =>
      candidates.filter((tag) => tag.category === category).slice(0, 2),
    )
    .sort((first, second) => second.score - first.score);
}
