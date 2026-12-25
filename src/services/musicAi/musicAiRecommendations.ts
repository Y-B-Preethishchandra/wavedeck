import type { MusicAiProfile, MusicAiTag } from '../../types/musicAi';
import type { Track } from '../../types/music';
import {
  cosineSimilarity,
  fingerprintSimilarity,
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

  for (const track of tracks) {
    if (track.unavailable === true || track.aiError) continue;
    const completed = track.completedCount ?? 0;
    const skipped = track.skippedCount ?? 0;
    const plays = track.playCount ?? 0;
    const favBonus = track.favorite ? 2.5 : 0;
    const affinity = favBonus + completed * 1.4 + plays * 0.25 - skipped * 1.6;
    if (Math.abs(affinity) < 0.05) continue;
    hasSignals = true;

    for (const tag of track.aiTags ?? []) {
      const key = tagKey(tag);
      tagWeights.set(key, (tagWeights.get(key) ?? 0) + affinity * tag.score);
    }

    const emb = track.aiProfile?.embedding;
    if (emb && emb.length > 0 && affinity > 0) {
      if (!embeddingSum) embeddingSum = new Array<number>(emb.length).fill(0);
      const len = Math.min(embeddingSum.length, emb.length);
      for (let i = 0; i < len; i += 1) {
        embeddingSum[i] += emb[i] * affinity;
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
  const tagConfidence = (track.aiTags ?? [])
    .slice(0, 3)
    .reduce((sum, tag) => sum + tag.score, 0);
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
    for (const tag of track.aiTags ?? []) {
      const w = taste.tagWeights.get(tagKey(tag)) ?? 0;
      tasteSignal += Math.max(-0.5, Math.min(0.8, w * 0.12)) * tag.score;
    }
  }

  // Gentle time-of-day energy alignment (late night prefers calmer, daytime prefers brighter/energetic).
  let timeBonus = 0;
  if (typeof track.aiProfile?.energy === 'number') {
    const isNight = hourOfDay >= 22 || hourOfDay < 6;
    const isActiveDay = hourOfDay >= 9 && hourOfDay < 19;
    const targetEnergy = isNight ? 0.32 : isActiveDay ? 0.62 : taste.preferredEnergy;
    timeBonus = (1 - Math.abs(track.aiProfile.energy - targetEnergy)) * 0.18;
  }

  // Slight freshness nudge for unplayed or less recently played tracks so recommendations stay varied.
  const discoveryNudge = (track.playCount ?? 0) === 0 ? 0.12 : 0;

  return tagConfidence * 0.45 + completionSignal * 0.4 + favSignal + tasteSignal + timeBonus + discoveryNudge;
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
  for (const candidate of candidates) {
    if (candidate.id === seed.id || candidate.unavailable === true) continue;

    let score = 0;
    if (seed.aiProfile?.embedding?.length && candidate.aiProfile?.embedding?.length) {
      score += cosineSimilarity(seed.aiProfile.embedding, candidate.aiProfile.embedding) * 0.55;
    }

    if (seedTags.size > 0 && candidate.aiTags?.length) {
      let overlap = 0;
      for (const tag of candidate.aiTags) {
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

    // Penalize heavily skipped tracks slightly in radio generation.
    if ((candidate.skippedCount ?? 0) > (candidate.completedCount ?? 0) + 2) {
      score -= 0.1;
    }

    if (score > 0.05) {
      scored.push({ track: candidate, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.track);
}

/** Orders a queue smoothly by harmonic key, energy continuity, and BPM proximity. */
export function orderTracksSmoothly<T extends RecommendationCandidate>(
  tracks: readonly T[],
): T[] {
  if (tracks.length <= 2) return [...tracks];
  const remaining = [...tracks];
  const ordered: T[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const prev = ordered[ordered.length - 1];
    const prevBpm = prev.bpm ?? prev.aiProfile?.detectedBpm;
    const prevEnergy = prev.aiProfile?.energy;
    const prevKey = prev.aiProfile?.keyIndex;

    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const cand = remaining[i];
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
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    ordered.push(remaining.splice(bestIndex, 1)[0]);
  }
  return ordered;
}

/** Finds groups of acoustically near-duplicate tracks via 64-bit audio fingerprints. */
export function findAudioNearDuplicateGroups(
  tracks: readonly Pick<Track, 'id' | 'duration' | 'aiProfile'>[],
  minSimilarity = 0.88,
): string[][] {
  const fingerprinted = tracks.filter(
    (t) => typeof t.aiProfile?.audioFingerprint === 'string' && t.aiProfile.audioFingerprint.length === 16,
  );
  if (fingerprinted.length < 2) return [];

  const parent = new Map<string, string>(fingerprinted.map((t) => [t.id, t.id]));
  const find = (id: string): string => {
    let cur = id;
    while (parent.get(cur) !== cur) {
      cur = parent.get(cur)!;
    }
    let walk = id;
    while (walk !== cur) {
      const next = parent.get(walk)!;
      parent.set(walk, cur);
      walk = next;
    }
    return cur;
  };
  const unite = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  for (let i = 0; i < fingerprinted.length; i += 1) {
    const a = fingerprinted[i];
    for (let j = i + 1; j < fingerprinted.length; j += 1) {
      const b = fingerprinted[j];
      if (
        typeof a.duration === 'number' &&
        typeof b.duration === 'number' &&
        a.duration > 0 &&
        b.duration > 0 &&
        Math.abs(a.duration - b.duration) > 5
      ) {
        continue;
      }
      const sim = fingerprintSimilarity(
        a.aiProfile?.audioFingerprint,
        b.aiProfile?.audioFingerprint,
      );
      if (sim >= minSimilarity) {
        unite(a.id, b.id);
      }
    }
  }

  const groups = new Map<string, string[]>();
  for (const t of fingerprinted) {
    const root = find(t.id);
    const list = groups.get(root) ?? [];
    list.push(t.id);
    groups.set(root, list);
  }
  return [...groups.values()].filter((g) => g.length > 1);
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

export function createGeneratedPlaylists<P extends GeneratedPlaylistRecord>(
  tracks: readonly GeneratedPlaylistTrack[],
  existingPlaylists: readonly P[],
  now = Date.now(),
): (P | GeneratedPlaylistRecord)[] {
  const existingById = new Map(
    existingPlaylists
      .filter((playlist) => playlist.generatedByAi)
      .map((playlist) => [playlist.id, playlist]),
  );
  const hourOfDay = new Date(now).getHours();
  const eligibleTracks = tracks.filter(
    (track) =>
      track.unavailable !== true &&
      !track.aiError &&
      ((track.aiTags?.length ?? 0) > 0 || track.aiProfile !== undefined),
  );
  const generated: GeneratedPlaylistRecord[] = [];

  if (eligibleTracks.length >= 2) {
    const taste = buildUserTasteProfile(tracks);
    const recommendedTracks = [...eligibleTracks]
      .sort(
        (first, second) =>
          scoreTrackForUser(second, taste, hourOfDay) -
          scoreTrackForUser(first, taste, hourOfDay),
      )
      .slice(0, 30);
    const recommendedIds = [...new Set(recommendedTracks.map((track) => track.id))];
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
    {
      id: 'soundroom-ai:format:spoken',
      name: 'AI: Spoken Word & Podcasts',
      trackIds: eligibleTracks
        .filter((t) => t.aiProfile?.isSpokenWord === true)
        .map((t) => t.id),
    },
    {
      id: 'soundroom-ai:format:instrumental',
      name: 'AI: Instrumental & Focus',
      trackIds: eligibleTracks
        .filter((t) => t.aiProfile?.isInstrumental === true)
        .map((t) => t.id),
    },
    {
      id: 'soundroom-ai:vibe:high-energy',
      name: 'AI: High Energy',
      trackIds: eligibleTracks
        .filter(
          (t) =>
            t.aiProfile?.isSpokenWord !== true &&
            ((t.aiProfile?.energy ?? 0) >= 0.52 ||
              (t.bpm ?? t.aiProfile?.detectedBpm ?? 0) >= 118),
        )
        .map((t) => t.id),
    },
    {
      id: 'soundroom-ai:vibe:chill',
      name: 'AI: Chill & Late Night',
      trackIds: eligibleTracks
        .filter(
          (t) =>
            t.aiProfile?.isSpokenWord !== true &&
            typeof t.aiProfile?.energy === 'number' &&
            t.aiProfile.energy <= 0.38,
        )
        .map((t) => t.id),
    },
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

  const tracksByTag = new Map<string, { label: string; trackIds: string[] }>();
  for (const track of eligibleTracks) {
    for (const tag of track.aiTags ?? []) {
      const normalizedLabel = tag.label.trim().toLocaleLowerCase();
      const normalizedCategory = tag.category.trim().toLocaleLowerCase();
      if (!normalizedLabel) continue;
      const id = `soundroom-ai:${normalizedCategory}:${normalizedLabel}`;
      const group = tracksByTag.get(id) ?? { label: tag.label.trim(), trackIds: [] };
      if (!group.trackIds.includes(track.id)) group.trackIds.push(track.id);
      tracksByTag.set(id, group);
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

/**
 * Computes BPM-aware crossfade duration and incoming intro-silence trim for smooth transitions.
 */
export function computeSmartCrossfadeParams(
  outgoing: Pick<Track, 'bpm' | 'aiProfile'> | null | undefined,
  incoming: Pick<Track, 'bpm' | 'duration' | 'aiProfile'> | null | undefined,
  baseCrossfadeSeconds: number,
): { effectiveDurationSec: number; incomingStartSec: number } {
  if (!Number.isFinite(baseCrossfadeSeconds) || baseCrossfadeSeconds <= 0) {
    return { effectiveDurationSec: 0, incomingStartSec: 0 };
  }

  const rawIntro = incoming?.aiProfile?.introSilenceSec ?? 0;
  const maxSafeIntro =
    typeof incoming?.duration === 'number' && incoming.duration > 0
      ? Math.max(0, Math.min(4, incoming.duration * 0.15))
      : 4;
  const incomingStartSec =
    Number.isFinite(rawIntro) && rawIntro > 0.2
      ? Math.round(Math.min(maxSafeIntro, rawIntro) * 10) / 10
      : 0;

  let effectiveDurationSec = baseCrossfadeSeconds;
  const outBpm = outgoing?.bpm ?? outgoing?.aiProfile?.detectedBpm;
  const inBpm = incoming?.bpm ?? incoming?.aiProfile?.detectedBpm;
  if (outBpm && inBpm && outBpm > 0 && inBpm > 0) {
    const diffRatio = Math.abs(outBpm - inBpm) / Math.max(outBpm, inBpm);
    if (diffRatio <= 0.08) {
      effectiveDurationSec = Math.min(12, baseCrossfadeSeconds + 1.5);
    } else if (diffRatio >= 0.25) {
      effectiveDurationSec = Math.max(2, baseCrossfadeSeconds - 1);
    }
  }

  return { effectiveDurationSec, incomingStartSec };
}
