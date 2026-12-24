import assert from "node:assert/strict";
import test from "node:test";

import {
  isDvrRecording,
  isValidPlaylistSource,
  parsePlayerSettings,
} from "../src/services/storage/iptvStorage";
import { applyChannelCustomizations } from "../src/utils/iptv/channelCustomization";
import { parseHlsMediaPlaylist } from "../src/utils/iptv/hlsParser";
import {
  findGuideChannelMatches,
  getLiveProgrammesNow,
  parseXmltv,
  searchProgrammesSchedule,
} from "../src/utils/iptv/guide";
import { parseM3u } from "../src/utils/iptv/playlist";
import { exportChannelsToM3u } from "../src/utils/iptv/playlistExport";
import {
  buildStalkerChannels,
  extractStalkerCmdUrl,
  normalizeMacAddress,
  normalizeStalkerPortalUrl,
} from "../src/utils/iptv/stalker";
import {
  findActiveSubtitleCue,
  parseSubtitleText,
} from "../src/utils/iptv/subtitles";
import {
  buildVideoSource,
  resolveChannelHeaders,
} from "../src/utils/iptv/videoSource";
import {
  extractXtreamAccountInfo,
  fetchXtreamSeriesInfo,
  fetchXtreamVodInfo,
} from "../src/utils/iptv/xtream";

test("Stalker portal utilities normalize URLs, validate MACs, and build channels", () => {
  assert.equal(normalizeMacAddress("00-1a-79-aa-bb-cc"), "00:1A:79:AA:BB:CC");
  assert.throws(() => normalizeMacAddress("invalid-mac"), /valid MAC/);
  assert.equal(
    normalizeStalkerPortalUrl("http://portal.example.com:8080/c/"),
    "http://portal.example.com:8080/portal.php",
  );
  assert.equal(
    extractStalkerCmdUrl("ffmpeg http://stream.example.com/live/1.ts"),
    "http://stream.example.com/live/1.ts",
  );

  const parsed = buildStalkerChannels(
    "stalker-1",
    { portalUrl: "http://portal.example.com/portal.php", macAddress: "00:1A:79:11:22:33" },
    {
      genres: [{ id: 10, title: "Sports" }],
      liveItems: [
        {
          id: 42,
          name: "Arena HD",
          cmd: "ffrt http://cdn.example.com/42.m3u8",
          number: 105,
          tv_genre_id: 10,
          xmltv_id: "arena.hd",
          enable_tv_archive: 1,
          tv_archive_duration: 5,
        },
      ],
      vodCategories: [{ id: 2, title: "Action" }],
      vodItems: [
        {
          id: 99,
          name: "Action Hero",
          cmd: "http://cdn.example.com/vod/99.mp4",
          category_id: 2,
          screenshot_uri: "https://cdn.example.com/99.jpg",
        },
      ],
    },
  );

  assert.equal(parsed.channels.length, 2);
  assert.equal(parsed.channels[0].channelNumber, 105);
  assert.equal(parsed.channels[0].group, "Sports");
  assert.equal(parsed.channels[0].catchup?.days, 5);
  assert.equal(parsed.channels[1].mediaType, "vod");
  assert.equal(parsed.channels[1].logo, "https://cdn.example.com/99.jpg");
});

test("Xtream account info, VOD details, and Series info extract metadata cleanly", async () => {
  const info = extractXtreamAccountInfo({
    user_info: {
      status: "Active",
      exp_date: "1800000000",
      is_trial: "0",
      active_cons: "1",
      max_connections: "3",
      allowed_output_formats: ["m3u8", "ts"],
    },
    server_info: { timezone: "UTC" },
  });
  assert.equal(info?.status, "Active");
  assert.equal(info?.activeConnections, 1);
  assert.equal(info?.maxConnections, 3);
  assert.equal(info?.expiresAt, 1_800_000_000_000);

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("get_vod_info")) {
        return new Response(
          JSON.stringify({
            info: {
              name: "Space Voyage",
              plot: "A mission beyond Saturn.",
              rating: "8.4",
              genre: "Sci-Fi",
              duration: "02:10:00",
              youtube_trailer: "abc123",
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          info: {
            plot: "Series plot",
            genre: "Drama",
            rating: "9.1",
            cover: "https://example.com/series.jpg",
          },
          episodes: {
            "1": [
              {
                id: "ep1",
                episode_num: "1",
                title: "Pilot",
                container_extension: "mp4",
                season: "1",
                info: { duration: "45m" },
              },
            ],
          },
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const creds = { serverUrl: "http://xc.example.com", username: "u", password: "p" };
    const vod = await fetchXtreamVodInfo(creds, "55");
    assert.equal(vod?.title, "Space Voyage");
    assert.equal(vod?.trailerUrl, "https://www.youtube.com/watch?v=abc123");

    const series = await fetchXtreamSeriesInfo(creds, "77");
    assert.equal(series.metadata.rating, "9.1");
    assert.equal(series.episodes.length, 1);
    assert.equal(series.episodes[0].duration, "45m");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Manual EPG overrides, future schedule search, and watchlist keywords work", () => {
  const guide = parseXmltv(
    '<tv>' +
      '<channel id="sky.sports.1"><display-name>Sky Sports One</display-name></channel>' +
      '<channel id="news.24"><display-name>News 24</display-name></channel>' +
      '<programme channel="sky.sports.1" start="20261201160000 +0000" stop="20261201180000 +0000"><title>Champions League Live</title></programme>' +
      '<programme channel="news.24" start="20261201190000 +0000" stop="20261201200000 +0000"><title>World Tonight</title></programme>' +
      "</tv>",
    "g1",
  );
  const channels = parseM3u(
    '#EXTINF:-1 tvg-chno="12",Custom Sports Feed\nhttps://example.com/sports.m3u8\n' +
      '#EXTINF:-1 tvg-id="news.24",News 24\nhttps://example.com/news.m3u8',
    "s1",
  );
  assert.equal(channels[0].channelNumber, 12);

  const overrides = { [channels[0].id]: "g1:sky.sports.1" };
  const match = findGuideChannelMatches(channels[0], guide.channels, overrides);
  assert.equal(match.matchType, "manual");
  assert.equal(match.matches[0].id, "sky.sports.1");

  const nowMs = Date.UTC(2026, 11, 1, 17, 0, 0);
  const liveNow = getLiveProgrammesNow([guide], channels, nowMs, overrides);
  assert.equal(liveNow.length, 1);
  assert.equal(liveNow[0].programme.title, "Champions League Live");

  const future = searchProgrammesSchedule([guide], channels, {
    query: "world",
    channelEpgOverrides: overrides,
    now: nowMs,
  });
  assert.equal(future.length, 1);
  assert.equal(future[0].programme.title, "World Tonight");

  const watchlist = searchProgrammesSchedule([guide], channels, {
    watchlistKeywords: ["champions league"],
    channelEpgOverrides: overrides,
    now: nowMs,
  });
  assert.equal(watchlist.length, 1);
  assert.equal(watchlist[0].matchedKeyword, "champions league");
});

test("Channel customizations, M3U export, and header precedence behave accurately", () => {
  const channels = parseM3u(
    '#EXTINF:-1 tvg-id="c1" group-title="General",Channel One\nhttps://example.com/1.m3u8\n' +
      '#EXTINF:-1 tvg-id="c2" group-title="General",Channel Two\nhttps://example.com/2.m3u8',
    "src-1",
  );

  const customized = applyChannelCustomizations(
    channels,
    {
      [channels[0].id]: { name: "Sports 1 HD", number: 501, group: "Sports" },
      [channels[1].id]: { hidden: true },
    },
    [{ id: "cg-1", name: "Favorites Extra", channelIds: [channels[0].id] }],
  );
  assert.equal(customized.length, 1);
  assert.equal(customized[0].name, "Sports 1 HD");
  assert.equal(customized[0].channelNumber, 501);
  assert.equal(customized[0].group, "Sports | Favorites Extra");

  const m3u = exportChannelsToM3u(channels, {
    excludeDeadIds: new Set([channels[1].id]),
  });
  assert.match(m3u, /^#EXTM3U/);
  assert.match(m3u, /Channel One/);
  assert.doesNotMatch(m3u, /Channel Two/);

  const resolved = resolveChannelHeaders(
    channels[0],
    { userAgent: "SourceAgent/1.0", referrer: "https://source.example.com/" },
    "GlobalAgent/1.0",
  );
  assert.equal(resolved.userAgent, "SourceAgent/1.0");
  assert.equal(resolved.referrer, "https://source.example.com/");
  const videoSrc = buildVideoSource(
    channels[0],
    channels[0].url,
    undefined,
    "GlobalAgent/1.0",
  );
  assert.deepEqual((videoSrc as { headers?: Record<string, string> }).headers, {
    "User-Agent": "GlobalAgent/1.0",
  });
});

test("Subtitle parser and HLS DVR playlist parser handle SRT/VTT and master/media manifests", () => {
  const srt = "1\n00:00:01,000 --> 00:00:04,500\nHello <b>world</b>\n\n2\n00:00:05,000 --> 00:00:07,000\nSecond line";
  const cues = parseSubtitleText(srt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, "Hello world");
  assert.equal(findActiveSubtitleCue(cues, 2.0, 0), "Hello world");
  assert.equal(findActiveSubtitleCue(cues, 2.0, 1500), "");

  const master = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2500000\nhigh.m3u8";
  const parsedMaster = parseHlsMediaPlaylist(master, "https://cdn.example.com/live/master.m3u8");
  assert.equal(parsedMaster.isMaster, true);
  assert.equal(parsedMaster.variantUrl, "https://cdn.example.com/live/high.m3u8");

  const media = "#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:5.5,\nseg1.ts\n#EXTINF:6.0,\nseg2.ts";
  const parsedMedia = parseHlsMediaPlaylist(media, "https://cdn.example.com/live/high.m3u8");
  assert.equal(parsedMedia.isMaster, false);
  assert.equal(parsedMedia.segments.length, 2);
  assert.equal(parsedMedia.segments[0].uri, "https://cdn.example.com/live/seg1.ts");
});

test("Storage validators accept Stalker sources, DVR recordings, and new PlayerSettings fields", () => {
  assert.equal(
    isValidPlaylistSource({
      id: "st-1",
      name: "My Stalker",
      stalker: {
        portalUrl: "http://portal.example.com/portal.php",
        macAddress: "00:1A:79:11:22:33",
      },
      customHeaders: { userAgent: "CustomAgent" },
    }),
    true,
  );
  assert.equal(
    isDvrRecording({
      id: "rec-1",
      channelId: "ch-1",
      channelName: "News",
      title: "Evening Broadcast",
      fileUri: "file:///tmp/rec.ts",
      startedAt: 1000,
      durationSeconds: 120,
      status: "completed",
    }),
    true,
  );

  const settings = parsePlayerSettings(
    JSON.stringify({
      aspectRatioPreset: "21:9",
      vlcNetworkCachingMs: 3000,
      vlcHardwareDecoding: false,
      vlcDeinterlace: true,
      audioDelayMs: -250,
      subtitleDelayMs: 500,
      subtitleFontSize: "large",
      subtitleBackground: "transparent",
      playerBrightness: 0.75,
      epgWatchlistKeywords: ["F1", "News"],
      channelEpgOverrides: { ch1: "g1:sky.1" },
      customGroups: [{ id: "cg1", name: "Sports", channelIds: ["ch1"] }],
      channelOverrides: { ch1: { name: "Custom Name", number: 7 } },
      defaultUserAgent: "MyAgent/2.0",
    }),
  );
  assert.equal(settings.aspectRatioPreset, "21:9");
  assert.equal(settings.vlcNetworkCachingMs, 3000);
  assert.equal(settings.vlcHardwareDecoding, false);
  assert.equal(settings.vlcDeinterlace, true);
  assert.equal(settings.audioDelayMs, -250);
  assert.equal(settings.subtitleDelayMs, 500);
  assert.equal(settings.subtitleFontSize, "large");
  assert.equal(settings.subtitleBackground, "transparent");
  assert.equal(settings.playerBrightness, 0.75);
  assert.deepEqual(settings.epgWatchlistKeywords, ["F1", "News"]);
  assert.deepEqual(settings.channelEpgOverrides, { ch1: "g1:sky.1" });
  assert.equal(settings.customGroups?.length, 1);
  assert.equal(settings.channelOverrides?.ch1.number, 7);
  assert.equal(settings.defaultUserAgent, "MyAgent/2.0");
});
