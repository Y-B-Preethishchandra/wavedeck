import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PLAYBACK_SESSION_VERSION,
  buildPlaybackNotificationPayload,
  clampRestoredPosition,
  computeCrossfadeStepVolumes,
  computeEffectiveTrackVolume,
  ensureAudioContextReady,
  getAudioSlotPreload,
  nextAvailableQueueIndex,
  resolveAudioContextLatencyHint,
  resolveErrorFallbackQueue,
  resolveNotificationNavigationFlags,
  resolveSessionRestore,
  resumeAndPlayWithAudioContext,
  shouldCreateMediaElementSource,
  shouldDeferZeroStatusDuringRestore,
} from '../src/utils/music/playbackState';
import {
  computeNowPlayingLayout,
  computeSpectrumBars,
  SPECTRUM_BAR_COUNT,
} from '../src/utils/music/nowPlayingLayout';
import { getPlayerThemePalette } from '../src/constants/theme';
import type { PlayerThemeId } from '../src/constants/music';
import type { Track } from '../src/types/music';

const makeTrack = (
  id: string,
  overrides: Partial<Track> = {},
): Track => ({
  id,
  fileName: `${id}.mp3`,
  title: `Track ${id}`,
  artist: 'Artist',
  uri: `file:///${id}.mp3`,
  addedAt: 1,
  ...overrides,
});

test('computes ReplayGain-scaled effective volume safely within [0, 1]', () => {
  assert.equal(computeEffectiveTrackVolume(0.8, { replayGainDb: -6.0206 }, false), 0.8);
  const attenuated = computeEffectiveTrackVolume(0.8, { replayGainDb: -6.0206 }, true);
  assert.ok(Math.abs(attenuated - 0.4) < 0.01);
  assert.equal(computeEffectiveTrackVolume(0.8, { replayGainDb: 12 }, true), 1);
  assert.equal(computeEffectiveTrackVolume(1.5, null, false), 1);
});

test('repeat-all and track navigation skip unavailable queue entries', () => {
  const queue = [
    makeTrack('t1', { unavailable: true }),
    makeTrack('t2'),
    makeTrack('t3', { unavailable: true }),
    makeTrack('t4'),
  ];

  assert.equal(nextAvailableQueueIndex(queue, 't2', 1, false), 3);
  assert.equal(nextAvailableQueueIndex(queue, 't4', 1, false), -1);
  assert.equal(nextAvailableQueueIndex(queue, 't4', 1, true), 1);
  assert.equal(nextAvailableQueueIndex(queue, 't2', -1, true), 3);
  assert.equal(
    nextAvailableQueueIndex([makeTrack('only', { unavailable: true })], 'only', 1, true),
    -1,
  );
});

test('session restore validates schema version, deduplicates IDs, and bounds position', () => {
  const tracks = [
    makeTrack('a', { duration: 180 }),
    makeTrack('b', { duration: 240, unavailable: true }),
    makeTrack('c', { duration: 300 }),
  ];

  assert.equal(
    resolveSessionRestore({ version: 999, queueTrackIds: ['a'] }, tracks, PLAYBACK_SESSION_VERSION),
    null,
  );

  const restored = resolveSessionRestore(
    {
      version: PLAYBACK_SESSION_VERSION,
      queueTrackIds: ['a', 'b', 'a', 'c'],
      currentTrackId: 'c',
      position: 500,
      shuffle: true,
      repeat: false,
      repeatAll: true,
    },
    tracks,
  );
  assert.ok(restored);
  assert.deepEqual(
    restored.queue.map((track) => track.id),
    ['a', 'c'],
  );
  assert.equal(restored.currentTrack?.id, 'c');
  assert.equal(restored.position, 300);
  assert.equal(restored.shuffle, true);
  assert.equal(restored.repeatAll, true);

  const orphanTrackRestore = resolveSessionRestore(
    {
      version: PLAYBACK_SESSION_VERSION,
      queueTrackIds: ['a'],
      currentTrackId: 'c',
      position: 20,
    },
    tracks,
  );
  assert.equal(orphanTrackRestore?.currentTrack, null);
  assert.equal(orphanTrackRestore?.position, 0);
  assert.equal(clampRestoredPosition(-10, 100), 0);
});

test('pre-load zero status guard protects pending restored position', () => {
  assert.equal(
    shouldDeferZeroStatusDuringRestore(42, { currentTime: 0, duration: 120, playing: false }),
    true,
  );
  assert.equal(
    shouldDeferZeroStatusDuringRestore(42, { currentTime: 42, duration: 120, playing: false }),
    false,
  );
  assert.equal(
    shouldDeferZeroStatusDuringRestore(null, { currentTime: 0, duration: 120, playing: false }),
    false,
  );
});

test('crossfade step volumes respect per-track max gains and completion boundary', () => {
  const start = computeCrossfadeStepVolumes(0, 3000, 0.8, 0.4);
  assert.equal(start.outgoingVolume, 0.8);
  assert.equal(start.incomingVolume, 0);
  assert.equal(start.complete, false);

  const mid = computeCrossfadeStepVolumes(1500, 3000, 0.8, 0.4);
  assert.ok(Math.abs(mid.outgoingVolume - 0.4) < 1e-6);
  assert.ok(Math.abs(mid.incomingVolume - 0.2) < 1e-6);
  assert.equal(mid.complete, false);

  const end = computeCrossfadeStepVolumes(3500, 3000, 0.8, 0.4);
  assert.equal(end.outgoingVolume, 0);
  assert.equal(end.incomingVolume, 0.4);
  assert.equal(end.complete, true);
});

test('error fallback advances forward under Repeat-All instead of jumping back to index 0', () => {
  const queue = [makeTrack('t1'), makeTrack('t2'), makeTrack('t3'), makeTrack('t4')];

  const midRepeatAll = resolveErrorFallbackQueue(queue, 't2', false, true);
  assert.deepEqual(midRepeatAll.remainingQueue.map((track) => track.id), ['t1', 't3', 't4']);
  assert.equal(midRepeatAll.nextTrack?.id, 't3');

  const lastRepeatAll = resolveErrorFallbackQueue(queue, 't4', false, true);
  assert.deepEqual(lastRepeatAll.remainingQueue.map((track) => track.id), ['t1', 't2', 't3']);
  assert.equal(lastRepeatAll.nextTrack?.id, 't1');

  const lastNoRepeat = resolveErrorFallbackQueue(queue, 't4', false, false);
  assert.deepEqual(lastNoRepeat.remainingQueue.map((track) => track.id), ['t1', 't2', 't3']);
  assert.equal(lastNoRepeat.nextTrack, undefined);

  const repeatOne = resolveErrorFallbackQueue(queue, 't2', true, true);
  assert.equal(repeatOne.nextTrack, undefined);
});

test('notification helpers compute queue bounds and normalized metadata payloads', () => {
  const queue = [makeTrack('t1'), makeTrack('t2', { unavailable: true }), makeTrack('t3')];

  assert.deepEqual(resolveNotificationNavigationFlags(queue, 't1', false), {
    hasNext: true,
    hasPrevious: false,
  });
  assert.deepEqual(resolveNotificationNavigationFlags(queue, 't3', false), {
    hasNext: false,
    hasPrevious: true,
  });
  assert.deepEqual(resolveNotificationNavigationFlags(queue, 't3', true), {
    hasNext: true,
    hasPrevious: true,
  });
  assert.deepEqual(resolveNotificationNavigationFlags([makeTrack('solo')], 'solo', false), {
    hasNext: false,
    hasPrevious: false,
  });

  assert.deepEqual(
    buildPlaybackNotificationPayload({
      title: 'Track 1',
      artist: 'Artist 1',
      album: ' Album ',
      artworkUri: 'file:///cover.jpg',
      duration: 180,
      elapsedTime: 240,
      speed: 1.25,
      state: 'playing',
    }),
    {
      title: 'Track 1',
      artist: 'Artist 1',
      album: 'Album',
      artwork: 'file:///cover.jpg',
      duration: 180,
      elapsedTime: 180,
      speed: 1.25,
      state: 'playing',
      skipInterval: 15,
    },
  );
  assert.deepEqual(
    buildPlaybackNotificationPayload({
      title: 'Track 2',
      artist: 'Artist 2',
      duration: -5,
      elapsedTime: -10,
      speed: 0,
      state: 'paused',
    }),
    {
      title: 'Track 2',
      artist: 'Artist 2',
      album: '',
      artwork: '',
      duration: 0,
      elapsedTime: 0,
      speed: 1,
      state: 'paused',
      skipInterval: 15,
    },
  );
});

test('recreates MediaElementAudioSourceNode when Audio handle swaps underlying file source', () => {
  const handle = { id: 'audio-slot-a' };
  const sourceNode = { id: 'media-source-1' };
  const fileSource1 = { id: 'file-1', routedThroughMediaElement: true };
  const fileSource2 = { id: 'file-2', routedThroughMediaElement: false };
  const unroutedSameFile = { id: 'file-1', routedThroughMediaElement: false };

  // Initial mount without source node or with a different handle must create.
  assert.equal(
    shouldCreateMediaElementSource(null, null, null, handle, fileSource1),
    true,
  );
  assert.equal(
    shouldCreateMediaElementSource(sourceNode, { id: 'other' }, fileSource1, handle, fileSource1),
    true,
  );

  // Same handle and routed file source reuses existing MediaElementAudioSourceNode.
  assert.equal(
    shouldCreateMediaElementSource(sourceNode, handle, fileSource1, handle, fileSource1),
    false,
  );

  // Same Audio handle with a newly spawned AudioFileSourceNode on track change must recreate.
  assert.equal(
    shouldCreateMediaElementSource(sourceNode, handle, fileSource1, handle, fileSource2),
    true,
  );

  // Same file source whose routedThroughMediaElement flag is false must recreate.
  assert.equal(
    shouldCreateMediaElementSource(
      sourceNode,
      handle,
      unroutedSameFile,
      handle,
      unroutedSameFile,
    ),
    true,
  );

  // Missing current file source preserves existing binding when element identity matches.
  assert.equal(
    shouldCreateMediaElementSource(sourceNode, handle, fileSource1, handle, null),
    false,
  );
});

test('forces active and preloading audio slots to eager preload while keeping empty inactive slots deferred', () => {
  assert.equal(getAudioSlotPreload(true, false, false), 'auto');
  assert.equal(getAudioSlotPreload(true, true, false), 'auto');
  assert.equal(getAudioSlotPreload(false, true, false), 'auto');
  assert.equal(getAudioSlotPreload(false, false, true), 'auto');
  assert.equal(getAudioSlotPreload(false, false, false), 'metadata');
});

test('selects balanced latency hint on Android to avoid PowerSaving exclusive stream stalls', () => {
  assert.equal(resolveAudioContextLatencyHint('android'), 'balanced');
  assert.equal(resolveAudioContextLatencyHint('ios'), 'playback');
});

test('ensureAudioContextReady resumes suspended or non-closed contexts and rejects closed or canceled ones', async () => {
  let resumeCalls = 0;
  const suspendedContext = {
    state: 'suspended',
    resume: async () => {
      resumeCalls += 1;
      suspendedContext.state = 'running';
    },
  };
  assert.equal(await ensureAudioContextReady(suspendedContext), true);
  assert.equal(resumeCalls, 1);

  // Also invokes resume() when state already appears running so dropped native drivers recover.
  assert.equal(await ensureAudioContextReady(suspendedContext), true);
  assert.equal(resumeCalls, 2);

  // Closed context cannot be resumed.
  assert.equal(
    await ensureAudioContextReady({
      state: 'closed',
      resume: async () => {
        throw new Error('should not resume closed context');
      },
    }),
    false,
  );

  // Null/web context passes cleanly unless already canceled.
  assert.equal(await ensureAudioContextReady(null), true);
  assert.equal(await ensureAudioContextReady(null, () => true), false);
});

test('resumeAndPlayWithAudioContext awaits audioContext.resume before play and cancels stale starts', async () => {
  const events: string[] = [];
  let resolveResume: (() => void) | undefined;
  const context = {
    state: 'suspended',
    resume: () =>
      new Promise<void>((resolve) => {
        events.push('resume-start');
        resolveResume = () => {
          context.state = 'running';
          events.push('resume-done');
          resolve();
        };
      }),
  };

  const pendingStart = resumeAndPlayWithAudioContext({
    audioContext: context,
    isResumablePlatform: true,
    shouldCancel: () => false,
    startPlayback: () => {
      events.push('play');
    },
  });

  // play() must not run before resume() completes.
  assert.deepEqual(events, ['resume-start']);
  resolveResume?.();
  assert.equal(await pendingStart, true);
  assert.deepEqual(events, ['resume-start', 'resume-done', 'play']);

  // Cancellation while resume() is in-flight prevents stale play().
  let canceled = false;
  const cancelledEvents: string[] = [];
  let resolveCancelledResume: (() => void) | undefined;
  const pendingCancelled = resumeAndPlayWithAudioContext({
    audioContext: {
      state: 'suspended',
      resume: () =>
        new Promise<void>((resolve) => {
          cancelledEvents.push('resume-start');
          resolveCancelledResume = () => {
            cancelledEvents.push('resume-done');
            resolve();
          };
        }),
    },
    isResumablePlatform: true,
    shouldCancel: () => canceled,
    startPlayback: () => {
      cancelledEvents.push('play');
    },
  });

  canceled = true;
  resolveCancelledResume?.();
  assert.equal(await pendingCancelled, false);
  assert.deepEqual(cancelledEvents, ['resume-start', 'resume-done']);

  // Web/non-resumable platform invokes play() directly without awaiting AudioContext.
  const webEvents: string[] = [];
  assert.equal(
    await resumeAndPlayWithAudioContext({
      audioContext: null,
      isResumablePlatform: false,
      startPlayback: () => {
        webEvents.push('play');
      },
    }),
    true,
  );
  assert.deepEqual(webEvents, ['play']);
});

test('ensureAudioContextReady coalesces concurrent resume calls and clears cache after settle', async () => {
  let resumeCalls = 0;
  let resolveFirst: (() => void) | undefined;
  let rejectSecond: ((err: Error) => void) | undefined;
  const ctx = {
    state: 'suspended',
    resume: () => {
      resumeCalls += 1;
      if (resumeCalls === 1) {
        return new Promise<void>((resolve) => {
          resolveFirst = resolve;
        });
      }
      if (resumeCalls === 2) {
        return new Promise<void>((_resolve, reject) => {
          rejectSecond = reject;
        });
      }
      return Promise.resolve();
    },
  };

  const p1 = ensureAudioContextReady(ctx);
  const p2 = ensureAudioContextReady(ctx);
  assert.equal(resumeCalls, 1);
  resolveFirst?.();
  assert.deepEqual(await Promise.all([p1, p2]), [true, true]);

  // Rejected resume must clear the in-flight entry so subsequent retries work.
  const p3 = ensureAudioContextReady(ctx);
  const p4 = ensureAudioContextReady(ctx);
  assert.equal(resumeCalls, 2);
  rejectSecond?.(new Error('transient focus loss'));
  await assert.rejects(p3, /transient focus loss/);
  await assert.rejects(p4, /transient focus loss/);

  assert.equal(await ensureAudioContextReady(ctx), true);
  assert.equal(resumeCalls, 3);
});

test('computeNowPlayingLayout shrinks album art and switches to compact sizing on short screens', () => {
  const tall = computeNowPlayingLayout({
    availableHeight: 760,
    screenWidth: 412,
    maxArtworkSize: 340,
    hasAlbumSubline: true,
    hasFeatureStrip: true,
    hasUpNext: true,
    hasStopButton: true,
  });
  assert.equal(tall.tier, 'regular');
  assert.equal(tall.showArtwork, true);
  assert.ok(tall.artworkSize >= 220 && tall.artworkSize <= 340);

  const shortScreen = computeNowPlayingLayout({
    availableHeight: 520,
    screenWidth: 360,
    maxArtworkSize: 300,
    hasAlbumSubline: true,
    hasFeatureStrip: true,
    hasUpNext: true,
    hasStopButton: true,
  });
  assert.equal(shortScreen.tier, 'compact');
  assert.equal(shortScreen.showArtwork, true);
  assert.ok(
    shortScreen.artworkSize < tall.artworkSize && shortScreen.artworkSize >= 56,
    `expected shrunk artwork on short screen, got ${shortScreen.artworkSize}`,
  );
  assert.ok(shortScreen.verticalGap <= tall.verticalGap);
  assert.ok(shortScreen.controlButtonSize < tall.controlButtonSize);

  const withExtras = computeNowPlayingLayout({
    availableHeight: 620,
    screenWidth: 390,
    maxArtworkSize: 330,
    hasAlbumSubline: true,
    hasVisualizer: true,
    hasFeatureStrip: true,
    hasBookmarks: true,
    hasLyricsOpen: true,
    hasUpNext: true,
    hasStopButton: true,
  });
  assert.ok(withExtras.artworkSize < tall.artworkSize);
  assert.ok(withExtras.lyricsMaxHeight >= 72);
});

test('computeSpectrumBars maps quiet musical FFT bins responsively and stays flat on silence', () => {
  const silent = new Uint8Array(256);
  const silentResult = computeSpectrumBars(silent, 16, 120);
  assert.equal(silentResult.bars.length, 16);
  assert.ok(silentResult.bars.every((bar) => bar === 0.06));

  // Simulate quiet music at lower system volume where upper FFT bins are low bytes.
  const quietMusic = new Uint8Array(256);
  for (let i = 1; i < 160; i += 1) {
    quietMusic[i] = Math.max(0, Math.round(70 * Math.exp(-i / 36)));
  }
  const activeResult = computeSpectrumBars(quietMusic, 16, 0);
  assert.equal(activeResult.bars.length, 16);
  const maxBar = Math.max(...activeResult.bars);
  const minBar = Math.min(...activeResult.bars);
  assert.ok(maxBar >= 0.8, `expected vibrant peak bar, got ${maxBar}`);
  assert.ok(maxBar - minBar >= 0.4, 'expected dynamic range across frequency bands');

  // Low background noise should stay near the resting baseline rather than jumping high.
  const noiseFloor = new Uint8Array(1024).fill(10);
  const noiseResult = computeSpectrumBars(noiseFloor, SPECTRUM_BAR_COUNT, 0);
  assert.equal(noiseResult.bars.length, SPECTRUM_BAR_COUNT);
  assert.ok(
    Math.max(...noiseResult.bars) < 0.25,
    `expected noise floor below 0.25, got ${Math.max(...noiseResult.bars)}`,
  );

  // Full 2048-FFT (1024-bin) musical balance should keep bass, mids, and treble distinct.
  const balancedTrack = new Uint8Array(1024);
  for (let i = 2; i < 650; i += 1) {
    if (i < 12) balancedTrack[i] = 210; // bass
    else if (i < 160) balancedTrack[i] = 145; // mids / vocals
    else balancedTrack[i] = 90; // highs
  }
  const balancedResult = computeSpectrumBars(balancedTrack, SPECTRUM_BAR_COUNT, 0);
  const bassAvg =
    balancedResult.bars.slice(0, 5).reduce((sum, v) => sum + v, 0) / 5;
  const midAvg =
    balancedResult.bars.slice(8, 16).reduce((sum, v) => sum + v, 0) / 8;
  const highAvg =
    balancedResult.bars.slice(18, 24).reduce((sum, v) => sum + v, 0) / 6;
  assert.ok(bassAvg > 0.7 && bassAvg <= 1, `unexpected bass level ${bassAvg}`);
  assert.ok(midAvg > 0.45 && midAvg < bassAvg, `unexpected mid level ${midAvg}`);
  assert.ok(highAvg > 0.25 && highAvg <= midAvg + 0.05, `unexpected high level ${highAvg}`);
});

test('getPlayerThemePalette returns distinct themed palettes for dark and light modes', () => {
  const themeIds: PlayerThemeId[] = ['lime', 'violet', 'sunset', 'ocean'];
  for (const mode of ['dark', 'light'] as const) {
    const palettes = themeIds.map((id) => getPlayerThemePalette(id, mode));
    const accents = new Set(palettes.map((p) => p.accent));
    const backgrounds = new Set(palettes.map((p) => p.background));
    const selectedBorders = new Set(palettes.map((p) => p.selectedBorder));
    assert.equal(accents.size, 4);
    assert.equal(backgrounds.size, 4);
    assert.equal(selectedBorders.size, 4);
  }
});
