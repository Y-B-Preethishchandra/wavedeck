import type { MusicAiAnalysisResult } from '../../types/musicAi';
import { analyzeAudioDsp } from './audioDspAnalysis';
import {
  extractTagsFromScores,
  getSampleOffsets,
  MUSIC_AI_MAX_ANALYSIS_DURATION_SECONDS,
  MUSIC_AI_MODEL_SAMPLE_RATE,
} from './musicAiTags';
import {
  parseYamnetTfliteModel,
  runYamnetTflitePatchAsync,
  type YamnetTfliteGraph,
} from './tfliteYamnetWeb';

// Metro web resolves static asset requires to a URL string or asset descriptor.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MODEL_WEB_ASSET: unknown = require('../../../assets/ai/yamnet.tflite');
const YAMNET_PATCH_SAMPLES = 15600;

let graphPromise: Promise<YamnetTfliteGraph> | null = null;

function resolveAssetUri(asset: unknown): string | null {
  if (typeof asset === 'string' && asset.length > 0) return asset;
  if (typeof asset === 'object' && asset !== null) {
    const candidate = asset as { uri?: unknown; default?: unknown };
    if (typeof candidate.uri === 'string' && candidate.uri.length > 0) {
      return candidate.uri;
    }
    if (typeof candidate.default === 'string' && candidate.default.length > 0) {
      return candidate.default;
    }
  }
  return null;
}

function getYamnetGraph(): Promise<YamnetTfliteGraph> {
  if (!graphPromise) {
    graphPromise = (async () => {
      const uri = resolveAssetUri(MODEL_WEB_ASSET);
      if (!uri) {
        throw new Error('Could not resolve bundled YAMNet model URL in browser.');
      }
      const response = await fetch(uri);
      if (!response.ok) {
        throw new Error(`Could not load bundled AI model (HTTP ${response.status}).`);
      }
      const buffer = await response.arrayBuffer();
      return parseYamnetTfliteModel(buffer);
    })().catch((error: unknown) => {
      graphPromise = null;
      throw error;
    });
  }
  return graphPromise;
}

function linearResampleMono(
  input: Float32Array,
  fromRate: number,
  toRate: number,
  maxLength: number,
): Float32Array {
  const ratio = fromRate / toRate;
  const targetLen = Math.min(maxLength, Math.max(1, Math.floor(input.length / ratio)));
  const out = new Float32Array(targetLen);
  for (let i = 0; i < targetLen; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

async function decodeAndResampleInBrowser(input: ArrayBuffer): Promise<Float32Array> {
  const globalAudio = globalThis as typeof globalThis & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
    OfflineAudioContext?: typeof OfflineAudioContext;
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  const AudioCtx = globalAudio.AudioContext ?? globalAudio.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio decoding is unavailable in this browser.');
  }

  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    // Copy buffer because some Safari/WebKit versions detach the passed ArrayBuffer.
    const bufferCopy = input.slice(0);
    decoded = await new Promise<AudioBuffer>((resolve, reject) => {
      const maybePromise = ctx.decodeAudioData(bufferCopy, resolve, reject);
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    });
  } finally {
    await ctx.close().catch(() => undefined);
  }

  const maxTargetSamples =
    MUSIC_AI_MAX_ANALYSIS_DURATION_SECONDS * MUSIC_AI_MODEL_SAMPLE_RATE;
  const maxSourceSamples = Math.min(
    decoded.length,
    MUSIC_AI_MAX_ANALYSIS_DURATION_SECONDS * decoded.sampleRate,
  );
  const channelCount = Math.max(1, decoded.numberOfChannels);
  const monoSource = new Float32Array(maxSourceSamples);
  if (channelCount === 1) {
    monoSource.set(decoded.getChannelData(0).subarray(0, maxSourceSamples));
  } else {
    const channels = Array.from({ length: channelCount }, (_, idx) =>
      decoded.getChannelData(idx),
    );
    const inv = 1 / channelCount;
    for (let i = 0; i < maxSourceSamples; i += 1) {
      let sum = 0;
      for (const ch of channels) sum += ch[i] ?? 0;
      monoSource[i] = sum * inv;
    }
  }

  if (decoded.sampleRate === MUSIC_AI_MODEL_SAMPLE_RATE) {
    return monoSource.subarray(0, maxTargetSamples);
  }

  const OfflineCtx =
    globalAudio.OfflineAudioContext ?? globalAudio.webkitOfflineAudioContext;
  if (OfflineCtx) {
    try {
      const targetLength = Math.min(
        maxTargetSamples,
        Math.max(1, Math.ceil((maxSourceSamples * MUSIC_AI_MODEL_SAMPLE_RATE) / decoded.sampleRate)),
      );
      const offline = new OfflineCtx(1, targetLength, MUSIC_AI_MODEL_SAMPLE_RATE);
      const monoBuffer = offline.createBuffer(1, maxSourceSamples, decoded.sampleRate);
      monoBuffer.getChannelData(0).set(monoSource);
      const source = offline.createBufferSource();
      source.buffer = monoBuffer;
      source.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      return rendered.getChannelData(0);
    } catch {
      // Fall back to pure-JS linear resampling for legacy Safari/WebKit browsers.
    }
  }

  return linearResampleMono(
    monoSource,
    decoded.sampleRate,
    MUSIC_AI_MODEL_SAMPLE_RATE,
    maxTargetSamples,
  );
}

export async function analyzeAudio(
  input: string | ArrayBuffer,
): Promise<MusicAiAnalysisResult> {
  if (typeof input === 'string') {
    const response = await fetch(input);
    if (!response.ok) {
      throw new Error(`Could not read browser audio file (HTTP ${response.status}).`);
    }
    input = await response.arrayBuffer();
  }

  const [graph, monoSamples] = await Promise.all([
    getYamnetGraph(),
    decodeAndResampleInBrowser(input),
  ]);

  const classCount = graph.tensors[graph.outputTensorIndex]?.shape.slice(-1)[0] ?? 521;
  const summedScores = new Array<number>(classCount).fill(0);
  const offsets = getSampleOffsets(monoSamples.length, YAMNET_PATCH_SAMPLES);

  for (const offset of offsets) {
    const patch = new Float32Array(YAMNET_PATCH_SAMPLES);
    const available = Math.min(YAMNET_PATCH_SAMPLES, Math.max(0, monoSamples.length - offset));
    if (available > 0) {
      patch.set(monoSamples.subarray(offset, offset + available));
    }
    const { scores } = await runYamnetTflitePatchAsync(graph, patch);
    for (let i = 0; i < classCount; i += 1) {
      summedScores[i] = (summedScores[i] ?? 0) + (scores[i] ?? 0);
    }
    // Yield to browser event loop between patches to keep playback and UI responsive.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  const averagedScores = summedScores.map((score) => score / offsets.length);
  const tags = extractTagsFromScores(averagedScores, classCount);
  const profile = analyzeAudioDsp(
    monoSamples,
    MUSIC_AI_MODEL_SAMPLE_RATE,
    averagedScores,
    tags,
  );
  return { tags, profile };
}
