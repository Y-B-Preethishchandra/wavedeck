import type { ComponentRef, RefObject } from "react";
import { Text, View } from "react-native";

import type { LoadedGuide, LoadedSource } from "../../constants/iptv";
import type { PlayerSettings } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import type { GuideSource } from "../../utils/iptv/guide";
import type { PlaylistSource } from "../../utils/iptv/playlist";
import GlassSurface from "../common/GlassSurface";
import Pressable from "../common/TVFocusablePressable";

export function IptvSidebar({
  styles,
  isLightTheme = false,
  ambientBlurTarget,
  isCompact,
  isLoading,
  isParentalLocked,
  settings,
  accessibleChannelsCount,
  sources,
  loadedSources,
  guideSources,
  loadedGuides,
  onRefreshSources,
  onSelectSource,
  onRemoveSource,
  onRemoveGuide,
  onOpenAddGuide,
  onRefreshXtreamStatus,
  onExportM3u,
}: {
  styles: IPTVStyles;
  isLightTheme?: boolean;
  ambientBlurTarget?: RefObject<ComponentRef<typeof View> | null>;
  isCompact: boolean;
  isLoading: boolean;
  isParentalLocked: boolean;
  settings: PlayerSettings;
  accessibleChannelsCount: number;
  sources: PlaylistSource[];
  loadedSources: LoadedSource[];
  guideSources: GuideSource[];
  loadedGuides: LoadedGuide[];
  onRefreshSources: () => void;
  onSelectSource: (sourceId: string) => void;
  onRemoveSource: (source: PlaylistSource) => void;
  onRemoveGuide: (guide: GuideSource) => void;
  onOpenAddGuide: () => void;
  onRefreshXtreamStatus?: (source: PlaylistSource) => void;
  onExportM3u?: () => void;
}) {
  return (
    <GlassSurface
      blurTarget={ambientBlurTarget}
      light={isLightTheme}
      intensity={30}
      style={[
        styles.sidebar,
        isCompact && styles.sidebarCompact,
        {
          padding: 0,
          backgroundColor: isLightTheme ? "rgba(255,255,255,0.88)" : "rgba(255,255,255,0.06)",
        },
      ]}
      contentStyle={{ padding: isCompact ? 18 : 20 }}
    >
      <View style={styles.sidebarHeader}>
        <View>
          <Text style={styles.sectionEyebrow}>SOURCES</Text>
          <Text style={styles.sidebarTitle}>Playlists</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh playlists and guides"
          onPress={onRefreshSources}
          disabled={isLoading}
          style={styles.refreshButton}
        >
          <Text style={styles.refreshText}>↻</Text>
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`All channels, ${accessibleChannelsCount} channels`}
        accessibilityState={{ selected: settings.activeSourceId === "all" }}
        onPress={() => onSelectSource("all")}
        style={({ pressed }) => [
          styles.sourceRow,
          settings.activeSourceId === "all" && styles.sourceRowActive,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.sourceDot} />
        <Text style={styles.sourceName}>All channels</Text>
        <Text style={styles.sourceCount}>{accessibleChannelsCount}</Text>
      </Pressable>

      {sources.map((source) => {
        const loaded = loadedSources.find((item) => item.source.id === source.id);
        const isSourceLocked =
          isParentalLocked && (settings.lockedSourceIds ?? []).includes(source.id);
        const isSourceSelected = settings.activeSourceId === source.id;
        return (
          <View
            key={source.id}
            style={[styles.sourceRow, isSourceSelected && styles.sourceRowActive]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isSourceLocked
                  ? `${source.name}, parental locked`
                  : `${source.name}, ${loaded?.channels.length ?? 0} channels`
              }
              accessibilityState={{ selected: isSourceSelected }}
              onPress={() => onSelectSource(source.id)}
              style={styles.sourceSelect}
            >
              <View style={[styles.sourceDot, styles.sourceDotMuted]} />
              <Text style={styles.sourceName} numberOfLines={1}>
                {source.name}
              </Text>
              <Text style={styles.sourceCount}>
                {isSourceLocked ? "🔒" : (loaded?.channels.length ?? "—")}
              </Text>
              {source.cachedAt && !source.contents && !isSourceLocked ? (
                <Text style={styles.sourceHint}>
                  {`Cached ${new Date(source.cachedAt).toLocaleString()}`}
                </Text>
              ) : null}
              {source.xtreamAccountInfo && !isSourceLocked ? (
                <Text style={styles.sourceHint} numberOfLines={2}>
                  {[
                    source.xtreamAccountInfo.status,
                    source.xtreamAccountInfo.maxConnections !== undefined
                      ? `Conn ${source.xtreamAccountInfo.activeConnections ?? 0}/${source.xtreamAccountInfo.maxConnections}`
                      : undefined,
                    source.xtreamAccountInfo.expiresAt
                      ? `Exp ${new Date(source.xtreamAccountInfo.expiresAt).toLocaleDateString()}`
                      : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ) : null}
            </Pressable>
            {source.xtream && !isSourceLocked && onRefreshXtreamStatus ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Refresh Xtream account info for ${source.name}`}
                onPress={() => onRefreshXtreamStatus(source)}
                style={styles.removeSourceButton}
              >
                <Text style={styles.removeSourceText}>ℹ</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${source.name}`}
              onPress={() => onRemoveSource(source)}
              style={styles.removeSourceButton}
            >
              <Text style={styles.removeSourceText}>×</Text>
            </Pressable>
          </View>
        );
      })}

      {sources.length === 0 ? (
        <Text style={styles.sourceHint}>Playlists you add will appear here.</Text>
      ) : null}

      <View style={styles.sidebarDivider} />
      <View style={styles.guideSourcesHeader}>
        <Text style={styles.tipTitle}>PROGRAMME GUIDES</Text>
        <Text style={styles.sourceCount}>{guideSources.length}</Text>
      </View>
      {guideSources.map((guide) => {
        const loaded = loadedGuides.find((item) => item.source.id === guide.id);
        return (
          <View key={guide.id} style={styles.guideSourceRow}>
            <View style={[styles.sourceDot, styles.sourceDotMuted]} />
            <View style={styles.guideSourceInfo}>
              <Text style={styles.sourceName} numberOfLines={1}>
                {guide.name}
              </Text>
              <Text style={styles.guideSourceCount}>
                {loaded?.programmes.length ?? "Saved"}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove guide ${guide.name}`}
              onPress={() => onRemoveGuide(guide)}
              style={styles.removeSourceButton}
            >
              <Text style={styles.removeSourceText}>×</Text>
            </Pressable>
          </View>
        );
      })}
      {guideSources.length === 0 ? (
        <Text style={styles.sourceHint}>Add an XMLTV guide to see schedules.</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add programme guide"
        accessibilityHint="Opens modal to import an XMLTV schedule source."
        accessibilityState={{ disabled: isLoading }}
        disabled={isLoading}
        onPress={onOpenAddGuide}
        style={({ pressed }) => [styles.addGuideButton, pressed && styles.pressed]}
      >
        <Text style={styles.addGuideButtonText}>＋ Add programme guide</Text>
      </Pressable>
      {onExportM3u && accessibleChannelsCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Export M3U playlist"
          onPress={onExportM3u}
          style={({ pressed }) => [styles.addGuideButton, { marginTop: 8 }, pressed && styles.pressed]}
        >
          <Text style={styles.addGuideButtonText}>⤓ Export M3U playlist</Text>
        </Pressable>
      ) : null}

      <View style={styles.sidebarDivider} />
      <Text style={styles.tipTitle}>STREAMING TIP</Text>
      <Text style={styles.tipCopy}>
        Playback depends on your stream provider and device. Some streams may not be
        available in every region.
      </Text>
    </GlassSurface>
  );
}
