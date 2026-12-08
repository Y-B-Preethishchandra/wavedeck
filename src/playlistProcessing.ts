import {
  deriveChannelView,
  type ChannelView,
  type ChannelViewFilters,
} from "./channelFilters";
import {
  type Channel,
  finalizeM3uEntries,
  MAX_PLAYLIST_CHARS,
  parseM3uEntries,
  parseM3uWithDiagnostics,
  type ParsedM3u,
  type PlaylistSource,
} from "./playlist";

const ASYNC_YIELD_CHARS = 150_000;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function parseM3uParallel(
  contents: string,
  sourceId: string,
  baseUrl?: string,
): Promise<ParsedM3u> {
  if (contents.length <= ASYNC_YIELD_CHARS) {
    return parseM3uWithDiagnostics(contents, sourceId, baseUrl);
  }
  if (contents.length > MAX_PLAYLIST_CHARS) {
    throw new Error("This playlist is too large to import (maximum 3 MB).");
  }
  await yieldToEventLoop();
  const parsed = parseM3uEntries(contents);
  await yieldToEventLoop();
  return finalizeM3uEntries(
    parsed.entries,
    sourceId,
    baseUrl,
    parsed.invalidStreams,
  );
}

export async function processChannelView(
  channels: Channel[],
  activeSourceId: string,
  filters: ChannelViewFilters,
): Promise<ChannelView> {
  if (channels.length > 2_000) {
    await yieldToEventLoop();
  }
  return deriveChannelView(channels, activeSourceId, filters);
}

export async function serializePlaylistSources(
  sources: PlaylistSource[],
): Promise<string> {
  if (sources.length > 0) {
    await yieldToEventLoop();
  }
  return JSON.stringify(sources);
}
