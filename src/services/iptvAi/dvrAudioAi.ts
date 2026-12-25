import type { DvrAiChapter } from '../storage/iptvStorage';

/**
 * Classifies decoded mono audio frames from a local DVR recording into lightweight
 * Speech / Music / Silence / Commercial-spike chapters completely on-device.
 */
export function segmentDvrAudioChapters(
  monoSamples: Float32Array,
  sampleRate: number,
): { chapters: DvrAiChapter[]; summary: string } {
  if (monoSamples.length === 0 || sampleRate <= 0) {
    return { chapters: [], summary: 'No audio frames available for chaptering.' };
  }

  const windowSec = 2;
  const windowSamples = Math.max(1, Math.floor(sampleRate * windowSec));
  const windowCount = Math.floor(monoSamples.length / windowSamples);
  if (windowCount === 0) {
    return { chapters: [], summary: 'Recording too short for chapter segmentation.' };
  }

  const rmsPerWindow = new Float32Array(windowCount);
  const zcrPerWindow = new Float32Array(windowCount);
  let rmsSum = 0;

  for (let w = 0; w < windowCount; w += 1) {
    const base = w * windowSamples;
    let sumSq = 0;
    let zeroCrossings = 0;
    let prev = monoSamples[base] ?? 0;
    for (let i = 0; i < windowSamples; i += 1) {
      const s = monoSamples[base + i];
      sumSq += s * s;
      if ((s >= 0 && prev < 0) || (s < 0 && prev >= 0)) zeroCrossings += 1;
      prev = s;
    }
    const rms = Math.sqrt(sumSq / windowSamples);
    rmsPerWindow[w] = rms;
    zcrPerWindow[w] = zeroCrossings / windowSamples;
    rmsSum += rms;
  }

  const avgRms = rmsSum / windowCount || 0.01;
  const rawLabels: DvrAiChapter['label'][] = [];

  for (let w = 0; w < windowCount; w += 1) {
    const rms = rmsPerWindow[w];
    const zcr = zcrPerWindow[w];
    if (rms < avgRms * 0.12 || rms < 0.003) {
      rawLabels.push('silence');
    } else if (rms > avgRms * 1.48 && zcr > 0.12) {
      rawLabels.push('commercial');
    } else if (zcr >= 0.09) {
      rawLabels.push('speech');
    } else {
      rawLabels.push('music');
    }
  }

  const chapters: DvrAiChapter[] = [];
  for (let w = 0; w < rawLabels.length; w += 1) {
    const label = rawLabels[w];
    const startSec = w * windowSec;
    const endSec = (w + 1) * windowSec;
    const last = chapters[chapters.length - 1];
    if (last && last.label === label) {
      last.endSec = endSec;
    } else {
      chapters.push({
        startSec,
        endSec,
        label,
        confidence: label === 'silence' ? 0.92 : 0.76,
      });
    }
  }

  const counts = { speech: 0, music: 0, commercial: 0, silence: 0, program: 0 };
  for (const ch of chapters) counts[ch.label] += 1;
  const parts: string[] = [];
  if (counts.speech > 0) parts.push(`${counts.speech} speech`);
  if (counts.music > 0) parts.push(`${counts.music} music`);
  if (counts.commercial > 0) parts.push(`${counts.commercial} ad/spike`);
  if (counts.silence > 0) parts.push(`${counts.silence} break`);

  return {
    chapters: chapters.slice(0, 60),
    summary: parts.length > 0 ? `${chapters.length} AI chapters (${parts.join(', ')})` : 'Analyzed',
  };
}

/** Analyzes a local DVR recording file (Web Blob/URL or Native file URI) on-device. */
export async function analyzeLocalDvrRecording(
  fileUri: string,
): Promise<{ chapters: DvrAiChapter[]; summary: string }> {
  const { Platform } = await import('react-native');
  if (Platform.OS === 'web') {
    const globalAudio = globalThis as typeof globalThis & {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtx = globalAudio.AudioContext ?? globalAudio.webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Browser audio decoding is unavailable for DVR analysis.');
    }
    const res = await fetch(fileUri);
    if (!res.ok) throw new Error(`Could not read DVR recording (HTTP ${res.status}).`);
    const buf = await res.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
        const p = ctx.decodeAudioData(buf.slice(0), resolve, reject);
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      });
      return segmentDvrAudioChapters(decoded.getChannelData(0), decoded.sampleRate);
    } finally {
      await ctx.close().catch(() => undefined);
    }
  }

  const { decodeAudioData } = await import('react-native-audio-api');
  const audio = await decodeAudioData(fileUri, 16_000, undefined, 10 * 60);
  return segmentDvrAudioChapters(audio.getChannelData(0), audio.sampleRate || 16_000);
}
