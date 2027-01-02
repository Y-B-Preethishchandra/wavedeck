import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import { ScrollView, Text, TextInput, View, type ViewStyle } from 'react-native';

import GlassSurface from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';
import type { ThemeColors } from '../../../constants/theme';
import type { LrcLine, Track } from '../../../types/music';
import { formatTime } from '../../../utils/music/musicUtils';
import { nowPlayingExtraStyles, type NowPlayingStyles } from './nowPlayingStyles';

const BOOKMARK_STRIP_STYLE: ViewStyle = {
  flexGrow: 0,
  flexShrink: 0,
  width: '100%',
};

export function NowPlayingLyricsAndBookmarks({
  blurTarget,
  track,
  isLight,
  accentColor,
  palette,
  styles,
  playback,
  hasAnyLyrics,
  showLyrics,
  lrcLines,
  activeLrcIndex,
  reduceMotion = false,
  bookmarkPromptOpen,
  bookmarkLabelDraft,
  chipHeight,
  lyricsMaxHeight,
  onBookmarkLabelDraftChange,
  onCloseBookmarkPrompt,
  onAddBookmark,
  onDeleteBookmark,
  onSeek,
}: {
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  track: Track | null;
  isLight: boolean;
  accentColor: string;
  palette: ThemeColors;
  styles: NowPlayingStyles;
  playback: { currentTime: number; duration: number; playing: boolean };
  hasAnyLyrics: boolean;
  showLyrics: boolean;
  lrcLines: LrcLine[];
  activeLrcIndex: number;
  reduceMotion?: boolean;
  bookmarkPromptOpen: boolean;
  bookmarkLabelDraft: string;
  chipHeight?: number;
  lyricsMaxHeight?: number;
  onBookmarkLabelDraftChange: (draft: string) => void;
  onCloseBookmarkPrompt: () => void;
  onAddBookmark?: (label?: string) => void;
  onDeleteBookmark?: (id: string) => void;
  onSeek: (position: number) => void;
}) {
  const lyricsScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const lineYOffsetsRef = useRef<Record<number, number>>({});
  const lastManualScrollAtRef = useRef(0);

  useEffect(() => {
    lineYOffsetsRef.current = {};
  }, [track?.id]);

  useEffect(() => {
    if (!showLyrics || activeLrcIndex < 0) return;
    if (Date.now() - lastManualScrollAtRef.current < 3_500) return;
    const targetY = lineYOffsetsRef.current[activeLrcIndex];
    if (typeof targetY !== 'number') return;
    lyricsScrollRef.current?.scrollTo({
      y: Math.max(0, targetY - 78),
      animated: !reduceMotion,
    });
  }, [activeLrcIndex, reduceMotion, showLyrics]);
  const compactChipStyle: ViewStyle | undefined = chipHeight
    ? { minHeight: chipHeight, paddingHorizontal: chipHeight < 30 ? 10 : 12 }
    : undefined;

  return (
    <>
      {bookmarkPromptOpen && onAddBookmark && (
        <View
          style={[
            nowPlayingExtraStyles.bookmarkInputRow,
            {
              marginBottom: 0,
              backgroundColor: palette.controlSurface,
              borderColor: palette.controlBorder,
            },
          ]}
        >
          <TextInput
            accessibilityLabel="Bookmark name"
            onChangeText={onBookmarkLabelDraftChange}
            onSubmitEditing={() => {
              onAddBookmark(bookmarkLabelDraft.trim() || undefined);
              onBookmarkLabelDraftChange('');
              onCloseBookmarkPrompt();
            }}
            placeholder="Bookmark name (optional)"
            placeholderTextColor={palette.muted}
            returnKeyType="done"
            style={[nowPlayingExtraStyles.bookmarkInput, { color: palette.primaryText }]}
            value={bookmarkLabelDraft}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onAddBookmark(bookmarkLabelDraft.trim() || undefined);
              onBookmarkLabelDraftChange('');
              onCloseBookmarkPrompt();
            }}
            style={[nowPlayingExtraStyles.bookmarkSaveButton, { backgroundColor: accentColor }]}
          >
            <Text style={[nowPlayingExtraStyles.bookmarkSaveText, { color: palette.ink }]}>
              SAVE {formatTime(playback.currentTime)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onBookmarkLabelDraftChange('');
              onCloseBookmarkPrompt();
            }}
            style={nowPlayingExtraStyles.bookmarkCancelButton}
          >
            <Text style={[nowPlayingExtraStyles.bookmarkCancelText, { color: palette.muted }]}>×</Text>
          </Pressable>
        </View>
      )}

      {track?.bookmarks && track.bookmarks.length > 0 && (
        <ScrollView
          accessibilityLabel="Saved track bookmarks"
          contentContainerStyle={[styles.filterChips, { paddingBottom: 0 }]}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={BOOKMARK_STRIP_STYLE}
        >
          {track.bookmarks.map((bm) => (
            <View key={bm.id} style={nowPlayingExtraStyles.bookmarkChipWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Jump to bookmark at ${formatTime(bm.position)}`}
                onPress={() => onSeek(bm.position)}
                style={[
                  styles.filterChip,
                  compactChipStyle,
                  onDeleteBookmark && nowPlayingExtraStyles.bookmarkJumpChip,
                ]}
              >
                <Text style={styles.filterChipText}>
                  {bm.label === formatTime(bm.position)
                    ? bm.label
                    : `${formatTime(bm.position)} · ${bm.label}`}
                </Text>
              </Pressable>
              {onDeleteBookmark && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove bookmark ${bm.label}`}
                  onPress={() => onDeleteBookmark(bm.id)}
                  style={[
                    styles.filterChip,
                    compactChipStyle,
                    nowPlayingExtraStyles.bookmarkDeleteChip,
                  ]}
                >
                  <Text style={styles.filterChipText}>×</Text>
                </Pressable>
              )}
            </View>
          ))}
        </ScrollView>
      )}

      {showLyrics && hasAnyLyrics && (
        <GlassSurface
          blurTarget={blurTarget}
          light={isLight}
          intensity={28}
          style={[
            nowPlayingExtraStyles.lyricsCard,
            { marginBottom: 0, borderColor: palette.controlBorder },
          ]}
          contentStyle={[
            nowPlayingExtraStyles.lyricsContent,
            lyricsMaxHeight !== undefined && lyricsMaxHeight < 110 ? { padding: 10, gap: 6 } : null,
          ]}
        >
          <Text style={[nowPlayingExtraStyles.lyricsHeading, { color: palette.muted }]}>
            {lrcLines.length > 0 ? 'SYNCED LYRICS (TAP LINE TO SEEK)' : 'LYRICS'}
          </Text>
          {lrcLines.length > 0 ? (
            <ScrollView
              ref={lyricsScrollRef}
              nestedScrollEnabled
              onScrollBeginDrag={() => {
                lastManualScrollAtRef.current = Date.now();
              }}
              showsVerticalScrollIndicator={false}
              style={[
                nowPlayingExtraStyles.lyricsScroller,
                lyricsMaxHeight !== undefined ? { maxHeight: lyricsMaxHeight } : null,
              ]}
              contentContainerStyle={nowPlayingExtraStyles.lyricsLines}
            >
              {lrcLines.map((line, index) => {
                const isActive = index === activeLrcIndex;
                return (
                  <Pressable
                    key={`${line.time}-${index}`}
                    onLayout={(event) => {
                      lineYOffsetsRef.current[index] = event.nativeEvent.layout.y;
                    }}
                    accessibilityRole="button"
                    onPress={() => onSeek(line.time)}
                    style={[
                      nowPlayingExtraStyles.lyricLineButton,
                      isActive && {
                        backgroundColor: palette.selectedSurface,
                        borderColor: palette.selectedBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        nowPlayingExtraStyles.lyricTime,
                        { color: isActive ? accentColor : palette.muted },
                      ]}
                    >
                      {formatTime(line.time)}
                    </Text>
                    <Text
                      style={[
                        nowPlayingExtraStyles.lyricText,
                        { color: isActive ? palette.primaryText : palette.secondaryText },
                        isActive && nowPlayingExtraStyles.lyricTextActive,
                      ]}
                    >
                      {line.text}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <ScrollView
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
              style={[
                nowPlayingExtraStyles.lyricsScroller,
                lyricsMaxHeight !== undefined ? { maxHeight: lyricsMaxHeight } : null,
              ]}
            >
              <Text style={[nowPlayingExtraStyles.plainLyrics, { color: palette.secondaryText }]}>
                {track?.lyrics?.trim()}
              </Text>
            </ScrollView>
          )}
        </GlassSurface>
      )}
    </>
  );
}
