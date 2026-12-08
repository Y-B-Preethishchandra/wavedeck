import type { AudioTrack, SubtitleTrack } from "expo-video";
import { Platform, Text, View } from "react-native";

import type { PlayerSettings, VideoContentFitMode } from "../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../styles/iptv/iptvStyles";
import Pressable from "../common/TVFocusablePressable";

export function IptvPlayerMenus({
  styles,
  isAndroidTv,
  isUsingVlc,
  playerMenu,
  setPlayerMenu,
  playbackRate,
  settings,
  availableSubtitleTracks,
  subtitleTrack,
  vlcAudioTracks,
  vlcAudioTrackId,
  setVlcAudioTrackId,
  availableAudioTracks,
  audioTrack,
  onSetPlaybackRate,
  onSetSubtitleTrack,
  onSetAudioTrack,
  onUpdateSettings,
}: {
  styles: IPTVStyles;
  isAndroidTv: boolean;
  isUsingVlc: boolean;
  playerMenu: "speed" | "subtitles" | "audio" | "fit" | null;
  setPlayerMenu: React.Dispatch<React.SetStateAction<"speed" | "subtitles" | "audio" | "fit" | null>>;
  playbackRate: number;
  settings: PlayerSettings;
  availableSubtitleTracks: SubtitleTrack[];
  subtitleTrack: SubtitleTrack | null;
  vlcAudioTracks: { id: number; name: string }[];
  vlcAudioTrackId: number | undefined;
  setVlcAudioTrackId: (id: number) => void;
  availableAudioTracks: AudioTrack[];
  audioTrack: AudioTrack | null;
  onSetPlaybackRate: (rate: number) => void;
  onSetSubtitleTrack: (track: SubtitleTrack | null) => void;
  onSetAudioTrack: (track: AudioTrack) => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
}) {
  if (!playerMenu) return null;

  if (playerMenu === "speed") {
    return (
      <View style={styles.playerMenu}>
        <View style={styles.modalHeading}>
          <Text style={styles.playerMenuTitle}>PLAYBACK SPEED</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close speed menu"
            onPress={() => setPlayerMenu(null)}
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </View>
        <View style={styles.playerMenuOptions}>
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => {
            const selected = playbackRate === rate;
            return (
              <Pressable
                key={rate}
                accessibilityRole="button"
                accessibilityLabel={`Playback speed ${rate} times`}
                accessibilityState={{ selected }}
                hasTVPreferredFocus={isAndroidTv && selected}
                onPress={() => {
                  onSetPlaybackRate(rate);
                  setPlayerMenu(null);
                }}
                style={[styles.playerMenuOption, selected && styles.playerMenuOptionSelected]}
              >
                <Text
                  style={[
                    styles.playerMenuOptionText,
                    selected && styles.playerMenuOptionTextSelected,
                  ]}
                >
                  {rate}×
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  if (playerMenu === "subtitles") {
    return (
      <View style={styles.playerMenu}>
        <View style={styles.modalHeading}>
          <Text style={styles.playerMenuTitle}>SUBTITLES</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close subtitles menu"
            hasTVPreferredFocus={isAndroidTv && availableSubtitleTracks.length === 0}
            onPress={() => setPlayerMenu(null)}
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </View>
        {availableSubtitleTracks.length > 0 ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Turn subtitles off"
              accessibilityState={{ selected: subtitleTrack === null }}
              hasTVPreferredFocus={isAndroidTv && subtitleTrack === null}
              onPress={() => {
                onSetSubtitleTrack(null);
                setPlayerMenu(null);
              }}
              style={styles.subtitleOption}
            >
              <Text style={styles.playerMenuOptionText}>Off</Text>
            </Pressable>
            {availableSubtitleTracks.map((track, index) => {
              const selected =
                (subtitleTrack?.id === track.id && track.id !== undefined) ||
                (subtitleTrack?.language === track.language &&
                  subtitleTrack?.label === track.label);
              const label =
                track.label || track.name || track.language || `Subtitle ${index + 1}`;
              return (
                <Pressable
                  key={`${track.id ?? track.language}-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Subtitle track ${label}`}
                  accessibilityState={{ selected }}
                  hasTVPreferredFocus={isAndroidTv && selected}
                  onPress={() => {
                    onSetSubtitleTrack(track);
                    setPlayerMenu(null);
                  }}
                  style={styles.subtitleOption}
                >
                  <Text
                    style={[
                      styles.playerMenuOptionText,
                      selected && styles.playerMenuOptionTextSelected,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </>
        ) : (
          <Text style={styles.subtitleUnavailable}>
            {Platform.OS === "web"
              ? "Embedded subtitle tracks are not available in the web player."
              : "This stream does not provide any embedded subtitle tracks."}
          </Text>
        )}
      </View>
    );
  }

  if (playerMenu === "fit") {
    return (
      <View style={styles.playerMenu}>
        <View style={styles.modalHeading}>
          <Text style={styles.playerMenuTitle}>ASPECT RATIO</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close aspect ratio menu"
            onPress={() => setPlayerMenu(null)}
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </View>
        <View style={styles.playerMenuOptions}>
          {([
            ["contain", "Fit (Contain)"],
            ["cover", "Zoom (Cover)"],
            ["fill", "Stretch (Fill)"],
          ] as [VideoContentFitMode, string][]).map(([mode, label]) => {
            const selected = (settings.videoContentFit ?? "contain") === mode;
            return (
              <Pressable
                key={mode}
                accessibilityRole="button"
                accessibilityLabel={`Aspect ratio ${label}`}
                accessibilityState={{ selected }}
                hasTVPreferredFocus={isAndroidTv && selected}
                onPress={() => {
                  onUpdateSettings({ videoContentFit: mode });
                  setPlayerMenu(null);
                }}
                style={[styles.playerMenuOption, selected && styles.playerMenuOptionSelected]}
              >
                <Text
                  style={[
                    styles.playerMenuOptionText,
                    selected && styles.playerMenuOptionTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.playerMenu}>
      <View style={styles.modalHeading}>
        <Text style={styles.playerMenuTitle}>AUDIO TRACK</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close audio track menu"
          hasTVPreferredFocus={
            isAndroidTv &&
            (isUsingVlc ? vlcAudioTracks.length === 0 : availableAudioTracks.length === 0)
          }
          onPress={() => setPlayerMenu(null)}
          style={styles.closeButton}
        >
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>
      {isUsingVlc ? (
        vlcAudioTracks.length > 0 ? (
          vlcAudioTracks.map((track, index) => {
            const selected = vlcAudioTrackId === track.id;
            const label = track.name || `Audio ${track.id}`;
            return (
              <Pressable
                key={track.id}
                accessibilityRole="button"
                accessibilityLabel={`Audio track ${label}`}
                accessibilityState={{ selected }}
                hasTVPreferredFocus={isAndroidTv && (selected || index === 0)}
                onPress={() => {
                  setVlcAudioTrackId(track.id);
                  setPlayerMenu(null);
                }}
                style={styles.subtitleOption}
              >
                <Text
                  style={[
                    styles.playerMenuOptionText,
                    selected && styles.playerMenuOptionTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })
        ) : (
          <Text style={styles.subtitleUnavailable}>
            No alternate audio tracks reported by VLC for this stream.
          </Text>
        )
      ) : availableAudioTracks.length > 0 ? (
        availableAudioTracks.map((track, index) => {
          const selected =
            (audioTrack?.id !== undefined && audioTrack.id === track.id) ||
            (audioTrack?.language === track.language && audioTrack?.label === track.label);
          const label = track.label || track.name || track.language || `Audio ${index + 1}`;
          return (
            <Pressable
              key={`${track.id ?? track.language}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`Audio track ${label}`}
              accessibilityState={{ selected }}
              hasTVPreferredFocus={isAndroidTv && (selected || index === 0)}
              onPress={() => {
                onSetAudioTrack(track);
                setPlayerMenu(null);
              }}
              style={styles.subtitleOption}
            >
              <Text
                style={[
                  styles.playerMenuOptionText,
                  selected && styles.playerMenuOptionTextSelected,
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })
      ) : (
        <Text style={styles.subtitleUnavailable}>
          {Platform.OS === "web"
            ? "Audio track selection is available in native builds."
            : "This stream provides a single default audio track."}
        </Text>
      )}
    </View>
  );
}
