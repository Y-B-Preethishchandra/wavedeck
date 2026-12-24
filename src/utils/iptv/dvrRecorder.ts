import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { parseHlsMediaPlaylist } from "./hlsParser";

export { parseHlsMediaPlaylist };

export function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 64) || "stream";
}

export function getDvrRecordingsDir(): Directory {
  const dir = new Directory(Paths.document, "wavedeck-recordings");
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getSnapshotsDir(): Directory {
  const dir = new Directory(Paths.document, "wavedeck-captures");
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export async function saveTextExportFile(
  filename: string,
  contents: string,
  mimeType = "audio/x-mpegurl",
): Promise<{ savedUri?: string; downloadedOnWeb: boolean }> {
  if (Platform.OS === "web") {
    if (typeof document !== "undefined" && typeof Blob !== "undefined") {
      const blob = new Blob([contents], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { downloadedOnWeb: true };
    }
    throw new Error("File download is unavailable in this browser environment.");
  }

  const exportsDir = new Directory(Paths.document, "wavedeck-exports");
  if (!exportsDir.exists) {
    exportsDir.create({ intermediates: true, idempotent: true });
  }
  const file = new File(exportsDir, filename);
  if (!file.exists) {
    file.create({ overwrite: true, intermediates: true });
  }
  await file.write(contents);
  return { savedUri: file.uri, downloadedOnWeb: false };
}

export type HlsRecorderHandle = {
  stop: () => Promise<{ fileUri: string; sizeBytes: number; durationSeconds: number }>;
};

export async function startHlsDvrRecording({
  streamUrl,
  headers,
  filenameBase,
  onProgress,
  onError,
}: {
  streamUrl: string;
  headers?: Record<string, string>;
  filenameBase: string;
  onProgress?: (durationSeconds: number, sizeBytes: number) => void;
  onError?: (message: string) => void;
}): Promise<HlsRecorderHandle> {
  let stopped = false;
  const controller = new AbortController();
  const seenUris = new Set<string>();
  const startedAt = Date.now();
  let totalBytes = 0;
  let totalDurationSec = 0;

  let activeManifestUrl = streamUrl;
  const webChunks: Uint8Array[] = [];
  let nativeFile: File | null = null;
  let nativeHandle: ReturnType<File["open"]> | null = null;

  if (Platform.OS !== "web") {
    const dir = getDvrRecordingsDir();
    nativeFile = new File(dir, `${sanitizeFilename(filenameBase)}_${startedAt}.ts`);
    if (!nativeFile.exists) {
      nativeFile.create({ overwrite: true, intermediates: true });
    }
    nativeHandle = nativeFile.open();
  }

  const loop = async () => {
    try {
      while (!stopped) {
        const res = await fetch(activeManifestUrl, {
          headers,
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`Stream server returned HTTP ${res.status}.`);
        }
        const text = await res.text();
        if (!text.includes("#EXTM3U")) {
          // Direct progressive stream: read response body bytes directly
          const buf = new Uint8Array(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
          if (buf.byteLength > 0) {
            if (nativeHandle) await nativeHandle.writeBytes(buf);
            else webChunks.push(buf);
            totalBytes += buf.byteLength;
            totalDurationSec = Math.round((Date.now() - startedAt) / 1000);
            onProgress?.(totalDurationSec, totalBytes);
          }
          break;
        }

        const parsed = parseHlsMediaPlaylist(text, activeManifestUrl);
        if (parsed.isMaster && parsed.variantUrl) {
          activeManifestUrl = parsed.variantUrl;
          continue;
        }

        for (const seg of parsed.segments) {
          if (stopped) break;
          if (seenUris.has(seg.uri)) continue;
          seenUris.add(seg.uri);
          if (seenUris.size > 400) {
            const first = seenUris.values().next().value;
            if (first) seenUris.delete(first);
          }
          try {
            const segRes = await fetch(seg.uri, {
              headers,
              signal: controller.signal,
            });
            if (!segRes.ok) continue;
            const bytes = new Uint8Array(await segRes.arrayBuffer());
            if (bytes.byteLength === 0) continue;
            if (nativeHandle) {
              await nativeHandle.writeBytes(bytes);
            } else {
              webChunks.push(bytes);
            }
            totalBytes += bytes.byteLength;
            totalDurationSec += Math.round(seg.duration);
            onProgress?.(totalDurationSec, totalBytes);
          } catch {
            if (stopped) break;
          }
        }

        if (stopped) break;
        const waitMs = Math.max(1200, Math.min(6000, Math.round(parsed.targetDurationSec * 500)));
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    } catch (err) {
      if (!stopped) {
        onError?.(err instanceof Error ? err.message : "DVR recording failed.");
      }
    }
  };

  const loopPromise = loop();

  return {
    stop: async () => {
      stopped = true;
      controller.abort();
      await loopPromise.catch(() => undefined);
      if (nativeHandle) {
        try {
          nativeHandle.close();
        } catch {
          // ignore close errors
        }
      }
      if (Platform.OS === "web") {
        let webUri = "";
        if (webChunks.length > 0 && typeof Blob !== "undefined") {
          const merged = new Uint8Array(totalBytes);
          let offset = 0;
          for (const chunk of webChunks) {
            merged.set(chunk, offset);
            offset += chunk.byteLength;
          }
          const blob = new Blob([merged], { type: "video/mp2t" });
          webUri = URL.createObjectURL(blob);
          if (typeof document !== "undefined") {
            const anchor = document.createElement("a");
            anchor.href = webUri;
            anchor.download = `${sanitizeFilename(filenameBase)}_${startedAt}.ts`;
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);
          }
        }
        return {
          fileUri: webUri,
          sizeBytes: totalBytes,
          durationSeconds: Math.max(1, totalDurationSec || Math.round((Date.now() - startedAt) / 1000)),
        };
      }
      return {
        fileUri: nativeFile?.uri ?? "",
        sizeBytes: totalBytes,
        durationSeconds: Math.max(1, totalDurationSec || Math.round((Date.now() - startedAt) / 1000)),
      };
    },
  };
}
