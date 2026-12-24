import { ActivityIndicator, Image, Linking, Modal, ScrollView, StyleSheet, Text, View } from "react-native";

import type { IPTVColors } from "../../../constants/iptv";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { Channel } from "../../../utils/iptv/playlist";
import { formatPlaybackTime } from "../../../utils/iptv/videoSource";
import type { XtreamVodInfo } from "../../../utils/iptv/xtream";
import Pressable from "../../common/TVFocusablePressable";

export function VodInfoModal({
  modal,
  resumeSeconds,
  colors,
  styles,
  isTvDevice,
  isAndroidTv,
  onPlay,
  onClose,
}: {
  modal: { channel: Channel; info: XtreamVodInfo | null; loading: boolean } | null;
  resumeSeconds?: number;
  colors: IPTVColors;
  styles: IPTVStyles;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  onPlay: (channelId: string) => void;
  onClose: () => void;
}) {
  if (!modal) return null;
  const { channel, info, loading } = modal;
  const poster = info?.posterUrl || channel.logo;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.filterModalBackdrop}>
        <Pressable
          accessible={!isTvDevice}
          focusable={!isTvDevice}
          importantForAccessibility={isTvDevice ? "no" : "auto"}
          accessibilityRole="button"
          accessibilityLabel="Close movie details"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={styles.filterModalCard}>
          <View style={styles.modalHeading}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.sectionEyebrow}>VOD DETAILS</Text>
              <Text numberOfLines={2} style={styles.modalTitle}>
                {info?.title || channel.name}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close movie details"
              hasTVPreferredFocus={isAndroidTv}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.filterOptionList}>
            {poster ? (
              <Image
                source={{ uri: poster }}
                resizeMode="cover"
                style={{
                  width: 120,
                  height: 170,
                  borderRadius: 10,
                  marginBottom: 12,
                  backgroundColor: colors.panelRaised,
                }}
              />
            ) : null}

            {loading ? (
              <ActivityIndicator color={colors.accent} style={{ marginVertical: 16 }} />
            ) : (
              <>
                <Text style={styles.channelMeta}>
                  {[
                    info?.releaseDate,
                    info?.rating ? `★ ${info.rating}` : undefined,
                    info?.duration,
                    info?.genre || channel.group,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Movie"}
                </Text>
                {info?.plot ? (
                  <Text style={[styles.modalDescription, { marginBottom: 12 }]}>
                    {info.plot}
                  </Text>
                ) : (
                  <Text style={[styles.channelMeta, { marginTop: 8 }]}>
                    No synopsis provided by the source.
                  </Text>
                )}
                {info?.director ? (
                  <Text style={styles.channelMeta}>Director: {info.director}</Text>
                ) : null}
                {info?.cast ? (
                  <Text style={[styles.channelMeta, { marginTop: 4 }]}>
                    Cast: {info.cast}
                  </Text>
                ) : null}
              </>
            )}

            <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  resumeSeconds && resumeSeconds > 5
                    ? `Resume ${channel.name} at ${formatPlaybackTime(resumeSeconds)}`
                    : `Play ${channel.name}`
                }
                onPress={() => {
                  onPlay(channel.id);
                  onClose();
                }}
                style={[styles.modalSubmit, { flex: 1, marginTop: 0 }]}
              >
                <Text style={styles.modalSubmitText}>
                  {resumeSeconds && resumeSeconds > 5
                    ? `▶ Resume (${formatPlaybackTime(resumeSeconds)})`
                    : "▶ Watch Now"}
                </Text>
              </Pressable>
              {info?.trailerUrl ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Watch trailer"
                  onPress={() => void Linking.openURL(info.trailerUrl!)}
                  style={[styles.toolActionButton, { paddingHorizontal: 14 }]}
                >
                  <Text style={styles.toolActionButtonText}>Trailer</Text>
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
