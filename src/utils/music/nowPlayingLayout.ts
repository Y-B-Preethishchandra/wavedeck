export type NowPlayingLayoutTier = 'compact' | 'medium' | 'regular';

export const SPECTRUM_BAR_COUNT = 24;

export type NowPlayingLayoutParams = {
  availableHeight: number;
  screenWidth: number;
  maxArtworkSize: number;
  hasAlbumSubline?: boolean;
  hasVisualizer?: boolean;
  hasFeatureStrip?: boolean;
  hasBookmarks?: boolean;
  hasBookmarkInput?: boolean;
  hasLyricsOpen?: boolean;
  hasUpNext?: boolean;
  hasStopButton?: boolean;
};

export type NowPlayingLayoutMetrics = {
  tier: NowPlayingLayoutTier;
  horizontalPadding: number;
  verticalPaddingTop: number;
  verticalPaddingBottom: number;
  verticalGap: number;
  topBarMinHeight: number;
  topBarHorizontalPadding: number;
  artworkFramePadding: number;
  artworkSize: number;
  showArtwork: boolean;
  titleFontSize: number;
  titleLineHeight: number;
  titleMaxLines: 1 | 2;
  artistFontSize: number;
  artistMarginTop: number;
  albumMarginTop: number;
  volumeHeight: number;
  progressPadding: number;
  controlsPaddingVertical: number;
  controlButtonSize: number;
  mainPlayButtonSize: number;
  chipHeight: number;
  spectrumHeight: number;
  upNextPaddingVertical: number;
  stopPaddingVertical: number;
  lyricsMaxHeight: number;
};

type TierSpec = Omit<
  NowPlayingLayoutMetrics,
  'tier' | 'artworkSize' | 'showArtwork' | 'lyricsMaxHeight'
> & {
  titleLinesEstimate: number;
  lyricsMaxHeightBase: number;
};

const TIER_SPECS: Record<NowPlayingLayoutTier, TierSpec> = {
  regular: {
    horizontalPadding: 28,
    verticalPaddingTop: 8,
    verticalPaddingBottom: 12,
    verticalGap: 9,
    topBarMinHeight: 58,
    topBarHorizontalPadding: 22,
    artworkFramePadding: 8,
    titleFontSize: 23,
    titleLineHeight: 27,
    titleMaxLines: 2,
    titleLinesEstimate: 1.5,
    artistFontSize: 13,
    artistMarginTop: 5,
    albumMarginTop: 3,
    volumeHeight: 36,
    progressPadding: 13,
    controlsPaddingVertical: 10,
    controlButtonSize: 48,
    mainPlayButtonSize: 52,
    chipHeight: 32,
    spectrumHeight: 54,
    upNextPaddingVertical: 8,
    stopPaddingVertical: 8,
    lyricsMaxHeightBase: 148,
  },
  medium: {
    horizontalPadding: 24,
    verticalPaddingTop: 6,
    verticalPaddingBottom: 8,
    verticalGap: 6,
    topBarMinHeight: 50,
    topBarHorizontalPadding: 18,
    artworkFramePadding: 6,
    titleFontSize: 20,
    titleLineHeight: 24,
    titleMaxLines: 2,
    titleLinesEstimate: 1.35,
    artistFontSize: 13,
    artistMarginTop: 3,
    albumMarginTop: 2,
    volumeHeight: 32,
    progressPadding: 11,
    controlsPaddingVertical: 8,
    controlButtonSize: 44,
    mainPlayButtonSize: 46,
    chipHeight: 28,
    spectrumHeight: 46,
    upNextPaddingVertical: 6,
    stopPaddingVertical: 7,
    lyricsMaxHeightBase: 116,
  },
  compact: {
    horizontalPadding: 18,
    verticalPaddingTop: 3,
    verticalPaddingBottom: 4,
    verticalGap: 4,
    topBarMinHeight: 44,
    topBarHorizontalPadding: 16,
    artworkFramePadding: 5,
    titleFontSize: 18,
    titleLineHeight: 21,
    titleMaxLines: 1,
    titleLinesEstimate: 1,
    artistFontSize: 12,
    artistMarginTop: 2,
    albumMarginTop: 1,
    volumeHeight: 28,
    progressPadding: 9,
    controlsPaddingVertical: 6,
    controlButtonSize: 38,
    mainPlayButtonSize: 42,
    chipHeight: 26,
    spectrumHeight: 38,
    upNextPaddingVertical: 5,
    stopPaddingVertical: 5,
    lyricsMaxHeightBase: 88,
  },
};

function estimateNonArtworkHeight(
  spec: TierSpec,
  params: NowPlayingLayoutParams,
  lyricsMaxHeight: number,
): { nonArtworkHeight: number; blockCount: number } {
  const titleBlock =
    Math.ceil(spec.titleLineHeight * spec.titleLinesEstimate) +
    spec.artistFontSize +
    4 +
    spec.artistMarginTop +
    (params.hasAlbumSubline ? 16 + spec.albumMarginTop : 0);

  const progressBlock = spec.progressPadding * 2 + 34;
  const controlsBlock = spec.controlsPaddingVertical * 2 + spec.mainPlayButtonSize;
  const footerBlock = 16;

  let blockCount = 6; // details, volume, progress, controls, speed, footer
  let total =
    titleBlock +
    spec.volumeHeight +
    progressBlock +
    controlsBlock +
    spec.chipHeight +
    footerBlock;

  if (params.hasVisualizer) {
    blockCount += 1;
    total += spec.spectrumHeight;
  }
  if (params.hasFeatureStrip) {
    blockCount += 1;
    total += spec.chipHeight;
  }
  if (params.hasBookmarkInput) {
    blockCount += 1;
    total += 42;
  }
  if (params.hasBookmarks) {
    blockCount += 1;
    total += spec.chipHeight;
  }
  if (params.hasLyricsOpen) {
    blockCount += 1;
    total += lyricsMaxHeight + 36;
  }
  if (params.hasUpNext) {
    blockCount += 1;
    total += spec.upNextPaddingVertical * 2 + 16;
  }
  if (params.hasStopButton) {
    blockCount += 1;
    total += spec.stopPaddingVertical * 2 + 16;
  }

  return { nonArtworkHeight: total, blockCount };
}

function buildMetricsForTier(
  tier: NowPlayingLayoutTier,
  params: NowPlayingLayoutParams,
): { metrics: NowPlayingLayoutMetrics; remainingForArtwork: number } {
  const spec = TIER_SPECS[tier];
  const safeHeight = Math.max(0, params.availableHeight);
  const maxWidthArtwork = Math.max(
    64,
    Math.min(params.maxArtworkSize, params.screenWidth - spec.horizontalPadding * 2),
  );
  const lyricsMaxHeight = params.hasLyricsOpen
    ? Math.max(72, Math.min(spec.lyricsMaxHeightBase, Math.floor(safeHeight * 0.24)))
    : spec.lyricsMaxHeightBase;

  const { nonArtworkHeight, blockCount } = estimateNonArtworkHeight(
    spec,
    params,
    lyricsMaxHeight,
  );
  const totalSlots = blockCount + 1; // +1 for artwork slot
  const gapsHeight = Math.max(0, totalSlots - 1) * spec.verticalGap;
  const paddingHeight = spec.verticalPaddingTop + spec.verticalPaddingBottom;
  const remainingForArtwork =
    safeHeight - paddingHeight - gapsHeight - nonArtworkHeight;

  const artworkSize = Math.max(
    0,
    Math.min(maxWidthArtwork, Math.floor(remainingForArtwork)),
  );
  const showArtwork = artworkSize >= 56;
  const spectrumHeight =
    !showArtwork && params.hasVisualizer && remainingForArtwork > 0
      ? Math.min(72, spec.spectrumHeight + Math.floor(remainingForArtwork * 0.45))
      : spec.spectrumHeight;

  return {
    remainingForArtwork,
    metrics: {
      tier,
      horizontalPadding: spec.horizontalPadding,
      verticalPaddingTop: spec.verticalPaddingTop,
      verticalPaddingBottom: spec.verticalPaddingBottom,
      verticalGap: spec.verticalGap,
      topBarMinHeight: spec.topBarMinHeight,
      topBarHorizontalPadding: spec.topBarHorizontalPadding,
      artworkFramePadding: spec.artworkFramePadding,
      artworkSize: showArtwork ? artworkSize : 0,
      showArtwork,
      titleFontSize: spec.titleFontSize,
      titleLineHeight: spec.titleLineHeight,
      titleMaxLines: spec.titleMaxLines,
      artistFontSize: spec.artistFontSize,
      artistMarginTop: spec.artistMarginTop,
      albumMarginTop: spec.albumMarginTop,
      volumeHeight: spec.volumeHeight,
      progressPadding: spec.progressPadding,
      controlsPaddingVertical: spec.controlsPaddingVertical,
      controlButtonSize: spec.controlButtonSize,
      mainPlayButtonSize: spec.mainPlayButtonSize,
      chipHeight: spec.chipHeight,
      spectrumHeight,
      upNextPaddingVertical: spec.upNextPaddingVertical,
      stopPaddingVertical: spec.stopPaddingVertical,
      lyricsMaxHeight,
    },
  };
}

/**
 * Computes responsive vertical spacing, typography, control sizes, and shrunk
 * album art dimensions so all visible NowPlaying components fit cleanly inside
 * the non-scrollable playback screen height without overflowing under system bars.
 */
export function computeNowPlayingLayout(
  params: NowPlayingLayoutParams,
): NowPlayingLayoutMetrics {
  const regular = buildMetricsForTier('regular', params);
  if (regular.remainingForArtwork >= 180) {
    return regular.metrics;
  }

  const medium = buildMetricsForTier('medium', params);
  if (medium.remainingForArtwork >= 132) {
    return medium.metrics;
  }

  return buildMetricsForTier('compact', params).metrics;
}

/**
 * Maps raw FFT frequency-bin bytes into `barCount` logarithmically spaced
 * visual bars in `[0.06, 1]` with perceptual tilt compensation, noise-floor
 * gating, and adaptive peak tracking so quiet tracks and lower system volumes
 * still produce accurate, balanced visualizer levels.
 */
export function computeSpectrumBars(
  frequencyBins: ArrayLike<number>,
  barCount = SPECTRUM_BAR_COUNT,
  previousPeak = 0,
): { bars: number[]; nextPeak: number } {
  const totalBins = frequencyBins.length;
  if (totalBins === 0 || barCount <= 0) {
    return { bars: [], nextPeak: previousPeak };
  }

  const minBin =
    totalBins >= 64 ? Math.max(1, Math.round(totalBins * 0.0018)) : 0;
  const maxBin =
    totalBins >= 64
      ? Math.min(totalBins - 1, Math.max(minBin + barCount, Math.round(totalBins * 0.62)))
      : totalBins - 1;

  const weightedBands: number[] = [];
  let rawPeak = 0;
  let weightedPeak = 0;

  for (let i = 0; i < barCount; i += 1) {
    const t0 = i / barCount;
    const t1 = (i + 1) / barCount;
    const rawStart =
      minBin > 0
        ? minBin * Math.pow(maxBin / minBin, t0)
        : Math.pow(1 + maxBin, t0) - 1;
    const rawEnd =
      minBin > 0
        ? minBin * Math.pow(maxBin / minBin, t1)
        : Math.pow(1 + maxBin, t1) - 1;

    const startBin = Math.min(maxBin, Math.max(minBin, Math.floor(rawStart)));
    const endBin = Math.min(maxBin, Math.max(startBin, Math.floor(rawEnd)));

    let rawEnergy = 0;
    if (endBin === startBin) {
      const center = Math.min(maxBin, Math.max(minBin, (rawStart + rawEnd) * 0.5));
      const lo = Math.floor(center);
      const hi = Math.min(maxBin, lo + 1);
      const frac = center - lo;
      const vLo = frequencyBins[lo] ?? 0;
      const vHi = frequencyBins[hi] ?? vLo;
      rawEnergy = vLo + (vHi - vLo) * frac;
    } else {
      let sum = 0;
      let maxVal = 0;
      let count = 0;
      for (let bin = startBin; bin <= endBin; bin += 1) {
        const value = frequencyBins[bin] ?? 0;
        sum += value;
        if (value > maxVal) maxVal = value;
        count += 1;
      }
      const avgVal = count > 0 ? sum / count : 0;
      rawEnergy = 0.45 * maxVal + 0.55 * avgVal;
    }

    if (rawEnergy > rawPeak) rawPeak = rawEnergy;

    // Gentle upward tilt (~+3.5 dB from sub-bass to treble) compensates for the
    // natural musical rolloff so vocals and cymbals register alongside bass.
    const progress = barCount > 1 ? i / (barCount - 1) : 0;
    const tilt = 0.84 + 0.42 * progress;
    const weighted = rawEnergy * tilt;
    weightedBands.push(weighted);
    if (weighted > weightedPeak) weightedPeak = weighted;
  }

  if (rawPeak <= 4) {
    return {
      bars: Array.from({ length: barCount }, () => 0.06),
      nextPeak: previousPeak * 0.9,
    };
  }

  const nextPeak = Math.max(weightedPeak, previousPeak * 0.94, 48);
  const floor = Math.min(16, Math.max(6, weightedPeak * 0.14));
  const denom = Math.max(24, nextPeak - floor);
  const bars = weightedBands.map((value) => {
    const normalized = Math.max(0, Math.min(1, (value - floor) / denom));
    const shaped = Math.pow(normalized, 1.12);
    return Math.min(1, Math.max(0.06, 0.06 + shaped * 0.94));
  });

  return { bars, nextPeak };
}
