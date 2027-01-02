import { useState } from "react";
import { Modal, ScrollView, Text, TextInput, View } from "react-native";

import type { IPTVColors } from "../../../constants/iptv";
import type {
  ChannelOverride,
  CustomChannelGroup,
} from "../../../services/storage/iptvStorage";
import type { IPTVStyles } from "../../../styles/iptv/iptvStyles";
import type { Channel } from "../../../utils/iptv/playlist";
import { createIptvId } from "../../../utils/iptv/videoSource";
import { GlassSheetFrame } from "../../common/GlassSurface";
import Pressable from "../../common/TVFocusablePressable";

type ChannelEditProps = {
  channel: Channel;
  override?: ChannelOverride;
  customGroups: CustomChannelGroup[];
  colors: IPTVColors;
  styles: IPTVStyles;
  isLightTheme?: boolean;
  isTvDevice: boolean;
  isAndroidTv: boolean;
  onSaveOverride: (channelId: string, next: ChannelOverride) => void;
  onClearOverride: (channelId: string) => void;
  onUpdateCustomGroups: (next: CustomChannelGroup[]) => void;
  onOpenEpgMapper: (channel: Channel) => void;
  onClose: () => void;
};

export function ChannelEditModal(
  props: Omit<ChannelEditProps, "channel"> & { channel: Channel | null },
) {
  if (!props.channel) return null;
  return <ChannelEditForm key={props.channel.id} {...props} channel={props.channel} />;
}

function ChannelEditForm({
  channel,
  override,
  customGroups,
  colors,
  styles,
  isLightTheme = false,
  isTvDevice,
  isAndroidTv,
  onSaveOverride,
  onClearOverride,
  onUpdateCustomGroups,
  onOpenEpgMapper,
  onClose,
}: ChannelEditProps) {
  const [nameInput, setNameInput] = useState(override?.name ?? channel.name);
  const [groupInput, setGroupInput] = useState(override?.group ?? channel.group ?? "");
  const [numberInput, setNumberInput] = useState(
    override?.number !== undefined
      ? String(override.number)
      : channel.channelNumber !== undefined
        ? String(channel.channelNumber)
        : "",
  );
  const [newGroupInput, setNewGroupInput] = useState("");

  const handleSave = () => {
    const parsedNum = Number.parseInt(numberInput.trim(), 10);
    const next: ChannelOverride = {
      ...(nameInput.trim() && nameInput.trim() !== channel.name
        ? { name: nameInput.trim() }
        : {}),
      ...(groupInput.trim() && groupInput.trim() !== (channel.group ?? "")
        ? { group: groupInput.trim() }
        : {}),
      ...(Number.isInteger(parsedNum) && parsedNum > 0 && parsedNum <= 99999
        ? { number: parsedNum }
        : {}),
    };
    if (Object.keys(next).length === 0) {
      onClearOverride(channel.id);
    } else {
      onSaveOverride(channel.id, next);
    }
    onClose();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <GlassSheetFrame
        accentGlowColor={colors.accentDark}
        accessibilityViewIsModal
        backdropAccessible={!isTvDevice}
        backdropFocusable={!isTvDevice}
        backdropImportantForAccessibility={isTvDevice ? "no" : "auto"}
        backdropLabel="Close channel editor"
        backdropStyle={styles.filterModalBackdrop}
        contentStyle={{ padding: 20 }}
        intensity={68}
        light={isLightTheme}
        onBackdropPress={onClose}
        sheetStyle={[styles.filterModalCard, { padding: 0 }]}
      >
          <View style={styles.modalHeading}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.sectionEyebrow}>CUSTOMIZE CHANNEL</Text>
              <Text numberOfLines={1} style={styles.modalTitle}>
                {channel.name}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close channel editor"
              hasTVPreferredFocus={isAndroidTv}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.filterOptionList} keyboardShouldPersistTaps="handled">
            <Text style={styles.inputLabel}>DISPLAY NAME</Text>
            <TextInput
              accessibilityLabel="Channel display name"
              value={nameInput}
              onChangeText={setNameInput}
              placeholder={channel.name}
              placeholderTextColor={colors.subtle}
              style={styles.textInput}
            />

            <Text style={styles.inputLabel}>CATEGORY / GROUP</Text>
            <TextInput
              accessibilityLabel="Channel group"
              value={groupInput}
              onChangeText={setGroupInput}
              placeholder="e.g. Sports"
              placeholderTextColor={colors.subtle}
              style={styles.textInput}
            />

            <Text style={styles.inputLabel}>CUSTOM CHANNEL NUMBER (TVG-CHNO)</Text>
            <TextInput
              accessibilityLabel="Channel number"
              value={numberInput}
              onChangeText={(v) => setNumberInput(v.replace(/[^0-9]/g, ""))}
              placeholder="e.g. 101"
              placeholderTextColor={colors.subtle}
              keyboardType="number-pad"
              maxLength={5}
              style={styles.textInput}
            />

            <Text style={styles.toolSectionTitle}>CUSTOM GROUPS</Text>
            <View style={styles.toolChipRow}>
              {customGroups.map((grp) => {
                const member = grp.channelIds.includes(channel.id);
                return (
                  <Pressable
                    key={grp.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Toggle custom group ${grp.name}`}
                    accessibilityState={{ checked: member }}
                    onPress={() => {
                      const next = customGroups.map((item) =>
                        item.id === grp.id
                          ? {
                              ...item,
                              channelIds: member
                                ? item.channelIds.filter((id) => id !== channel.id)
                                : [...item.channelIds, channel.id],
                            }
                          : item,
                      );
                      onUpdateCustomGroups(next);
                    }}
                    style={[styles.toolChip, member && styles.toolChipActive]}
                  >
                    <Text style={[styles.toolChipText, member && styles.toolChipTextActive]}>
                      {member ? `✓ ${grp.name}` : grp.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={[styles.pinInputRow, { marginTop: 8 }]}>
              <TextInput
                accessibilityLabel="New custom group name"
                value={newGroupInput}
                onChangeText={setNewGroupInput}
                placeholder="New custom group (e.g. Matchday)"
                placeholderTextColor={colors.subtle}
                style={[styles.textInput, styles.pinInput]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Create custom group"
                onPress={() => {
                  const trimmed = newGroupInput.trim();
                  if (!trimmed) return;
                  const newGrp: CustomChannelGroup = {
                    id: createIptvId(),
                    name: trimmed,
                    channelIds: [channel.id],
                  };
                  onUpdateCustomGroups([...customGroups, newGrp]);
                  setNewGroupInput("");
                }}
                style={styles.channelJumpButton}
              >
                <Text style={styles.channelJumpButtonText}>ADD</Text>
              </Pressable>
            </View>

            <View style={[styles.toolChipRow, { marginTop: 14 }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Link XMLTV EPG guide"
                onPress={() => {
                  onClose();
                  onOpenEpgMapper(channel);
                }}
                style={styles.toolChip}
              >
                <Text style={styles.toolChipText}>Link XMLTV EPG…</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hide this channel"
                onPress={() => {
                  onSaveOverride(channel.id, { ...(override ?? {}), hidden: true });
                  onClose();
                }}
                style={styles.toolChip}
              >
                <Text style={styles.toolChipText}>Hide Channel</Text>
              </Pressable>
              {override ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reset channel edits"
                  onPress={() => {
                    onClearOverride(channel.id);
                    onClose();
                  }}
                  style={styles.toolChip}
                >
                  <Text style={styles.toolChipText}>Reset Edits</Text>
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save channel changes"
              onPress={handleSave}
              style={styles.modalSubmit}
            >
              <Text style={styles.modalSubmitText}>Save Changes</Text>
            </Pressable>
          </ScrollView>
      </GlassSheetFrame>
    </Modal>
  );
}
