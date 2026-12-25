import type { AudioTrack, SubtitleTrack } from "expo-video";
import { Platform, Text, View } from "react-native";

import type { PlayerMenuKind } from "../../constants/iptv";
import type {
  PlayerSettings,
  SubtitleBackgroundMode,
  SubtitleFontSize,
  SubtitleTranslateTarget,
  VideoAspectRatioPreset,
  VideoContentFitMode,
  VlcNetworkCachingMs,
} from "../../services/storage/iptvStorage";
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
  vlcTextTracks,
  vlcTextTrackId,
  setVlcTextTrackId,
  externalSubtitleLabel,
  onPickExternalSubtitle,
  onLoadHlsSidecarSubtitles,
  onClearExternalSubtitle,
  vlcAudioTracks,
  vlcAudioTrackId,
  setVlcAudioTrackId,
  availableAudioTracks,
  audioTrack,
  isRecording,
  onToggleRecording,
  onCaptureSnapshot,
  onOpenDvrList,
  onSetPlaybackRate,
  onSetSubtitleTrack,
  onSetAudioTrack,
  onUpdateSettings,
}: {
  styles: IPTVStyles;
  isAndroidTv: boolean;
  isUsingVlc: boolean;
  playerMenu: PlayerMenuKind;
  setPlayerMenu: React.Dispatch<React.SetStateAction<PlayerMenuKind>>;
  playbackRate: number;
  settings: PlayerSettings;
  availableSubtitleTracks: SubtitleTrack[];
  subtitleTrack: SubtitleTrack | null;
  vlcTextTracks: { id: number; name: string }[];
  vlcTextTrackId: number | undefined;
  setVlcTextTrackId: (id: number | undefined) => void;
  externalSubtitleLabel?: string;
  onPickExternalSubtitle?: () => void;
  onLoadHlsSidecarSubtitles?: () => void;
  onClearExternalSubtitle?: () => void;
  vlcAudioTracks: { id: number; name: string }[];
  vlcAudioTrackId: number | undefined;
  setVlcAudioTrackId: (id: number) => void;
  availableAudioTracks: AudioTrack[];
  audioTrack: AudioTrack | null;
  isRecording: boolean;
  onToggleRecording: () => void;
  onCaptureSnapshot: () => void;
  onOpenDvrList: () => void;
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
    const hasTracks = isUsingVlc
      ? vlcTextTracks.length > 0
      : availableSubtitleTracks.length > 0;
    return (
      <View style={styles.playerMenu}>
        <View style={styles.modalHeading}>
          <Text style={styles.playerMenuTitle}>SUBTITLES & STYLING</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close subtitles menu"
            hasTVPreferredFocus={isAndroidTv && !hasTracks}
            onPress={() => setPlayerMenu(null)}
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </View>

        <View style={[styles.playerMenuOptions, { marginBottom: 10 }]}>
          {onPickExternalSubtitle ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Load external subtitle file"
              onPress={onPickExternalSubtitle}
              style={styles.playerMenuOption}
            >
              <Text style={styles.playerMenuOptionText}>
                {externalSubtitleLabel ? `📄 ${externalSubtitleLabel}` : "+ Load .SRT / .VTT"}
              </Text>
            </Pressable>
          ) : null}
          {onLoadHlsSidecarSubtitles ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Load HLS stream WebVTT subtitles"
              onPress={onLoadHlsSidecarSubtitles}
              style={styles.playerMenuOption}
            >
              <Text style={styles.playerMenuOptionText}>Load HLS VTT</Text>
            </Pressable>
          ) : null}
          {externalSubtitleLabel && onClearExternalSubtitle ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove external subtitle"
              onPress={onClearExternalSubtitle}
              style={styles.playerMenuOption}
            >
              <Text style={styles.playerMenuOptionText}>Clear External</Text>
            </Pressable>
          ) : null}
        </View>

        {isUsingVlc ? (
          vlcTextTracks.length > 0 ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Turn VLC subtitles off"
                onPress={() => {
                  setVlcTextTrackId(-1);
                  setPlayerMenu(null);
                }}
                style={styles.subtitleOption}
              >
                <Text style={styles.playerMenuOptionText}>Off</Text>
              </Pressable>
              {vlcTextTracks.map((track) => {
                const selected = vlcTextTrackId === track.id;
                return (
                  <Pressable
                    key={track.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Subtitle track ${track.name}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setVlcTextTrackId(track.id);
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
                      {track.name || `Subtitle ${track.id}`}
                    </Text>
                  </Pressable>
                );
              })}
            </>
          ) : (
            <Text style={styles.subtitleUnavailable}>
              No embedded VLC subtitle tracks found. You can load an external .srt or .vtt file above.
            </Text>
          )
        ) : availableSubtitleTracks.length > 0 ? (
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
              ? "Embedded subtitle tracks are unavailable in web; load an external .srt or .vtt file above."
              : "This stream does not provide embedded subtitle tracks."}
          </Text>
        )}

        <Text style={[styles.playerMenuTitle, { marginTop: 10 }]}>
          SIZE, BACKGROUND & SYNC ({settings.subtitleDelayMs ?? 0}ms)
        </Text>
        <View style={styles.playerMenuOptions}>
          {(["small", "medium", "large"] as SubtitleFontSize[]).map((sz) => (
            <Pressable
              key={sz}
              accessibilityRole="button"
              accessibilityLabel={`Subtitle size ${sz}`}
              onPress={() => onUpdateSettings({ subtitleFontSize: sz })}
              style={[
                styles.playerMenuOption,
                (settings.subtitleFontSize ?? "medium") === sz && styles.playerMenuOptionSelected,
              ]}
            >
              <Text style={styles.playerMenuOptionText}>{sz.toUpperCase()}</Text>
            </Pressable>
          ))}
          {(["dark", "transparent"] as SubtitleBackgroundMode[]).map((bg) => (
            <Pressable
              key={bg}
              accessibilityRole="button"
              accessibilityLabel={`Subtitle background ${bg}`}
              onPress={() => onUpdateSettings({ subtitleBackground: bg })}
              style={[
                styles.playerMenuOption,
                (settings.subtitleBackground ?? "dark") === bg && styles.playerMenuOptionSelected,
              ]}
            >
              <Text style={styles.playerMenuOptionText}>BG: {bg}</Text>
            </Pressable>
          ))}
          {[-250, 0, 250].map((delta) => (
            <Pressable
              key={delta}
              accessibilityRole="button"
              accessibilityLabel={delta === 0 ? "Reset subtitle delay" : `Shift subtitle ${delta}ms`}
              onPress={() =>
                onUpdateSettings({
                  subtitleDelayMs: delta === 0 ? 0 : (settings.subtitleDelayMs ?? 0) + delta,
                })
              }
              style={styles.playerMenuOption}
            >
              <Text style={styles.playerMenuOptionText}>
                {delta === 0 ? "Sync 0ms" : delta > 0 ? `+${delta}ms` : `${delta}ms`}
              </Text>
            </Pressable>
          ))}
        </View>
        {settings.aiEnabled !== false ? (
          <>
            <Text style={[styles.playerMenuTitle, { marginTop: 10 }]}>
              ON-DEVICE AI SUBTITLE TRANSLATE
            </Text>
            <View style={styles.playerMenuOptions}>
              {([
                ["off", "Off"],
                ["en", "EN"],
                ["es", "ES"],
                ["fr", "FR"],
                ["de", "DE"],
                ["pt", "PT"],
                ["it", "IT"],
              ] as [SubtitleTranslateTarget, string][]).map(([code, label]) => {
                const selected = (settings.aiSubtitleTranslateLang ?? "off") === code;
                return (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    accessibilityLabel={`Translate subtitles to ${label}`}
                    accessibilityState={{ selected }}
                    onPress={() => onUpdateSettings({ aiSubtitleTranslateLang: code })}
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
            <Text style={[styles.subtitleUnavailable, { marginTop: 6 }]}>
              Translates loaded .SRT/.VTT cues on-device using browser AI when supported or the built-in offline lexicon.
            </Text>
          </>
        ) : null}
      </View>
    );
  }

  if (playerMenu === "fit") {
    return (
      <View style={styles.playerMenu}>
        <View style={styles.modalHeading}>
          <Text style={styles.playerMenuTitle}>SCALING & ASPECT RATIO</Text>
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
                accessibilityLabel={`Scaling mode ${label}`}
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
        <Text style={[styles.playerMenuTitle, { marginTop: 10 }]}>ASPECT RATIO PRESET</Text>
        <View style={styles.playerMenuOptions}>
          {(["auto", "16:9", "4:3", "21:9", "1:1"] as VideoAspectRatioPreset[]).map((preset) => {
            const selected = (settings.aspectRatioPreset ?? "auto") === preset;
            return (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityLabel={`Aspect ratio ${preset}`}
                accessibilityState={{ selected }}
                onPress={() => {
                  onUpdateSettings({ aspectRatioPreset: preset });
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
                  {preset.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  if (playerMenu === "vlc") {
    return (
      <View style={styles.playerMenu}>
        <View style={styles.modalHeading}>
          <Text style={styles.playerMenuTitle}>VLC STREAM TUNING</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close VLC tuning menu"
            onPress={() => setPlayerMenu(null)}
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </View>
        <View style={styles.playerMenuOptions}>
          {([500, 1500, 3000, 5000] as VlcNetworkCachingMs[]).map((ms) => (
            <Pressable
              key={ms}
              accessibilityRole="button"
              accessibilityLabel={`Network buffer ${ms}ms`}
              onPress={() => onUpdateSettings({ vlcNetworkCachingMs: ms })}
              style={[
                styles.playerMenuOption,
                (settings.vlcNetworkCachingMs ?? 1500) === ms && styles.playerMenuOptionSelected,
              ]}
            >
              <Text style={styles.playerMenuOptionText}>
                Buffer {ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`}
              </Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="Hardware decoding"
            onPress={() =>
              onUpdateSettings({ vlcHardwareDecoding: settings.vlcHardwareDecoding === false })
            }
            style={[
              styles.playerMenuOption,
              settings.vlcHardwareDecoding !== false && styles.playerMenuOptionSelected,
            ]}
          >
            <Text style={styles.playerMenuOptionText}>
              {settings.vlcHardwareDecoding !== false ? "✓ HW Decode" : "HW Decode Off"}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="Deinterlace broadcast feed"
            onPress={() => onUpdateSettings({ vlcDeinterlace: !settings.vlcDeinterlace })}
            style={[
              styles.playerMenuOption,
              settings.vlcDeinterlace && styles.playerMenuOptionSelected,
            ]}
          >
            <Text style={styles.playerMenuOptionText}>
              {settings.vlcDeinterlace ? "✓ Deinterlace" : "Deinterlace Off"}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (playerMenu === "dvr") {
    return (
      <View style={styles.playerMenu}>
        <View style={styles.modalHeading}>
          <Text style={styles.playerMenuTitle}>DVR & SNAPSHOT</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close DVR menu"
            onPress={() => setPlayerMenu(null)}
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>×</Text>
          </Pressable>
        </View>
        <View style={styles.playerMenuOptions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isRecording ? "Stop DVR recording" : "Record live stream now"}
            onPress={() => {
              onToggleRecording();
              setPlayerMenu(null);
            }}
            style={[styles.playerMenuOption, isRecording && styles.playerMenuOptionSelected]}
          >
            <Text style={styles.playerMenuOptionText}>
              {isRecording ? "■ Stop Recording" : "● Record Now"}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Capture frame snapshot"
            onPress={() => {
              onCaptureSnapshot();
              setPlayerMenu(null);
            }}
            style={styles.playerMenuOption}
          >
            <Text style={styles.playerMenuOptionText}>📷 Snapshot</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View saved DVR recordings"
            onPress={() => {
              setPlayerMenu(null);
              onOpenDvrList();
            }}
            style={styles.playerMenuOption}
          >
            <Text style={styles.playerMenuOptionText}>Saved Recordings…</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.playerMenu}>
      <View style={styles.modalHeading}>
        <Text style={styles.playerMenuTitle}>
          AUDIO TRACK & SYNC ({settings.audioDelayMs ?? 0}ms)
        </Text>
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
      {isUsingVlc ? (
        <>
          <Text style={[styles.playerMenuTitle, { marginTop: 10 }]}>VLC AUDIO SYNC</Text>
          <View style={styles.playerMenuOptions}>
            {[-250, -100, 0, 100, 250].map((delta) => (
              <Pressable
                key={delta}
                accessibilityRole="button"
                accessibilityLabel={delta === 0 ? "Reset audio delay" : `Audio delay ${delta}ms`}
                onPress={() =>
                  onUpdateSettings({
                    audioDelayMs: delta === 0 ? 0 : (settings.audioDelayMs ?? 0) + delta,
                  })
                }
                style={styles.playerMenuOption}
              >
                <Text style={styles.playerMenuOptionText}>
                  {delta === 0 ? "Sync 0ms" : delta > 0 ? `+${delta}ms` : `${delta}ms`}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}
