import { useState } from "react";
import { Image, Text, View } from "react-native";

import type { StreamHealthStatus } from "../../constants/iptv";
import type { ClusteredChannel } from "../../services/iptvAi/streamReliabilityAi";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { Channel, PlaylistSource } from "../../utils/iptv/playlist";
import Pressable from "../common/TVFocusablePressable";

export function IptvChannelRow({
  item,
  index,
  isFavoriteList,
  isFavorite,
  isActive,
  health,
  sources,
  favoriteCount,
  styles,
  onSelectChannel,
  onToggleFavorite,
  onMoveFavorite,
  onEditChannel,
  onOpenVodInfo,
}: {
  item: ClusteredChannel;
  index: number;
  isFavoriteList: boolean;
  isFavorite: boolean;
  isActive: boolean;
  health?: StreamHealthStatus;
  sources: PlaylistSource[];
  favoriteCount: number;
  styles: IPTVStyles;
  onSelectChannel: (channelId: string) => void;
  onToggleFavorite: (channelId: string) => void;
  onMoveFavorite: (channelId: string, delta: -1 | 1) => void;
  onEditChannel?: (channel: Channel) => void;
  onOpenVodInfo?: (channel: Channel) => void;
}) {
  const [logoFailed, setLogoFailed] = useState(false);
  const displayNumber = item.channelNumber ?? index + 1;
  const rowAccessibilityLabel = item.streamError
    ? `${item.name}, error: ${item.streamError}`
    : health === "dead"
    ? `${item.name}, unreachable`
    : item.group
    ? `${item.name}, ${item.group}${isActive ? ", playing" : ""}`
    : `${item.name}${isActive ? ", playing" : ""}`;

  return (
    <View style={[styles.channelRow, isActive && styles.channelRowActive]}>
      {item.mediaType === "vod" && onOpenVodInfo ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Details for ${item.name}`}
          onPress={() => onOpenVodInfo(item)}
          style={({ pressed }) => [styles.favoriteReorderButton, pressed && styles.pressed]}
        >
          <Text style={styles.favoriteReorderText}>ⓘ</Text>
        </Pressable>
      ) : null}
      {onEditChannel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Customize ${item.name}`}
          onPress={() => onEditChannel(item)}
          style={({ pressed }) => [styles.favoriteReorderButton, pressed && styles.pressed]}
        >
          <Text style={styles.favoriteReorderText}>✎</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rowAccessibilityLabel}
        accessibilityHint="Selects and plays this channel."
        accessibilityState={{ selected: isActive }}
        onPress={() => onSelectChannel(item.id)}
        style={({ pressed }) => [styles.channelRowMain, pressed && styles.pressed]}
      >
        <View style={styles.channelIndex}>
          {item.logo && !logoFailed ? (
            <Image
              source={{ uri: item.logo }}
              resizeMode="contain"
              onError={() => setLogoFailed(true)}
              style={{ width: 28, height: 28, borderRadius: 6 }}
            />
          ) : (
            <Text style={styles.channelIndexText}>{String(displayNumber).padStart(2, "0")}</Text>
          )}
        </View>
        <View style={styles.channelInfo}>
          <Text style={styles.channelName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text
            style={[
              styles.channelMeta,
              (item.streamError || health === "dead") && styles.channelErrorMeta,
            ]}
            numberOfLines={1}
          >
            {item.streamError
              ? `Error: ${item.streamError}`
              : health === "dead"
              ? `Unreachable · ${item.group || "Stream"}`
              : health === "fallback-ok"
              ? `Backup reachable · ${item.group || "Stream"}`
              : `${item.group || sources.find((source) => source.id === item.sourceId)?.name || ""}${
                  (item.mirrorCount ?? 1) > 1 ? ` · ${item.mirrorCount} feeds` : ""
                }`}
          </Text>
        </View>
        <Text
          style={
            item.streamError || health === "dead"
              ? styles.channelErrorLabel
              : isActive || health === "fallback-ok"
              ? styles.playingLabel
              : styles.rowPlay
          }
        >
          {item.streamError
            ? "ERROR"
            : health === "dead"
            ? "DEAD"
            : health === "fallback-ok"
            ? "BACKUP OK"
            : isActive
            ? "PLAYING"
            : "▶"}
        </Text>
      </Pressable>
      {isFavoriteList && favoriteCount > 1 ? (
        <View style={styles.favoriteReorderGroup}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${item.name} up`}
            accessibilityHint="Moves this channel earlier in favourites."
            accessibilityState={{ disabled: index === 0 }}
            disabled={index === 0}
            onPress={() => onMoveFavorite(item.id, -1)}
            style={styles.favoriteReorderButton}
          >
            <Text style={styles.favoriteReorderText}>▲</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${item.name} down`}
            accessibilityHint="Moves this channel later in favourites."
            accessibilityState={{ disabled: index === favoriteCount - 1 }}
            disabled={index === favoriteCount - 1}
            onPress={() => onMoveFavorite(item.id, 1)}
            style={styles.favoriteReorderButton}
          >
            <Text style={styles.favoriteReorderText}>▼</Text>
          </Pressable>
        </View>
      ) : null}
      {item.mediaType === "vod" && onOpenVodInfo ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Details for ${item.name}`}
          onPress={() => onOpenVodInfo(item)}
          style={({ pressed }) => [styles.favoriteReorderButton, pressed && styles.pressed]}
        >
          <Text style={styles.favoriteReorderText}>ⓘ</Text>
        </Pressable>
      ) : null}
      {onEditChannel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Customize ${item.name}`}
          onPress={() => onEditChannel(item)}
          style={({ pressed }) => [styles.favoriteReorderButton, pressed && styles.pressed]}
        >
          <Text style={styles.favoriteReorderText}>✎</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          isFavorite
            ? `Remove ${item.name} from favourites`
            : `Add ${item.name} to favourites`
        }
        accessibilityHint={
          isFavorite
            ? "Removes this channel from quick access favourites."
            : "Saves this channel to quick access favourites."
        }
        accessibilityState={{ selected: isFavorite }}
        onPress={() => onToggleFavorite(item.id)}
        style={({ pressed }) => [styles.favoriteButton, pressed && styles.pressed]}
      >
        <Text style={styles.favoriteGlyph}>{isFavorite ? "★" : "☆"}</Text>
      </Pressable>
    </View>
  );
}
