import type { Channel } from "./playlistTypes";

function escapeAttr(value: string): string {
  return value.replace(/"/g, "'").replace(/[\r\n]+/g, " ").trim();
}

export type ExportM3uOptions = {
  excludeDeadIds?: ReadonlySet<string>;
  excludeErrorChannels?: boolean;
};

export function exportChannelsToM3u(
  channels: readonly Channel[],
  options: ExportM3uOptions = {},
): string {
  const lines: string[] = ["#EXTM3U"];
  const excludeError = options.excludeErrorChannels !== false;

  for (const channel of channels) {
    if (excludeError && channel.streamError) continue;
    if (!channel.url) continue;
    if (options.excludeDeadIds?.has(channel.id)) continue;

    const attrs: string[] = [];
    if (channel.tvgId) attrs.push(`tvg-id="${escapeAttr(channel.tvgId)}"`);
    if (channel.name) attrs.push(`tvg-name="${escapeAttr(channel.name)}"`);
    if (channel.logo) attrs.push(`tvg-logo="${escapeAttr(channel.logo)}"`);
    if (channel.channelNumber) attrs.push(`tvg-chno="${channel.channelNumber}"`);
    if (channel.group) attrs.push(`group-title="${escapeAttr(channel.group)}"`);
    if (channel.country) attrs.push(`tvg-country="${escapeAttr(channel.country)}"`);
    if (channel.language) attrs.push(`tvg-language="${escapeAttr(channel.language)}"`);
    if (channel.mediaType) attrs.push(`media-type="${channel.mediaType}"`);
    if (channel.catchup?.mode) attrs.push(`catchup="${escapeAttr(channel.catchup.mode)}"`);
    if (channel.catchup?.sourceTemplate) {
      attrs.push(`catchup-source="${escapeAttr(channel.catchup.sourceTemplate)}"`);
    }
    if (channel.catchup?.days) attrs.push(`catchup-days="${channel.catchup.days}"`);

    const attrStr = attrs.length > 0 ? ` ${attrs.join(" ")}` : "";
    lines.push(`#EXTINF:-1${attrStr},${channel.name.replace(/[\r\n]+/g, " ")}`);

    if (channel.playbackOptions?.userAgent) {
      lines.push(`#EXTVLCOPT:http-user-agent=${channel.playbackOptions.userAgent}`);
    }
    if (channel.playbackOptions?.referrer) {
      lines.push(`#EXTVLCOPT:http-referrer=${channel.playbackOptions.referrer}`);
    }
    if (channel.playbackOptions?.headers && Object.keys(channel.playbackOptions.headers).length > 0) {
      lines.push(`#EXTHTTP:${JSON.stringify(channel.playbackOptions.headers)}`);
    }

    lines.push(channel.url);
  }

  return `${lines.join("\n")}\n`;
}
