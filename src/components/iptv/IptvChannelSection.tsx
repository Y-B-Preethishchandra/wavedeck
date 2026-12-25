import { FlatList, Image, ScrollView, Text, TextInput, View } from "react-native";

import type {
  ChannelFilterPicker,
  IPTVColors,
  StreamHealthStatus,
} from "../../constants/iptv";
import type { AiChannelCategory } from "../../services/iptvAi/channelClassifierAi";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { ChannelSortOrder } from "../../utils/iptv/channelFilters";
import type { Channel, ChannelMediaType, PlaylistSource } from "../../utils/iptv/playlist";
import { formatPlaybackTime } from "../../utils/iptv/videoSource";
import Pressable from "../common/TVFocusablePressable";
import { IptvChannelRow } from "./IptvChannelRow";

export function IptvChannelSection({
  colors,
  styles,
  isLoading,
  sources,
  allChannelsCount,
  favoriteChannels,
  favoriteChannelIdSet,
  visibleChannels,
  streamHealthByChannelId,
  settings,
  mediaCounts,
  mediaTypeFilter,
  setMediaTypeFilter,
  channelNumberInput,
  setChannelNumberInput,
  onJumpToChannelNumber,
  channelSortOrder,
  setChannelSortOrder,
  groupFilter,
  countryFilter,
  languageFilter,
  setFilterPicker,
  onUpdateSettings,
  onSelectChannel,
  onToggleFavorite,
  onMoveFavorite,
  onEditChannel,
  onOpenVodInfo,
  continueWatchingItems,
  onClearContinueWatching,
  aiCategoryCounts,
  aiCategoryFilter,
  onSelectAiCategory,
  mirrorClusteringEnabled,
  onToggleMirrorClustering,
}: {
  colors: IPTVColors;
  styles: IPTVStyles;
  isLoading: boolean;
  sources: PlaylistSource[];
  allChannelsCount: number;
  favoriteChannels: Channel[];
  favoriteChannelIdSet: Set<string>;
  visibleChannels: Channel[];
  streamHealthByChannelId: Record<string, StreamHealthStatus>;
  settings: PlayerSettings;
  mediaCounts: { all: number; live: number; vod: number; series: number };
  mediaTypeFilter: "all" | ChannelMediaType;
  setMediaTypeFilter: (kind: "all" | ChannelMediaType) => void;
  channelNumberInput: string;
  setChannelNumberInput: (value: string) => void;
  onJumpToChannelNumber: () => void;
  channelSortOrder: ChannelSortOrder;
  setChannelSortOrder: React.Dispatch<React.SetStateAction<ChannelSortOrder>>;
  groupFilter: string | null;
  countryFilter: string | null;
  languageFilter: string | null;
  setFilterPicker: (picker: ChannelFilterPicker) => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onSelectChannel: (channelId: string) => void;
  onToggleFavorite: (channelId: string) => void;
  onMoveFavorite: (channelId: string, delta: -1 | 1) => void;
  onEditChannel?: (channel: Channel) => void;
  onOpenVodInfo?: (channel: Channel) => void;
  continueWatchingItems?: { key: string; channel: Channel; positionSec: number; episodeId?: string }[];
  onClearContinueWatching?: (key: string) => void;
  aiCategoryCounts?: { category: AiChannelCategory; count: number }[];
  aiCategoryFilter?: AiChannelCategory | null;
  onSelectAiCategory?: (category: AiChannelCategory | null) => void;
  mirrorClusteringEnabled?: boolean;
  onToggleMirrorClustering?: () => void;
}) {
  const renderRow = (item: Channel, index: number, isFavoriteList = false) => (
    <IptvChannelRow
      item={item}
      index={index}
      isFavoriteList={isFavoriteList}
      isFavorite={favoriteChannelIdSet.has(item.id)}
      isActive={settings.selectedChannelId === item.id}
      health={streamHealthByChannelId[item.id]}
      sources={sources}
      favoriteCount={favoriteChannels.length}
      styles={styles}
      onSelectChannel={onSelectChannel}
      onToggleFavorite={onToggleFavorite}
      onMoveFavorite={onMoveFavorite}
      onEditChannel={onEditChannel}
      onOpenVodInfo={onOpenVodInfo}
    />
  );

  return (
    <>
      {continueWatchingItems && continueWatchingItems.length > 0 ? (
        <>
          <View style={styles.libraryHeader}>
            <View>
              <Text style={styles.sectionEyebrow}>VOD & SERIES</Text>
              <Text style={styles.sectionTitle}>Continue Watching</Text>
            </View>
            <Text style={styles.countText}>{continueWatchingItems.length}</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, paddingVertical: 8 }}
          >
            {continueWatchingItems.map(({ key, channel, positionSec }) => (
              <View
                key={key}
                style={{
                  width: 170,
                  borderRadius: 11,
                  borderWidth: 1,
                  borderColor: colors.line,
                  backgroundColor: colors.panel,
                  padding: 10,
                  gap: 6,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Resume ${channel.name} at ${formatPlaybackTime(positionSec)}`}
                  onPress={() => onSelectChannel(channel.id)}
                  style={{ gap: 6 }}
                >
                  {channel.logo ? (
                    <Image
                      source={{ uri: channel.logo }}
                      resizeMode="cover"
                      style={{
                        width: "100%",
                        height: 82,
                        borderRadius: 8,
                        backgroundColor: colors.panelRaised,
                      }}
                    />
                  ) : null}
                  <Text numberOfLines={1} style={styles.channelName}>
                    {channel.name}
                  </Text>
                  <Text style={styles.playingLabel}>
                    ▶ Resume {formatPlaybackTime(positionSec)}
                  </Text>
                </Pressable>
                {onClearContinueWatching ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${channel.name} from continue watching`}
                    onPress={() => onClearContinueWatching(key)}
                    style={{ alignSelf: "flex-end" }}
                  >
                    <Text style={styles.channelMeta}>Clear ×</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </ScrollView>
        </>
      ) : null}

      <View style={styles.libraryHeader}>
        <View>
          <Text style={styles.sectionEyebrow}>QUICK ACCESS</Text>
          <Text style={styles.sectionTitle}>Favourites</Text>
        </View>
        <Text style={styles.countText}>
          {favoriteChannels.length} {favoriteChannels.length === 1 ? "channel" : "channels"}
        </Text>
      </View>

      <FlatList
        data={favoriteChannels}
        keyExtractor={(item) => item.id}
        nestedScrollEnabled
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={5}
        style={styles.favoriteListViewport}
        contentContainerStyle={styles.channelList}
        ListEmptyComponent={
          <Text style={styles.favoriteEmpty}>
            Mark channels with the star to keep them here.
          </Text>
        }
        renderItem={({ item, index }) => renderRow(item, index, true)}
      />

      <View style={styles.libraryHeader}>
        <View>
          <Text style={styles.sectionEyebrow}>YOUR LIBRARY</Text>
          <Text style={styles.sectionTitle}>Channels</Text>
        </View>
        <Text style={styles.countText}>
          {visibleChannels.length} {visibleChannels.length === 1 ? "channel" : "channels"}
        </Text>
      </View>

      {(mediaCounts.vod > 0 || mediaCounts.series > 0) && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.mediaTypeRow}
        >
          {([
            ["all", `All (${mediaCounts.all})`],
            ["live", `Live TV (${mediaCounts.live})`],
            ["vod", `Movies VOD (${mediaCounts.vod})`],
            ["series", `Series (${mediaCounts.series})`],
          ] as ["all" | ChannelMediaType, string][]).map(([kind, label]) => {
            const selected = mediaTypeFilter === kind;
            return (
              <Pressable
                key={kind}
                accessibilityRole="button"
                accessibilityLabel={`Show ${label}`}
                accessibilityHint="Filters channels by Live TV, Movies, or Series."
                accessibilityState={{ selected }}
                onPress={() => setMediaTypeFilter(kind)}
                style={[styles.mediaTypeChip, selected && styles.mediaTypeChipSelected]}
              >
                <Text
                  style={[
                    styles.mediaTypeChipText,
                    selected && styles.mediaTypeChipTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {((aiCategoryCounts && aiCategoryCounts.length > 0 && onSelectAiCategory) ||
        onToggleMirrorClustering) ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.mediaTypeRow}
        >
          {onToggleMirrorClustering ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Group duplicate mirror channels"
              accessibilityState={{ selected: mirrorClusteringEnabled === true }}
              onPress={onToggleMirrorClustering}
              style={[
                styles.mediaTypeChip,
                mirrorClusteringEnabled && styles.mediaTypeChipSelected,
              ]}
            >
              <Text
                style={[
                  styles.mediaTypeChipText,
                  mirrorClusteringEnabled && styles.mediaTypeChipTextSelected,
                ]}
              >
                {mirrorClusteringEnabled ? "✓ Mirrors Grouped" : "Group Mirrors"}
              </Text>
            </Pressable>
          ) : null}
          {aiCategoryCounts && aiCategoryCounts.length > 0 && onSelectAiCategory ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="All AI categories"
                accessibilityState={{ selected: aiCategoryFilter === null }}
                onPress={() => onSelectAiCategory(null)}
                style={[
                  styles.mediaTypeChip,
                  aiCategoryFilter === null && styles.mediaTypeChipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.mediaTypeChipText,
                    aiCategoryFilter === null && styles.mediaTypeChipTextSelected,
                  ]}
                >
                  All Categories
                </Text>
              </Pressable>
              {aiCategoryCounts.map(({ category, count }) => {
                const selected = aiCategoryFilter === category;
                return (
                  <Pressable
                    key={category}
                    accessibilityRole="button"
                    accessibilityLabel={`AI category ${category} (${count})`}
                    accessibilityState={{ selected }}
                    onPress={() => onSelectAiCategory(selected ? null : category)}
                    style={[styles.mediaTypeChip, selected && styles.mediaTypeChipSelected]}
                  >
                    <Text
                      style={[
                        styles.mediaTypeChipText,
                        selected && styles.mediaTypeChipTextSelected,
                      ]}
                    >
                      {category} ({count})
                    </Text>
                  </Pressable>
                );
              })}
            </>
          ) : null}
        </ScrollView>
      ) : null}

      <View style={styles.searchRow}>
        <View style={[styles.searchBox, styles.searchBoxFlex]}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            accessibilityLabel="Search channels"
            accessibilityHint="Filter channels by name, group, country, or language."
            placeholder="Search channel names or categories"
            placeholderTextColor={colors.subtle}
            value={settings.search}
            onChangeText={(search) => onUpdateSettings({ search })}
            style={styles.searchInput}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {settings.search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear channel search"
              onPress={() => onUpdateSettings({ search: "" })}
              style={styles.searchClearButton}
            >
              <Text style={styles.searchClearText}>×</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.channelJumpBox}>
          <TextInput
            accessibilityLabel="Jump to channel number"
            accessibilityHint="Enter a 1-based channel number from the current list."
            placeholder="CH #"
            placeholderTextColor={colors.subtle}
            value={channelNumberInput}
            onChangeText={setChannelNumberInput}
            onSubmitEditing={onJumpToChannelNumber}
            keyboardType="number-pad"
            maxLength={5}
            returnKeyType="go"
            style={styles.channelJumpInput}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to channel number"
            accessibilityHint="Tunes to the typed channel number."
            onPress={onJumpToChannelNumber}
            style={styles.channelJumpButton}
          >
            <Text style={styles.channelJumpButtonText}>GO</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.channelTools}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Filter by playlist: ${
            settings.activeSourceId === "all"
              ? "all playlists"
              : sources.find((source) => source.id === settings.activeSourceId)?.name ??
                "selected playlist"
          }`}
          accessibilityState={{ selected: settings.activeSourceId !== "all" }}
          onPress={() => setFilterPicker("playlist")}
          style={[
            styles.channelToolButton,
            settings.activeSourceId !== "all" && styles.channelToolButtonActive,
          ]}
        >
          <Text style={styles.channelToolLabel}>PLAYLIST</Text>
          <Text style={styles.channelToolValue} numberOfLines={1}>
            {settings.activeSourceId === "all"
              ? "All playlists"
              : sources.find((source) => source.id === settings.activeSourceId)?.name ??
                "Selected playlist"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sort channel names ${
            channelSortOrder === "asc" ? "ascending" : "descending"
          }`}
          accessibilityHint="Activate to reverse the channel name order."
          onPress={() =>
            setChannelSortOrder((current) => (current === "asc" ? "desc" : "asc"))
          }
          style={styles.channelToolButton}
        >
          <Text style={styles.channelToolLabel}>SORT BY</Text>
          <Text style={styles.channelToolValue}>
            {channelSortOrder === "asc" ? "Name A–Z" : "Name Z–A"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Filter by group: ${groupFilter ?? "all groups"}`}
          accessibilityState={{ selected: groupFilter !== null }}
          onPress={() => setFilterPicker("group")}
          style={[
            styles.channelToolButton,
            groupFilter !== null && styles.channelToolButtonActive,
          ]}
        >
          <Text style={styles.channelToolLabel}>GROUP</Text>
          <Text style={styles.channelToolValue} numberOfLines={1}>
            {groupFilter ?? "All groups"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Filter by country: ${countryFilter ?? "all countries"}`}
          accessibilityState={{ selected: countryFilter !== null }}
          onPress={() => setFilterPicker("country")}
          style={[
            styles.channelToolButton,
            countryFilter !== null && styles.channelToolButtonActive,
          ]}
        >
          <Text style={styles.channelToolLabel}>COUNTRY</Text>
          <Text style={styles.channelToolValue} numberOfLines={1}>
            {countryFilter ?? "All countries"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Filter by language: ${languageFilter ?? "all languages"}`}
          accessibilityState={{ selected: languageFilter !== null }}
          onPress={() => setFilterPicker("language")}
          style={[
            styles.channelToolButton,
            languageFilter !== null && styles.channelToolButtonActive,
          ]}
        >
          <Text style={styles.channelToolLabel}>LANGUAGE</Text>
          <Text style={styles.channelToolValue} numberOfLines={1}>
            {languageFilter ?? "All languages"}
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={visibleChannels}
        keyExtractor={(item) => item.id}
        nestedScrollEnabled
        initialNumToRender={20}
        maxToRenderPerBatch={20}
        windowSize={7}
        style={styles.channelListViewport}
        contentContainerStyle={styles.channelList}
        ListEmptyComponent={
          <View style={styles.listEmpty}>
            <Text style={styles.listEmptyTitle}>
              {isLoading
                ? "Loading your playlists…"
                : allChannelsCount === 0
                ? "No channels yet"
                : "No matching channels"}
            </Text>
            <Text style={styles.mutedText}>
              {sources.length === 0
                ? "Add a playlist URL or paste M3U content to get started."
                : allChannelsCount === 0
                ? "Refresh your playlists or add a new source."
                : "Try changing the search, playlist, country, or language filters."}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => renderRow(item, index)}
      />
    </>
  );
}
