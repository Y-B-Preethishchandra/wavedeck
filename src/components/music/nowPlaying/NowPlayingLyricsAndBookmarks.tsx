import { ScrollView, Text, TextInput, View } from 'react-native';

import GlassSurface from '../../common/GlassSurface';
import Pressable from '../../common/TVFocusablePressable';
import type { ThemeColors } from '../../../constants/theme';
import type { LrcLine, Track } from '../../../types/music';
import { formatTime } from '../../../utils/music/musicUtils';
import { nowPlayingExtraStyles, type NowPlayingStyles } from './nowPlayingStyles';

export function NowPlayingLyricsAndBookmarks({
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
  bookmarkPromptOpen,
  bookmarkLabelDraft,
  onBookmarkLabelDraftChange,
  onCloseBookmarkPrompt,
  onAddBookmark,
  onDeleteBookmark,
  onSeek,
}: {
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
  bookmarkPromptOpen: boolean;
  bookmarkLabelDraft: string;
  onBookmarkLabelDraftChange: (draft: string) => void;
  onCloseBookmarkPrompt: () => void;
  onAddBookmark?: (label?: string) => void;
  onDeleteBookmark?: (id: string) => void;
  onSeek: (position: number) => void;
}) {
  return (
    <>
      {bookmarkPromptOpen && onAddBookmark && (
        <View
          style={[
            nowPlayingExtraStyles.bookmarkInputRow,
            {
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
          contentContainerStyle={styles.filterChips}
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {track.bookmarks.map((bm) => (
            <View key={bm.id} style={nowPlayingExtraStyles.bookmarkChipWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Jump to bookmark at ${formatTime(bm.position)}`}
                onPress={() => onSeek(bm.position)}
                style={[
                  styles.filterChip,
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
                  style={[styles.filterChip, nowPlayingExtraStyles.bookmarkDeleteChip]}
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
          light={isLight}
          intensity={28}
          style={[nowPlayingExtraStyles.lyricsCard, { borderColor: palette.controlBorder }]}
          contentStyle={nowPlayingExtraStyles.lyricsContent}
        >
          <Text style={[nowPlayingExtraStyles.lyricsHeading, { color: palette.muted }]}>
            {lrcLines.length > 0 ? 'SYNCED LYRICS (TAP LINE TO SEEK)' : 'LYRICS'}
          </Text>
          {lrcLines.length > 0 ? (
            <View style={nowPlayingExtraStyles.lyricsLines}>
              {lrcLines.map((line, index) => {
                const isActive = index === activeLrcIndex;
                return (
                  <Pressable
                    key={`${line.time}-${index}`}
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
            </View>
          ) : (
            <Text style={[nowPlayingExtraStyles.plainLyrics, { color: palette.secondaryText }]}>
              {track?.lyrics?.trim()}
            </Text>
          )}
        </GlassSurface>
      )}
    </>
  );
}
