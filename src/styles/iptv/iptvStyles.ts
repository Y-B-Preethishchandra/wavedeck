import { StyleSheet } from "react-native";

import type { IPTVColors } from "../../constants/iptv";
import { createIptvChannelStyles } from "./iptvChannelStyles";
import { createIptvLayoutStyles } from "./iptvLayoutStyles";
import { createIptvModalStyles } from "./iptvModalStyles";
import { createIptvPlayerStyles } from "./iptvPlayerStyles";

export function createIptvStyles(colors: IPTVColors, isAndroidTv = false) {
  return StyleSheet.create({
    ...createIptvLayoutStyles(colors, isAndroidTv),
    ...createIptvChannelStyles(colors, isAndroidTv),
    ...createIptvPlayerStyles(colors, isAndroidTv),
    ...createIptvModalStyles(colors),
  });
}

export type IPTVStyles = ReturnType<typeof createIptvStyles>;
