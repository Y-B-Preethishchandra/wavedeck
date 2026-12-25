import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeUtf8Bytes,
  isAndroidNotificationPermissionPromptRequired,
  parseAndroidApiLevel,
  parseOsVersionNumber,
  readBlobAsArrayBuffer,
  readBlobAsText,
  supportsAndroidCommunicationDeviceRouting,
  supportsNativeBlur,
  supportsPictureInPicture,
} from '../src/utils/platformCompat';

test('parses OS version numbers and Android API levels across platforms', () => {
  assert.equal(parseOsVersionNumber(24), 24);
  assert.equal(parseOsVersionNumber('16.4'), 16.4);
  assert.equal(parseOsVersionNumber('18.2.1'), 18.2);
  assert.equal(parseOsVersionNumber(undefined), null);
  assert.equal(parseOsVersionNumber('invalid'), null);

  assert.equal(parseAndroidApiLevel('android', 24), 24);
  assert.equal(parseAndroidApiLevel('android', 36), 36);
  assert.equal(parseAndroidApiLevel('ios', '16.4'), null);
  assert.equal(parseAndroidApiLevel('web', 1), null);
});

test('gates Android OS capabilities accurately for older and newer versions', () => {
  // Android 7.0 (API 24) and 7.1 (API 25)
  assert.equal(supportsAndroidCommunicationDeviceRouting('android', 24), false);
  assert.equal(supportsNativeBlur('android', 24), false);
  assert.equal(supportsPictureInPicture('android', 24, false), false);
  assert.equal(isAndroidNotificationPermissionPromptRequired('android', 24), false);

  // Android 8.0 (API 26) - 11 (API 30)
  assert.equal(supportsPictureInPicture('android', 26, false), true);
  assert.equal(supportsPictureInPicture('android', 26, true), false);
  assert.equal(supportsNativeBlur('android', 30), false);
  assert.equal(supportsAndroidCommunicationDeviceRouting('android', 30), false);

  // Android 12 (API 31) and 13+ (API 33+)
  assert.equal(supportsNativeBlur('android', 31), true);
  assert.equal(supportsAndroidCommunicationDeviceRouting('android', 31), true);
  assert.equal(isAndroidNotificationPermissionPromptRequired('android', 32), false);
  assert.equal(isAndroidNotificationPermissionPromptRequired('android', 33), true);

  // iOS & Web
  assert.equal(supportsNativeBlur('ios', '16.4'), true);
  assert.equal(supportsNativeBlur('web', undefined), true);
  assert.equal(supportsPictureInPicture('ios', '16.4', false), true);
  assert.equal(supportsPictureInPicture('web', undefined, false), false);
  assert.equal(supportsAndroidCommunicationDeviceRouting('ios', '18.0'), false);
});

test('readBlobAsArrayBuffer and readBlobAsText fall back cleanly for older browsers', async () => {
  const originalFileReader = globalThis.FileReader;
  try {
    const modernBlob = new Blob(['WaveDeck UTF-8 ♫'], { type: 'text/plain' });
    assert.equal(await readBlobAsText(modernBlob), 'WaveDeck UTF-8 ♫');
    const modernBuf = await readBlobAsArrayBuffer(modernBlob);
    assert.equal(decodeUtf8Bytes(new Uint8Array(modernBuf)), 'WaveDeck UTF-8 ♫');

    // Simulate older browser Blob lacking .text() and .arrayBuffer()
    class MockFileReader {
      result: string | ArrayBuffer | null = null;
      error: Error | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsText() {
        this.result = 'Legacy browser text';
        this.onload?.();
      }
      readAsArrayBuffer() {
        this.result = new Uint8Array([65, 66, 67]).buffer;
        this.onload?.();
      }
    }
    globalThis.FileReader = MockFileReader as unknown as typeof FileReader;

    const legacyBlob = {} as Blob;
    assert.equal(await readBlobAsText(legacyBlob), 'Legacy browser text');
    const legacyBuf = await readBlobAsArrayBuffer(legacyBlob);
    assert.deepEqual([...new Uint8Array(legacyBuf)], [65, 66, 67]);
  } finally {
    globalThis.FileReader = originalFileReader;
  }
});

test('decodeUtf8Bytes decodes multi-byte UTF-8 even without global TextDecoder', () => {
  const originalTextDecoder = globalThis.TextDecoder;
  try {
    const sample = 'Café 日本語 🎵';
    const encoded = new TextEncoder().encode(sample);
    assert.equal(decodeUtf8Bytes(encoded), sample);

    // Disable TextDecoder to verify pure-JS UTF-8 fallback
    (globalThis as { TextDecoder?: typeof TextDecoder }).TextDecoder = undefined;
    assert.equal(decodeUtf8Bytes(encoded), sample);
    assert.equal(decodeUtf8Bytes(new Uint8Array([0xff, 0x41])), '\uFFFDA');
  } finally {
    globalThis.TextDecoder = originalTextDecoder;
  }
});
