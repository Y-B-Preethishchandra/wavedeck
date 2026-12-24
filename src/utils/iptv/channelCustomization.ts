import type {
  ChannelOverride,
  CustomChannelGroup,
} from "../../services/storage/iptvStorage";
import type { Channel } from "./playlistTypes";

export function applyChannelCustomizations(
  channels: readonly Channel[],
  overrides?: Readonly<Record<string, ChannelOverride>>,
  customGroups?: readonly CustomChannelGroup[],
): Channel[] {
  const customGroupNamesByChannelId = new Map<string, string[]>();
  if (customGroups && customGroups.length > 0) {
    for (const grp of customGroups) {
      for (const chId of grp.channelIds) {
        const list = customGroupNamesByChannelId.get(chId) ?? [];
        list.push(grp.name);
        customGroupNamesByChannelId.set(chId, list);
      }
    }
  }

  const hasOverrides = Boolean(overrides && Object.keys(overrides).length > 0);
  if (!hasOverrides && customGroupNamesByChannelId.size === 0) {
    return channels as Channel[];
  }

  const result: Channel[] = [];
  for (const channel of channels) {
    const ov = overrides?.[channel.id];
    if (ov?.hidden) continue;

    const customNames = customGroupNamesByChannelId.get(channel.id);
    if (!ov && (!customNames || customNames.length === 0)) {
      result.push(channel);
      continue;
    }

    const baseGroup = ov?.group ?? channel.group;
    const combinedGroup = customNames && customNames.length > 0
      ? [baseGroup, ...customNames].filter(Boolean).join(" | ")
      : baseGroup;

    result.push({
      ...channel,
      ...(ov?.name ? { name: ov.name } : {}),
      ...(combinedGroup ? { group: combinedGroup } : {}),
      ...(ov?.number !== undefined ? { channelNumber: ov.number } : {}),
    });
  }
  return result;
}
