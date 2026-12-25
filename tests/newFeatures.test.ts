import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SMART_PLAYLISTS,
  evaluateSmartPlaylist,
  isSmartPlaylist,
  pickBestDuplicateKeeper,
} from '../src/utils/music/smartPlaylists';
import { isTrack } from '../src/utils/music/musicUtils';
import { parseM3u } from '../src/utils/iptv/playlist';
import {
  buildCatchupUrl,
  buildXtreamChannels,
  buildXtreamXmltvUrl,
  fetchXtreamPlaylistSource,
  fetchXtreamSeriesEpisodes,
} from '../src/utils/iptv/xtream';
import { parseM3uParallel } from '../src/utils/iptv/playlistProcessing';
import {
  BACKUP_SCHEMA_VERSION,
  buildUnifiedBackupPayload,
  parseUnifiedBackupPayload,
} from '../src/utils/backup';
import {
  isValidGuideSource,
  isValidPlaylistSource,
  migrateStoredData,
  SETTINGS_KEY,
} from '../src/services/storage/iptvStorage';
import type { Track } from '../src/types/music';

const makeTrack = (overrides: Partial<Track> = {}): Track => ({
  id: 't1',
  fileName: 'track.mp3',
  title: 'Track Title',
  artist: 'Artist Name',
  uri: 'file:///track.mp3',
  addedAt: 1_700_000_000_000,
  ...overrides,
});

test('isTrack accepts rememberPosition and resumePosition and rejects invalid resume values', () => {
  assert.equal(
    isTrack(makeTrack({ rememberPosition: true, resumePosition: 142.5 })),
    true,
  );
  assert.equal(
    isTrack(makeTrack({ rememberPosition: true, resumePosition: -1 })),
    false,
  );
});

test('evaluateSmartPlaylist filters with AND/OR rules and respects availability', () => {
  const now = 1_700_000_000_000;
  const tracks: Track[] = [
    makeTrack({
      id: 'a',
      title: 'Fast Favorite',
      bpm: 132,
      favorite: true,
      skippedCount: 0,
      playCount: 6,
      genre: 'Electronic',
      addedAt: now - 2 * 86_400_000,
    }),
    makeTrack({
      id: 'b',
      title: 'Slow Unplayed',
      bpm: 85,
      playCount: 0,
      addedAt: now - 30 * 86_400_000,
    }),
    makeTrack({
      id: 'c',
      title: 'Unavailable Gem',
      unavailable: true,
      favorite: true,
      addedAt: now - 86_400_000,
    }),
  ];

  const recent = evaluateSmartPlaylist(DEFAULT_SMART_PLAYLISTS[0], tracks, now);
  assert.deepEqual(
    recent.map((t) => t.id),
    ['a'],
  );

  const unplayed = evaluateSmartPlaylist(DEFAULT_SMART_PLAYLISTS[1], tracks, now);
  assert.deepEqual(
    unplayed.map((t) => t.id),
    ['b'],
  );

  const custom = {
    id: 'custom-1',
    name: 'Electronic or Unplayed',
    matchAll: false,
    rules: [
      { field: 'genre' as const, value: 'electro' },
      { field: 'unplayed' as const, value: true },
    ],
    createdAt: now,
    updatedAt: now,
  };
  assert.equal(isSmartPlaylist(custom), true);
  assert.deepEqual(
    evaluateSmartPlaylist(custom, tracks, now).map((t) => t.id),
    ['a', 'b'],
  );
});

test('pickBestDuplicateKeeper prioritizes available, favorite, and higher-play versions', () => {
  const keeper = pickBestDuplicateKeeper([
    makeTrack({ id: '1', playCount: 2, favorite: false, addedAt: 100 }),
    makeTrack({ id: '2', playCount: 8, favorite: true, addedAt: 200 }),
    makeTrack({ id: '3', playCount: 99, favorite: true, unavailable: true, addedAt: 50 }),
  ]);
  assert.equal(keeper.id, '2');
});

test('M3U parser extracts catchup templates and VOD/Series media types', () => {
  const m3u = `#EXTM3U
#EXTINF:-1 tvg-id="bbc1" catchup="default" catchup-days="7" catchup-source="https://cdn.example.com/archive/{utc}/{duration}.m3u8" group-title="UK",BBC One
https://cdn.example.com/live/bbc1.m3u8
#EXTINF:-1 group-title="Cinema",Example Movie
https://cdn.example.com/movie/user/pass/999.mp4`;

  const channels = parseM3u(m3u, 'src1');
  assert.equal(channels.length, 2);
  assert.equal(channels[0].catchup?.days, 7);
  assert.equal(channels[0].catchup?.mode, 'default');
  assert.equal(channels[1].mediaType, 'vod');

  const url = buildCatchupUrl(channels[0], 1_700_000_000_000, 1_700_000_180_000);
  assert.equal(
    url,
    'https://cdn.example.com/archive/1700000000/180.m3u8',
  );
});

test('Xtream builders generate Live, VOD, Series, XMLTV, and timeshift catchup URLs', () => {
  const creds = {
    serverUrl: 'https://xtream.example.com:8443/',
    username: 'alice',
    password: 'secret',
  };
  assert.equal(
    buildXtreamXmltvUrl(creds),
    'https://xtream.example.com:8443/xmltv.php?username=alice&password=secret',
  );

  const parsed = buildXtreamChannels('xt-1', creds, {
    liveCategories: [{ category_id: '1', category_name: 'News' }],
    liveStreams: [
      {
        stream_id: 101,
        name: 'News 24',
        category_id: '1',
        epg_channel_id: 'news24',
        tv_archive: 1,
        tv_archive_duration: 5,
      },
    ],
    vodStreams: [{ stream_id: 202, name: 'Feature Film', container_extension: 'mkv' }],
    seriesList: [{ series_id: 303, name: 'Drama Show' }],
  });

  assert.equal(parsed.channels.length, 3);
  assert.equal(parsed.channels[0].mediaType, 'live');
  assert.equal(parsed.channels[0].catchup?.days, 5);
  assert.equal(parsed.channels[1].mediaType, 'vod');
  assert.equal(parsed.channels[2].mediaType, 'series');
  assert.equal(parsed.channels[2].seriesId, '303');

  const timeshiftUrl = buildCatchupUrl(
    parsed.channels[0],
    1_700_000_000_000,
    1_700_003_600_000,
    creds,
  );
  assert.ok(timeshiftUrl?.includes('/timeshift/alice/secret/60/'));
});

test('Unified App Backup v2 preserves Music, Smart Playlists, App Settings, and IPTV without cachedContents', () => {
  const payload = buildUnifiedBackupPayload({
    tracks: [{ id: 't1', fileName: 'song.mp3', favorite: true, rememberPosition: true, resumePosition: 33 }],
    playlists: [{ id: 'p1', name: 'Road', trackIds: ['t1'], createdAt: 1, updatedAt: 2 }],
    smartPlaylists: [
      {
        id: 'sp1',
        name: 'Jazz',
        matchAll: true,
        rules: [{ field: 'genre', value: 'Jazz' }],
        createdAt: 1,
        updatedAt: 2,
      },
      ...DEFAULT_SMART_PLAYLISTS,
    ],
    customEqPresets: [],
    appSettings: {
      themePreference: 'dark',
      skipIntervalSeconds: 30,
      visualizerEnabled: true,
    },
    iptv: {
      sources: [
        {
          id: 's1',
          name: 'Main IPTV',
          url: 'https://example.com/list.m3u',
          cachedContents: '#EXTM3U ... huge blob ...',
          cachedAt: 999,
        },
      ],
      guides: [{ id: 'g1', name: 'EPG', url: 'https://example.com/epg.xml', cachedContents: '<tv/>' }],
      favoriteChannelIds: ['ch1'],
      settings: migrateStoredData({
        [SETTINGS_KEY]: JSON.stringify({
          vodResumePositions: { vod1: 420 },
          showStreamDiagnostics: true,
        }),
      }).settings,
      reminders: [],
    },
  });

  assert.equal(payload.version, BACKUP_SCHEMA_VERSION);
  assert.equal(payload.smartPlaylists?.length, 1);
  assert.equal(payload.iptv?.sources[0].cachedContents, undefined);

  const parsed = parseUnifiedBackupPayload(JSON.stringify(payload));
  assert.equal(parsed.appSettings?.skipIntervalSeconds, 30);
  assert.equal(parsed.appSettings?.visualizerEnabled, true);
  assert.equal(parsed.iptv?.settings.vodResumePositions?.vod1, 420);
  assert.equal(parsed.iptv?.settings.showStreamDiagnostics, true);
});

test('buildUnifiedBackupPayload supports Xtream password redaction and rejects invalid IPTV entries on parse', () => {
  const payload = buildUnifiedBackupPayload({
    tracks: [],
    playlists: [],
    smartPlaylists: [],
    customEqPresets: [],
    appSettings: {},
    iptv: {
      sources: [
        {
          id: 'xt-1',
          name: 'Xtream',
          xtream: { serverUrl: 'https://xt.example.com', username: 'alice', password: 'secret' },
        },
      ],
      guides: [],
      favoriteChannelIds: [],
      settings: migrateStoredData({}).settings,
      reminders: [],
    },
    includeXtreamCredentials: false,
  });
  assert.equal(payload.iptv?.sources[0].xtream?.password, '');

  const parsed = parseUnifiedBackupPayload(
    JSON.stringify({
      version: 2,
      iptv: {
        sources: [
          { id: '', name: 'Blank ID' },
          { id: 'bad-url', name: 'Bad URL', url: 'javascript:alert(1)' },
          { id: 'good', name: 'Valid Source', url: 'https://example.com/list.m3u' },
        ],
        guides: [
          { id: '   ', name: 'Whitespace' },
          { id: 'g-ok', name: 'Guide', url: 'https://example.com/epg.xml' },
        ],
      },
    }),
  );
  assert.deepEqual(
    parsed.iptv?.sources.map((item) => item.id),
    ['good'],
  );
  assert.deepEqual(
    parsed.iptv?.guides.map((item) => item.id),
    ['g-ok'],
  );
});

test('fetchXtreamPlaylistSource surfaces stream network errors and fetchXtreamSeriesEpisodes preserves 0 specials', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (!url.includes('action=')) {
        return new Response(JSON.stringify({ user_info: { auth: 1 } }), { status: 200 });
      }
      return new Response('Gateway Error', { status: 502 });
    }) as typeof fetch;

    await assert.rejects(
      fetchXtreamPlaylistSource({
        id: 'xt-fail',
        name: 'Failing Xtream',
        xtream: { serverUrl: 'https://xt.example.com', username: 'u', password: 'p' },
      }),
      /HTTP 502/,
    );

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          episodes: {
            '0': [
              { id: 77, season: 0, episode_num: 0, title: 'Pilot Special', container_extension: 'mkv' },
            ],
          },
        }),
        { status: 200 },
      )) as typeof fetch;

    const episodes = await fetchXtreamSeriesEpisodes(
      { serverUrl: 'https://xt.example.com', username: 'u', password: 'p' },
      '10',
    );
    assert.equal(episodes.length, 1);
    assert.equal(episodes[0].season, 0);
    assert.equal(episodes[0].episodeNum, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('parseM3uParallel parses large yielding playlists without dropping entries', async () => {
  const chunk =
    '#EXTINF:-1 group-title="Test",Channel\nhttps://example.com/live/stream.m3u8\n';
  const large = `#EXTM3U\n${chunk.repeat(2400)}`;
  assert.ok(large.length > 150_000);
  const parsed = await parseM3uParallel(large, 'large-src');
  assert.equal(parsed.channels.length, 2400);
});

test('Xtream skips missing IDs, gates catchup on tv_archive, and storage validates guide/source locators', () => {
  const creds = {
    serverUrl: 'https://xtream.example.com',
    username: 'alice',
    password: 'secret',
  };
  const parsed = buildXtreamChannels('xt-2', creds, {
    liveStreams: [
      { name: 'Missing Id Stream', stream_id: undefined as unknown as number },
      { stream_id: 55, name: 'No Archive Channel', tv_archive: 0 },
    ],
    vodStreams: [{ name: 'Missing Id Movie', stream_id: null as unknown as number }],
    seriesList: [{ name: 'Missing Id Series', series_id: undefined as unknown as number }],
  });

  assert.equal(parsed.channels.length, 1);
  assert.equal(parsed.channels[0].streamId, '55');
  assert.equal(parsed.channels[0].catchup, undefined);
  assert.equal(
    buildCatchupUrl(parsed.channels[0], 1_700_000_000_000, 1_700_000_600_000, creds),
    null,
  );

  assert.equal(isValidPlaylistSource({ id: 's1', name: 'Empty' }), false);
  assert.equal(isValidGuideSource({ id: 'g1', name: 'Empty' }), false);
  assert.equal(
    isValidGuideSource({
      id: 'g2',
      name: 'Guide With Xtream',
      url: 'https://example.com/epg.xml',
      xtream: creds,
    }),
    false,
  );
  assert.equal(
    isValidGuideSource({ id: 'g3', name: 'Valid EPG', url: 'https://example.com/epg.xml' }),
    true,
  );
});

test('backup parser supports backward (v1/stringified) and forward (v3+) compatibility', () => {
  const v1 = parseUnifiedBackupPayload(JSON.stringify({ version: 1, tracks: [{ id: 't1' }] }));
  assert.equal(v1.version, 1);
  assert.equal(v1.fromNewerVersion, undefined);

  const stringV2 = parseUnifiedBackupPayload(JSON.stringify({ version: '2', playlists: [] }));
  assert.equal(stringV2.version, 2);
  assert.equal(stringV2.fromNewerVersion, undefined);

  const futureBackup = parseUnifiedBackupPayload(
    JSON.stringify({
      version: 5,
      futureTopLevelSection: { enabled: true },
      appSettings: { themePreference: 'light', futureOption: 42 },
      iptv: {
        sources: [{ id: 's1', name: 'Live', url: 'https://example.com/live.m3u' }],
        guides: [],
        favoriteChannelIds: ['ch1'],
        settings: { theme: 'dark', futureIptvSetting: 'xyz' },
        reminders: [],
      },
    }),
  );
  assert.equal(futureBackup.version, 5);
  assert.equal(futureBackup.fromNewerVersion, true);
  assert.equal(futureBackup.appSettings?.themePreference, 'light');
  assert.equal(futureBackup.iptv?.sources.length, 1);

  assert.throws(
    () => parseUnifiedBackupPayload(JSON.stringify({ version: 0 })),
    /unsupported WaveDeck backup version/,
  );
  assert.throws(
    () => parseUnifiedBackupPayload(JSON.stringify({ version: 'invalid' })),
    /unsupported WaveDeck backup version/,
  );
});

test('smart playlist validator and evaluator preserve forward compatibility for unknown future rule fields', () => {
  const futureSmart = {
    id: 'sp-future',
    name: 'Future Rule Playlist',
    matchAll: false,
    rules: [
      { field: 'favorite', value: true },
      { field: 'futureTempoCategory', value: 'upbeat' },
    ],
    createdAt: 1,
    updatedAt: 2,
  };
  assert.equal(isSmartPlaylist(futureSmart), true);
  const tracks: Track[] = [makeTrack({ id: 'fav', favorite: true }), makeTrack({ id: 'plain' })];
  const matched = evaluateSmartPlaylist(futureSmart as never, tracks);
  assert.deepEqual(
    matched.map((t) => t.id),
    ['fav'],
  );
});
