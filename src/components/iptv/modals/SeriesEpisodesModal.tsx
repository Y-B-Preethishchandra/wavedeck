import { useMemo, useState } from "react";
import { Image, Modal, ScrollView, Text, View } from "react-native";

import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { Channel } from "../../../utils/iptv/playlist";
import { formatPlaybackTime } from "../../../utils/iptv/videoSource";
import type { XtreamEpisodeItem, XtreamSeriesMetadata } from "../../../utils/iptv/xtream";
import { GlassSheetFrame } from "../../common/GlassSurface";
import Pressable from "../../common/TVFocusablePressable";

export function SeriesEpisodesModal({
  modal,
  vodResumePositions,
  styles,
  isLightTheme = false,
  accentGlowColor,
  isTvDevice,
  isAndroidTv,
  onClose,
  onSelectEpisode,
}: {
  modal: {
    channel: Channel;
    episodes: XtreamEpisodeItem[];
    metadata?: XtreamSeriesMetadata;
  } | null;
  vodResumePositions?: Record<string, number>;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  onClose: () => void;
  onSelectEpisode: (channel: Channel, episode: XtreamEpisodeItem) => void;
}) {
  const seasons = useMemo(() => {
    if (!modal) return [];
    return [...new Set(modal.episodes.map((ep) => ep.season))].sort((a, b) => a - b);
  }, [modal]);

  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const activeSeason =
    selectedSeason !== null && seasons.includes(selectedSeason)
      ? selectedSeason
      : seasons[0] ?? null;

  const visibleEpisodes = useMemo(() => {
    if (!modal) return [];
    if (activeSeason === null) return modal.episodes;
    return modal.episodes.filter((ep) => ep.season === activeSeason);
  }, [activeSeason, modal]);

  if (!modal) return null;

  const poster = modal.metadata?.coverUrl || modal.channel.logo;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        accessibilityViewIsModal
        backdropAccessible={!isTvDevice}
        backdropFocusable={!isTvDevice}
        backdropImportantForAccessibility={isTvDevice ? "no" : "auto"}
        backdropLabel="Close series episodes"
        backdropStyle={styles.filterModalBackdrop}
        contentStyle={{ padding: 20 }}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.filterModalCard, { padding: 0 }]}
      >
          <View style={styles.modalHeading}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.sectionEyebrow}>XTREAM SERIES EPISODES</Text>
              <Text numberOfLines={1} style={styles.modalTitle}>
                {modal.channel.name}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close series episodes modal"
              hasTVPreferredFocus={isAndroidTv && modal.episodes.length === 0}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          {modal.metadata || poster ? (
            <View style={{ flexDirection: "row", gap: 12, marginTop: 10 }}>
              {poster ? (
                <Image
                  source={{ uri: poster }}
                  resizeMode="cover"
                  style={{ width: 64, height: 92, borderRadius: 8 }}
                />
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.channelMeta}>
                  {[
                    modal.metadata?.releaseDate,
                    modal.metadata?.rating ? `★ ${modal.metadata.rating}` : undefined,
                    modal.metadata?.genre,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {modal.metadata?.plot ? (
                  <Text numberOfLines={3} style={[styles.channelMeta, { marginTop: 4 }]}>
                    {modal.metadata.plot}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}

          {seasons.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingTop: 10, paddingBottom: 4 }}
            >
              {seasons.map((season) => {
                const selected = season === activeSeason;
                return (
                  <Pressable
                    key={season}
                    accessibilityRole="tab"
                    accessibilityLabel={`Season ${season}`}
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedSeason(season)}
                    style={[styles.toolChip, selected && styles.toolChipActive]}
                  >
                    <Text
                      style={[
                        styles.toolChipText,
                        selected && styles.toolChipTextActive,
                      ]}
                    >
                      {season === 0 ? "Specials" : `Season ${season}`}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <ScrollView style={styles.filterOptionList}>
            {visibleEpisodes.map((ep, index) => {
              const resumeSec =
                vodResumePositions?.[`series:${modal.channel.id}:${ep.id}`];
              return (
                <Pressable
                  key={ep.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Play Season ${ep.season} Episode ${ep.episodeNum}: ${ep.title}`}
                  accessibilityHint="Starts streaming this series episode."
                  hasTVPreferredFocus={isAndroidTv && index === 0}
                  onPress={() => onSelectEpisode(modal.channel, ep)}
                  style={styles.filterOptionRow}
                >
                  <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                    <Text numberOfLines={1} style={styles.filterOptionText}>
                      S{String(ep.season).padStart(2, "0")}E
                      {String(ep.episodeNum).padStart(2, "0")} · {ep.title}
                    </Text>
                    {ep.duration || (resumeSec && resumeSec > 5) ? (
                      <Text numberOfLines={1} style={styles.channelMeta}>
                        {[
                          ep.duration,
                          resumeSec && resumeSec > 5
                            ? `Resume ${formatPlaybackTime(resumeSec)}`
                            : undefined,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.filterOptionCheck}>▶</Text>
                </Pressable>
              );
            })}
          </ScrollView>
      </GlassSheetFrame>
    </Modal>
  );
}
