import type { MusicAiProfile, MusicAiTag } from '../../types/musicAi';
import type { Track } from '../../types/music';
import { type ChunkedWorkOptions, runChunkedWork } from '../iptvAi/iptvAiBatchRunner';
import {
  cosineSimilarity,
  harmonicKeyCompatibility,
} from './audioDspAnalysis';

export type RecommendationCandidate = {
  id: string;
  title?: string;
  artist?: string;
  genre?: string;
  bpm?: number;
  favorite?: boolean;
  playCount?: number;
  completedCount?: number;
  skippedCount?: number;
  listeningSeconds?: number;
  lastPlayedAt?: number;
  unavailable?: boolean;
  aiTags?: MusicAiTag[];
  aiProfile?: MusicAiProfile;
  aiError?: string;
};

export type UserTasteProfile = {
  embedding: number[] | null;
  tagWeights: Map<string, number>;
  preferredEnergy: number;
  hasSignals: boolean;
};

function tagKey(tag: Pick<MusicAiTag, 'category' | 'label'>): string {
  return `${tag.category}:${tag.label.trim().toLocaleLowerCase()}`;
}

/** Strips stored AI analysis metadata so a track is immediately re-queued. */
export function clearTrackAiAnalysisFields<
  T extends {
    aiTags?: MusicAiTag[];
    aiProfile?: MusicAiProfile;
    aiAnalyzedAt?: number;
    aiAnalysisVersion?: number;
    aiError?: string;
  },
>(track: T): T {
  const cleared = { ...track };
  delete cleared.aiError;
  delete cleared.aiTags;
  delete cleared.aiProfile;
  delete cleared.aiAnalyzedAt;
  delete cleared.aiAnalysisVersion;
  return cleared;
}

/** Builds an on-device taste vector from completed plays, favorites, and skips. */
export function buildUserTasteProfile(
  tracks: readonly RecommendationCandidate[],
): UserTasteProfile {
  const tagWeights = new Map<string, number>();
  let embeddingSum: number[] | null = null;
  let embeddingWeightTotal = 0;
  let energySum = 0;
  let energyWeight = 0;
  let hasSignals = false;

  for (let i = 0; i < tracks.length; i += 1) {
    const track = tracks[i];
    if (track.unavailable === true || track.aiError) continue;
    const completed = track.completedCount ?? 0;
    const skipped = track.skippedCount ?? 0;
    const plays = track.playCount ?? 0;
    const favBonus = track.favorite ? 2.5 : 0;
    const affinity = favBonus + completed * 1.4 + plays * 0.25 - skipped * 1.6;
    if (Math.abs(affinity) < 0.05) continue;
    hasSignals = true;

    const tags = track.aiTags;
    if (tags) {
      for (let t = 0; t < tags.length; t += 1) {
        const tag = tags[t];
        const key = tagKey(tag);
        tagWeights.set(key, (tagWeights.get(key) ?? 0) + affinity * tag.score);
      }
    }

    const emb = track.aiProfile?.embedding;
    if (emb && emb.length > 0 && affinity > 0) {
      if (!embeddingSum) embeddingSum = new Array<number>(emb.length).fill(0);
      const len = Math.min(embeddingSum.length, emb.length);
      for (let k = 0; k < len; k += 1) {
        embeddingSum[k] += emb[k] * affinity;
      }
      embeddingWeightTotal += affinity;
    }

    if (typeof track.aiProfile?.energy === 'number' && affinity > 0) {
      energySum += track.aiProfile.energy * affinity;
      energyWeight += affinity;
    }
  }

  let normalizedEmbedding: number[] | null = null;
  if (embeddingSum && embeddingWeightTotal > 0) {
    let normSq = 0;
    for (let i = 0; i < embeddingSum.length; i += 1) {
      embeddingSum[i] /= embeddingWeightTotal;
      normSq += embeddingSum[i] * embeddingSum[i];
    }
    if (normSq > 1e-10) {
      const inv = 1 / Math.sqrt(normSq);
      normalizedEmbedding = embeddingSum.map((v) => v * inv);
    }
  }

  return {
    embedding: normalizedEmbedding,
    tagWeights,
    preferredEnergy: energyWeight > 0 ? energySum / energyWeight : 0.5,
    hasSignals,
  };
}

/** Scores a track for personalized, skip-aware, time-of-day-aware recommendations. */
export function scoreTrackForUser(
  track: RecommendationCandidate,
  taste: UserTasteProfile,
  hourOfDay = new Date().getHours(),
): number {
  const tags = track.aiTags ?? [];
  let tagConfidence = 0;
  for (let i = 0; i < Math.min(3, tags.length); i += 1) {
    tagConfidence += tags[i].score;
  }
  const completed = track.completedCount ?? 0;
  const skipped = track.skippedCount ?? 0;
  const completionSignal =
    completed + skipped > 0
      ? (completed - skipped * 1.25) / (completed + skipped + 2)
      : 0;
  const favSignal = track.favorite ? 0.35 : 0;

  let tasteSignal = 0;
  if (taste.hasSignals) {
    if (taste.embedding && track.aiProfile?.embedding?.length) {
      tasteSignal += cosineSimilarity(taste.embedding, track.aiProfile.embedding) * 0.9;
    }
    for (let i = 0; i < tags.length; i += 1) {
      const tag = tags[i];
      const w = taste.tagWeights.get(tagKey(tag)) ?? 0;
      tasteSignal += Math.max(-0.5, Math.min(0.8, w * 0.12)) * tag.score;
    }
  }

  let timeBonus = 0;
  if (typeof track.aiProfile?.energy === 'number') {
    const isNight = hourOfDay >= 22 || hourOfDay < 6;
    const isActiveDay = hourOfDay >= 9 && hourOfDay < 19;
    const targetEnergy = isNight ? 0.32 : isActiveDay ? 0.62 : taste.preferredEnergy;
    timeBonus = (1 - Math.abs(track.aiProfile.energy - targetEnergy)) * 0.18;
  }

  const discoveryNudge = (track.playCount ?? 0) === 0 ? 0.12 : 0;

  return (
    tagConfidence * 0.45 +
    completionSignal * 0.4 +
    favSignal +
    tasteSignal +
    timeBonus +
    discoveryNudge
  );
}

function scoreSimilarityCandidate(
  seed: RecommendationCandidate,
  seedTags: ReadonlySet<string>,
  seedBpm: number | undefined,
  seedGenre: string | undefined,
  seedArtist: string | undefined,
  candidate: RecommendationCandidate,
): number {
  let score = 0;
  if (seed.aiProfile?.embedding?.length && candidate.aiProfile?.embedding?.length) {
    score += cosineSimilarity(seed.aiProfile.embedding, candidate.aiProfile.embedding) * 0.55;
  }

  if (seedTags.size > 0 && candidate.aiTags?.length) {
    let overlap = 0;
    for (let i = 0; i < candidate.aiTags.length; i += 1) {
      const tag = candidate.aiTags[i];
      if (seedTags.has(tagKey(tag))) overlap += tag.score;
    }
    score += Math.min(0.35, overlap * 0.45);
  }

  const candBpm = candidate.bpm ?? candidate.aiProfile?.detectedBpm;
  if (seedBpm && candBpm) {
    const bpmRatio = Math.min(seedBpm, candBpm) / Math.max(seedBpm, candBpm);
    score += bpmRatio * 0.15;
  }

  if (seed.aiProfile?.keyIndex !== undefined && candidate.aiProfile?.keyIndex !== undefined) {
    score += harmonicKeyCompatibility(seed.aiProfile.keyIndex, candidate.aiProfile.keyIndex) * 0.1;
  }

  if (seedGenre && candidate.genre?.trim().toLocaleLowerCase() === seedGenre) {
    score += 0.12;
  }
  if (seedArtist && candidate.artist?.trim().toLocaleLowerCase() === seedArtist) {
    score += 0.08;
  }

  if ((candidate.skippedCount ?? 0) > (candidate.completedCount ?? 0) + 2) {
    score -= 0.1;
  }
  return score;
}

/** Finds acoustically and stylistically similar tracks ("More Like This" / Song Radio). */
export function findSimilarTracks<T extends RecommendationCandidate>(
  seed: T,
  candidates: readonly T[],
  limit = 25,
): T[] {
  const seedTags = new Set((seed.aiTags ?? []).map(tagKey));
  const seedBpm = seed.bpm ?? seed.aiProfile?.detectedBpm;
  const seedGenre = seed.genre?.trim().toLocaleLowerCase();
  const seedArtist = seed.artist?.trim().toLocaleLowerCase();

  const scored: { track: T; score: number }[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    if (candidate.id === seed.id || candidate.unavailable === true) continue;
    const score = scoreSimilarityCandidate(
      seed,
      seedTags,
      seedBpm,
      seedGenre,
      seedArtist,
      candidate,
    );
    if (score > 0.05) {
      scored.push({ track: candidate, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.track);
}

/** Non-blocking chunked similarity search for 10,000+ track libraries. */
export async function findSimilarTracksAsync<T extends RecommendationCandidate>(
  seed: T,
  candidates: readonly T[],
  options: ChunkedWorkOptions & { limit?: number } = {},
): Promise<{ tracks: T[]; aborted: boolean }> {
  const limit = options.limit ?? 25;
  if (candidates.length <= 2_000 && !options.signal?.aborted) {
    return { tracks: findSimilarTracks(seed, candidates, limit), aborted: false };
  }

  const seedTags = new Set((seed.aiTags ?? []).map(tagKey));
  const seedBpm = seed.bpm ?? seed.aiProfile?.detectedBpm;
  const seedGenre = seed.genre?.trim().toLocaleLowerCase();
  const seedArtist = seed.artist?.trim().toLocaleLowerCase();
  const scored: { track: T; score: number }[] = [];

  const { aborted } = await runChunkedWork(
    candidates,
    (candidate) => {
      if (candidate.id === seed.id || candidate.unavailable === true) return;
      const score = scoreSimilarityCandidate(
        seed,
        seedTags,
        seedBpm,
        seedGenre,
        seedArtist,
        candidate,
      );
      if (score > 0.05) {
        scored.push({ track: candidate, score });
      }
    },
    { batchSize: 1_500, frameBudgetMs: 8, ...options },
  );

  if (aborted) return { tracks: [], aborted: true };
  return {
    tracks: scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((item) => item.track),
    aborted: false,
  };
}

function transitionScore(prev: RecommendationCandidate, cand: RecommendationCandidate): number {
  const prevBpm = prev.bpm ?? prev.aiProfile?.detectedBpm;
  const prevEnergy = prev.aiProfile?.energy;
  const prevKey = prev.aiProfile?.keyIndex;
  let score = 0;
  if (prev.aiProfile?.embedding?.length && cand.aiProfile?.embedding?.length) {
    score += cosineSimilarity(prev.aiProfile.embedding, cand.aiProfile.embedding) * 0.4;
  }
  score += harmonicKeyCompatibility(prevKey, cand.aiProfile?.keyIndex) * 0.25;
  const candBpm = cand.bpm ?? cand.aiProfile?.detectedBpm;
  if (prevBpm && candBpm) {
    score += (1 - Math.min(1, Math.abs(prevBpm - candBpm) / 60)) * 0.2;
  }
  if (prevEnergy !== undefined && cand.aiProfile?.energy !== undefined) {
    score += (1 - Math.abs(prevEnergy - cand.aiProfile.energy)) * 0.15;
  }
  return score;
}

const SMOOTH_ORDER_WINDOW = 96;

/**
 * Orders a queue smoothly by harmonic key, energy continuity, and BPM proximity.
 * Uses a bounded lookahead window (O(N * W)) so even 10,000+ track queues finish in milliseconds.
 */
export function orderTracksSmoothly<T extends RecommendationCandidate>(
  tracks: readonly T[],
): T[] {
  if (tracks.length <= 2) return [...tracks];
  const remaining = [...tracks];
  const ordered: T[] = [remaining[0]];
  let head = 1;
  // Swap-pop removal keeps O(1) removal per step while scanning a bounded window.
  const active = remaining.slice(head);

  while (active.length > 0) {
    const prev = ordered[ordered.length - 1];
    const scanCount = Math.min(active.length, SMOOTH_ORDER_WINDOW);
    const stride = active.length > SMOOTH_ORDER_WINDOW
      ? Math.max(1, Math.floor(active.length / SMOOTH_ORDER_WINDOW))
      : 1;

    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let step = 0, idx = 0; step < scanCount && idx < active.length; step += 1, idx += stride) {
      const score = transitionScore(prev, active[idx]);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = idx;
      }
    }
    ordered.push(active[bestIndex]);
    const last = active.pop()!;
    if (bestIndex < active.length) {
      active[bestIndex] = last;
    }
  }
  void head;
  return ordered;
}

/** Non-blocking chunked queue smooth ordering for very large (10,000+) queues. */
export async function orderTracksSmoothlyAsync<T extends RecommendationCandidate>(
  tracks: readonly T[],
  options: ChunkedWorkOptions = {},
): Promise<{ ordered: T[]; aborted: boolean }> {
  if (tracks.length <= 1_500 && !options.signal?.aborted) {
    return { ordered: orderTracksSmoothly(tracks), aborted: false };
  }
  if (tracks.length <= 2) return { ordered: [...tracks], aborted: false };

  const active = tracks.slice(1);
  const ordered: T[] = [tracks[0]];
  const stepIndices = Array.from({ length: active.length }, (_, i) => i);

  const { aborted } = await runChunkedWork(
    stepIndices,
    () => {
      if (active.length === 0) return;
      const prev = ordered[ordered.length - 1];
      const scanCount = Math.min(active.length, SMOOTH_ORDER_WINDOW);
      const stride = active.length > SMOOTH_ORDER_WINDOW
        ? Math.max(1, Math.floor(active.length / SMOOTH_ORDER_WINDOW))
        : 1;
      let bestIndex = 0;
      let bestScore = -Infinity;
      for (let step = 0, idx = 0; step < scanCount && idx < active.length; step += 1, idx += stride) {
        const score = transitionScore(prev, active[idx]);
        if (score > bestScore) {
          bestScore = score;
          bestIndex = idx;
        }
      }
      ordered.push(active[bestIndex]);
      const last = active.pop()!;
      if (bestIndex < active.length) {
        active[bestIndex] = last;
      }
    },
    { batchSize: 600, frameBudgetMs: 8, ...options },
  );

  return aborted ? { ordered: [], aborted: true } : { ordered, aborted: false };
}

export type SmartCrossfadeParams = {
  effectiveDurationSec: number;
  incomingStartSec: number;
};

/** Computes AI-aware crossfade duration & incoming intro-silence trim. */
export function computeSmartCrossfadeParams(
  outgoingTrack: Pick<Track, 'bpm' | 'aiProfile'> | null | undefined,
  incomingTrack: Pick<Track, 'bpm' | 'duration' | 'aiProfile'> | null | undefined,
  baseCrossfadeSeconds: number,
): SmartCrossfadeParams {
  const safeBase = Math.max(0.5, baseCrossfadeSeconds);
  if (!incomingTrack) {
    return { effectiveDurationSec: safeBase, incomingStartSec: 0 };
  }

  const rawIntroSilence = incomingTrack.aiProfile?.introSilenceSec ?? 0;
  const maxIntroTrim =
    typeof incomingTrack.duration === 'number' && incomingTrack.duration > 0
      ? incomingTrack.duration * 0.15
      : 8;
  const incomingStartSec = Math.max(0, Math.min(rawIntroSilence, maxIntroTrim, 8));

  const bpmOut = outgoingTrack?.bpm ?? outgoingTrack?.aiProfile?.detectedBpm;
  const bpmIn = incomingTrack.bpm ?? incomingTrack.aiProfile?.detectedBpm;
  let effectiveDurationSec = safeBase;
  if (
    typeof bpmOut === 'number' &&
    typeof bpmIn === 'number' &&
    bpmOut > 0 &&
    bpmIn > 0
  ) {
    const tempoRatioDiff = Math.abs(bpmOut - bpmIn) / Math.max(bpmOut, bpmIn);
    if (tempoRatioDiff <= 0.08) {
      effectiveDurationSec = Math.min(12, safeBase * 1.25);
    } else if (tempoRatioDiff >= 0.35) {
      effectiveDurationSec = Math.max(1.5, safeBase * 0.85);
    }
  }

  if (typeof incomingTrack.duration === 'number' && incomingTrack.duration > 0) {
    effectiveDurationSec = Math.min(effectiveDurationSec, incomingTrack.duration * 0.5);
  }
  return {
    effectiveDurationSec: Math.round(effectiveDurationSec * 100) / 100,
    incomingStartSec: Math.round(incomingStartSec * 100) / 100,
  };
}

function popcount32(x: number): number {
  let v = x | 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function parseHex64(hex: string): { hi: number; lo: number; bands: number[] } | null {
  if (hex.length !== 16) return null;
  const hi = Number.parseInt(hex.slice(0, 8), 16);
  const lo = Number.parseInt(hex.slice(8, 16), 16);
  if (Number.isNaN(hi) || Number.isNaN(lo)) return null;
  const bands = [
    (hi >>> 24) & 0xff,
    (hi >>> 16) & 0xff,
    (hi >>> 8) & 0xff,
    hi & 0xff,
    (lo >>> 24) & 0xff,
    (lo >>> 16) & 0xff,
    (lo >>> 8) & 0xff,
    lo & 0xff,
  ];
  return { hi: hi | 0, lo: lo | 0, bands };
}

type FingerprintEntry = {
  id: string;
  duration?: number;
  hi: number;
  lo: number;
  bands: number[];
};

function buildNearDuplicateUnionFind(
  entries: readonly FingerprintEntry[],
  minSimilarity: number,
): string[][] {
  if (entries.length < 2) return [];
  const maxDiffBits = Math.floor((1 - minSimilarity) * 64 + 1e-6);

  // With 8 disjoint 8-bit bands, any pair with <= 7 differing bits MUST match in >= 1 band
  // (Pigeonhole Principle). Fall back to full scan only if minSimilarity allows >= 8 bit flips.
  if (maxDiffBits > 7) {
    const parent = Array.from({ length: entries.length }, (_, i) => i);
    const find = (x: number): number => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    for (let i = 0; i < entries.length; i += 1) {
      const a = entries[i];
      for (let j = i + 1; j < entries.length; j += 1) {
        const b = entries[j];
        if (
          typeof a.duration === 'number' &&
          typeof b.duration === 'number' &&
          a.duration > 0 &&
          b.duration > 0 &&
          Math.abs(a.duration - b.duration) > 5
        ) {
          continue;
        }
        const diff = popcount32(a.hi ^ b.hi) + popcount32(a.lo ^ b.lo);
        if (diff <= maxDiffBits) {
          const ra = find(i);
          const rb = find(j);
          if (ra !== rb) parent[rb] = ra;
        }
      }
    }
    const groups = new Map<number, string[]>();
    for (let i = 0; i < entries.length; i += 1) {
      const r = find(i);
      const g = groups.get(r);
      if (g) g.push(entries[i].id);
      else groups.set(r, [entries[i].id]);
    }
    return [...groups.values()].filter((g) => g.length > 1);
  }

  // O(N) multi-band LSH index.
  const bandTables: Map<number, number[]>[] = Array.from({ length: 8 }, () => new Map());
  const parent = Array.from({ length: entries.length }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < entries.length; i += 1) {
    const a = entries[i];
    const seenCandidates = new Set<number>();
    for (let bandIdx = 0; bandIdx < 8; bandIdx += 1) {
      const key = a.bands[bandIdx];
      const bucket = bandTables[bandIdx].get(key);
      if (bucket) {
        for (let k = 0; k < bucket.length; k += 1) {
          const j = bucket[k];
          if (seenCandidates.has(j)) continue;
          seenCandidates.add(j);
          const b = entries[j];
          if (
            typeof a.duration === 'number' &&
            typeof b.duration === 'number' &&
            a.duration > 0 &&
            b.duration > 0 &&
            Math.abs(a.duration - b.duration) > 5
          ) {
            continue;
          }
          const diff = popcount32(a.hi ^ b.hi) + popcount32(a.lo ^ b.lo);
          if (diff <= maxDiffBits) {
            unite(i, j);
          }
        }
        bucket.push(i);
      } else {
        bandTables[bandIdx].set(key, [i]);
      }
    }
  }

  const groups = new Map<number, string[]>();
  for (let i = 0; i < entries.length; i += 1) {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(entries[i].id);
    else groups.set(r, [entries[i].id]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

/** Finds groups of acoustically near-duplicate tracks in O(N) via 8-band LSH over 64-bit fingerprints. */
export function findAudioNearDuplicateGroups(
  tracks: readonly Pick<Track, 'id' | 'duration' | 'aiProfile'>[],
  minSimilarity = 0.88,
): string[][] {
  const entries: FingerprintEntry[] = [];
  for (let i = 0; i < tracks.length; i += 1) {
    const t = tracks[i];
    const fp = t.aiProfile?.audioFingerprint;
    if (typeof fp !== 'string') continue;
    const parsed = parseHex64(fp);
    if (!parsed) continue;
    entries.push({
      id: t.id,
      duration: t.duration,
      hi: parsed.hi,
      lo: parsed.lo,
      bands: parsed.bands,
    });
  }
  return buildNearDuplicateUnionFind(entries, minSimilarity);
}

/** Non-blocking chunked near-duplicate detection for 10,000+ track libraries. */
export async function findAudioNearDuplicateGroupsAsync(
  tracks: readonly Pick<Track, 'id' | 'duration' | 'aiProfile'>[],
  options: ChunkedWorkOptions & { minSimilarity?: number } = {},
): Promise<{ groups: string[][]; aborted: boolean }> {
  const minSimilarity = options.minSimilarity ?? 0.88;
  if (tracks.length <= 2_000 && !options.signal?.aborted) {
    return { groups: findAudioNearDuplicateGroups(tracks, minSimilarity), aborted: false };
  }

  const entries: FingerprintEntry[] = [];
  const { aborted } = await runChunkedWork(
    tracks,
    (t) => {
      const fp = t.aiProfile?.audioFingerprint;
      if (typeof fp !== 'string') return;
      const parsed = parseHex64(fp);
      if (!parsed) return;
      entries.push({
        id: t.id,
        duration: t.duration,
        hi: parsed.hi,
        lo: parsed.lo,
        bands: parsed.bands,
      });
    },
    { batchSize: 2_000, frameBudgetMs: 8, preferIdle: true, ...options },
  );
  if (aborted) return { groups: [], aborted: true };
  return { groups: buildNearDuplicateUnionFind(entries, minSimilarity), aborted: false };
}

export type GeneratedPlaylistTrack = RecommendationCandidate & {
  rememberPosition?: boolean;
};

export type GeneratedPlaylistRecord = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
  generatedByAi?: boolean;
};

function finalizeGeneratedPlaylists<P extends GeneratedPlaylistRecord>(
  eligibleTracks: readonly GeneratedPlaylistTrack[],
  recommendedIds: string[],
  spokenIds: string[],
  instrumentalIds: string[],
  highEnergyIds: string[],
  chillIds: string[],
  tracksByTag: ReadonlyMap<string, { label: string; trackIds: string[] }>,
  existingPlaylists: readonly P[],
  now: number,
): (P | GeneratedPlaylistRecord)[] {
  const existingById = new Map(
    existingPlaylists
      .filter((playlist) => playlist.generatedByAi)
      .map((playlist) => [playlist.id, playlist]),
  );
  const generated: GeneratedPlaylistRecord[] = [];

  if (eligibleTracks.length >= 2) {
    generated.push({
      id: 'soundroom-ai:recommendations',
      name: 'AI Recommendations',
      trackIds: recommendedIds,
      createdAt: existingById.get('soundroom-ai:recommendations')?.createdAt ?? now,
      updatedAt: now,
      generatedByAi: true,
    });
  }

  const specialMixes: { id: string; name: string; trackIds: string[] }[] = [
    { id: 'soundroom-ai:format:spoken', name: 'AI: Spoken Word & Podcasts', trackIds: spokenIds },
    { id: 'soundroom-ai:format:instrumental', name: 'AI: Instrumental & Focus', trackIds: instrumentalIds },
    { id: 'soundroom-ai:vibe:high-energy', name: 'AI: High Energy', trackIds: highEnergyIds },
    { id: 'soundroom-ai:vibe:chill', name: 'AI: Chill & Late Night', trackIds: chillIds },
  ];
  for (const mix of specialMixes) {
    if (mix.trackIds.length >= 2) {
      generated.push({
        id: mix.id,
        name: mix.name,
        trackIds: [...new Set(mix.trackIds)],
        createdAt: existingById.get(mix.id)?.createdAt ?? now,
        updatedAt: now,
        generatedByAi: true,
      });
    }
  }

  for (const [id, group] of tracksByTag) {
    if (group.trackIds.length < 2) continue;
    const category = id.split(':')[1];
    generated.push({
      id,
      name: `${category === 'mood' ? 'Mood' : category === 'theme' ? 'Theme' : 'Genre'}: ${group.label}`,
      trackIds: group.trackIds,
      createdAt: existingById.get(id)?.createdAt ?? now,
      updatedAt: now,
      generatedByAi: true,
    });
  }

  return [
    ...existingPlaylists.filter((playlist) => !playlist.generatedByAi),
    ...generated,
  ];
}

export function createGeneratedPlaylists<P extends GeneratedPlaylistRecord>(
  tracks: readonly GeneratedPlaylistTrack[],
  existingPlaylists: readonly P[],
  now = Date.now(),
): (P | GeneratedPlaylistRecord)[] {
  const hourOfDay = new Date(now).getHours();
  const eligibleTracks: GeneratedPlaylistTrack[] = [];
  const spokenIds: string[] = [];
  const instrumentalIds: string[] = [];
  const highEnergyIds: string[] = [];
  const chillIds: string[] = [];
  const tracksByTag = new Map<string, { label: string; trackIds: string[]; seen: Set<string> }>();

  for (let i = 0; i < tracks.length; i += 1) {
    const track = tracks[i];
    if (
      track.unavailable === true ||
      track.aiError ||
      ((track.aiTags?.length ?? 0) === 0 && track.aiProfile === undefined)
    ) {
      continue;
    }
    eligibleTracks.push(track);
    if (track.aiProfile?.isSpokenWord === true) spokenIds.push(track.id);
    if (track.aiProfile?.isInstrumental === true) instrumentalIds.push(track.id);
    if (
      track.aiProfile?.isSpokenWord !== true &&
      ((track.aiProfile?.energy ?? 0) >= 0.52 ||
        (track.bpm ?? track.aiProfile?.detectedBpm ?? 0) >= 118)
    ) {
      highEnergyIds.push(track.id);
    }
    if (
      track.aiProfile?.isSpokenWord !== true &&
      typeof track.aiProfile?.energy === 'number' &&
      track.aiProfile.energy <= 0.38
    ) {
      chillIds.push(track.id);
    }
    for (const tag of track.aiTags ?? []) {
      const normalizedLabel = tag.label.trim().toLocaleLowerCase();
      const normalizedCategory = tag.category.trim().toLocaleLowerCase();
      if (!normalizedLabel) continue;
      const id = `soundroom-ai:${normalizedCategory}:${normalizedLabel}`;
      let group = tracksByTag.get(id);
      if (!group) {
        group = { label: tag.label.trim(), trackIds: [], seen: new Set() };
        tracksByTag.set(id, group);
      }
      if (!group.seen.has(track.id)) {
        group.seen.add(track.id);
        group.trackIds.push(track.id);
      }
    }
  }

  let recommendedIds: string[] = [];
  if (eligibleTracks.length >= 2) {
    const taste = buildUserTasteProfile(tracks);
    const recommendedTracks = eligibleTracks
      .map((t) => ({ id: t.id, score: scoreTrackForUser(t, taste, hourOfDay) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 30);
    recommendedIds = [...new Set(recommendedTracks.map((t) => t.id))];
  }

  return finalizeGeneratedPlaylists(
    eligibleTracks,
    recommendedIds,
    spokenIds,
    instrumentalIds,
    highEnergyIds,
    chillIds,
    tracksByTag,
    existingPlaylists,
    now,
  );
}

/** Non-blocking chunked AI playlist builder for 10,000+ song libraries. */
export async function createGeneratedPlaylistsAsync<P extends GeneratedPlaylistRecord>(
  tracks: readonly GeneratedPlaylistTrack[],
  existingPlaylists: readonly P[],
  options: ChunkedWorkOptions & { now?: number } = {},
): Promise<{ playlists: (P | GeneratedPlaylistRecord)[]; aborted: boolean }> {
  const now = options.now ?? Date.now();
  if (tracks.length <= 1_500 && !options.signal?.aborted) {
    return {
      playlists: createGeneratedPlaylists(tracks, existingPlaylists, now),
      aborted: false,
    };
  }

  const hourOfDay = new Date(now).getHours();
  const eligibleTracks: GeneratedPlaylistTrack[] = [];
  const spokenIds: string[] = [];
  const instrumentalIds: string[] = [];
  const highEnergyIds: string[] = [];
  const chillIds: string[] = [];
  const tracksByTag = new Map<string, { label: string; trackIds: string[]; seen: Set<string> }>();
  const taste = buildUserTasteProfile(tracks);
  const scoredRecs: { id: string; score: number }[] = [];

  const { aborted } = await runChunkedWork(
    tracks,
    (track) => {
      if (
        track.unavailable === true ||
        track.aiError ||
        ((track.aiTags?.length ?? 0) === 0 && track.aiProfile === undefined)
      ) {
        return;
      }
      eligibleTracks.push(track);
      scoredRecs.push({ id: track.id, score: scoreTrackForUser(track, taste, hourOfDay) });
      if (track.aiProfile?.isSpokenWord === true) spokenIds.push(track.id);
      if (track.aiProfile?.isInstrumental === true) instrumentalIds.push(track.id);
      if (
        track.aiProfile?.isSpokenWord !== true &&
        ((track.aiProfile?.energy ?? 0) >= 0.52 ||
          (track.bpm ?? track.aiProfile?.detectedBpm ?? 0) >= 118)
      ) {
        highEnergyIds.push(track.id);
      }
      if (
        track.aiProfile?.isSpokenWord !== true &&
        typeof track.aiProfile?.energy === 'number' &&
        track.aiProfile.energy <= 0.38
      ) {
        chillIds.push(track.id);
      }
      for (const tag of track.aiTags ?? []) {
        const normalizedLabel = tag.label.trim().toLocaleLowerCase();
        const normalizedCategory = tag.category.trim().toLocaleLowerCase();
        if (!normalizedLabel) continue;
        const id = `soundroom-ai:${normalizedCategory}:${normalizedLabel}`;
        let group = tracksByTag.get(id);
        if (!group) {
          group = { label: tag.label.trim(), trackIds: [], seen: new Set() };
          tracksByTag.set(id, group);
        }
        if (!group.seen.has(track.id)) {
          group.seen.add(track.id);
          group.trackIds.push(track.id);
        }
      }
    },
    { batchSize: 1_500, frameBudgetMs: 8, preferIdle: true, ...options },
  );

  if (aborted) return { playlists: [...existingPlaylists], aborted: true };

  const recommendedIds =
    eligibleTracks.length >= 2
      ? [
          ...new Set(
            scoredRecs
              .sort((a, b) => b.score - a.score)
              .slice(0, 30)
              .map((t) => t.id),
          ),
        ]
      : [];

  return {
    playlists: finalizeGeneratedPlaylists(
      eligibleTracks,
      recommendedIds,
      spokenIds,
      instrumentalIds,
      highEnergyIds,
      chillIds,
      tracksByTag,
      existingPlaylists,
      now,
    ),
    aborted: false,
  };
}
