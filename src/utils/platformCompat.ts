/**
 * Parses a numeric OS version or Android API level from Platform.Version.
 */
export function parseOsVersionNumber(
  platformVersion: string | number | undefined,
): number | null {
  if (typeof platformVersion === 'number') {
    return Number.isFinite(platformVersion) && platformVersion > 0
      ? platformVersion
      : null;
  }
  if (typeof platformVersion === 'string') {
    const match = /^(\d+(?:\.\d+)?)/.exec(platformVersion.trim());
    if (!match) return null;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

/**
 * Returns the Android API level integer when running on Android, or null otherwise.
 */
export function parseAndroidApiLevel(
  platformOs: string,
  platformVersion: string | number | undefined,
): number | null {
  if (platformOs !== 'android') return null;
  const numeric = parseOsVersionNumber(platformVersion);
  return numeric !== null ? Math.floor(numeric) : null;
}

/**
 * Android AudioManager.setCommunicationDevice requires Android 12 (API 31+).
 */
export function supportsAndroidCommunicationDeviceRouting(
  platformOs: string,
  platformVersion: string | number | undefined,
): boolean {
  const apiLevel = parseAndroidApiLevel(platformOs, platformVersion);
  return apiLevel !== null && apiLevel >= 31;
}

/**
 * Android native RenderEffect blur via expo-blur's dimezisBlurViewSdk31Plus
 * only activates on Android 12 (API 31+); iOS and Web handle blur natively or
 * via CSS fallback.
 */
export function supportsNativeBlur(
  platformOs: string,
  platformVersion: string | number | undefined,
): boolean {
  if (platformOs === 'ios' || platformOs === 'web') return true;
  const apiLevel = parseAndroidApiLevel(platformOs, platformVersion);
  return apiLevel !== null && apiLevel >= 31;
}

/**
 * Picture-in-Picture is supported on iOS and Android 8.0+ (API 26+) on non-TV devices.
 */
export function supportsPictureInPicture(
  platformOs: string,
  platformVersion: string | number | undefined,
  isTvDevice = false,
): boolean {
  if (isTvDevice || platformOs === 'web') return false;
  if (platformOs === 'ios') return true;
  const apiLevel = parseAndroidApiLevel(platformOs, platformVersion);
  return apiLevel !== null && apiLevel >= 26;
}

/**
 * Android runtime POST_NOTIFICATIONS permission was introduced in Android 13 (API 33).
 */
export function isAndroidNotificationPermissionPromptRequired(
  platformOs: string,
  platformVersion: string | number | undefined,
): boolean {
  const apiLevel = parseAndroidApiLevel(platformOs, platformVersion);
  return apiLevel !== null && apiLevel >= 33;
}

/**
 * Reads a Blob/File as an ArrayBuffer with a FileReader fallback for older browsers
 * (e.g. Safari < 14, Chrome < 76) that lack Blob.prototype.arrayBuffer().
 */
export function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  const candidate = blob as Blob & { arrayBuffer?: () => Promise<ArrayBuffer> };
  if (typeof candidate.arrayBuffer === 'function') {
    return candidate.arrayBuffer();
  }
  if (typeof FileReader !== 'undefined') {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Could not read file bytes in this browser.'));
        }
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error('Could not read file bytes in this browser.'));
      };
      reader.readAsArrayBuffer(blob);
    });
  }
  if (typeof Response !== 'undefined') {
    return new Response(blob).arrayBuffer();
  }
  return Promise.reject(new Error('Binary file reading is unavailable in this environment.'));
}

/**
 * Reads a Blob/File as UTF-8 text with a FileReader fallback for older browsers
 * that lack Blob.prototype.text().
 */
export function readBlobAsText(blob: Blob): Promise<string> {
  const candidate = blob as Blob & { text?: () => Promise<string> };
  if (typeof candidate.text === 'function') {
    return candidate.text();
  }
  if (typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Could not read text file in this browser.'));
        }
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error('Could not read text file in this browser.'));
      };
      reader.readAsText(blob, 'utf-8');
    });
  }
  if (typeof Response !== 'undefined') {
    return new Response(blob).text();
  }
  return Promise.reject(new Error('Text file reading is unavailable in this environment.'));
}

/**
 * Decodes UTF-8 bytes to a string, falling back to a pure-JS decoder if
 * TextDecoder is unavailable in legacy WebViews or runtimes.
 */
export function decodeUtf8Bytes(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }
  const parts: string[] = [];
  let index = 0;
  while (index < bytes.length) {
    const b0 = bytes[index];
    if (b0 < 0x80) {
      parts.push(String.fromCharCode(b0));
      index += 1;
      continue;
    }
    if ((b0 & 0xe0) === 0xc0 && index + 1 < bytes.length) {
      const b1 = bytes[index + 1];
      if ((b1 & 0xc0) === 0x80) {
        const cp = ((b0 & 0x1f) << 6) | (b1 & 0x3f);
        parts.push(cp >= 0x80 ? String.fromCharCode(cp) : '\uFFFD');
        index += 2;
        continue;
      }
    } else if ((b0 & 0xf0) === 0xe0 && index + 2 < bytes.length) {
      const b1 = bytes[index + 1];
      const b2 = bytes[index + 2];
      if ((b1 & 0xc0) === 0x80 && (b2 & 0xc0) === 0x80) {
        const cp = ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f);
        parts.push(
          cp >= 0x800 && (cp < 0xd800 || cp > 0xdfff)
            ? String.fromCharCode(cp)
            : '\uFFFD',
        );
        index += 3;
        continue;
      }
    } else if ((b0 & 0xf8) === 0xf0 && index + 3 < bytes.length) {
      const b1 = bytes[index + 1];
      const b2 = bytes[index + 2];
      const b3 = bytes[index + 3];
      if ((b1 & 0xc0) === 0x80 && (b2 & 0xc0) === 0x80 && (b3 & 0xc0) === 0x80) {
        const cp =
          ((b0 & 0x07) << 18) |
          ((b1 & 0x3f) << 12) |
          ((b2 & 0x3f) << 6) |
          (b3 & 0x3f);
        if (cp >= 0x10000 && cp <= 0x10ffff) {
          const offset = cp - 0x10000;
          parts.push(
            String.fromCharCode(0xd800 + (offset >> 10), 0xdc00 + (offset & 0x3ff)),
          );
        } else {
          parts.push('\uFFFD');
        }
        index += 4;
        continue;
      }
    }
    parts.push('\uFFFD');
    index += 1;
  }
  return parts.join('');
}

/**
 * Triggers a browser file download safely across older and newer browsers by
 * attaching the anchor to document.body and deferring URL revocation.
 */
export function triggerWebBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('File download is unavailable in this browser environment.');
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  if (document.body) {
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } else {
    anchor.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
