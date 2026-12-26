import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  analyzeAudioDsp,
  cosineSimilarity,
  fingerprintSimilarity,
  harmonicKeyCompatibility,
} from '../src/services/musicAi/audioDspAnalysis';
import {
  buildUserTasteProfile,
  clearTrackAiAnalysisFields,
  computeSmartCrossfadeParams,
  createGeneratedPlaylists,
  createGeneratedPlaylistsAsync,
  findAudioNearDuplicateGroups,
  findAudioNearDuplicateGroupsAsync,
  findSimilarTracks,
  findSimilarTracksAsync,
  orderTracksSmoothly,
  orderTracksSmoothlyAsync,
  scoreTrackForUser,
} from '../src/services/musicAi/musicAiRecommendations';
import {
  parseYamnetTfliteModel,
  runYamnetTflitePatch,
  runYamnetTflitePatchAsync,
} from '../src/services/musicAi/tfliteYamnetWeb';
import { parseHlsMediaPlaylist } from '../src/utils/iptv/hlsParser';
import { canonicalMetadataKey } from '../src/utils/iptv/channelFilters';
import { buildGuideExactMatchChecker } from '../src/utils/iptv/guide';
import {
  buildAiChannelCategoryMap,
  buildAiChannelCategoryMapAsync,
  classifyIptvChannel,
} from '../src/services/iptvAi/channelClassifierAi';
import { segmentDvrAudioChapters } from '../src/services/iptvAi/dvrAudioAi';
import {
  autoLinkHighConfidenceEpgMatches,
  autoLinkHighConfidenceEpgMatchesAsync,
  stripChannelNoiseTags,
  suggestGuideChannelMatches,
} from '../src/services/iptvAi/epgMatcherAi';
import {
  parseNaturalChannelQuery,
  semanticSearchProgrammes,
  semanticSearchProgrammesAsync,
} from '../src/services/iptvAi/epgSearchAi';
import { recommendProgrammesForUser } from '../src/services/iptvAi/iptvHabitAi';
import {
  clusterMirrorChannels,
  clusterMirrorChannelsAsync,
  rankStreamUrlsByReliability,
} from '../src/services/iptvAi/streamReliabilityAi';
import { translateSubtitleCueOnDevice } from '../src/services/iptvAi/subtitleTranslateAi';
import {
  DEFAULT_SETTINGS,
  parsePlayerSettings,
} from '../src/services/storage/iptvStorage';
import type { Track } from '../src/types/music';
import { buildUnifiedBackupPayload, parseUnifiedBackupPayload } from '../src/utils/backup';
import { evaluateSmartPlaylist, isSmartPlaylist } from '../src/utils/music/smartPlaylists';
import { isTrack } from '../src/utils/music/trackUtils';

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: 't1',
    fileName: 'song.mp3',
    title: 'Song',
    artist: 'Artist',
    uri: 'file:///song.mp3',
    addedAt: 1_700_000_000_000,
    ...overrides,
  };
}

test('Web YAMNet TFLite runner executes bundled assets/ai/yamnet.tflite cleanly', () => {
  const buf = fs.readFileSync('assets/ai/yamnet.tflite');
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const graph = parseYamnetTfliteModel(ab);
  const patch = new Float32Array(15600);
  for (let i = 0; i < patch.length; i += 1) {
    patch[i] = 0.25 * Math.sin((2 * Math.PI * 440 * i) / 16_000);
  }
  const { scores, embedding } = runYamnetTflitePatch(graph, patch);
  assert.equal(scores.length, 521);
  assert.equal(embedding?.length, 1024);
  for (let i = 0; i < scores.length; i += 1) {
    assert.ok(Number.isFinite(scores[i]) && scores[i] >= 0 && scores[i] <= 1);
  }
  // Index 495 is Sine wave in YAMNet AudioSet classes.
  assert.ok(scores[495] > 0.5);
});

test('DSP analyzer estimates BPM, musical key, loudness, silence bounds, and fingerprints', () => {
  const sr = 16_000;
  const seconds = 12;
  const samples = new Float32Array(sr * seconds);
  // 1.0s intro silence, then 120 BPM (0.5s period) A-minor triad pulses, then 1.2s outro silence.
  const pulseInterval = Math.floor(sr * 0.5);
  for (let i = sr; i < sr * (seconds - 1.2); i += 1) {
    const posInBeat = (i - sr) % pulseInterval;
    const env = posInBeat < 1600 ? Math.exp(-posInBeat / 500) : 0.08;
    const t = i / sr;
    samples[i] =
      0.2 *
      env *
      (Math.sin(2 * Math.PI * 440 * t) +
        Math.sin(2 * Math.PI * 523.25 * t) +
        Math.sin(2 * Math.PI * 659.25 * t));
  }

  const profile = analyzeAudioDsp(samples, sr);
  assert.ok(profile.detectedBpm !== undefined && Math.abs(profile.detectedBpm - 120) <= 5);
  assert.equal(profile.keyLabel, 'A min');
  assert.ok((profile.introSilenceSec ?? 0) >= 0.8);
  assert.ok((profile.outroSilenceSec ?? 0) >= 1.0);
  assert.equal(profile.audioFingerprint?.length, 16);
  assert.equal(profile.embedding?.length, 64);
  assert.ok(typeof profile.estimatedLoudnessDb === 'number');
  assert.ok(typeof profile.recommendedEqPreset === 'string');

  assert.equal(fingerprintSimilarity(profile.audioFingerprint, profile.audioFingerprint), 1);
  assert.equal(harmonicKeyCompatibility(9, 9), 1);
});

test('Music AI recommendations, radio similarity, smooth ordering, and near-duplicates work', () => {
  const embA = new Array<number>(64).fill(0);
  embA[0] = 1;
  const embB = new Array<number>(64).fill(0);
  embB[0] = 0.9;
  embB[1] = 0.43;
  const embC = new Array<number>(64).fill(0);
  embC[10] = 1;

  const t1 = makeTrack({
    id: 't1',
    title: 'Liked Synth',
    favorite: true,
    completedCount: 6,
    aiTags: [{ category: 'genre', label: 'Electronic', score: 0.9 }],
    aiProfile: {
      detectedBpm: 124,
      energy: 0.8,
      keyIndex: 0,
      audioFingerprint: 'ffff0000ffff0000',
      embedding: embA,
    },
  });
  const t2 = makeTrack({
    id: 't2',
    title: 'Similar Synth',
    aiTags: [{ category: 'genre', label: 'Electronic', score: 0.8 }],
    aiProfile: {
      detectedBpm: 126,
      energy: 0.75,
      keyIndex: 7,
      audioFingerprint: 'ffff0000ffff0001',
      embedding: embB,
    },
  });
  const t3 = makeTrack({
    id: 't3',
    title: 'Skipped Spoken Podcast',
    skippedCount: 8,
    aiTags: [{ category: 'theme', label: 'Theme music', score: 0.4 }],
    aiProfile: {
      isSpokenWord: true,
      energy: 0.2,
      keyIndex: 14,
      audioFingerprint: '0000ffff0000ffff',
      embedding: embC,
    },
  });

  const taste = buildUserTasteProfile([t1, t2, t3]);
  assert.equal(taste.hasSignals, true);
  assert.ok(scoreTrackForUser(t2, taste, 14) > scoreTrackForUser(t3, taste, 14));

  const similar = findSimilarTracks(t1, [t1, t2, t3], 5);
  assert.equal(similar[0].id, 't2');
  assert.ok(cosineSimilarity(embA, embB) > 0.85);

  const ordered = orderTracksSmoothly([t1, t3, t2]);
  assert.equal(ordered[0].id, 't1');
  assert.equal(ordered[1].id, 't2');

  const dupGroups = findAudioNearDuplicateGroups([t1, t2, t3]);
  assert.deepEqual(dupGroups, [['t1', 't2']]);

  const playlists = createGeneratedPlaylists([t1, t2, t3], []);
  assert.ok(playlists.some((p) => p.id === 'soundroom-ai:recommendations'));
  assert.ok(playlists.some((p) => p.id === 'soundroom-ai:vibe:high-energy'));
});

test('Smart playlists and Track/Backup validators remain backward and forward compatible', () => {
  const trackWithProfile = makeTrack({
    id: 'p1',
    aiProfile: {
      detectedBpm: 128,
      energy: 0.72,
      keyLabel: 'C maj',
      isInstrumental: true,
      embedding: [0.5, 0.5],
      futureNestedField: 'ok',
    } as never,
  });
  assert.equal(isTrack(trackWithProfile), true);
  assert.equal(
    isTrack(makeTrack({ aiProfile: { detectedBpm: 999 } as never })),
    false,
  );

  const smart = {
    id: 'sp-ai',
    name: 'Instrumental High Energy',
    matchAll: true,
    rules: [
      { field: 'instrumental' as const, value: true },
      { field: 'minEnergy' as const, value: 60 },
      { field: 'key' as const, value: 'c maj' },
    ],
    sortBy: 'energy' as const,
    createdAt: 1,
    updatedAt: 1,
  };
  assert.equal(isSmartPlaylist(smart), true);
  assert.equal(evaluateSmartPlaylist(smart, [trackWithProfile]).length, 1);

  const parsedSettings = parsePlayerSettings(
    JSON.stringify({ theme: 'light', futureSetting: 42 }),
  );
  assert.equal(parsedSettings.aiSmartEpgEnabled, DEFAULT_SETTINGS.aiSmartEpgEnabled);
  assert.equal(parsedSettings.aiSubtitleTranslateLang, 'off');

  const backup = buildUnifiedBackupPayload({
    tracks: [trackWithProfile],
    playlists: [],
    smartPlaylists: [],
    customEqPresets: [],
    appSettings: { aiEnabled: true, autoEqEnabled: true },
    iptv: {
      sources: [],
      guides: [],
      favoriteChannelIds: [],
      settings: parsedSettings,
      reminders: [],
    },
  });
  const restored = parseUnifiedBackupPayload(JSON.stringify(backup));
  assert.equal(restored.appSettings?.autoEqEnabled, true);
  assert.equal(restored.tracks?.length, 1);
});

test('IPTV Smart EPG Matcher strips noise and auto-links high-confidence channels', () => {
  assert.equal(stripChannelNoiseTags('US | ESPN HD [Backup] +1'), 'espn');

  const guideChannels = [
    { id: 'espn.us', sourceId: 'g1', name: 'ESPN' },
    { id: 'bbc1.uk', sourceId: 'g1', name: 'BBC One London' },
    { id: 'cnn.us', sourceId: 'g1', name: 'CNN International' },
  ];
  const ch = {
    id: 'c1',
    sourceId: 's1',
    name: 'US | ESPN FHD [VIP]',
    url: 'https://example.com/espn.m3u8',
    country: 'US',
  };
  const suggestions = suggestGuideChannelMatches(ch, guideChannels);
  assert.equal(suggestions[0]?.guideChannel.id, 'espn.us');
  assert.ok(suggestions[0].confidence >= 0.78);

  const auto = autoLinkHighConfidenceEpgMatches(
    [ch],
    guideChannels,
    {},
    () => false,
  );
  assert.equal(auto.linkedCount, 1);
  assert.equal(auto.nextOverrides['c1'], 'g1:espn.us');
});

test('IPTV Channel Classifier, Natural Query Parser, and Semantic EPG Search work', () => {
  const chSports = {
    id: '1',
    sourceId: 's',
    name: 'US: Super Deportes HD',
    url: 'https://x.com/1.m3u8',
  };
  const chKids = {
    id: '2',
    sourceId: 's',
    name: 'Cartoon Network UK',
    url: 'https://x.com/2.m3u8',
  };
  const cls1 = classifyIptvChannel(chSports);
  assert.equal(cls1.category, 'Sports');
  assert.equal(cls1.inferredCountry, 'US');

  const catMap = buildAiChannelCategoryMap([chSports, chKids]);
  assert.equal(catMap.byChannelId.get('2')?.category, 'Kids');

  const intent = parseNaturalChannelQuery('spanish live sports');
  assert.equal(intent.hasIntent, true);
  assert.equal(intent.language, 'Spanish');
  assert.equal(intent.category, 'Sports');
  assert.equal(intent.liveOnly, true);

  const entries = [
    {
      channel: chSports,
      programme: {
        id: 'p1',
        sourceId: 'g',
        channelId: '1',
        start: 100,
        stop: 200,
        title: 'Exploring Cosmos and NASA Telescopes',
        description: 'Journey across galaxies and stars.',
      },
    },
    {
      channel: chKids,
      programme: {
        id: 'p2',
        sourceId: 'g',
        channelId: '2',
        start: 100,
        stop: 200,
        title: 'Morning Cartoons',
      },
    },
  ];
  const results = semanticSearchProgrammes('space documentary', entries);
  assert.equal(results[0]?.programme.id, 'p1');
});

test('IPTV Mirror Clustering, Reliability Ranking, Habits, Subtitles, and DVR Chapters work', async () => {
  const clustered = clusterMirrorChannels([
    { id: 'c1', sourceId: 's1', name: 'BBC One SD', url: 'https://a.com/sd.m3u8' },
    { id: 'c2', sourceId: 's1', name: 'BBC One FHD', url: 'https://a.com/fhd.m3u8' },
  ]);
  assert.equal(clustered.length, 1);
  assert.equal(clustered[0].mirrorCount, 2);
  assert.deepEqual(clustered[0].fallbackUrls, ['https://a.com/sd.m3u8']);

  const ranked = rankStreamUrlsByReliability(
    ['https://bad.com/1.m3u8', 'https://good.com/1.m3u8'],
    {
      'https://bad.com/1.m3u8': {
        successes: 0,
        failures: 5,
        avgStartupMs: 4000,
        lastUpdatedAt: 10,
      },
      'https://good.com/1.m3u8': {
        successes: 8,
        failures: 0,
        avgStartupMs: 400,
        lastUpdatedAt: 10,
      },
    },
  );
  assert.equal(ranked[0], 'https://good.com/1.m3u8');

  const now = new Date(2026, 5, 10, 20, 0, 0).getTime();
  const recs = recommendProgrammesForUser(
    [
      {
        channel: { id: 'c2', sourceId: 's1', name: 'News 24' },
        programme: {
          id: 'p1',
          sourceId: 'g',
          channelId: 'c2',
          start: now,
          stop: now + 3_600_000,
          title: 'Evening World Report',
        },
      },
    ],
    [
      {
        channelId: 'c2',
        channelName: 'News 24',
        programmeTitle: 'Evening World Report',
        hour: 20,
        dayOfWeek: 3,
        watchedAt: now - 86_400_000,
      },
    ],
    { nowMs: now },
  );
  assert.equal(recs.length, 1);
  assert.ok(recs[0].recommendationScore > 1);

  const translated = await translateSubtitleCueOnDevice('Good morning, friend!', 'es');
  assert.match(translated.translatedText.toLowerCase(), /buenos días/);

  const sr = 8000;
  const dvrAudio = new Float32Array(sr * 6);
  // First 2s silence, next 2s low-ZCR tone (music), last 2s high-energy high-ZCR burst (ad/speech).
  for (let i = sr * 2; i < sr * 4; i += 1) {
    dvrAudio[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / sr);
  }
  for (let i = sr * 4; i < sr * 6; i += 1) {
    dvrAudio[i] = 0.65 * Math.sin((2 * Math.PI * 1900 * i) / sr);
  }
  const dvrResult = segmentDvrAudioChapters(dvrAudio, sr);
  assert.ok(dvrResult.chapters.length >= 2);
  assert.equal(dvrResult.chapters[0].label, 'silence');
});

test('Time-sliced async Web YAMNet, smart crossfade params, and HLS sidecar subtitles work', async () => {
  const buf = fs.readFileSync('assets/ai/yamnet.tflite');
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const graph = parseYamnetTfliteModel(ab);
  const patch = new Float32Array(15600);
  for (let i = 0; i < patch.length; i += 1) {
    patch[i] = 0.25 * Math.sin((2 * Math.PI * 440 * i) / 16_000);
  }
  const syncRes = runYamnetTflitePatch(graph, patch);
  const asyncRes = await runYamnetTflitePatchAsync(graph, patch, 1);
  assert.equal(asyncRes.scores.length, 521);
  assert.ok(Math.abs(asyncRes.scores[495] - syncRes.scores[495]) < 1e-6);

  const matched = computeSmartCrossfadeParams(
    { bpm: 120 },
    { bpm: 122, duration: 200, aiProfile: { introSilenceSec: 2.3 } },
    6,
  );
  assert.equal(matched.incomingStartSec, 2.3);
  assert.equal(matched.effectiveDurationSec, 7.5);

  const contrasted = computeSmartCrossfadeParams(
    { bpm: 80 },
    { bpm: 150, duration: 10, aiProfile: { introSilenceSec: 3.5 } },
    6,
  );
  assert.equal(contrasted.incomingStartSec, 1.5);
  assert.equal(contrasted.effectiveDurationSec, 5);

  const parsedHls = parseHlsMediaPlaylist(
    `#EXTM3U
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English",LANGUAGE="en",URI="subs/en.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=2400000,SUBTITLES="subs"
high/index.m3u8`,
    'https://cdn.example.com/live/master.m3u8',
  );
  assert.equal(parsedHls.isMaster, true);
  assert.equal(parsedHls.subtitleTracks.length, 1);
  assert.equal(parsedHls.subtitleTracks[0].uri, 'https://cdn.example.com/live/subs/en.m3u8');
});

test('IPTV AI handles 18,000+ channels asynchronously with AbortSignal cancellation and separate toggle', async () => {
  const defaultIptvSettings = parsePlayerSettings(null);
  assert.equal(defaultIptvSettings.aiEnabled, true);
  const disabledIptvSettings = parsePlayerSettings(JSON.stringify({ aiEnabled: false }));
  assert.equal(disabledIptvSettings.aiEnabled, false);

  const largeChannels = Array.from({ length: 18_000 }, (_, i) => ({
    id: `ch-${i}`,
    sourceId: 'src-big',
    name:
      i % 4 === 0
        ? `US | ESPN ${Math.floor(i / 4)} HD`
        : i % 4 === 1
          ? `US | ESPN ${Math.floor(i / 4)} FHD`
          : i % 4 === 2
            ? `BBC News ${i} HD`
            : `Kids Cartoon ${i}`,
    url: `https://cdn.example.com/${i}.m3u8`,
  }));

  const clusteredRes = await clusterMirrorChannelsAsync(largeChannels);
  assert.equal(clusteredRes.aborted, false);
  assert.ok(clusteredRes.clustered.length < largeChannels.length);

  const catRes = await buildAiChannelCategoryMapAsync(clusteredRes.clustered);
  assert.equal(catRes.aborted, false);
  assert.equal(catRes.byChannelId.size, clusteredRes.clustered.length);
  assert.ok(catRes.categoryCounts.some((c) => c.category === 'Sports'));

  const abortCtrl = new AbortController();
  abortCtrl.abort();
  const abortedRes = await buildAiChannelCategoryMapAsync(largeChannels, undefined, {
    signal: abortCtrl.signal,
  });
  assert.equal(abortedRes.aborted, true);

  const guideChannels = Array.from({ length: 2_000 }, (_, i) => ({
    id: `espn${i}.us`,
    sourceId: 'g1',
    name: `ESPN ${i}`,
  }));
  const autoMatchRes = await autoLinkHighConfidenceEpgMatchesAsync(
    largeChannels,
    guideChannels,
    {},
    () => false,
  );
  assert.equal(autoMatchRes.aborted, false);
  assert.ok(autoMatchRes.linkedCount >= 1_500);

  const epgEntries = Array.from({ length: 16_000 }, (_, i) => ({
    channel: { id: `ch-${i}`, sourceId: 'src-big', name: `Channel ${i}` },
    programme: {
      id: `prog-${i}`,
      sourceId: 'g1',
      channelId: `ch-${i}`,
      start: 1000,
      stop: 2000,
      title: i === 12345 ? 'Deep Cosmos NASA Exploration' : `Daily Show ${i}`,
    },
  }));
  const searchRes = await semanticSearchProgrammesAsync('space documentary', epgEntries, {
    limit: 10,
  });
  assert.equal(searchRes.aborted, false);
  assert.equal(searchRes.results[0]?.programme.id, 'prog-12345');
});

test('Music AI handles 12,000+ songs asynchronously with LSH dedupe, windowed ordering, and AbortSignal cancellation', async () => {
  const mkFingerprint = (seed: number): string => {
    // Deterministic 16-hex (64-bit) LSH fingerprint per song, with deliberate duplicates at 0 & 6000.
    const a = ((seed * 2654435761) >>> 0).toString(16).padStart(8, '0');
    const b = (((seed + 17) * 2246822519) >>> 0).toString(16).padStart(8, '0');
    return `${a}${b}`;
  };

  const largeLibrary: Track[] = Array.from({ length: 12_000 }, (_, i) =>
    makeTrack({
      id: `m-${i}`,
      title: `Track ${i}`,
      artist: `Artist ${i % 200}`,
      duration: i === 6000 || i === 6001 ? 180 + (42 % 60) : 180 + (i % 60),
      bpm: 85 + (i % 75),
      favorite: i % 50 === 0,
      playCount: i % 15,
      completedCount: i % 12,
      aiAnalyzedAt: 1_700_000_000_000 + i,
      aiTags: [
        {
          category: 'genre',
          label: i % 3 === 0 ? 'Electronic' : i % 3 === 1 ? 'Ambient' : 'Rock',
          score: 0.88,
        },
        {
          category: 'mood',
          label: i % 2 === 0 ? 'Energy' : 'Chill',
          score: 0.72,
        },
      ],
      aiProfile: {
        detectedBpm: 85 + (i % 75),
        energy: (i % 100) / 100,
        brightness: ((i * 7) % 100) / 100,
        speechScore: i % 20 === 0 ? 0.55 : 0.08,
        keyIndex: i % 24,
        recommendedEqPreset: i % 2 === 0 ? 'Electronic' : 'Warm',
        embedding: [
          Math.round(Math.sin(i * 0.13) * 1000) / 1000,
          Math.round(Math.cos(i * 0.29) * 1000) / 1000,
          Math.round(Math.sin(i * 0.07) * 1000) / 1000,
        ],
        audioFingerprint: i === 6000 || i === 6001 ? mkFingerprint(42) : mkFingerprint(i),
      },
    }),
  );

  // Near-duplicate detection across 12,000 tracks should find the planted pair (42, 6000, 6001) quickly via LSH.
  const dupRes = await findAudioNearDuplicateGroupsAsync(largeLibrary);
  assert.equal(dupRes.aborted, false);
  const matchingGroup = dupRes.groups.find((group) => group.includes('m-42'));
  assert.ok(matchingGroup, 'Expected planted LSH fingerprint group to be discovered');
  assert.ok(matchingGroup.includes('m-6000'));
  assert.ok(matchingGroup.includes('m-6001'));

  // Aborted duplicate scan exits cleanly.
  const dupAbort = new AbortController();
  dupAbort.abort();
  const abortedDupRes = await findAudioNearDuplicateGroupsAsync(largeLibrary, {
    signal: dupAbort.signal,
  });
  assert.equal(abortedDupRes.aborted, true);

  // Async playlist generation handles 12,000 tracks & respects cancellation.
  const plAbort = new AbortController();
  plAbort.abort();
  const abortedPl = await createGeneratedPlaylistsAsync(largeLibrary, [], {
    signal: plAbort.signal,
  });
  assert.equal(abortedPl.aborted, true);

  const plRes = await createGeneratedPlaylistsAsync(largeLibrary, []);
  assert.equal(plRes.aborted, false);
  const aiPlaylists = plRes.playlists.filter((p) => p.generatedByAi);
  assert.ok(aiPlaylists.length >= 3);
  const aiRecs = aiPlaylists.find((p) => p.id === 'soundroom-ai:recommendations');
  assert.ok(aiRecs && aiRecs.trackIds.length > 0 && aiRecs.trackIds.length <= 30);
  for (const playlist of aiPlaylists) {
    assert.ok(playlist.trackIds.length >= 2);
  }

  // Similar tracks & smooth transition ordering scale cleanly on 12,000 songs.
  const seedTrack = largeLibrary[42];
  const simRes = await findSimilarTracksAsync(seedTrack, largeLibrary, { limit: 25 });
  assert.equal(simRes.aborted, false);
  assert.equal(simRes.tracks.length, 25);
  assert.ok(simRes.tracks.every((t) => t.id !== seedTrack.id));

  const smoothRes = await orderTracksSmoothlyAsync(largeLibrary.slice(0, 2_500));
  assert.equal(smoothRes.aborted, false);
  assert.equal(smoothRes.ordered.length, 2_500);
  assert.equal(smoothRes.ordered[0].id, largeLibrary[0].id);
});

test('clearTrackAiAnalysisFields strips tags, profile, version, timestamp, and errors while preserving track metadata', () => {
  const analyzed = makeTrack({
    id: 'reanalyze-1',
    title: 'Sample Song',
    artist: 'Artist A',
    bpm: 124,
    aiTags: [{ category: 'genre', label: 'Electronic', score: 0.9 }],
    aiProfile: {
      detectedBpm: 124,
      energy: 0.8,
      brightness: 0.6,
      speechScore: 0.1,
      keyIndex: 2,
      recommendedEqPreset: 'Electronic',
    },
    aiAnalyzedAt: 1_700_000_000_000,
    aiAnalysisVersion: 2,
    aiError: 'previous transient error',
  });

  const cleared = clearTrackAiAnalysisFields(analyzed);
  assert.equal(cleared.aiTags, undefined);
  assert.equal(cleared.aiProfile, undefined);
  assert.equal(cleared.aiAnalyzedAt, undefined);
  assert.equal(cleared.aiAnalysisVersion, undefined);
  assert.equal(cleared.aiError, undefined);
  assert.equal(cleared.title, 'Sample Song');
  assert.equal(cleared.bpm, 124);
  // Original object stays immutable.
  assert.equal(analyzed.aiAnalysisVersion, 2);
});

test('IPTV wiring helpers: O(1) guide exact-match checker, canonical language/country aliases, and favorite-driven recommendations', () => {
  const guideChannels = [
    { id: 'bbc1.uk', sourceId: 'g1', name: 'BBC One' },
    { id: 'cnn.us', sourceId: 'g1', name: 'CNN' },
  ];
  const checker = buildGuideExactMatchChecker(guideChannels, { 'ch-manual': 'g1:cnn.us' });
  assert.equal(checker({ id: 'ch-1', name: 'BBC One', tvgId: 'other' }), true);
  assert.equal(checker({ id: 'ch-2', name: 'Random', tvgId: 'bbc1.uk' }), true);
  assert.equal(checker({ id: 'ch-manual', name: 'Unrelated Name' }), true);
  assert.equal(checker({ id: 'ch-3', name: 'US | ESPN HD', tvgId: 'espn.us' }), false);

  const intent = parseNaturalChannelQuery('uk spanish news');
  assert.equal(intent.country, 'UK');
  assert.equal(intent.language, 'Spanish');
  assert.equal(
    canonicalMetadataKey('country', 'GB'),
    canonicalMetadataKey('country', intent.country!),
  );
  assert.equal(
    canonicalMetadataKey('language', 'es'),
    canonicalMetadataKey('language', intent.language!),
  );

  const now = Date.now();
  const favRecs = recommendProgrammesForUser(
    [
      {
        channel: { id: 'fav-1', sourceId: 's1', name: 'Fav Channel' },
        programme: {
          id: 'p-fav',
          sourceId: 'g1',
          channelId: 'fav-1',
          start: now + 60_000,
          stop: now + 3_600_000,
          title: 'Evening News',
        },
      },
    ],
    [],
    { favoriteChannelIds: ['fav-1'], nowMs: now },
  );
  assert.equal(favRecs.length, 1);
  assert.equal(favRecs[0].reason, 'Favorite channel');
});
