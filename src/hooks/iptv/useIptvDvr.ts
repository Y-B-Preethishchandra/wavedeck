import AsyncStorage from "@react-native-async-storage/async-storage";
import { File } from "expo-file-system";
import { type MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import type { VlcStreamPlayerHandle } from "../../components/iptv/VlcStreamPlayer.types";
import { analyzeLocalDvrRecording } from "../../services/iptvAi/dvrAudioAi";
import {
  type DvrRecording,
  isDvrRecording,
  RECORDINGS_KEY,
} from "../../services/storage/iptvStorage";
import { readPersistentValue, writePersistentValue } from "../../services/storage/persistentStorage";
import {
  getDvrRecordingsDir,
  getSnapshotsDir,
  type HlsRecorderHandle,
  sanitizeFilename,
  startHlsDvrRecording,
} from "../../utils/iptv/dvrRecorder";
import type { Programme } from "../../utils/iptv/guide";
import type { Channel, PlaylistSource } from "../../utils/iptv/playlist";
import { createIptvId, resolveChannelHeaders } from "../../utils/iptv/videoSource";

export function useIptvDvr({
  accessibleChannels,
  sources,
  defaultUserAgent,
  setNotice,
  setError,
}: {
  accessibleChannels: readonly Channel[];
  sources: readonly PlaylistSource[];
  defaultUserAgent?: string;
  setNotice: (msg: string) => void;
  setError: (msg: string) => void;
}) {
  const [recordings, setRecordings] = useState<DvrRecording[]>([]);
  const recordingsRef = useRef<DvrRecording[]>([]);
  const writeQueueRef = useRef(Promise.resolve());
  const activeRecordingIdRef = useRef<string | null>(null);
  const lastVlcRecordingIdRef = useRef<string | null>(null);
  const activeRecorderRef = useRef<{
    mode: "hls" | "vlc";
    hlsHandle?: HlsRecorderHandle;
    vlcHandle?: VlcStreamPlayerHandle | null;
    startedAt: number;
    stopTimer?: ReturnType<typeof setTimeout>;
  } | null>(null);
  const [activeRecordingId, setActiveRecordingId] = useState<string | null>(null);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);

  const persistRecordings = useCallback((next: DvrRecording[]) => {
    recordingsRef.current = next;
    setRecordings(next);
    const write = writeQueueRef.current
      .catch(() => undefined)
      .then(() =>
        writePersistentValue(AsyncStorage, RECORDINGS_KEY, JSON.stringify(next)),
      );
    writeQueueRef.current = write.catch(() => undefined);
  }, []);

  useEffect(() => {
    let mounted = true;
    void readPersistentValue(AsyncStorage, RECORDINGS_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return;
        const valid = parsed
          .filter(isDvrRecording)
          .map((rec) =>
            rec.status === "recording"
              ? { ...rec, status: "completed" as const }
              : rec,
          );
        recordingsRef.current = valid;
        setRecordings(valid);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const stopRecording = useCallback(async () => {
    const activeId = activeRecordingIdRef.current;
    const active = activeRecorderRef.current;
    if (!activeId || !active) return;

    if (active.stopTimer) clearTimeout(active.stopTimer);
    activeRecordingIdRef.current = null;
    activeRecorderRef.current = null;
    setActiveRecordingId(null);
    setRecordingElapsedSec(0);

    if (active.mode === "vlc") {
      try {
        active.vlcHandle?.stopRecording();
      } catch {
        // VLC stopRecording may emit asynchronously via onRecordingCreated
      }
      const durationSeconds = Math.max(1, Math.round((Date.now() - active.startedAt) / 1000));
      persistRecordings(
        recordingsRef.current.map((rec) =>
          rec.id === activeId
            ? { ...rec, status: "completed", durationSeconds }
            : rec,
        ),
      );
      setNotice("Stopped VLC DVR recording.");
      return;
    }

    if (active.hlsHandle) {
      const result = await active.hlsHandle.stop();
      persistRecordings(
        recordingsRef.current.map((rec) =>
          rec.id === activeId
            ? {
                ...rec,
                status: result.sizeBytes > 0 ? "completed" : "failed",
                fileUri: result.fileUri || rec.fileUri,
                sizeBytes: result.sizeBytes,
                durationSeconds: result.durationSeconds,
                ...(result.sizeBytes === 0
                  ? { errorMessage: "No stream data captured." }
                  : {}),
              }
            : rec,
        ),
      );
      setNotice(
        result.sizeBytes > 0
          ? `Saved DVR recording (${Math.round(result.sizeBytes / 1024)} KB).`
          : "DVR recording stopped with no captured stream bytes.",
      );
    }
  }, [persistRecordings, setNotice]);

  const startRecording = useCallback(
    async ({
      channel,
      streamUrl,
      title,
      headers,
      isUsingVlc,
      vlcRef,
      autoStopAtMs,
    }: {
      channel: Channel;
      streamUrl: string;
      title?: string;
      headers?: Record<string, string>;
      isUsingVlc: boolean;
      vlcRef: MutableRefObject<VlcStreamPlayerHandle | null>;
      autoStopAtMs?: number;
    }) => {
      if (activeRecordingIdRef.current) {
        await stopRecording();
      }

      const id = createIptvId();
      const startedAt = Date.now();
      const recTitle = title?.trim() || `${channel.name} Recording`;

      if (isUsingVlc && Platform.OS !== "web" && vlcRef.current) {
        const dir = getDvrRecordingsDir();
        const newRec: DvrRecording = {
          id,
          channelId: channel.id,
          channelName: channel.name,
          title: recTitle,
          fileUri: "",
          startedAt,
          durationSeconds: 0,
          status: "recording",
          streamUrl,
        };
        activeRecordingIdRef.current = id;
        lastVlcRecordingIdRef.current = id;
        setActiveRecordingId(id);
        setRecordingElapsedSec(0);
        persistRecordings([newRec, ...recordingsRef.current].slice(0, 50));

        const stopDelay = autoStopAtMs ? Math.max(5_000, autoStopAtMs - Date.now()) : undefined;
        const stopTimer = stopDelay
          ? setTimeout(() => {
              void stopRecording();
            }, Math.min(stopDelay, 2_147_000_000))
          : undefined;
        activeRecorderRef.current = {
          mode: "vlc",
          vlcHandle: vlcRef.current,
          startedAt,
          stopTimer,
        };
        vlcRef.current.startRecording(dir.uri.replace(/^file:\/\//, ""));
        setNotice(`Recording "${recTitle}" via VLC…`);
        return;
      }

      if (!/^https?:\/\//i.test(streamUrl)) {
        setError("Live HLS recording requires an HTTP/HTTPS stream or native VLC.");
        return;
      }

      const newRec: DvrRecording = {
        id,
        channelId: channel.id,
        channelName: channel.name,
        title: recTitle,
        fileUri: "",
        startedAt,
        durationSeconds: 0,
        status: "recording",
        streamUrl,
      };
      activeRecordingIdRef.current = id;
      setActiveRecordingId(id);
      setRecordingElapsedSec(0);
      persistRecordings([newRec, ...recordingsRef.current].slice(0, 50));

      const hlsHandle = await startHlsDvrRecording({
        streamUrl,
        headers,
        filenameBase: recTitle,
        onProgress: (durSec) => {
          setRecordingElapsedSec(durSec);
        },
        onError: (msg) => {
          setError(`DVR recording error: ${msg}`);
          void stopRecording();
        },
      });
      const stopDelay = autoStopAtMs ? Math.max(5_000, autoStopAtMs - Date.now()) : undefined;
      const stopTimer = stopDelay
        ? setTimeout(() => {
            void stopRecording();
          }, Math.min(stopDelay, 2_147_000_000))
        : undefined;
      activeRecorderRef.current = {
        mode: "hls",
        hlsHandle,
        startedAt,
        stopTimer,
      };
      setNotice(`DVR recording started: "${recTitle}".`);
    },
    [persistRecordings, setError, setNotice, stopRecording],
  );

  const onVlcRecordingCreated = useCallback(
    (recordingPath: string) => {
      const normalizedUri = recordingPath.startsWith("file://")
        ? recordingPath
        : `file://${recordingPath}`;
      const targetId = lastVlcRecordingIdRef.current;
      persistRecordings(
        recordingsRef.current.map((rec, idx) =>
          (targetId ? rec.id === targetId : idx === 0) &&
          (rec.status === "recording" || rec.status === "completed")
            ? { ...rec, fileUri: normalizedUri, status: "completed" }
            : rec,
        ),
      );
      setNotice("VLC DVR recording saved.");
    },
    [persistRecordings, setNotice],
  );

  const scheduleRecording = useCallback(
    (channel: Channel, programme: Programme, streamUrl: string) => {
      const existing = recordingsRef.current.some(
        (r) =>
          r.status === "scheduled" &&
          r.channelId === channel.id &&
          r.scheduledStart === programme.start,
      );
      if (existing) {
        setNotice(`"${programme.title}" is already scheduled to record.`);
        return;
      }
      const scheduled: DvrRecording = {
        id: createIptvId(),
        channelId: channel.id,
        channelName: channel.name,
        title: programme.title,
        fileUri: "",
        startedAt: programme.start,
        durationSeconds: Math.max(60, Math.round((programme.stop - programme.start) / 1000)),
        status: "scheduled",
        scheduledStart: programme.start,
        scheduledStop: programme.stop,
        streamUrl,
      };
      persistRecordings([scheduled, ...recordingsRef.current].slice(0, 50));
      setNotice(`Scheduled DVR recording for "${programme.title}".`);
    },
    [persistRecordings, setNotice],
  );

  const deleteRecording = useCallback(
    (recordingId: string) => {
      const target = recordingsRef.current.find((r) => r.id === recordingId);
      if (
        target?.fileUri &&
        Platform.OS !== "web" &&
        /\.(ts|mp4|mkv)$/i.test(target.fileUri)
      ) {
        try {
          const f = new File(target.fileUri);
          if (f.exists) f.delete();
        } catch {
          // ignore cleanup failure
        }
      }
      persistRecordings(recordingsRef.current.filter((r) => r.id !== recordingId));
      setNotice("Deleted DVR recording.");
    },
    [persistRecordings, setNotice],
  );

  // Trigger scheduled recordings when their start time arrives while app is active
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const now = Date.now();
    for (const rec of recordings) {
      if (rec.status !== "scheduled" || !rec.scheduledStart) continue;
      const delay = rec.scheduledStart - now;
      if (delay > 2_147_000_000) continue;
      if (rec.scheduledStop && rec.scheduledStop <= now) {
        persistRecordings(
          recordingsRef.current.map((r) =>
            r.id === rec.id ? { ...r, status: "failed", errorMessage: "Scheduled time passed." } : r,
          ),
        );
        continue;
      }
      const timer = setTimeout(() => {
        const channel = accessibleChannels.find((c) => c.id === rec.channelId);
        if (!channel) return;
        const sourceHeaders = sources.find((s) => s.id === channel.sourceId)?.customHeaders;
        const { headers } = resolveChannelHeaders(channel, sourceHeaders, defaultUserAgent);
        persistRecordings(recordingsRef.current.filter((r) => r.id !== rec.id));
        void startRecording({
          channel,
          streamUrl: rec.streamUrl || channel.url,
          title: rec.title,
          headers,
          isUsingVlc: false,
          vlcRef: { current: null },
          autoStopAtMs: rec.scheduledStop,
        });
      }, Math.max(0, delay));
      timers.push(timer);
    }
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [accessibleChannels, defaultUserAgent, persistRecordings, recordings, sources, startRecording]);

  useEffect(() => {
    if (!activeRecordingId) return;
    const interval = setInterval(() => {
      const started = activeRecorderRef.current?.startedAt;
      if (started) {
        setRecordingElapsedSec(Math.round((Date.now() - started) / 1000));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [activeRecordingId]);

  const captureSnapshot = useCallback(
    (
      channel: Channel,
      isUsingVlc: boolean,
      vlcRef: MutableRefObject<VlcStreamPlayerHandle | null>,
    ) => {
      if (Platform.OS === "web") {
        if (typeof document !== "undefined") {
          const video = document.querySelector("video");
          if (video && video.videoWidth > 0 && video.videoHeight > 0) {
            try {
              const canvas = document.createElement("canvas");
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              const ctx = canvas.getContext("2d");
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL("image/png");
                const anchor = document.createElement("a");
                anchor.href = dataUrl;
                anchor.download = `${sanitizeFilename(channel.name)}_${Date.now()}.png`;
                document.body.appendChild(anchor);
                anchor.click();
                document.body.removeChild(anchor);
                setNotice(`Saved snapshot for "${channel.name}".`);
                return;
              }
            } catch {
              setError("Browser blocked video frame snapshot due to stream CORS policy.");
              return;
            }
          }
        }
        setNotice("No active web video frame available to snapshot.");
        return;
      }

      if (!isUsingVlc || !vlcRef.current) {
        setNotice("Frame snapshots on mobile are supported when playing via VLC mode.");
        return;
      }
      const dir = getSnapshotsDir();
      const targetFile = new File(dir, `${sanitizeFilename(channel.name)}_${Date.now()}.png`);
      vlcRef.current.snapshot(targetFile.uri.replace(/^file:\/\//, ""));
      setNotice(`Capturing snapshot for "${channel.name}"…`);
    },
    [setError, setNotice],
  );

  const analyzeRecordingChapters = useCallback(
    async (recordingId: string) => {
      const target = recordingsRef.current.find((r) => r.id === recordingId);
      if (!target?.fileUri) {
        setError("Recording file is unavailable for AI chapter analysis.");
        return;
      }
      try {
        const { chapters, summary } = await analyzeLocalDvrRecording(target.fileUri);
        persistRecordings(
          recordingsRef.current.map((rec) =>
            rec.id === recordingId
              ? { ...rec, aiChapters: chapters, aiSummary: summary }
              : rec,
          ),
        );
        setNotice(`DVR AI analysis: ${summary}`);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not analyze DVR recording audio.",
        );
      }
    },
    [persistRecordings, setError, setNotice],
  );

  return {
    recordings,
    activeRecordingId,
    recordingElapsedSec,
    startRecording,
    stopRecording,
    scheduleRecording,
    deleteRecording,
    analyzeRecordingChapters,
    onVlcRecordingCreated,
    captureSnapshot,
  };
}
