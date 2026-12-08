import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";

import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { Channel } from "../../../utils/iptv/playlist";
import type { XtreamEpisodeItem } from "../../../utils/iptv/xtream";
import Pressable from "../../common/TVFocusablePressable";

export function SeriesEpisodesModal({
  modal,
  styles,
  isTvDevice,
  isAndroidTv,
  onClose,
  onSelectEpisode,
}: {
  modal: { channel: Channel; episodes: XtreamEpisodeItem[] } | null;
  styles: IPTVStyles;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  onClose: () => void;
  onSelectEpisode: (channel: Channel, episode: XtreamEpisodeItem) => void;
}) {
  if (!modal) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.filterModalBackdrop}>
        <Pressable
          accessible={!isTvDevice}
          focusable={!isTvDevice}
          importantForAccessibility={isTvDevice ? "no" : "auto"}
          accessibilityRole="button"
          accessibilityLabel="Close series episodes"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={styles.filterModalCard}>
          <View style={styles.modalHeading}>
            <View>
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
          <ScrollView style={styles.filterOptionList}>
            {modal.episodes.map((ep, index) => (
              <Pressable
                key={ep.id}
                accessibilityRole="button"
                accessibilityLabel={`Play Season ${ep.season} Episode ${ep.episodeNum}: ${ep.title}`}
                accessibilityHint="Starts streaming this series episode."
                hasTVPreferredFocus={isAndroidTv && index === 0}
                onPress={() => onSelectEpisode(modal.channel, ep)}
                style={styles.filterOptionRow}
              >
                <Text numberOfLines={1} style={styles.filterOptionText}>
                  S{String(ep.season).padStart(2, "0")}E
                  {String(ep.episodeNum).padStart(2, "0")} · {ep.title}
                </Text>
                <Text style={styles.filterOptionCheck}>▶</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
