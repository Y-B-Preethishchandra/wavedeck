import { Modal, ScrollView, Text, View } from "react-native";

import type { ChannelFilterPicker, LoadedSource } from "../../../constants/iptv";
import type { PlayerSettings } from "../../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { PlaylistSource } from "../../../utils/iptv/playlist";
import { GlassSheetFrame } from "../../common/GlassSurface";
import Pressable from "../../common/TVFocusablePressable";

export function ChannelFilterModal({
  filterPicker,
  styles,
  isLightTheme = false,
  accentGlowColor,
  isTvDevice,
  isAndroidTv,
  isParentalLocked,
  settings,
  sources,
  loadedSources,
  groupFilter,
  countryFilter,
  languageFilter,
  groupOptions,
  countryOptions,
  languageOptions,
  onSelectSource,
  onSetGroupFilter,
  onSetCountryFilter,
  onSetLanguageFilter,
  onClose,
}: {
  filterPicker: ChannelFilterPicker | null;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  accentGlowColor?: string;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  isParentalLocked: boolean;
  settings: PlayerSettings;
  sources: PlaylistSource[];
  loadedSources: LoadedSource[];
  groupFilter: string | null;
  countryFilter: string | null;
  languageFilter: string | null;
  groupOptions: string[];
  countryOptions: string[];
  languageOptions: string[];
  onSelectSource: (sourceId: string) => void;
  onSetGroupFilter: (value: string | null) => void;
  onSetCountryFilter: (value: string | null) => void;
  onSetLanguageFilter: (value: string | null) => void;
  onClose: () => void;
}) {
  if (!filterPicker) return null;

  const activeOptions =
    filterPicker === "group"
      ? groupOptions
      : filterPicker === "country"
      ? countryOptions
      : languageOptions;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <GlassSheetFrame
        accentGlowColor={accentGlowColor}
        accessibilityViewIsModal
        backdropAccessible={!isTvDevice}
        backdropFocusable={!isTvDevice}
        backdropImportantForAccessibility={isTvDevice ? "no" : "auto"}
        backdropLabel="Close filter options"
        backdropStyle={styles.filterModalBackdrop}
        contentStyle={{ padding: 20 }}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.filterModalCard, { padding: 0 }]}
      >
          <View style={styles.modalHeading}>
            <View>
              <Text style={styles.sectionEyebrow}>CHANNEL FILTER</Text>
              <Text style={styles.modalTitle}>
                {filterPicker === "playlist"
                  ? "Choose a playlist"
                  : filterPicker === "group"
                  ? "Choose a group"
                  : filterPicker === "country"
                  ? "Choose a country"
                  : "Choose a language"}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close filter modal"
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.filterOptionList} keyboardShouldPersistTaps="handled">
            {filterPicker === "playlist" ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="All playlists"
                  accessibilityState={{ selected: settings.activeSourceId === "all" }}
                  hasTVPreferredFocus={isAndroidTv}
                  onPress={() => {
                    onSelectSource("all");
                    onClose();
                  }}
                  style={styles.filterOptionRow}
                >
                  <Text style={styles.filterOptionText}>All playlists</Text>
                  {settings.activeSourceId === "all" ? (
                    <Text style={styles.filterOptionCheck}>✓</Text>
                  ) : null}
                </Pressable>
                {sources.map((source) => {
                  const selected = settings.activeSourceId === source.id;
                  const isSourceLocked =
                    isParentalLocked &&
                    (settings.lockedSourceIds ?? []).includes(source.id);
                  const channelCount =
                    loadedSources.find((loaded) => loaded.source.id === source.id)?.channels
                      .length ?? 0;
                  return (
                    <Pressable
                      key={source.id}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isSourceLocked
                          ? `${source.name}, parental locked`
                          : `${source.name}, ${channelCount} channels`
                      }
                      accessibilityState={{ selected }}
                      onPress={() => {
                        onSelectSource(source.id);
                        onClose();
                      }}
                      style={[
                        styles.filterOptionRow,
                        selected && styles.filterOptionRowSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterOptionText,
                          selected && styles.filterOptionTextSelected,
                        ]}
                      >
                        {source.name}
                      </Text>
                      <View style={styles.filterOptionMeta}>
                        <Text style={styles.filterOptionCount}>
                          {isSourceLocked ? "🔒" : channelCount}
                        </Text>
                        {selected ? <Text style={styles.filterOptionCheck}>✓</Text> : null}
                      </View>
                    </Pressable>
                  );
                })}
                {sources.length === 0 ? (
                  <Text style={styles.filterOptionsEmpty}>
                    Add a playlist to filter channels by playlist.
                  </Text>
                ) : null}
              </>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    filterPicker === "group"
                      ? "All groups"
                      : filterPicker === "country"
                      ? "All countries"
                      : "All languages"
                  }
                  accessibilityState={{
                    selected:
                      filterPicker === "group"
                        ? groupFilter === null
                        : filterPicker === "country"
                        ? countryFilter === null
                        : languageFilter === null,
                  }}
                  hasTVPreferredFocus={isAndroidTv}
                  onPress={() => {
                    if (filterPicker === "group") onSetGroupFilter(null);
                    else if (filterPicker === "country") onSetCountryFilter(null);
                    else onSetLanguageFilter(null);
                    onClose();
                  }}
                  style={styles.filterOptionRow}
                >
                  <Text style={styles.filterOptionText}>
                    {filterPicker === "group"
                      ? "All groups"
                      : filterPicker === "country"
                      ? "All countries"
                      : "All languages"}
                  </Text>
                  {(filterPicker === "group"
                    ? groupFilter === null
                    : filterPicker === "country"
                    ? countryFilter === null
                    : languageFilter === null) ? (
                    <Text style={styles.filterOptionCheck}>✓</Text>
                  ) : null}
                </Pressable>
                {activeOptions.map((option) => {
                  const selected =
                    filterPicker === "group"
                      ? groupFilter === option
                      : filterPicker === "country"
                      ? countryFilter === option
                      : languageFilter === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityLabel={option}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        if (filterPicker === "group") onSetGroupFilter(option);
                        else if (filterPicker === "country") onSetCountryFilter(option);
                        else onSetLanguageFilter(option);
                        onClose();
                      }}
                      style={[
                        styles.filterOptionRow,
                        selected && styles.filterOptionRowSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterOptionText,
                          selected && styles.filterOptionTextSelected,
                        ]}
                      >
                        {option}
                      </Text>
                      {selected ? <Text style={styles.filterOptionCheck}>✓</Text> : null}
                    </Pressable>
                  );
                })}
                {activeOptions.length === 0 ? (
                  <Text style={styles.filterOptionsEmpty}>
                    No{" "}
                    {filterPicker === "group"
                      ? "group"
                      : filterPicker === "country"
                      ? "country"
                      : "language"}{" "}
                    metadata is available for these channels.
                  </Text>
                ) : null}
              </>
            )}
          </ScrollView>
      </GlassSheetFrame>
    </Modal>
  );
}
