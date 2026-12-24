import AsyncStorage from "@react-native-async-storage/async-storage";
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Platform } from "react-native";

import type { StreamHealthStatus } from "../../constants/iptv";
import {
  isProgrammeReminder,
  type PlayerSettings,
  type ProgrammeReminder,
  REMINDERS_KEY,
} from "../../services/storage/iptvStorage";
import { readPersistentValue, writePersistentValue } from "../../services/storage/persistentStorage";
import type { Programme } from "../../utils/iptv/guide";
import type { Channel } from "../../utils/iptv/playlist";
import { createIptvId, isNativePlayerUrl } from "../../utils/iptv/videoSource";

const IPTV_REMINDER_TASK = "wavedeck-iptv-reminder-check";

if (Platform.OS !== "web" && !TaskManager.isTaskDefined(IPTV_REMINDER_TASK)) {
  TaskManager.defineTask(IPTV_REMINDER_TASK, async () => {
    try {
      const raw = await readPersistentValue(AsyncStorage, REMINDERS_KEY);
      if (!raw) return BackgroundTask.BackgroundTaskResult.Success;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return BackgroundTask.BackgroundTaskResult.Success;
      const now = Date.now();
      const kept = parsed
        .filter(isProgrammeReminder)
        .filter((r) => r.start + 30 * 60_000 > now);
      if (kept.length !== parsed.length) {
        await writePersistentValue(AsyncStorage, REMINDERS_KEY, JSON.stringify(kept));
      }
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export function useIptvRemindersAndHealth({
  settings,
  visibleChannels,
  accessibleChannels,
  selectChannel,
  onActivateTab,
  setNotice,
}: {
  settings: PlayerSettings;
  visibleChannels: Channel[];
  accessibleChannels: Channel[];
  selectChannel: (channelId: string | null) => void;
  onActivateTab?: () => void;
  setNotice: (message: string) => void;
}) {
  const [reminders, setReminders] = useState<ProgrammeReminder[]>([]);
  const remindersRef = useRef<ProgrammeReminder[]>([]);
  useEffect(() => {
    remindersRef.current = reminders;
  }, [reminders]);
  const reminderWriteQueueRef = useRef(Promise.resolve());
  const [isCheckingStreams, setIsCheckingStreams] = useState(false);
  const [streamHealthByChannelId, setStreamHealthByChannelId] = useState<
    Record<string, StreamHealthStatus>
  >({});
  const streamCheckAbortRef = useRef<AbortController | null>(null);

  const saveReminders = useCallback((next: ProgrammeReminder[]) => {
    remindersRef.current = next;
    setReminders(next);
    const write = reminderWriteQueueRef.current
      .catch(() => undefined)
      .then(() =>
        writePersistentValue(AsyncStorage, REMINDERS_KEY, JSON.stringify(next)),
      );
    reminderWriteQueueRef.current = write.catch(() => undefined);
  }, []);

  const toggleReminder = useCallback(
    (programme: Programme, channel: Channel) => {
      const existing = remindersRef.current.some(
        (item) => item.programmeId === programme.id,
      );
      if (existing) {
        saveReminders(
          remindersRef.current.filter((item) => item.programmeId !== programme.id),
        );
        setNotice(`Reminder removed for "${programme.title}".`);
        return;
      }
      const next: ProgrammeReminder = {
        id: createIptvId(),
        programmeId: programme.id,
        channelId: channel.id,
        channelName: channel.name,
        title: programme.title,
        start: programme.start,
      };
      saveReminders([...remindersRef.current, next]);
      if (
        Platform.OS === "web" &&
        typeof Notification !== "undefined" &&
        Notification.permission === "default"
      ) {
        void Notification.requestPermission().catch(() => undefined);
      }
      setNotice(`Reminder set for "${programme.title}".`);
    },
    [saveReminders, setNotice],
  );

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (reminders.length > 0) {
      void BackgroundTask.getStatusAsync()
        .then(async (bgStatus) => {
          if (bgStatus !== BackgroundTask.BackgroundTaskStatus.Available) return;
          const registered = await TaskManager.isTaskRegisteredAsync(IPTV_REMINDER_TASK);
          if (!registered) {
            await BackgroundTask.registerTaskAsync(IPTV_REMINDER_TASK, { minimumInterval: 15 });
          }
        })
        .catch(() => undefined);
    }
  }, [reminders.length]);

  useEffect(() => {
    const fireDueReminder = (reminder: ProgrammeReminder, leadMs: number) => {
      saveReminders(remindersRef.current.filter((item) => item.id !== reminder.id));
      const startTime = new Date(reminder.start).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const detail = leadMs > 0
        ? `Starts at ${startTime} on ${reminder.channelName}`
        : `On ${reminder.channelName}`;

      if (Platform.OS === "web") {
        if (
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          try {
            const notif = new Notification(
              leadMs > 0 ? "Programme starting soon" : "Programme starting now",
              { body: `"${reminder.title}" — ${detail}` },
            );
            notif.onclick = () => {
              onActivateTab?.();
              selectChannel(reminder.channelId);
            };
          } catch {
            // fallback to inline notice below
          }
        }
        setNotice(`Programme reminder: "${reminder.title}" (${detail}).`);
      } else {
        Alert.alert(
          leadMs > 0 ? "Programme starting soon" : "Programme starting now",
          `"${reminder.title}" — ${detail}`,
          [
            { text: "Dismiss", style: "cancel" },
            {
              text: "Tune in",
              onPress: () => {
                onActivateTab?.();
                selectChannel(reminder.channelId);
              },
            },
          ],
        );
      }
    };

    const checkMissedOnResume = () => {
      const now = Date.now();
      const leadMs = (settings.reminderLeadMinutes ?? 0) * 60_000;
      for (const reminder of remindersRef.current) {
        const triggerAt = reminder.start - leadMs;
        if (triggerAt <= now && now - reminder.start <= 30 * 60_000) {
          fireDueReminder(reminder, leadMs);
        }
      }
    };

    const appSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") checkMissedOnResume();
    });

    const now = Date.now();
    const leadMs = (settings.reminderLeadMinutes ?? 0) * 60_000;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const reminder of reminders) {
      const triggerAt = reminder.start - leadMs;
      const delayMs = triggerAt - now;
      if (delayMs > 2_147_000_000) continue;
      const timer = setTimeout(() => {
        fireDueReminder(reminder, leadMs);
      }, Math.max(0, delayMs));
      timers.push(timer);
    }
    return () => {
      appSub.remove();
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, [onActivateTab, reminders, saveReminders, selectChannel, setNotice, settings.reminderLeadMinutes]);

  useEffect(
    () => () => {
      streamCheckAbortRef.current?.abort();
    },
    [],
  );

  const checkDeadStreams = useCallback(async () => {
    if (isCheckingStreams) {
      streamCheckAbortRef.current?.abort();
      setIsCheckingStreams(false);
      setNotice("Stream check canceled.");
      return;
    }
    const rawTargets = visibleChannels.length > 0 ? visibleChannels : accessibleChannels;
    if (rawTargets.length === 0) {
      setNotice("No channels to check.");
      return;
    }
    const targetChannels = rawTargets.filter((channel) => channel.mediaType !== "series");
    if (targetChannels.length === 0) {
      setNotice("No playable stream URLs to check (series episodes resolve on demand).");
      return;
    }
    const controller = new AbortController();
    streamCheckAbortRef.current = controller;
    setIsCheckingStreams(true);
    let okCount = 0;
    let fallbackOkCount = 0;
    let deadCount = 0;
    let vlcCount = 0;
    const nextHealth: Record<string, StreamHealthStatus> = {};
    let cursor = 0;

    const probeHttpUrl = async (url: string): Promise<boolean> => {
      const perTimeout = new AbortController();
      const timer = setTimeout(() => perTimeout.abort(), 6_000);
      const onParentAbort = () => perTimeout.abort();
      controller.signal.addEventListener("abort", onParentAbort, { once: true });
      try {
        let res = await fetch(url, {
          method: "HEAD",
          signal: perTimeout.signal,
        });
        if (!res.ok && !(res.status >= 200 && res.status < 400)) {
          void res.body?.cancel?.().catch(() => undefined);
          res = await fetch(url, {
            method: "GET",
            headers: { Range: "bytes=0-0" },
            signal: perTimeout.signal,
          });
        }
        void res.body?.cancel?.().catch(() => undefined);
        return res.ok || (res.status >= 200 && res.status < 400);
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
        controller.signal.removeEventListener("abort", onParentAbort);
      }
    };

    const worker = async () => {
      while (!controller.signal.aborted) {
        const idx = cursor;
        cursor += 1;
        if (idx >= targetChannels.length) return;
        const channel = targetChannels[idx];
        const httpFallbacks = (channel.fallbackUrls ?? []).filter(isNativePlayerUrl);
        if (!isNativePlayerUrl(channel.url)) {
          if (httpFallbacks.length === 0) {
            nextHealth[channel.id] = "vlc";
            vlcCount += 1;
            continue;
          }
          let anyFallbackOk = false;
          for (const fallbackUrl of httpFallbacks) {
            if (controller.signal.aborted) break;
            if (await probeHttpUrl(fallbackUrl)) {
              anyFallbackOk = true;
              break;
            }
          }
          if (!controller.signal.aborted) {
            if (anyFallbackOk) {
              nextHealth[channel.id] = "fallback-ok";
              fallbackOkCount += 1;
            } else {
              nextHealth[channel.id] = "vlc";
              vlcCount += 1;
            }
          }
          continue;
        }
        const primaryOk = await probeHttpUrl(channel.url);
        if (controller.signal.aborted) continue;
        if (primaryOk) {
          nextHealth[channel.id] = "ok";
          okCount += 1;
          continue;
        }
        let fallbackOk = false;
        for (const fallbackUrl of httpFallbacks) {
          if (controller.signal.aborted) break;
          if (await probeHttpUrl(fallbackUrl)) {
            fallbackOk = true;
            break;
          }
        }
        if (!controller.signal.aborted) {
          if (fallbackOk) {
            nextHealth[channel.id] = "fallback-ok";
            fallbackOkCount += 1;
          } else {
            nextHealth[channel.id] = "dead";
            deadCount += 1;
          }
        }
      }
    };
    try {
      await Promise.all(
        Array.from({ length: Math.min(4, targetChannels.length) }, () => worker()),
      );
      if (!controller.signal.aborted) {
        setStreamHealthByChannelId((prev) => ({ ...prev, ...nextHealth }));
        setNotice(
          `Checked ${targetChannels.length} streams: ${okCount} primary OK${
            fallbackOkCount > 0 ? `, ${fallbackOkCount} backup OK` : ""
          }, ${deadCount} unreachable${
            vlcCount > 0 ? `, ${vlcCount} non-HTTP/VLC skipped` : ""
          }.`,
        );
      }
    } finally {
      if (streamCheckAbortRef.current === controller) {
        streamCheckAbortRef.current = null;
      }
      setIsCheckingStreams(false);
    }
  }, [accessibleChannels, isCheckingStreams, setNotice, visibleChannels]);

  return {
    reminders,
    remindersRef,
    setReminders,
    saveReminders,
    toggleReminder,
    isCheckingStreams,
    streamHealthByChannelId,
    setStreamHealthByChannelId,
    checkDeadStreams,
  };
}
