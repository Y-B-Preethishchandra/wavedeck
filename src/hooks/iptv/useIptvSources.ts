import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { type MutableRefObject, useCallback, useRef, useState } from "react";
import { Platform } from "react-native";

import type { LoadedGuide, LoadedSource, StreamHealthStatus } from "../../constants/iptv";
import {
  FAVORITES_KEY,
  GUIDES_KEY,
  MAX_NATIVE_SERIALIZED_IPTV_CHARS,
  MAX_WEB_SERIALIZED_IPTV_CHARS,
  type PlayerSettings,
  PLAYLISTS_KEY,
  type ProgrammeReminder,
  validateSerializedStorageSize,
} from "../../services/storage/iptvStorage";
import { writePersistentValue } from "../../services/storage/persistentStorage";
import { decompressGzipToText, isGzipBytes } from "../../utils/gzip";
import { decodeUtf8Bytes, readBlobAsArrayBuffer } from "../../utils/platformCompat";
import type { GuideSource } from "../../utils/iptv/guide";
import { type Channel, type PlaylistSource, validateHttpUrl } from "../../utils/iptv/playlist";
import { serializePlaylistSources } from "../../utils/iptv/playlistProcessing";
import { createIptvId, loadGuide, loadPlaylist } from "../../utils/iptv/videoSource";
import { isPickerCancelled } from "../../utils/music/musicUtils";
import { normalizeMacAddress, normalizeStalkerPortalUrl } from "../../utils/iptv/stalker";
import { buildXtreamXmltvUrl, fetchXtreamAccountInfo, normalizeXtreamServerUrl } from "../../utils/iptv/xtream";
import { useIptvRefresh } from "./useIptvRefresh";

export type AddSourceDraft = {
  sourceType: "playlist" | "guide";
  playlistInputMode: "m3u" | "xtream" | "stalker";
  sourceName: string;
  sourceUrl: string;
  sourceContents: string;
  xtreamServerUrl: string;
  xtreamUsername: string;
  xtreamPassword: string;
  xtreamIncludeEpg: boolean;
  stalkerPortalUrl: string;
  stalkerMacAddress: string;
  customUserAgent: string;
  customReferrer: string;
};

export function useIptvSources({
  restoreVersion,
  settingsRef,
  isOffline,
  isOfflineRef,
  isParentalLocked,
  onSettingsChange,
  updateSettings,
  selectSource,
  setCountryFilter,
  setLanguageFilter,
  setNotice,
  setError,
  setReminders,
  remindersRef,
  saveReminders,
  setStreamHealthByChannelId,
  setSourceModalOpen,
}: {
  restoreVersion: number;
  settingsRef: MutableRefObject<PlayerSettings>;
  isOffline: boolean;
  isOfflineRef: MutableRefObject<boolean>;
  isParentalLocked: boolean;
  onSettingsChange: (settings: PlayerSettings) => void;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  selectSource: (activeSourceId: string, additionalSettings?: Partial<PlayerSettings>) => void;
  setCountryFilter: (value: string | null) => void;
  setLanguageFilter: (value: string | null) => void;
  setNotice: (message: string) => void;
  setError: (message: string) => void;
  setReminders: (next: ProgrammeReminder[]) => void;
  remindersRef: MutableRefObject<ProgrammeReminder[]>;
  saveReminders: (next: ProgrammeReminder[]) => void;
  setStreamHealthByChannelId: React.Dispatch<React.SetStateAction<Record<string, StreamHealthStatus>>>;
  setSourceModalOpen: (open: boolean) => void;
}) {
  const [sources, setSources] = useState<PlaylistSource[]>([]);
  const sourcesRef = useRef<PlaylistSource[]>([]);
  const [loadedSources, setLoadedSources] = useState<LoadedSource[]>([]);
  const [favoriteChannelIds, setFavoriteChannelIds] = useState<string[]>([]);
  const favoriteChannelIdsRef = useRef<string[]>([]);
  const [guideSources, setGuideSources] = useState<GuideSource[]>([]);
  const guideSourcesRef = useRef<GuideSource[]>([]);
  const [loadedGuides, setLoadedGuides] = useState<LoadedGuide[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);

  const favoriteWriteQueueRef = useRef(Promise.resolve());
  const sourceWriteQueueRef = useRef(Promise.resolve());
  const guideWriteQueueRef = useRef(Promise.resolve());
  const refreshGenerationRef = useRef(0);

  const maxSerializedChars = Platform.OS === "web"
    ? MAX_WEB_SERIALIZED_IPTV_CHARS
    : MAX_NATIVE_SERIALIZED_IPTV_CHARS;

  const updatePersistedSources = useCallback((
    transform: (current: PlaylistSource[]) => PlaylistSource[],
  ): Promise<PlaylistSource[]> => {
    const operation = sourceWriteQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        refreshGenerationRef.current += 1;
        const next = transform(sourcesRef.current);
        const serialized = await serializePlaylistSources(next);
        validateSerializedStorageSize(serialized, "Saved playlists", maxSerializedChars);
        await writePersistentValue(AsyncStorage, PLAYLISTS_KEY, serialized);
        sourcesRef.current = next;
        setSources(next);
        return next;
      });
    sourceWriteQueueRef.current = operation.then(() => undefined, () => undefined);
    return operation;
  }, [maxSerializedChars]);

  const updatePersistedGuideSources = useCallback((
    transform: (current: GuideSource[]) => GuideSource[],
  ): Promise<GuideSource[]> => {
    const operation = guideWriteQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        refreshGenerationRef.current += 1;
        const next = transform(guideSourcesRef.current);
        const serialized = JSON.stringify(next);
        validateSerializedStorageSize(serialized, "Saved programme guides", maxSerializedChars);
        await writePersistentValue(AsyncStorage, GUIDES_KEY, serialized);
        guideSourcesRef.current = next;
        setGuideSources(next);
        return next;
      });
    guideWriteQueueRef.current = operation.then(() => undefined, () => undefined);
    return operation;
  }, [maxSerializedChars]);

  const saveFavoriteChannelIds = useCallback((next: string[]) => {
    favoriteChannelIdsRef.current = next;
    setFavoriteChannelIds(next);

    const save = favoriteWriteQueueRef.current.then(() =>
      writePersistentValue(AsyncStorage, FAVORITES_KEY, JSON.stringify(next))
    );
    favoriteWriteQueueRef.current = save.catch(() => undefined);
    void save.catch((saveError: unknown) => {
      setError(
        saveError instanceof Error
          ? `Could not save favourite channels: ${saveError.message}`
          : "Could not save favourite channels.",
      );
    });
  }, [setError]);

  const toggleFavorite = useCallback((channelId: string) => {
    const next = new Set(favoriteChannelIdsRef.current);
    if (next.has(channelId)) next.delete(channelId);
    else next.add(channelId);
    saveFavoriteChannelIds([...next]);
  }, [saveFavoriteChannelIds]);

  const { refreshAll } = useIptvRefresh({
    restoreVersion,
    maxSerializedChars,
    sourcesRef,
    guideSourcesRef,
    favoriteChannelIdsRef,
    settingsRef,
    sourceWriteQueueRef,
    guideWriteQueueRef,
    refreshGenerationRef,
    isOffline,
    isOfflineRef,
    isLoading,
    setIsLoading,
    setSources,
    setLoadedSources,
    setGuideSources,
    setLoadedGuides,
    setFavoriteChannelIds,
    setReminders,
    remindersRef,
    onSettingsChange,
    updateSettings,
    setNotice,
    setError,
  });

  const addSource = async (
    draft: AddSourceDraft,
    resetDraft: () => void,
  ) => {
    setError("");
    setNotice("");
    setIsAdding(true);
    try {
      const customHeaders =
        draft.customUserAgent.trim() || draft.customReferrer.trim()
          ? {
              ...(draft.customUserAgent.trim()
                ? { userAgent: draft.customUserAgent.trim() }
                : {}),
              ...(draft.customReferrer.trim()
                ? { referrer: draft.customReferrer.trim() }
                : {}),
            }
          : undefined;

      if (draft.sourceType === "playlist" && draft.playlistInputMode === "stalker") {
        const portalUrl = normalizeStalkerPortalUrl(draft.stalkerPortalUrl);
        const macAddress = normalizeMacAddress(draft.stalkerMacAddress);
        const id = createIptvId();
        const name =
          draft.sourceName.trim() ||
          new URL(portalUrl).hostname ||
          `Stalker ${sourcesRef.current.length + 1}`;
        const source: PlaylistSource = {
          id,
          name,
          stalker: { portalUrl, macAddress },
          ...(customHeaders ? { customHeaders } : {}),
        };
        const loaded = await loadPlaylist(source);
        await updatePersistedSources((current) => [...current, loaded.source]);
        setLoadedSources((current) => [...current, loaded]);
        setCountryFilter(null);
        setLanguageFilter(null);
        selectSource("all", {
          selectedChannelId: loaded.channels[0]?.id ?? null,
        });
        setNotice(`Added ${loaded.channels.length} Stalker items from ${name}.`);
        resetDraft();
        setSourceModalOpen(false);
        return;
      }

      if (draft.sourceType === "playlist" && draft.playlistInputMode === "xtream") {
        const serverUrl = normalizeXtreamServerUrl(draft.xtreamServerUrl);
        const username = draft.xtreamUsername.trim();
        const password = draft.xtreamPassword;
        if (!username) {
          throw new Error("Enter your Xtream Codes username.");
        }
        const id = createIptvId();
        const creds = { serverUrl, username, password };
        const name =
          draft.sourceName.trim() ||
          new URL(serverUrl).hostname ||
          `Xtream ${sourcesRef.current.length + 1}`;
        const source: PlaylistSource = {
          id,
          name,
          xtream: creds,
          ...(customHeaders ? { customHeaders } : {}),
        };
        const loaded = await loadPlaylist(source);
        await updatePersistedSources((current) => [...current, loaded.source]);
        setLoadedSources((current) => [...current, loaded]);
        setCountryFilter(null);
        setLanguageFilter(null);
        selectSource("all", {
          selectedChannelId: loaded.channels[0]?.id ?? null,
        });
        let guideNote = "";
        if (draft.xtreamIncludeEpg) {
          try {
            const epgSource: GuideSource = {
              id: createIptvId(),
              name: `${name} EPG`,
              url: buildXtreamXmltvUrl(creds),
            };
            const loadedGuide = await loadGuide(epgSource);
            await updatePersistedGuideSources((current) => [
              ...current,
              loadedGuide.source,
            ]);
            setLoadedGuides((current) => [...current, loadedGuide]);
            guideNote = ` Added ${loadedGuide.programmes.length} EPG programmes.`;
          } catch {
            guideNote = " Could not auto-load Xtream XMLTV guide.";
          }
        }
        setNotice(`Added ${loaded.channels.length} Xtream items from ${name}.${guideNote}`);
        resetDraft();
        setSourceModalOpen(false);
        return;
      }

      const url = draft.sourceUrl.trim() ? validateHttpUrl(draft.sourceUrl) : undefined;
      const contents = draft.sourceContents.trim() || undefined;
      if (!url && !contents) {
        throw new Error(
          draft.sourceType === "playlist"
            ? "Enter a playlist URL or paste M3U playlist text."
            : "Enter a guide URL or paste XMLTV content.",
        );
      }
      if (url && contents) {
        throw new Error(
          `Choose either a ${draft.sourceType === "playlist" ? "playlist" : "guide"} URL or pasted content, not both.`,
        );
      }

      const id = createIptvId();
      const fallbackName = url
        ? new URL(url).pathname.split("/").filter(Boolean).pop()
        : undefined;
      const name = draft.sourceName.trim() || fallbackName ||
        `${draft.sourceType === "playlist" ? "Playlist" : "Guide"} ${
          draft.sourceType === "playlist"
            ? sourcesRef.current.length + 1
            : guideSourcesRef.current.length + 1
        }`;

      if (draft.sourceType === "playlist") {
        const source: PlaylistSource = {
          id,
          name,
          ...(url ? { url } : {}),
          ...(contents ? { contents } : {}),
          ...(customHeaders ? { customHeaders } : {}),
        };
        const loaded = await loadPlaylist(source);
        await updatePersistedSources((current) => [...current, loaded.source]);
        setLoadedSources((current) => [...current, loaded]);
        setCountryFilter(null);
        setLanguageFilter(null);
        selectSource("all", {
          selectedChannelId: loaded.channels[0]?.id ?? null,
        });
        setNotice(
          `Added ${loaded.channels.length} channels from ${source.name}.` +
            (loaded.invalidStreams
              ? ` ${loaded.invalidStreams} channel${
                loaded.invalidStreams === 1 ? " has" : "s have"
              } unsupported or missing stream URLs and will show an error.`
              : ""),
        );
      } else {
        const source: GuideSource = {
          id,
          name,
          ...(url ? { url } : {}),
          ...(contents ? { contents } : {}),
        };
        const loaded = await loadGuide(source);
        await updatePersistedGuideSources((current) => [...current, loaded.source]);
        setLoadedGuides((current) => [...current, loaded]);
        setNotice(
          `Added ${loaded.programmes.length} programmes from ${source.name}.`,
        );
      }

      resetDraft();
      setSourceModalOpen(false);
    } catch (addError) {
      setError(
        addError instanceof Error
          ? addError.message
          : `Could not add this ${
            draft.sourceType === "playlist" ? "playlist" : "guide"
          }.`,
      );
    } finally {
      setIsAdding(false);
    }
  };

  const removeSource = async (source: PlaylistSource, allChannels: Channel[]) => {
    if (isParentalLocked && (settingsRef.current.lockedSourceIds ?? []).includes(source.id)) {
      setError("Unlock parental PIN in Tools before removing a protected playlist.");
      return;
    }
    try {
      await updatePersistedSources((current) =>
        current.filter((item) => item.id !== source.id)
      );
      setLoadedSources((current) =>
        current.filter((item) => item.source.id !== source.id)
      );
      const removedChannelIds = new Set(
        allChannels
          .filter((channel) => channel.sourceId === source.id)
          .map((channel) => channel.id),
      );
      if (removedChannelIds.size > 0) {
        saveFavoriteChannelIds(
          favoriteChannelIdsRef.current.filter((id) => !removedChannelIds.has(id)),
        );
        setStreamHealthByChannelId((prev) => {
          const next = { ...prev };
          for (const id of removedChannelIds) delete next[id];
          return next;
        });
      }
      const settingsPatch: Partial<PlayerSettings> = {};
      const selectedChannel = allChannels.find((channel) =>
        channel.id === settingsRef.current.selectedChannelId
      );
      if (selectedChannel?.sourceId === source.id) {
        settingsPatch.selectedChannelId = null;
      }
      if ((settingsRef.current.lockedSourceIds ?? []).includes(source.id)) {
        settingsPatch.lockedSourceIds = (settingsRef.current.lockedSourceIds ?? []).filter(
          (id) => id !== source.id,
        );
      }
      if (removedChannelIds.size > 0) {
        const currentRecent = settingsRef.current.recentChannelIds ?? [];
        const nextRecent = currentRecent.filter((id) => !removedChannelIds.has(id));
        if (nextRecent.length !== currentRecent.length) {
          settingsPatch.recentChannelIds = nextRecent;
        }
        const currentVod = settingsRef.current.vodResumePositions;
        if (currentVod) {
          const nextVod: Record<string, number> = {};
          let vodChanged = false;
          for (const [key, pos] of Object.entries(currentVod)) {
            const channelId = key.startsWith("series:") ? key.split(":")[1] : key;
            if (channelId && removedChannelIds.has(channelId)) {
              vodChanged = true;
            } else {
              nextVod[key] = pos;
            }
          }
          if (vodChanged) settingsPatch.vodResumePositions = nextVod;
        }
        const currentReminders = remindersRef.current;
        const nextReminders = currentReminders.filter(
          (reminder) => !removedChannelIds.has(reminder.channelId),
        );
        if (nextReminders.length !== currentReminders.length) {
          saveReminders(nextReminders);
        }
      }
      if (settingsRef.current.activeSourceId === source.id) {
        selectSource("all", settingsPatch);
        setCountryFilter(null);
        setLanguageFilter(null);
      } else if (Object.keys(settingsPatch).length > 0) {
        updateSettings(settingsPatch);
      }
      setNotice(`Removed ${source.name}.`);
      setError("");
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? `Could not remove playlist: ${removeError.message}`
          : "Could not remove this playlist.",
      );
    }
  };

  const removeGuide = async (source: GuideSource) => {
    try {
      await updatePersistedGuideSources((current) =>
        current.filter((item) => item.id !== source.id)
      );
      setLoadedGuides((current) =>
        current.filter((item) => item.source.id !== source.id)
      );
      setNotice(`Removed guide ${source.name}.`);
      setError("");
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? `Could not remove guide: ${removeError.message}`
          : "Could not remove this guide.",
      );
    }
  };

  const pickLocalSourceFile = async (
    currentSourceName: string,
    onLoaded: (patch: {
      sourceType?: "playlist" | "guide";
      sourceName?: string;
      sourceUrl: string;
      sourceContents: string;
    }) => void,
  ) => {
    setError("");
    setNotice("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (result.canceled || result.assets.length === 0) return;
      const asset = result.assets[0];
      const lowerName = asset.name.toLocaleLowerCase();
      let detectedType: "playlist" | "guide" | undefined;
      if (lowerName.endsWith(".m3u") || lowerName.endsWith(".m3u8")) {
        detectedType = "playlist";
      } else if (lowerName.endsWith(".xml") || lowerName.endsWith(".xml.gz") || lowerName.endsWith(".gz")) {
        detectedType = "guide";
      }
      const bytes = Platform.OS === "web" && asset.file
        ? new Uint8Array(await readBlobAsArrayBuffer(asset.file))
        : await new File(asset.uri).bytes();
      const text = isGzipBytes(bytes)
        ? decompressGzipToText(bytes)
        : decodeUtf8Bytes(bytes);
      onLoaded({
        ...(detectedType ? { sourceType: detectedType } : {}),
        ...(!currentSourceName.trim()
          ? { sourceName: asset.name.replace(/\.(m3u8?|xml(\.gz)?|gz)$/i, "") }
          : {}),
        sourceUrl: "",
        sourceContents: text,
      });
      setNotice(`Loaded local file "${asset.name}". Review name and tap Import.`);
    } catch (pickError) {
      if (isPickerCancelled(pickError)) return;
      setError(
        pickError instanceof Error
          ? `Could not read local file: ${pickError.message}`
          : "Could not read selected file.",
      );
    }
  };

  const refreshSources = useCallback(() => {
    setStreamHealthByChannelId({});
    return refreshAll(sourcesRef.current, guideSourcesRef.current, true);
  }, [refreshAll, setStreamHealthByChannelId]);

  const refreshXtreamStatus = useCallback(
    async (source: PlaylistSource) => {
      if (!source.xtream) return;
      try {
        const info = await fetchXtreamAccountInfo(source.xtream);
        if (!info) return;
        await updatePersistedSources((current) =>
          current.map((s) => (s.id === source.id ? { ...s, xtreamAccountInfo: info } : s)),
        );
        setLoadedSources((current) =>
          current.map((ls) =>
            ls.source.id === source.id
              ? { ...ls, source: { ...ls.source, xtreamAccountInfo: info } }
              : ls,
          ),
        );
        setNotice(`Updated account status for "${source.name}".`);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : `Could not refresh account info for "${source.name}".`,
        );
      }
    },
    [setError, setNotice, updatePersistedSources],
  );

  return {
    sources,
    sourcesRef,
    loadedSources,
    favoriteChannelIds,
    favoriteChannelIdsRef,
    guideSources,
    loadedGuides,
    isLoading,
    isAdding,
    saveFavoriteChannelIds,
    toggleFavorite,
    refreshAll,
    refreshSources,
    refreshXtreamStatus,
    addSource,
    removeSource,
    removeGuide,
    pickLocalSourceFile,
  };
}
