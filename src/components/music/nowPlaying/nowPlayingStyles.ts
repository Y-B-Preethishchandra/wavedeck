import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

export type NowPlayingStyles = {
  playerScreen: ViewStyle;
  playerTopBar: ViewStyle;
  closePlayer: TextStyle;
  playerTopCopy: ViewStyle;
  eyebrow: TextStyle;
  playerTopTitle: TextStyle;
  playerTopActions: ViewStyle;
  queueButton: ViewStyle;
  equalizerButtonIcon: TextStyle;
  queueButtonCount: TextStyle;
  equalizerButton: ViewStyle;
  playerContent: ViewStyle;
  artworkFrameContent: ViewStyle;
  artworkFrame: ViewStyle;
  nowPlayingInfo: ViewStyle;
  nowPlayingTitle: TextStyle;
  nowPlayingArtist: TextStyle;
  playerProgress: ViewStyle;
  progressGlass: ViewStyle;
  volumeControl: ViewStyle;
  volumeIcon: TextStyle;
  volumeSlider: ViewStyle;
  volumeValue: TextStyle;
  filterChips: ViewStyle;
  filterChip: ViewStyle;
  filterChipSelected: ViewStyle;
  filterChipText: TextStyle;
  filterChipTextSelected: TextStyle;
  controls: ViewStyle;
  controlsGlass: ViewStyle;
  sideControl: ViewStyle;
  controlGlyph: TextStyle;
  selectedControl: TextStyle;
  skipButton: ViewStyle;
  skipGlyph: TextStyle;
  mainPlayButton: ViewStyle;
  mainPlayGlyph: TextStyle;
  playerFooter: ViewStyle;
  localFileGlyph: TextStyle;
  localFileText: TextStyle;
  progressTrack: ViewStyle;
  progressFill: ViewStyle;
  seekSlider: ViewStyle;
  timeRow: ViewStyle;
  timeText: TextStyle;
  artwork: ViewStyle;
  artworkOrb: ViewStyle;
  artworkNote: TextStyle;
};

export const nowPlayingExtraStyles = StyleSheet.create({
  bookmarkInputRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  stopButton: {
    marginTop: 12,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopButtonText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  bookmarkInput: {
    flex: 1,
    fontSize: 13,
    minHeight: 34,
  },
  bookmarkSaveButton: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkSaveText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  bookmarkCancelButton: {
    paddingHorizontal: 6,
    minHeight: 32,
    justifyContent: 'center',
  },
  bookmarkCancelText: {
    fontSize: 18,
    fontWeight: '600',
  },
  bookmarkChipWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bookmarkJumpChip: {
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
  },
  bookmarkDeleteChip: {
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderLeftWidth: 0,
    paddingHorizontal: 8,
  },
  lyricsCard: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  lyricsContent: {
    padding: 14,
    gap: 8,
  },
  lyricsHeading: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  lyricsLines: {
    gap: 6,
  },
  lyricLineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  lyricTime: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    width: 42,
  },
  lyricText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  lyricTextActive: {
    fontWeight: '800',
  },
  plainLyrics: {
    fontSize: 13,
    lineHeight: 20,
  },
  spectrumCard: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  spectrumContent: {
    height: 54,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 3,
    paddingVertical: 4,
  },
  spectrumBarColumn: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'stretch',
    position: 'relative',
  },
  spectrumBar: {
    width: '100%',
    borderRadius: 2,
    minHeight: 2,
  },
  spectrumPeakCap: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    borderRadius: 1,
  },
  jumpButton: {
    minWidth: 34,
    height: 36,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jumpGlyph: {
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  lyricsScroller: {
    maxHeight: 230,
  },
  albumSubline: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  upNextCard: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  upNextContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  upNextText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  upNextLabel: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
});
