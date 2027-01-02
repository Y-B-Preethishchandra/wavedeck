import { BlurTargetView } from "expo-blur";
import { useRef, type ComponentRef } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import type { IPTVColors } from "../../../constants/iptv";
import { THEME_COLORS } from "../../../constants/theme";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import GlassSurface from "../../common/GlassSurface";
import {
  InAppStatusNotice,
  ScopedInAppNotificationHost,
} from "../../common/InAppNotification";
import Pressable from "../../common/TVFocusablePressable";

export function AddSourceModal({
  visible,
  colors,
  styles,
  isLightTheme = false,
  isAndroidTv,
  sourceType,
  setSourceType,
  playlistInputMode,
  setPlaylistInputMode,
  sourceName,
  setSourceName,
  sourceUrl,
  setSourceUrl,
  sourceContents,
  setSourceContents,
  xtreamServerUrl,
  setXtreamServerUrl,
  xtreamUsername,
  setXtreamUsername,
  xtreamPassword,
  setXtreamPassword,
  xtreamIncludeEpg,
  setXtreamIncludeEpg,
  stalkerPortalUrl,
  setStalkerPortalUrl,
  stalkerMacAddress,
  setStalkerMacAddress,
  customUserAgent,
  setCustomUserAgent,
  customReferrer,
  setCustomReferrer,
  error,
  onClearError,
  isAdding,
  onClose,
  onPickLocalFile,
  onSubmit,
}: {
  visible: boolean;
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  isAndroidTv: boolean;
  sourceType: "playlist" | "guide";
  setSourceType: (type: "playlist" | "guide") => void;
  playlistInputMode: "m3u" | "xtream" | "stalker";
  setPlaylistInputMode: (mode: "m3u" | "xtream" | "stalker") => void;
  sourceName: string;
  setSourceName: (name: string) => void;
  sourceUrl: string;
  setSourceUrl: (url: string) => void;
  sourceContents: string;
  setSourceContents: (contents: string) => void;
  xtreamServerUrl: string;
  setXtreamServerUrl: (url: string) => void;
  xtreamUsername: string;
  setXtreamUsername: (username: string) => void;
  xtreamPassword: string;
  setXtreamPassword: (password: string) => void;
  xtreamIncludeEpg: boolean;
  setXtreamIncludeEpg: React.Dispatch<React.SetStateAction<boolean>>;
  stalkerPortalUrl: string;
  setStalkerPortalUrl: (url: string) => void;
  stalkerMacAddress: string;
  setStalkerMacAddress: (mac: string) => void;
  customUserAgent: string;
  setCustomUserAgent: (ua: string) => void;
  customReferrer: string;
  setCustomReferrer: (ref: string) => void;
  error: string;
  onClearError?: () => void;
  isAdding: boolean;
  onClose: () => void;
  onPickLocalFile: () => void;
  onSubmit: () => void;
}) {
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <BlurTargetView
        ref={backdropRef}
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: isLightTheme ? "rgba(232, 234, 226, 0.76)" : "rgba(1, 5, 9, 0.72)" },
        ]}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: "20%",
            alignSelf: "center",
            width: 300,
            height: 300,
            borderRadius: 150,
            backgroundColor: colors.accentDark,
            opacity: 0.45,
          }}
        />
      </BlurTargetView>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.modalBackdrop, { backgroundColor: "transparent" }]}
      >
        <ScrollView
          contentContainerStyle={styles.modalScroll}
          keyboardShouldPersistTaps="handled"
        >
          <GlassSurface
            blurTarget={backdropRef}
            light={isLightTheme}
            intensity={68}
            style={[
              styles.modalCard,
              {
                padding: 0,
                backgroundColor: isLightTheme
                  ? "rgba(255,255,255,0.94)"
                  : "rgba(18,20,18,0.84)",
              },
            ]}
            contentStyle={{ padding: 24 }}
          >
            <View style={styles.modalHeading}>
              <View>
                <Text style={styles.sectionEyebrow}>BUILD YOUR LIBRARY</Text>
                <Text style={styles.modalTitle}>
                  {sourceType === "playlist"
                    ? "Add a playlist"
                    : "Add a programme guide"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close add source modal"
                onPress={onClose}
                style={styles.closeButton}
              >
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>
            <Text style={styles.modalDescription}>
              {sourceType === "playlist"
                ? "Import an M3U or M3U8 playlist from a URL, or paste its contents."
                : "Import an XMLTV programme guide from a URL, or paste its XML."}
            </Text>

            <View style={styles.sourceTypeTabs}>
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="Playlist source type"
                accessibilityState={{ selected: sourceType === "playlist" }}
                hasTVPreferredFocus={isAndroidTv}
                onPress={() => setSourceType("playlist")}
                style={[
                  styles.sourceTypeTab,
                  sourceType === "playlist" && styles.sourceTypeTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.sourceTypeTabText,
                    sourceType === "playlist" && styles.sourceTypeTabTextActive,
                  ]}
                >
                  Playlist
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="Programme guide source type"
                accessibilityState={{ selected: sourceType === "guide" }}
                onPress={() => setSourceType("guide")}
                style={[
                  styles.sourceTypeTab,
                  sourceType === "guide" && styles.sourceTypeTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.sourceTypeTabText,
                    sourceType === "guide" && styles.sourceTypeTabTextActive,
                  ]}
                >
                  Programme guide
                </Text>
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>
              {sourceType === "playlist" ? "PLAYLIST" : "GUIDE"} NAME{" "}
              <Text style={styles.optional}>(optional)</Text>
            </Text>
            <TextInput
              accessibilityLabel="Playlist name"
              value={sourceName}
              onChangeText={setSourceName}
              placeholder="e.g. My channels"
              placeholderTextColor={colors.subtle}
              style={styles.textInput}
              maxLength={80}
            />

            {sourceType === "playlist" && (
              <View style={styles.sourceTypeTabs}>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityLabel="M3U playlist URL or file input"
                  accessibilityHint="Import a playlist from an M3U URL, local file, or pasted text."
                  accessibilityState={{ selected: playlistInputMode === "m3u" }}
                  onPress={() => setPlaylistInputMode("m3u")}
                  style={[
                    styles.sourceTypeTab,
                    playlistInputMode === "m3u" && styles.sourceTypeTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.sourceTypeTabText,
                      playlistInputMode === "m3u" && styles.sourceTypeTabTextActive,
                    ]}
                  >
                    M3U / File
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityLabel="Xtream Codes login input"
                  accessibilityHint="Sign in with Xtream Codes server URL, username, and password."
                  accessibilityState={{ selected: playlistInputMode === "xtream" }}
                  onPress={() => setPlaylistInputMode("xtream")}
                  style={[
                    styles.sourceTypeTab,
                    playlistInputMode === "xtream" && styles.sourceTypeTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.sourceTypeTabText,
                      playlistInputMode === "xtream" && styles.sourceTypeTabTextActive,
                    ]}
                  >
                    Xtream Login
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityLabel="Stalker MAC portal input"
                  accessibilityHint="Connect using a Stalker/Ministra portal URL and MAC address."
                  accessibilityState={{ selected: playlistInputMode === "stalker" }}
                  onPress={() => setPlaylistInputMode("stalker")}
                  style={[
                    styles.sourceTypeTab,
                    playlistInputMode === "stalker" && styles.sourceTypeTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.sourceTypeTabText,
                      playlistInputMode === "stalker" && styles.sourceTypeTabTextActive,
                    ]}
                  >
                    Stalker / MAC
                  </Text>
                </Pressable>
              </View>
            )}

            {sourceType === "playlist" && playlistInputMode === "stalker" ? (
              <>
                <Text style={styles.inputLabel}>PORTAL URL</Text>
                <TextInput
                  accessibilityLabel="Stalker portal URL"
                  value={stalkerPortalUrl}
                  onChangeText={setStalkerPortalUrl}
                  placeholder="http://portal.example.com:8080/c/"
                  placeholderTextColor={colors.subtle}
                  style={styles.textInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />
                <Text style={styles.inputLabel}>MAC ADDRESS</Text>
                <TextInput
                  accessibilityLabel="Stalker MAC address"
                  value={stalkerMacAddress}
                  onChangeText={setStalkerMacAddress}
                  placeholder="00:1A:79:12:34:56"
                  placeholderTextColor={colors.subtle}
                  style={styles.textInput}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
              </>
            ) : sourceType === "playlist" && playlistInputMode === "xtream" ? (
              <>
                <Text style={styles.inputLabel}>SERVER URL</Text>
                <TextInput
                  accessibilityLabel="Xtream server URL"
                  accessibilityHint="Enter the full http or https Xtream server address."
                  value={xtreamServerUrl}
                  onChangeText={setXtreamServerUrl}
                  placeholder="http://example.com:8080"
                  placeholderTextColor={colors.subtle}
                  style={styles.textInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  returnKeyType="next"
                />
                <Text style={styles.inputLabel}>USERNAME</Text>
                <TextInput
                  accessibilityLabel="Xtream username"
                  accessibilityHint="Enter your Xtream Codes account username."
                  value={xtreamUsername}
                  onChangeText={setXtreamUsername}
                  placeholder="Username"
                  placeholderTextColor={colors.subtle}
                  style={styles.textInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                />
                <Text style={styles.inputLabel}>PASSWORD</Text>
                <TextInput
                  accessibilityLabel="Xtream password"
                  accessibilityHint="Enter your Xtream Codes account password."
                  value={xtreamPassword}
                  onChangeText={setXtreamPassword}
                  placeholder="Password"
                  placeholderTextColor={colors.subtle}
                  style={styles.textInput}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                />
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="Also import Xtream XMLTV EPG guide"
                  accessibilityHint="Automatically adds the provider XMLTV guide alongside Live TV, Movies, and Series."
                  accessibilityState={{ checked: xtreamIncludeEpg }}
                  onPress={() => setXtreamIncludeEpg((v) => !v)}
                  style={[
                    styles.toolChip,
                    xtreamIncludeEpg && styles.toolChipActive,
                    { alignSelf: "flex-start", marginTop: 10 },
                  ]}
                >
                  <Text
                    style={[
                      styles.toolChipText,
                      xtreamIncludeEpg && styles.toolChipTextActive,
                    ]}
                  >
                    {xtreamIncludeEpg ? "✓ Auto-import XMLTV EPG" : "Auto-import XMLTV EPG"}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.inputLabel}>
                  {sourceType === "playlist" ? "PLAYLIST URL" : "XMLTV GUIDE URL"}
                </Text>
                <TextInput
                  accessibilityLabel={
                    sourceType === "playlist" ? "Playlist URL" : "XMLTV guide URL"
                  }
                  value={sourceUrl}
                  onChangeText={setSourceUrl}
                  placeholder={
                    sourceType === "playlist"
                      ? "https://example.com/playlist.m3u"
                      : "https://example.com/guide.xml"
                  }
                  placeholderTextColor={colors.subtle}
                  style={styles.textInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose local playlist or guide file"
                  accessibilityHint="Opens device file picker for M3U, M3U8, XML, or compressed XML files."
                  onPress={onPickLocalFile}
                  style={({ pressed }) => [styles.localFileButton, pressed && styles.pressed]}
                >
                  <Text style={styles.localFileButtonText}>
                    Choose local file (.m3u, .m3u8, .xml, .xml.gz)
                  </Text>
                </Pressable>

                <View style={styles.orDivider}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.orText}>OR PASTE CONTENT</Text>
                  <View style={styles.dividerLine} />
                </View>

                <TextInput
                  accessibilityLabel={
                    sourceType === "playlist"
                      ? "M3U playlist contents"
                      : "XMLTV guide contents"
                  }
                  value={sourceContents}
                  onChangeText={setSourceContents}
                  placeholder={
                    sourceType === "playlist"
                      ? "#EXTM3U\n#EXTINF:-1,Channel name\nhttps://…/stream.m3u8"
                      : '<?xml version="1.0"?>\n<tv>\n  <channel id="channel.id">…</channel>\n</tv>'
                  }
                  placeholderTextColor={colors.subtle}
                  style={[styles.textInput, styles.multilineInput]}
                  multiline
                  textAlignVertical="top"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </>
            )}

            {sourceType === "playlist" ? (
              <>
                <Text style={styles.inputLabel}>
                  CUSTOM USER-AGENT <Text style={styles.optional}>(optional)</Text>
                </Text>
                <TextInput
                  accessibilityLabel="Custom User-Agent header"
                  value={customUserAgent}
                  onChangeText={setCustomUserAgent}
                  placeholder="e.g. VLC/3.0.18 LibVLC/3.0.18"
                  placeholderTextColor={colors.subtle}
                  style={styles.textInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={styles.inputLabel}>
                  CUSTOM REFERRER <Text style={styles.optional}>(optional)</Text>
                </Text>
                <TextInput
                  accessibilityLabel="Custom Referrer header"
                  value={customReferrer}
                  onChangeText={setCustomReferrer}
                  placeholder="https://provider.example.com/"
                  placeholderTextColor={colors.subtle}
                  style={styles.textInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </>
            ) : null}

            {error ? (
              <InAppStatusNotice
                blurTarget={backdropRef}
                colors={THEME_COLORS[isLightTheme ? "light" : "dark"]}
                isLightTheme={isLightTheme}
                message={error}
                onDismiss={onClearError}
                style={{ marginTop: 12 }}
                tone="error"
              />
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                sourceType === "playlist" ? "Import playlist" : "Import programme guide"
              }
              accessibilityState={{ busy: isAdding, disabled: isAdding }}
              onPress={onSubmit}
              disabled={isAdding}
              style={({ pressed }) => [
                styles.modalSubmit,
                (pressed || isAdding) && styles.pressed,
              ]}
            >
              {isAdding ? (
                <ActivityIndicator color={colors.ink} />
              ) : (
                <Text style={styles.modalSubmitText}>
                  {sourceType === "playlist"
                    ? "Import playlist"
                    : "Import programme guide"}
                </Text>
              )}
            </Pressable>
            <Text style={styles.privacyNote}>
              Source details, downloaded data, and settings are saved on this device. On
              web, source servers must allow browser access (CORS).
            </Text>
          </GlassSurface>
        </ScrollView>
      </KeyboardAvoidingView>
      <ScopedInAppNotificationHost
        active={visible}
        blurTarget={backdropRef}
        respectHorizontalInset
        respectTopInset
        topOffset={10}
      />
    </Modal>
  );
}
