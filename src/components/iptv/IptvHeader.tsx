import { Text, View } from "react-native";

import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import Pressable from "../common/TVFocusablePressable";

export function IptvHeader({
  styles,
  isAndroidTv,
  hasSelectedChannel,
  isLoading,
  isParentalLocked,
  multiViewEnabled,
  onToggleMultiView,
  onOpenEpgGrid,
  onOpenWhatsOn,
  onOpenTools,
  onOpenSettings,
  onOpenAddSource,
}: {
  styles: IPTVStyles;
  isAndroidTv: boolean;
  hasSelectedChannel: boolean;
  isLoading: boolean;
  isParentalLocked: boolean;
  multiViewEnabled?: boolean;
  onToggleMultiView?: () => void;
  onOpenEpgGrid: () => void;
  onOpenWhatsOn: () => void;
  onOpenTools: () => void;
  onOpenSettings?: () => void;
  onOpenAddSource: () => void;
}) {
  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.brandEyebrow}>YOUR MUSIC AND STREAMS</Text>
        <Text style={styles.brand}>WAVEDECK</Text>
      </View>
      <View style={styles.headerActions}>
        {onToggleMultiView ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle Multi-View split screen"
            accessibilityState={{ selected: multiViewEnabled }}
            onPress={onToggleMultiView}
            style={({ pressed }) => [
              styles.headerSecondaryButton,
              multiViewEnabled && styles.controlButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.headerSecondaryButtonText}>Multi-View</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="TV schedule timeline grid and catch-up"
          accessibilityHint="Browse horizontal EPG timeline across channels and play catch-up programmes."
          onPress={onOpenEpgGrid}
          style={({ pressed }) => [styles.headerSecondaryButton, pressed && styles.pressed]}
        >
          <Text style={styles.headerSecondaryButtonText}>TV Grid</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="What's on now live guide"
          accessibilityHint="Browse programmes currently airing across channels."
          onPress={onOpenWhatsOn}
          style={({ pressed }) => [styles.headerSecondaryButton, pressed && styles.pressed]}
        >
          <Text style={styles.headerSecondaryButtonText}>Now on TV</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="IPTV tools, recents, and parental lock"
          accessibilityHint="Open recently watched channels, parental lock, reminders, and stream health tools."
          onPress={onOpenTools}
          style={({ pressed }) => [
            styles.headerSecondaryButton,
            isParentalLocked && styles.controlButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.headerSecondaryButtonText}>
            {isParentalLocked ? "Tools 🔒" : "Tools"}
          </Text>
        </Pressable>
        {onOpenSettings ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            accessibilityHint="Opens app appearance and playback settings."
            onPress={onOpenSettings}
            style={({ pressed }) => [styles.headerSecondaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.headerSecondaryButtonText}>⚙ Settings</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add playlist or guide source"
          accessibilityHint="Add an M3U playlist or XMLTV programme guide."
          hasTVPreferredFocus={isAndroidTv && !hasSelectedChannel}
          disabled={isLoading}
          onPress={onOpenAddSource}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
        >
          <Text style={styles.addButtonText}>＋ Add source</Text>
        </Pressable>
      </View>
    </View>
  );
}
