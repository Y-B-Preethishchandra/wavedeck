import { useMemo, useState } from "react";
import { Modal, ScrollView, Text, TextInput, View } from "react-native";

import type { IPTVColors, LoadedGuide } from "../../../constants/iptv";
import { suggestGuideChannelMatches } from "../../../services/iptvAi/epgMatcherAi";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { Channel } from "../../../utils/iptv/playlist";
import { GlassSheetFrame } from "../../common/GlassSurface";
import Pressable from "../../common/TVFocusablePressable";

export function EpgMatchModal({
  channel,
  loadedGuides,
  currentOverrideKey,
  colors,
  styles,
  isLightTheme = false,
  isTvDevice,
  isAndroidTv,
  aiEnabled = true,
  onSelectGuideChannel,
  onClearOverride,
  onClose,
}: {
  channel: Channel | null;
  loadedGuides: LoadedGuide[];
  currentOverrideKey?: string;
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  aiEnabled?: boolean;
  onSelectGuideChannel: (channelId: string, guideKey: string) => void;
  onClearOverride: (channelId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  const aiSuggestions = useMemo(() => {
    if (!aiEnabled || !channel || loadedGuides.length === 0) return [];
    const allGuideChannels = loadedGuides.flatMap((g) => g.channels);
    return suggestGuideChannelMatches(channel, allGuideChannels, 4);
  }, [aiEnabled, channel, loadedGuides]);

  const options = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const list: { key: string; id: string; name: string; sourceName: string }[] = [];
    for (const guide of loadedGuides) {
      for (const gc of guide.channels) {
        if (
          q &&
          !gc.name.toLocaleLowerCase().includes(q) &&
          !gc.id.toLocaleLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({
          key: `${gc.sourceId}:${gc.id}`,
          id: gc.id,
          name: gc.name,
          sourceName: guide.source.name,
        });
        if (list.length >= 120) return list;
      }
    }
    return list;
  }, [loadedGuides, query]);

  if (!channel) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <GlassSheetFrame
        accentGlowColor={colors.accentDark}
        accessibilityViewIsModal
        backdropAccessible={!isTvDevice}
        backdropFocusable={!isTvDevice}
        backdropImportantForAccessibility={isTvDevice ? "no" : "auto"}
        backdropLabel="Close EPG mapper"
        backdropStyle={styles.filterModalBackdrop}
        contentStyle={{ padding: 20 }}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.filterModalCard, { padding: 0 }]}
      >
          <View style={styles.modalHeading}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.sectionEyebrow}>MANUAL EPG LINKING</Text>
              <Text numberOfLines={1} style={styles.modalTitle}>
                {channel.name}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close EPG mapper"
              hasTVPreferredFocus={isAndroidTv}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          <View style={[styles.searchBox, styles.whatsOnSearchBox, { marginTop: 12 }]}>
            <Text style={styles.searchIcon}>⌕</Text>
            <TextInput
              accessibilityLabel="Search XMLTV guide channels"
              placeholder="Search guide channel name or ID"
              placeholderTextColor={colors.subtle}
              value={query}
              onChangeText={setQuery}
              style={styles.searchInput}
              autoCapitalize="none"
            />
          </View>

          {currentOverrideKey ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset to automatic EPG matching"
              onPress={() => {
                onClearOverride(channel.id);
                onClose();
              }}
              style={[styles.toolActionButton, { marginTop: 10 }]}
            >
              <Text style={styles.toolActionButtonText}>
                Reset to automatic EPG matching
              </Text>
            </Pressable>
          ) : null}

          <ScrollView style={styles.filterOptionList} keyboardShouldPersistTaps="handled">
            {!query.trim() && aiSuggestions.length > 0 ? (
              <View style={{ marginBottom: 10 }}>
                <Text style={[styles.sectionEyebrow, { marginBottom: 6 }]}>
                  AI SUGGESTED MATCHES
                </Text>
                {aiSuggestions.map((s) => {
                  const selected = currentOverrideKey === s.key;
                  return (
                    <Pressable
                      key={`ai:${s.key}`}
                      accessibilityRole="button"
                      accessibilityLabel={`AI suggested match ${s.guideChannel.name}`}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        onSelectGuideChannel(channel.id, s.key);
                        onClose();
                      }}
                      style={[
                        styles.filterOptionRow,
                        selected && styles.filterOptionRowSelected,
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.filterOptionText,
                            selected && styles.filterOptionTextSelected,
                          ]}
                        >
                          ✦ {s.guideChannel.name}
                        </Text>
                        <Text numberOfLines={1} style={styles.channelMeta}>
                          {Math.round(s.confidence * 100)}% match · {s.reason} · ID: {s.guideChannel.id}
                        </Text>
                      </View>
                      {selected ? <Text style={styles.filterOptionCheck}>✓</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {options.length > 0 ? (
              options.map((opt) => {
                const selected = currentOverrideKey === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Link EPG channel ${opt.name}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onSelectGuideChannel(channel.id, opt.key);
                      onClose();
                    }}
                    style={[
                      styles.filterOptionRow,
                      selected && styles.filterOptionRowSelected,
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.filterOptionText,
                          selected && styles.filterOptionTextSelected,
                        ]}
                      >
                        {opt.name}
                      </Text>
                      <Text numberOfLines={1} style={styles.channelMeta}>
                        {opt.sourceName} · ID: {opt.id}
                      </Text>
                    </View>
                    {selected ? <Text style={styles.filterOptionCheck}>✓</Text> : null}
                  </Pressable>
                );
              })
            ) : (
              <Text style={styles.filterOptionsEmpty}>
                {loadedGuides.length === 0
                  ? "Add an XMLTV programme guide first."
                  : "No guide channels match your search."}
              </Text>
            )}
          </ScrollView>
      </GlassSheetFrame>
    </Modal>
  );
}
