import { File, Paths } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import { decodeAudioData } from 'react-native-audio-api';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';

import type { MusicAiAnalysisResult } from '../../types/musicAi';
import { analyzeAudioDsp } from './audioDspAnalysis';
import {
  extractTagsFromScores,
  getSampleOffsets,
  MUSIC_AI_MAX_ANALYSIS_DURATION_SECONDS,
  MUSIC_AI_MODEL_SAMPLE_RATE,
} from './musicAiTags';

let temporaryAnalysisFileId = 0;
// Metro resolves bundled TFLite models from static require calls.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MODEL_ASSET = require('../../../assets/ai/yamnet.tflite') as number;

let modelPromise: Promise<TfliteModel> | null = null;

function getModel() {
  modelPromise ??= loadTensorflowModel(MODEL_ASSET, []).catch((error: unknown) => {
    modelPromise = null;
    throw error;
  });
  return modelPromise;
}

function tensorSize(shape: number[]) {
  if (shape.length === 0 || shape.some((dimension) => dimension <= 0)) {
    throw new Error('The audio model has an unsupported tensor shape.');
  }
  return shape.reduce((size, dimension) => size * dimension, 1);
}

async function analyzeAudioInput(input: string | ArrayBuffer): Promise<MusicAiAnalysisResult> {
  const [model, audio] = await Promise.all([
    getModel(),
    decodeAudioData(
      input,
      MUSIC_AI_MODEL_SAMPLE_RATE,
      undefined,
      MUSIC_AI_MAX_ANALYSIS_DURATION_SECONDS,
    ),
  ]);
  const inputTensor = model.inputs[0];
  const outputTensor = model.outputs[0];
  if (!inputTensor || !outputTensor || model.outputs.length !== 1) {
    throw new Error('The bundled audio model has an unsupported tensor layout.');
  }

  const sampleCount = tensorSize(inputTensor.shape);
  const classCount = tensorSize(outputTensor.shape);
  const summedScores = new Array<number>(classCount).fill(0);
  const analysisLength = Math.min(
    audio.length,
    MUSIC_AI_MAX_ANALYSIS_DURATION_SECONDS * audio.sampleRate,
  );
  const offsets = getSampleOffsets(analysisLength, sampleCount);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, index) =>
    audio.getChannelData(index),
  );

  // Downmix once to mono Float32Array for both YAMNet patches and DSP feature extraction.
  const monoSamples = new Float32Array(analysisLength);
  if (channels.length === 1) {
    monoSamples.set(channels[0].subarray(0, analysisLength));
  } else if (channels.length > 1) {
    const invChannels = 1 / channels.length;
    for (let index = 0; index < analysisLength; index += 1) {
      let sum = 0;
      for (const channel of channels) sum += channel[index] ?? 0;
      monoSamples[index] = sum * invChannels;
    }
  }

  for (const offset of offsets) {
    const samples = new Float32Array(sampleCount);
    const available = Math.min(sampleCount, Math.max(0, analysisLength - offset));
    if (available > 0) {
      samples.set(monoSamples.subarray(offset, offset + available));
    }

    const buffer = samples.buffer.slice(
      samples.byteOffset,
      samples.byteOffset + samples.byteLength,
    );
    const outputs = await model.run([buffer]);
    const output = outputs[0];
    if (!output) throw new Error('The audio model returned no classification scores.');
    const scores = new Float32Array(output);
    if (scores.length !== classCount) {
      throw new Error('The audio model returned an unexpected number of scores.');
    }
    scores.forEach((score, index) => {
      summedScores[index] = (summedScores[index] ?? 0) + score;
    });
  }

  const averagedScores = summedScores.map((score) => score / offsets.length);
  const tags = extractTagsFromScores(averagedScores, classCount);
  const profile = analyzeAudioDsp(
    monoSamples,
    audio.sampleRate || MUSIC_AI_MODEL_SAMPLE_RATE,
    averagedScores,
    tags,
  );
  return { tags, profile };
}

async function stageContentAudioToFile(sourceUri: string, destination: File): Promise<void> {
  if (!sourceUri.includes('#')) {
    try {
      await new File(sourceUri).copy(destination);
      return;
    } catch {
      // Fall back to legacy FileSystem copy when SAF content:// providers omit OpenableColumns.DISPLAY_NAME.
    }
  }
  await FileSystemLegacy.copyAsync({
    from: sourceUri,
    to: destination.uri,
  });
}

export async function analyzeAudio(input: string | ArrayBuffer): Promise<MusicAiAnalysisResult> {
  if (typeof input !== 'string' || !input.startsWith('content://')) {
    return analyzeAudioInput(input);
  }

  const temporaryFile = new File(
    Paths.cache,
    `wavedeck-ai-${Date.now()}-${temporaryAnalysisFileId++}.audio`,
  );
  try {
    await stageContentAudioToFile(input, temporaryFile);
    return await analyzeAudioInput(temporaryFile.uri);
  } finally {
    if (temporaryFile.exists) temporaryFile.delete();
  }
}
