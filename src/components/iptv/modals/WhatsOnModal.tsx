import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import type { IPTVColors } from "../../../constants/iptv";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { GuideSource, LiveProgrammeEntry } from "../../../utils/iptv/guide";
import Pressable from "../../common/TVFocusablePressable";

export function WhatsOnModal({
  visible,
  colors,
  styles,
  isTvDevice,
  isAndroidTv,
  whatsOnQuery,
  setWhatsOnQuery,
  filteredLiveProgrammes,
  guideSources,
  onSelectChannel,
  onClose,
}: {
  visible: boolean;
  colors: IPTVColors;
  styles: IPTVStyles;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  whatsOnQuery: string;
  setWhatsOnQuery: (query: string) => void;
  filteredLiveProgrammes: LiveProgrammeEntry[];
  guideSources: GuideSource[];
  onSelectChannel: (channelId: string) => void;
  onClose: () => void;
}) {
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.filterModalBackdrop}>
        <Pressable
          accessible={!isTvDevice}
          focusable={!isTvDevice}
          importantForAccessibility={isTvDevice ? "no" : "auto"}
          accessibilityRole="button"
          accessibilityLabel="Close IPTV panel"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={styles.filterModalCard}>
          <View style={styles.modalHeading}>
            <View>
              <Text style={styles.sectionEyebrow}>LIVE EPG GUIDE</Text>
              <Text style={styles.modalTitle}>{"What's On Now"}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close what's on now guide"
              hasTVPreferredFocus={isAndroidTv}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.filterOptionList} keyboardShouldPersistTaps="handled">
            <View style={[styles.searchBox, styles.whatsOnSearchBox]}>
              <Text style={styles.searchIcon}>⌕</Text>
              <TextInput
                accessibilityLabel="Search live programmes"
                placeholder="Search shows, channels, or categories"
                placeholderTextColor={colors.subtle}
                value={whatsOnQuery}
                onChangeText={setWhatsOnQuery}
                style={styles.searchInput}
                autoCapitalize="none"
                returnKeyType="search"
              />
              {whatsOnQuery.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear live programme search"
                  onPress={() => setWhatsOnQuery("")}
                  style={styles.searchClearButton}
                >
                  <Text style={styles.searchClearText}>×</Text>
                </Pressable>
              ) : null}
            </View>
            {filteredLiveProgrammes.length > 0 ? (
              filteredLiveProgrammes.map(({ channel, programme }) => (
                <Pressable
                  key={`${channel.id}:${programme.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Watch ${programme.title} on ${channel.name}`}
                  accessibilityHint="Tunes to this channel now."
                  onPress={() => {
                    onSelectChannel(channel.id);
                    onClose();
                  }}
                  style={styles.filterOptionRow}
                >
                  <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                    <Text style={styles.filterOptionText} numberOfLines={1}>
                      {programme.title}
                    </Text>
                    <Text style={styles.channelMeta} numberOfLines={1}>
                      {channel.name}
                      {channel.group ? ` · ${channel.group}` : ""} · ends{" "}
                      {new Date(programme.stop).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Text>
                  </View>
                  <Text style={styles.filterOptionCheck}>Watch ▶</Text>
                </Pressable>
              ))
            ) : (
              <Text style={styles.filterOptionsEmpty}>
                {guideSources.length === 0
                  ? "Add an XMLTV guide source to browse live shows across channels."
                  : whatsOnQuery.trim()
                  ? "No currently airing programmes match your search."
                  : "No programmes are currently airing in your loaded guides."}
              </Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
