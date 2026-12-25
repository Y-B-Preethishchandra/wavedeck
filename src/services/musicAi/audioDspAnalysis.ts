import {
  MUSIC_AI_CLASSES,
  type MusicAiProfile,
  type MusicAiTag,
  YAMNET_FORMAT_INDICES,
} from '../../types/musicAi';

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const PITCH_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function l2Normalize(vec: number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < vec.length; i += 1) {
    normSq += vec[i] * vec[i];
  }
  if (normSq <= 1e-12) return vec.map(() => 0);
  const invNorm = 1 / Math.sqrt(normSq);
  return vec.map((v) => Math.round(v * invNorm * 10000) / 10000);
}

/** In-place radix-2 Cooley-Tukey FFT on power-of-two arrays. */
export function fftRadix2(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wRealStep = Math.cos(angle);
    const wImagStep = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wReal = 1;
      let wImag = 0;
      for (let j = 0; j < half; j += 1) {
        const uReal = real[i + j];
        const uImag = imag[i + j];
        const tReal = wReal * real[i + j + half] - wImag * imag[i + j + half];
        const tImag = wReal * imag[i + j + half] + wImag * real[i + j + half];
        real[i + j] = uReal + tReal;
        imag[i + j] = uImag + tImag;
        real[i + j + half] = uReal - tReal;
        imag[i + j + half] = uImag - tImag;
        const nextWReal = wReal * wRealStep - wImag * wImagStep;
        wImag = wReal * wImagStep + wImag * wRealStep;
        wReal = nextWReal;
      }
    }
  }
}

function estimateBpm(samples: Float32Array, sampleRate: number): number | undefined {
  if (samples.length < sampleRate * 4) return undefined;
  const frameSize = 512;
  const hopSize = 256;
  const maxFrames = Math.min(Math.floor((samples.length - frameSize) / hopSize), 2400);
  if (maxFrames < 64) return undefined;

  const energies = new Float32Array(maxFrames);
  for (let f = 0; f < maxFrames; f += 1) {
    const start = f * hopSize;
    let sum = 0;
    for (let i = 0; i < frameSize; i += 1) {
      const s = samples[start + i];
      sum += s * s;
    }
    energies[f] = Math.sqrt(sum / frameSize);
  }

  const flux = new Float32Array(maxFrames);
  let meanFlux = 0;
  for (let f = 1; f < maxFrames; f += 1) {
    const diff = energies[f] - energies[f - 1];
    flux[f] = diff > 0 ? diff : 0;
    meanFlux += flux[f];
  }
  meanFlux /= maxFrames;
  if (meanFlux < 1e-5) return undefined;

  for (let f = 0; f < maxFrames; f += 1) {
    flux[f] = Math.max(0, flux[f] - meanFlux * 0.5);
  }

  const frameRate = sampleRate / hopSize;
  const minLag = Math.max(4, Math.floor((frameRate * 60) / 190));
  const maxLag = Math.min(Math.floor((frameRate * 60) / 55), Math.floor(maxFrames / 2));
  if (maxLag <= minLag) return undefined;

  let bestLag = -1;
  let bestScore = 0;
  const scores = new Float32Array(maxLag + 1);

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let corr = 0;
    const count = maxFrames - lag;
    for (let f = 0; f < count; f += 1) {
      corr += flux[f] * flux[f + lag];
    }
    const normalized = corr / count;
    const bpm = (frameRate * 60) / lag;
    // Slight prior favoring standard musical tempo range (75-155 BPM) to avoid half/double-time drift.
    const tempoPrior = bpm >= 75 && bpm <= 155 ? 1.12 : 1.0;
    const weighted = normalized * tempoPrior;
    scores[lag] = weighted;
    if (weighted > bestScore) {
      bestScore = weighted;
      bestLag = lag;
    }
  }

  if (bestLag <= 0 || bestScore <= 1e-7) return undefined;
  const detected = Math.round((frameRate * 60) / bestLag);
  return detected >= 45 && detected <= 220 ? detected : undefined;
}

function estimateLoudnessAndSilence(
  samples: Float32Array,
  sampleRate: number,
): {
  estimatedLoudnessDb: number;
  energy: number;
  introSilenceSec: number;
  outroSilenceSec: number;
  highlightStartSec: number;
} {
  const blockSize = Math.max(1, Math.floor(sampleRate * 0.1));
  const blockCount = Math.floor(samples.length / blockSize);
  if (blockCount === 0) {
    return {
      estimatedLoudnessDb: 0,
      energy: 0,
      introSilenceSec: 0,
      outroSilenceSec: 0,
      highlightStartSec: 0,
    };
  }

  const blockRms = new Float32Array(blockCount);
  let activeSumSq = 0;
  let activeBlocks = 0;
  for (let b = 0; b < blockCount; b += 1) {
    const start = b * blockSize;
    let sumSq = 0;
    for (let i = 0; i < blockSize; i += 1) {
      const s = samples[start + i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / blockSize);
    blockRms[b] = rms;
    if (rms > 0.004) {
      activeSumSq += sumSq / blockSize;
      activeBlocks += 1;
    }
  }

  const meanRms = activeBlocks > 0 ? Math.sqrt(activeSumSq / activeBlocks) : 0.0001;
  const approxLufs = 20 * Math.log10(Math.max(1e-5, meanRms)) - 0.7;
  // Normalize toward -16 dBFS equivalent, clamped safely for ReplayGain fallback.
  const estimatedLoudnessDb = Math.round(clamp(-16 - approxLufs, -18, 12) * 10) / 10;
  const energy = Math.round(clamp(meanRms * 3.2, 0, 1) * 1000) / 1000;

  const silenceThreshold = Math.max(0.0025, meanRms * 0.08);
  let firstAudible = 0;
  while (firstAudible < blockCount && blockRms[firstAudible] < silenceThreshold) {
    firstAudible += 1;
  }
  let lastAudible = blockCount - 1;
  while (lastAudible > firstAudible && blockRms[lastAudible] < silenceThreshold) {
    lastAudible -= 1;
  }

  const introSilenceSec = Math.round(firstAudible * 0.1 * 10) / 10;
  const outroSilenceSec = Math.round(Math.max(0, blockCount - 1 - lastAudible) * 0.1 * 10) / 10;

  const windowBlocks = Math.min(blockCount, 200); // ~20 seconds
  let windowSum = 0;
  for (let i = 0; i < windowBlocks; i += 1) {
    windowSum += blockRms[i];
  }
  let bestWindowStart = 0;
  let bestWindowSum = windowSum;
  for (let i = windowBlocks; i < blockCount; i += 1) {
    windowSum += blockRms[i] - blockRms[i - windowBlocks];
    if (windowSum > bestWindowSum) {
      bestWindowSum = windowSum;
      bestWindowStart = i - windowBlocks + 1;
    }
  }
  const highlightStartSec = Math.round(bestWindowStart * 0.1 * 10) / 10;

  return {
    estimatedLoudnessDb,
    energy,
    introSilenceSec,
    outroSilenceSec,
    highlightStartSec,
  };
}

function estimateKeyFromChroma(chroma: Float32Array): { keyLabel?: string; keyIndex?: number } {
  let chromaSum = 0;
  for (let i = 0; i < 12; i += 1) chromaSum += chroma[i];
  if (chromaSum <= 1e-8) return {};

  const normChroma = Array.from(chroma, (v) => v / chromaSum);
  let bestScore = -Infinity;
  let bestKeyIndex = 0;

  for (let root = 0; root < 12; root += 1) {
    let majScore = 0;
    let minScore = 0;
    for (let i = 0; i < 12; i += 1) {
      const pitchVal = normChroma[(root + i) % 12];
      majScore += pitchVal * MAJOR_PROFILE[i];
      minScore += pitchVal * MINOR_PROFILE[i];
    }
    if (majScore > bestScore) {
      bestScore = majScore;
      bestKeyIndex = root; // 0..11 major
    }
    if (minScore > bestScore) {
      bestScore = minScore;
      bestKeyIndex = 12 + root; // 12..23 minor
    }
  }

  const isMinor = bestKeyIndex >= 12;
  const pitch = PITCH_NAMES[bestKeyIndex % 12];
  return {
    keyLabel: `${pitch} ${isMinor ? 'min' : 'maj'}`,
    keyIndex: bestKeyIndex,
  };
}

function computeSpectralAndFingerprint(
  samples: Float32Array,
  sampleRate: number,
): {
  brightness: number;
  bassRatio: number;
  midRatio: number;
  trebleRatio: number;
  chroma: Float32Array;
  keyLabel?: string;
  keyIndex?: number;
  audioFingerprint: string;
} {
  const fftSize = 1024;
  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);
  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i += 1) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const chroma = new Float32Array(12);
  let bassEnergy = 0;
  let midEnergy = 0;
  let trebleEnergy = 0;
  let weightedFreqSum = 0;
  let magTotal = 0;

  const sliceCount = 16;
  const bandSliceEnergies: number[][] = [];
  const available = Math.max(0, samples.length - fftSize);

  for (let s = 0; s < sliceCount; s += 1) {
    const offset = sliceCount > 1 ? Math.floor((available * s) / (sliceCount - 1)) : 0;
    for (let i = 0; i < fftSize; i += 1) {
      real[i] = (samples[offset + i] ?? 0) * hann[i];
      imag[i] = 0;
    }
    fftRadix2(real, imag);

    const sliceBands = [0, 0, 0, 0];
    const halfBins = fftSize >> 1;
    for (let bin = 1; bin < halfBins; bin += 1) {
      const mag = Math.sqrt(real[bin] * real[bin] + imag[bin] * imag[bin]);
      const freq = (bin * sampleRate) / fftSize;
      weightedFreqSum += freq * mag;
      magTotal += mag;

      if (freq < 250) bassEnergy += mag;
      else if (freq < 2200) midEnergy += mag;
      else trebleEnergy += mag;

      if (freq < 250) sliceBands[0] += mag;
      else if (freq < 800) sliceBands[1] += mag;
      else if (freq < 2200) sliceBands[2] += mag;
      else sliceBands[3] += mag;

      if (freq >= 65 && freq <= 2100) {
        const midi = 69 + 12 * Math.log2(freq / 440);
        const pc = ((Math.round(midi) % 12) + 12) % 12;
        chroma[pc] += mag;
      }
    }
    bandSliceEnergies.push(sliceBands);
  }

  const bandTotal = Math.max(1e-8, bassEnergy + midEnergy + trebleEnergy);
  const bassRatio = Math.round((bassEnergy / bandTotal) * 1000) / 1000;
  const midRatio = Math.round((midEnergy / bandTotal) * 1000) / 1000;
  const trebleRatio = Math.round((trebleEnergy / bandTotal) * 1000) / 1000;
  const centroidHz = magTotal > 1e-8 ? weightedFreqSum / magTotal : 1000;
  const brightness = Math.round(clamp((centroidHz - 300) / 3500, 0, 1) * 1000) / 1000;

  // Build 64-bit energy difference hash (16 time slices * 4 band comparisons).
  let hexFingerprint = '';
  for (let s = 0; s < sliceCount; s += 1) {
    let nibble = 0;
    const curr = bandSliceEnergies[s];
    const next = bandSliceEnergies[(s + 1) % sliceCount];
    for (let b = 0; b < 4; b += 1) {
      const bit = curr[b] - next[b] >= 0 ? 1 : 0;
      nibble = (nibble << 1) | bit;
    }
    hexFingerprint += nibble.toString(16);
  }

  const { keyLabel, keyIndex } = estimateKeyFromChroma(chroma);
  return {
    brightness,
    bassRatio,
    midRatio,
    trebleRatio,
    chroma,
    keyLabel,
    keyIndex,
    audioFingerprint: hexFingerprint,
  };
}

export function recommendEqPreset({
  tags,
  isSpokenWord,
  bassRatio,
  midRatio,
  trebleRatio,
}: {
  tags?: MusicAiTag[];
  isSpokenWord?: boolean;
  bassRatio: number;
  midRatio: number;
  trebleRatio: number;
}): string {
  if (isSpokenWord) return 'Vocal';
  const topGenre = tags?.find((t) => t.category === 'genre')?.label.toLocaleLowerCase() ?? '';
  if (/(electronic|house|techno|dubstep|drum and bass|trance|hip hop|dance)/.test(topGenre)) {
    return 'Electronic';
  }
  if (/(rock|punk|metal)/.test(topGenre)) return 'Rock';
  if (/(jazz|blues|soul|funk)/.test(topGenre)) return 'Jazz';
  if (/(classical|opera|ambient|new age)/.test(topGenre)) return 'Classical';
  if (/(folk|country|bluegrass|acoustic)/.test(topGenre)) return 'Acoustic';
  if (bassRatio < 0.22 && midRatio > 0.45) return 'Bass Boost';
  if (trebleRatio < 0.16) return 'Treble Boost';
  return 'Flat';
}

function buildCrossPlatformEmbedding({
  yamnetScores,
  bpm,
  energy,
  brightness,
  bassRatio,
  midRatio,
  trebleRatio,
  speechScore,
  musicScore,
  chroma,
}: {
  yamnetScores?: number[];
  bpm?: number;
  energy: number;
  brightness: number;
  bassRatio: number;
  midRatio: number;
  trebleRatio: number;
  speechScore: number;
  musicScore: number;
  chroma: Float32Array;
}): number[] {
  // 48 semantic YAMNet buckets + 16 DSP dimensions = 64-d cross-platform embedding.
  const semanticBuckets = new Array<number>(48).fill(0);
  if (yamnetScores && yamnetScores.length > 0) {
    MUSIC_AI_CLASSES.forEach((cls, idx) => {
      const bucket = idx % 48;
      semanticBuckets[bucket] += yamnetScores[cls.classIndex] ?? 0;
    });
  }

  let chromaSum = 0;
  for (let i = 0; i < 12; i += 1) chromaSum += chroma[i];
  const normChroma8 = Array.from({ length: 8 }, (_, i) =>
    chromaSum > 1e-8 ? chroma[i] / chromaSum : 0,
  );

  const dspVector = [
    bpm ? clamp((bpm - 50) / 150, 0, 1) : 0.45,
    energy,
    brightness,
    bassRatio,
    midRatio,
    trebleRatio,
    speechScore,
    musicScore,
    ...normChroma8,
  ];
  return l2Normalize([...semanticBuckets, ...dspVector]);
}

export function analyzeAudioDsp(
  samples: Float32Array,
  sampleRate: number,
  yamnetScores?: number[],
  tags?: MusicAiTag[],
): MusicAiProfile {
  const detectedBpm = estimateBpm(samples, sampleRate);
  const {
    estimatedLoudnessDb,
    energy,
    introSilenceSec,
    outroSilenceSec,
    highlightStartSec,
  } = estimateLoudnessAndSilence(samples, sampleRate);

  const {
    brightness,
    bassRatio,
    midRatio,
    trebleRatio,
    chroma,
    keyLabel,
    keyIndex,
    audioFingerprint,
  } = computeSpectralAndFingerprint(samples, sampleRate);

  const speechScore = yamnetScores
    ? Math.max(
        yamnetScores[YAMNET_FORMAT_INDICES.speech] ?? 0,
        yamnetScores[YAMNET_FORMAT_INDICES.narration] ?? 0,
      )
    : 0;
  const singingScore = yamnetScores?.[YAMNET_FORMAT_INDICES.singing] ?? 0;
  const musicScore = yamnetScores
    ? Math.max(
        yamnetScores[YAMNET_FORMAT_INDICES.music] ?? 0,
        yamnetScores[YAMNET_FORMAT_INDICES.musicalInstrument] ?? 0,
      )
    : 0;

  const isSpokenWord = yamnetScores
    ? speechScore >= 0.25 && speechScore > musicScore * 1.15 && singingScore < 0.12
    : undefined;
  const isInstrumental = yamnetScores
    ? musicScore >= 0.25 && speechScore < 0.08 && singingScore < 0.08
    : undefined;

  const recommendedEqPreset = recommendEqPreset({
    tags,
    isSpokenWord,
    bassRatio,
    midRatio,
    trebleRatio,
  });

  const embedding = buildCrossPlatformEmbedding({
    yamnetScores,
    bpm: detectedBpm,
    energy,
    brightness,
    bassRatio,
    midRatio,
    trebleRatio,
    speechScore,
    musicScore,
    chroma,
  });

  return {
    ...(detectedBpm !== undefined ? { detectedBpm } : {}),
    estimatedLoudnessDb,
    energy,
    brightness,
    bassRatio,
    midRatio,
    trebleRatio,
    ...(keyLabel ? { keyLabel } : {}),
    ...(keyIndex !== undefined ? { keyIndex } : {}),
    recommendedEqPreset,
    ...(isSpokenWord !== undefined ? { isSpokenWord } : {}),
    ...(isInstrumental !== undefined ? { isInstrumental } : {}),
    ...(yamnetScores ? { speechScore: Math.round(speechScore * 1000) / 1000 } : {}),
    ...(yamnetScores ? { musicScore: Math.round(musicScore * 1000) / 1000 } : {}),
    introSilenceSec,
    outroSilenceSec,
    highlightStartSec,
    audioFingerprint,
    embedding,
  };
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA * normB);
  return denom > 1e-9 ? dot / denom : 0;
}

/** Computes bit-level Hamming similarity in [0, 1] between two hex audio fingerprints. */
export function fingerprintSimilarity(a?: string, b?: string): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let equalBits = 0;
  const totalBits = a.length * 4;
  for (let i = 0; i < a.length; i += 1) {
    const va = Number.parseInt(a[i], 16);
    const vb = Number.parseInt(b[i], 16);
    if (Number.isNaN(va) || Number.isNaN(vb)) return 0;
    let diff = va ^ vb;
    let diffBits = 0;
    while (diff > 0) {
      diffBits += diff & 1;
      diff >>= 1;
    }
    equalBits += 4 - diffBits;
  }
  return equalBits / totalBits;
}

/** Returns harmonic compatibility in [0, 1] for two 0..23 major/minor keys. */
export function harmonicKeyCompatibility(keyA?: number, keyB?: number): number {
  if (keyA === undefined || keyB === undefined) return 0.5;
  if (keyA === keyB) return 1.0;
  const pitchA = keyA % 12;
  const pitchB = keyB % 12;
  const minorA = keyA >= 12;
  const minorB = keyB >= 12;
  // Relative major/minor check (3 semitones apart).
  if (minorA !== minorB) {
    if (!minorA && (pitchA + 9) % 12 === pitchB) return 0.9;
    if (minorA && (pitchA + 3) % 12 === pitchB) return 0.9;
  }
  // Fifth / fourth circle distance.
  const semitoneDiff = (pitchB - pitchA + 12) % 12;
  if (minorA === minorB && (semitoneDiff === 7 || semitoneDiff === 5)) return 0.85;
  return 0.3;
}
