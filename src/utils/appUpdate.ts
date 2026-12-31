import { withTimeout } from './withTimeout';

export const GITHUB_REPO_OWNER = 'Y-B-Preethishchandra';
export const GITHUB_REPO_NAME = 'wavedeck';
export const GITHUB_LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;

const REQUEST_TIMEOUT_MS = 12_000;

export type UpdatePlatform = 'android' | 'ios' | 'web' | string;

export interface GitHubReleaseAsset {
  name: string;
  browserDownloadUrl: string;
  size: number;
  contentType?: string;
}

export interface GitHubReleaseInfo {
  tagName: string;
  version: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt: string | null;
  assets: GitHubReleaseAsset[];
}

export interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

export interface UpdateCheckResult {
  status: 'upToDate' | 'updateAvailable';
  currentVersion: string;
  release: GitHubReleaseInfo;
  asset: GitHubReleaseAsset | null;
}

/** Strips whitespace and a leading `v`/`V` prefix from a version tag. */
export function normalizeVersionTag(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

/** Parses a SemVer string (allowing 1-3 numeric components, optional prerelease & build metadata). */
export function parseSemVer(raw: string): ParsedSemVer | null {
  const normalized = normalizeVersionTag(raw);
  if (!normalized) return null;

  const withoutBuild = normalized.split('+')[0] ?? '';
  const dashIndex = withoutBuild.indexOf('-');
  const corePart = dashIndex >= 0 ? withoutBuild.slice(0, dashIndex) : withoutBuild;
  const prereleasePart = dashIndex >= 0 ? withoutBuild.slice(dashIndex + 1) : '';

  const coreSegments = corePart.split('.');
  if (coreSegments.length === 0 || coreSegments.length > 3) return null;
  if (coreSegments.some((segment) => !/^\d+$/.test(segment))) return null;

  const major = Number(coreSegments[0]);
  const minor = coreSegments[1] !== undefined ? Number(coreSegments[1]) : 0;
  const patch = coreSegments[2] !== undefined ? Number(coreSegments[2]) : 0;
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }

  const prerelease = prereleasePart
    ? prereleasePart.split('.').filter((part) => part.length > 0)
    : [];

  return { major, minor, patch, prerelease };
}

function comparePrereleaseIdentifiers(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 0;
  if (a.length === 0) return 1;
  if (b.length === 0) return -1;

  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const idA = a[index];
    const idB = b[index];
    if (idA === undefined) return -1;
    if (idB === undefined) return 1;
    if (idA === idB) continue;

    const numA = /^\d+$/.test(idA) ? Number(idA) : null;
    const numB = /^\d+$/.test(idB) ? Number(idB) : null;
    if (numA !== null && numB !== null) {
      return numA > numB ? 1 : -1;
    }
    if (numA !== null) return -1;
    if (numB !== null) return 1;
    return idA > idB ? 1 : -1;
  }
  return 0;
}

/**
 * Compares two version strings (`1` if `a > b`, `-1` if `a < b`, `0` if equal).
 */
export function compareVersions(a: string, b: string): number {
  const parsedA = parseSemVer(a);
  const parsedB = parseSemVer(b);
  if (parsedA && parsedB) {
    if (parsedA.major !== parsedB.major) return parsedA.major > parsedB.major ? 1 : -1;
    if (parsedA.minor !== parsedB.minor) return parsedA.minor > parsedB.minor ? 1 : -1;
    if (parsedA.patch !== parsedB.patch) return parsedA.patch > parsedB.patch ? 1 : -1;
    return comparePrereleaseIdentifiers(parsedA.prerelease, parsedB.prerelease);
  }

  const normA = normalizeVersionTag(a);
  const normB = normalizeVersionTag(b);
  if (normA === normB) return 0;
  return normA > normB ? 1 : -1;
}

/** Picks the best release asset for the target platform (`.apk` on Android, `.ipa` on iOS). */
export function selectReleaseAssetForPlatform(
  assets: GitHubReleaseAsset[],
  platform: UpdatePlatform,
): GitHubReleaseAsset | null {
  if (platform === 'android') {
    const apkAssets = assets.filter((asset) => asset.name.toLowerCase().endsWith('.apk'));
    return (
      apkAssets.find((asset) => asset.name.toLowerCase() === 'wavedeck.apk') ??
      apkAssets[0] ??
      null
    );
  }
  if (platform === 'ios') {
    const ipaAssets = assets.filter((asset) => asset.name.toLowerCase().endsWith('.ipa'));
    return (
      ipaAssets.find((asset) => asset.name.toLowerCase() === 'wavedeck-sidestore.ipa') ??
      ipaAssets[0] ??
      null
    );
  }
  return null;
}

/** Validates and normalizes a GitHub Release API payload. */
export function parseGitHubReleasePayload(payload: unknown): GitHubReleaseInfo {
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('Unexpected response from GitHub Releases.');
  }
  const record = payload as Record<string, unknown>;
  if (record.draft === true) {
    throw new Error('Latest GitHub release is still a draft.');
  }
  const tagName = typeof record.tag_name === 'string' ? record.tag_name.trim() : '';
  if (!tagName) {
    throw new Error('GitHub release is missing a version tag.');
  }

  const rawAssets = Array.isArray(record.assets) ? record.assets : [];
  const assets: GitHubReleaseAsset[] = [];
  for (const item of rawAssets) {
    if (typeof item !== 'object' || item === null) continue;
    const asset = item as Record<string, unknown>;
    const name = typeof asset.name === 'string' ? asset.name.trim() : '';
    const url = typeof asset.browser_download_url === 'string'
      ? asset.browser_download_url.trim()
      : '';
    if (!name || !/^https:\/\//i.test(url)) continue;
    const size =
      typeof asset.size === 'number' && Number.isFinite(asset.size) && asset.size >= 0
        ? asset.size
        : 0;
    const contentType =
      typeof asset.content_type === 'string' ? asset.content_type : undefined;
    assets.push({ name, browserDownloadUrl: url, size, contentType });
  }

  const releaseName = typeof record.name === 'string' && record.name.trim()
    ? record.name.trim()
    : tagName;
  const htmlUrl =
    typeof record.html_url === 'string' && /^https:\/\//i.test(record.html_url)
      ? record.html_url
      : GITHUB_RELEASES_PAGE_URL;

  return {
    tagName,
    version: normalizeVersionTag(tagName),
    name: releaseName,
    body: typeof record.body === 'string' ? record.body.trim() : '',
    htmlUrl,
    publishedAt: typeof record.published_at === 'string' ? record.published_at : null,
    assets,
  };
}

/** Sanitizes a downloaded asset filename into a safe single-segment filename. */
export function sanitizeDownloadFilename(name: string, fallback: string): string {
  const leaf = name.split(/[\\/]/).pop()?.trim() ?? '';
  const cleaned = leaf.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '');
  return cleaned || fallback;
}

/** Formats a byte count for display in update progress UI. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

/** Queries GitHub Releases for the latest WaveDeck release and compares against `currentVersion`. */
export async function checkForGitHubUpdate(
  currentVersion: string,
  platform: UpdatePlatform,
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<UpdateCheckResult> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const onExternalAbort = () => controller?.abort();
  if (options?.signal) {
    if (options.signal.aborted) {
      controller?.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    const response = await withTimeout(
      fetchFn(GITHUB_LATEST_RELEASE_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': `WaveDeck/${normalizeVersionTag(currentVersion) || '1.0.0'}`,
        },
        signal: controller?.signal,
      }),
      timeoutMs,
      'Timed out while checking GitHub for updates.',
      () => controller?.abort(),
    );

    if (response.status === 404) {
      throw new Error('No published GitHub releases were found yet.');
    }
    if (response.status === 403 || response.status === 429) {
      throw new Error('GitHub API rate limit reached. Please try again later.');
    }
    if (!response.ok) {
      throw new Error(`Could not check for updates (HTTP ${response.status}).`);
    }

    const payload: unknown = await response.json();
    const release = parseGitHubReleasePayload(payload);
    const isNewer = compareVersions(release.version, currentVersion) > 0;

    return {
      status: isNewer ? 'updateAvailable' : 'upToDate',
      currentVersion: normalizeVersionTag(currentVersion) || '1.0.0',
      release,
      asset: selectReleaseAssetForPlatform(release.assets, platform),
    };
  } finally {
    options?.signal?.removeEventListener('abort', onExternalAbort);
  }
}
