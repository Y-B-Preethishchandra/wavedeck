import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkForGitHubUpdate,
  compareVersions,
  formatBytes,
  isUpdatePackageFilename,
  normalizeVersionTag,
  parseGitHubReleasePayload,
  parseSemVer,
  sanitizeDownloadFilename,
  selectReleaseAssetForPlatform,
} from '../src/utils/appUpdate';

test('normalizeVersionTag and parseSemVer handle standard and prefixed versions', () => {
  assert.equal(normalizeVersionTag(' v1.2.3 '), '1.2.3');
  assert.equal(normalizeVersionTag('V2.0.0-beta.1'), '2.0.0-beta.1');

  assert.deepEqual(parseSemVer('v1.2.3'), {
    major: 1,
    minor: 2,
    patch: 3,
    prerelease: [],
    buildNumber: 0,
  });
  assert.deepEqual(parseSemVer('1.4'), {
    major: 1,
    minor: 4,
    patch: 0,
    prerelease: [],
    buildNumber: 0,
  });
  assert.deepEqual(parseSemVer('v1.0.0-build.4'), {
    major: 1,
    minor: 0,
    patch: 0,
    prerelease: [],
    buildNumber: 4,
  });
  assert.deepEqual(parseSemVer('v2.1.0-rc.2+build.99'), {
    major: 2,
    minor: 1,
    patch: 0,
    prerelease: ['rc', '2'],
    buildNumber: 99,
  });
  assert.equal(parseSemVer(''), null);
  assert.equal(parseSemVer('v1.2.3.4'), null);
  assert.equal(parseSemVer('release-latest'), null);
});

test('compareVersions compares semantic versions and prereleases accurately', () => {
  assert.equal(compareVersions('v1.0.1', '1.0.0'), 1);
  assert.equal(compareVersions('v1.10.0', '1.2.0'), 1);
  assert.equal(compareVersions('v2.0.0', '1.99.99'), 1);
  assert.equal(compareVersions('v1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.0', 'v1.0.1'), -1);

  // Prerelease precedence per SemVer 2.0.0
  assert.equal(compareVersions('1.0.0', '1.0.0-beta.1'), 1);
  assert.equal(compareVersions('1.0.0-beta.1', '1.0.0'), -1);
  assert.equal(compareVersions('1.0.0-beta.2', '1.0.0-beta.10'), -1);
  assert.equal(compareVersions('1.0.1-alpha.1', '1.0.0'), 1);

  // CI -build.<N> post-release build increments
  assert.equal(compareVersions('v1.0.0-build.4', '1.0.0'), 1);
  assert.equal(compareVersions('v1.0.0-build.4', 'v1.0.0-build.3'), 1);
  assert.equal(compareVersions('v1.0.0-build.10', 'v1.0.0-build.4'), 1);
  assert.equal(compareVersions('v1.0.0-build.4', 'v1.0.0-build.4'), 0);
  assert.equal(compareVersions('v1.0.1', 'v1.0.0-build.4'), 1);
  assert.equal(compareVersions('v1.0.0-beta.1', '1.0.0-build.4'), -1);
});

test('selectReleaseAssetForPlatform chooses APK for Android and IPA for iOS', () => {
  const assets = [
    {
      name: 'WaveDeck-debug.apk',
      browserDownloadUrl: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/download/v1.0.1/WaveDeck-debug.apk',
      size: 1000,
    },
    {
      name: 'WaveDeck.apk',
      browserDownloadUrl: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/download/v1.0.1/WaveDeck.apk',
      size: 2000,
    },
    {
      name: 'WaveDeck-SideStore.ipa',
      browserDownloadUrl: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/download/v1.0.1/WaveDeck-SideStore.ipa',
      size: 3000,
    },
  ];

  assert.equal(selectReleaseAssetForPlatform(assets, 'android')?.name, 'WaveDeck.apk');
  assert.equal(selectReleaseAssetForPlatform(assets, 'ios')?.name, 'WaveDeck-SideStore.ipa');
  assert.equal(selectReleaseAssetForPlatform(assets, 'web'), null);

  const fallbackAssets = [
    {
      name: 'custom-build.apk',
      browserDownloadUrl: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/download/v1.0.1/custom-build.apk',
      size: 1500,
    },
    {
      name: 'custom-ios.ipa',
      browserDownloadUrl: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/download/v1.0.1/custom-ios.ipa',
      size: 2500,
    },
  ];
  assert.equal(selectReleaseAssetForPlatform(fallbackAssets, 'android')?.name, 'custom-build.apk');
  assert.equal(selectReleaseAssetForPlatform(fallbackAssets, 'ios')?.name, 'custom-ios.ipa');
  assert.equal(selectReleaseAssetForPlatform([], 'android'), null);
});

test('parseGitHubReleasePayload validates release structure and filters unsafe asset URLs', () => {
  const parsed = parseGitHubReleasePayload({
    tag_name: 'v1.2.0',
    name: 'WaveDeck v1.2.0',
    body: '  Bug fixes and improvements  ',
    html_url: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/tag/v1.2.0',
    published_at: '2026-12-30T10:00:00Z',
    draft: false,
    assets: [
      {
        name: 'WaveDeck.apk',
        browser_download_url: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/download/v1.2.0/WaveDeck.apk',
        size: 45_000_000,
        content_type: 'application/vnd.android.package-archive',
      },
      {
        name: 'insecure.apk',
        browser_download_url: 'http://example.com/insecure.apk',
        size: 123,
      },
    ],
  });

  assert.equal(parsed.tagName, 'v1.2.0');
  assert.equal(parsed.version, '1.2.0');
  assert.equal(parsed.body, 'Bug fixes and improvements');
  assert.equal(parsed.assets.length, 1);
  assert.equal(parsed.assets[0]?.name, 'WaveDeck.apk');

  assert.throws(
    () => parseGitHubReleasePayload({ tag_name: 'v1.2.0', draft: true }),
    /draft/i,
  );
  assert.throws(
    () => parseGitHubReleasePayload({ name: 'Missing tag' }),
    /tag/i,
  );
});

test('sanitizeDownloadFilename, isUpdatePackageFilename, and formatBytes produce clean output', () => {
  assert.equal(sanitizeDownloadFilename('../../WaveDeck.apk', 'fallback.apk'), 'WaveDeck.apk');
  assert.equal(sanitizeDownloadFilename('..', 'fallback.ipa'), 'fallback.ipa');
  assert.equal(sanitizeDownloadFilename('WaveDeck SideStore.ipa', 'fallback.ipa'), 'WaveDeck_SideStore.ipa');

  assert.equal(isUpdatePackageFilename('WaveDeck.apk', 'android'), true);
  assert.equal(isUpdatePackageFilename('WaveDeck-1.0.0.APK', 'android'), true);
  assert.equal(isUpdatePackageFilename('WaveDeck-SideStore.ipa', 'android'), false);
  assert.equal(isUpdatePackageFilename('WaveDeck-SideStore.ipa', 'ios'), true);
  assert.equal(isUpdatePackageFilename('WaveDeck.apk', 'ios'), false);
  assert.equal(isUpdatePackageFilename('WaveDeck.apk', 'web'), false);

  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(1023.95 * 1024), '1.0 MB');
  assert.equal(formatBytes(25 * 1024 * 1024), '25.0 MB');
  assert.equal(formatBytes(308_132_775), '293.9 MB');
  assert.equal(formatBytes(1.5 * 1024 * 1024 * 1024), '1.50 GB');
});

test('checkForGitHubUpdate detects newer release, up-to-date state, and HTTP errors', async () => {
  const releaseJson = {
    tag_name: 'v1.1.0',
    name: 'WaveDeck v1.1.0',
    body: 'Added update checker',
    html_url: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/tag/v1.1.0',
    published_at: '2026-12-30T10:00:00Z',
    draft: false,
    assets: [
      {
        name: 'WaveDeck.apk',
        browser_download_url: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/download/v1.1.0/WaveDeck.apk',
        size: 52_428_800,
      },
      {
        name: 'WaveDeck-SideStore.ipa',
        browser_download_url: 'https://github.com/Y-B-Preethishchandra/wavedeck/releases/download/v1.1.0/WaveDeck-SideStore.ipa',
        size: 31_457_280,
      },
    ],
  };

  const mockFetchOk = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => releaseJson,
    }) as Response) as typeof fetch;

  const androidUpdate = await checkForGitHubUpdate('1.0.0', 'android', {
    fetchImpl: mockFetchOk,
  });
  assert.equal(androidUpdate.status, 'updateAvailable');
  assert.equal(androidUpdate.asset?.name, 'WaveDeck.apk');

  const iosUpdate = await checkForGitHubUpdate('1.0.0', 'ios', {
    fetchImpl: mockFetchOk,
  });
  assert.equal(iosUpdate.status, 'updateAvailable');
  assert.equal(iosUpdate.asset?.name, 'WaveDeck-SideStore.ipa');

  const upToDate = await checkForGitHubUpdate('1.1.0', 'android', {
    fetchImpl: mockFetchOk,
  });
  assert.equal(upToDate.status, 'upToDate');

  const mockFetchBuildTag = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        ...releaseJson,
        tag_name: 'v1.0.0-build.4',
        name: 'WaveDeck v1.0.0-build.4',
      }),
    }) as Response) as typeof fetch;

  const buildUpdateFromBase = await checkForGitHubUpdate('1.0.0', 'android', {
    fetchImpl: mockFetchBuildTag,
  });
  assert.equal(buildUpdateFromBase.status, 'updateAvailable');
  assert.equal(buildUpdateFromBase.asset?.name, 'WaveDeck.apk');

  const buildUpdateFromPrevBuild = await checkForGitHubUpdate('1.0.0-build.3', 'android', {
    fetchImpl: mockFetchBuildTag,
  });
  assert.equal(buildUpdateFromPrevBuild.status, 'updateAvailable');

  const buildSameVersion = await checkForGitHubUpdate('1.0.0-build.4', 'android', {
    fetchImpl: mockFetchBuildTag,
  });
  assert.equal(buildSameVersion.status, 'upToDate');

  const mockFetchFallbackReleaseList = (async (url: string | URL | Request) => {
    const urlStr = typeof url === 'string' ? url : url.toString();
    if (urlStr.endsWith('/releases/latest')) {
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }
    return { ok: true, status: 200, json: async () => [releaseJson] } as Response;
  }) as typeof fetch;
  const fallbackUpdate = await checkForGitHubUpdate('1.0.0', 'android', {
    fetchImpl: mockFetchFallbackReleaseList,
  });
  assert.equal(fallbackUpdate.status, 'updateAvailable');

  const mockFetch404 = (async () =>
    ({
      ok: false,
      status: 404,
      json: async () => ({}),
    }) as Response) as typeof fetch;
  await assert.rejects(
    () => checkForGitHubUpdate('1.0.0', 'android', { fetchImpl: mockFetch404 }),
    /No published GitHub releases/i,
  );

  const mockFetch403 = (async () =>
    ({
      ok: false,
      status: 403,
      json: async () => ({}),
    }) as Response) as typeof fetch;
  await assert.rejects(
    () => checkForGitHubUpdate('1.0.0', 'android', { fetchImpl: mockFetch403 }),
    /rate limit/i,
  );
});
