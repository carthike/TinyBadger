import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  deleteCollection as deleteCollectionIpc,
  deleteEnvironment as deleteEnvironmentIpc,
  ensureSecretGitignore,
  getGitStatus,
  getMemoryUsageMb,
  getStorageDir,
  isTauriRuntime,
  loadCollections,
  loadEnvironments,
  loadHistory,
  saveCollection as saveCollectionIpc,
  saveEnvironment as saveEnvironmentIpc,
  saveHistory as saveHistoryIpc,
  sendHttpRequest,
  setStorageDir as setStorageDirIpc,
} from "./api";
import { CommandPalette } from "./components/CommandPalette";
import { EnvironmentModal } from "./components/EnvironmentModal";
import { Header } from "./components/Header";
import { ImportModal } from "./components/ImportModal";
import { OnboardingModal } from "./components/OnboardingModal";
import { RequestBuilder } from "./components/RequestBuilder";
import { ResponseViewer } from "./components/ResponseViewer";
import { Sidebar } from "./components/Sidebar";
import { TabBar } from "./components/TabBar";
import type {
  Collection,
  Environment,
  GitStatusSummary,
  HistoryEntry,
  HttpMethod,
  KeyValuePair,
  RequestDraft,
  RequestTab,
  ResponseLayout,
  SavedRequest,
} from "./types";
import {
  createDefaultCollection,
  createDefaultEnvironment,
  createId,
  inferBodyMode,
  normalizeAuth,
  normalizeRawContentType,
  parseParamsFromUrl,
  resolveRequestForExecution,
  SAMPLE_REQUEST_URL,
  syncParamsIntoUrl,
} from "./utils/http";
import type { ImportResult, ParsedCurlRequest } from "./utils/import";
import {
  applyTheme,
  loadThemePreference,
  saveThemePreference,
  type ThemePreference,
} from "./utils/theme";

function createInitialDraft(
  collection?: Collection,
  reqOverride?: SavedRequest,
  useEnvBaseUrl = true,
): RequestDraft {
  const sample = reqOverride ?? collection?.requests[0];
  if (sample && collection) {
    return {
      name: sample.name,
      method: sample.method,
      url: sample.url,
      params:
        sample.params.length > 0
          ? sample.params
          : parseParamsFromUrl(sample.url),
      headers: sample.headers,
      body: sample.body,
      bodyMode: inferBodyMode(sample.body_mode, sample.body),
      rawContentType: normalizeRawContentType(sample.raw_content_type),
      formUrlEncoded: sample.form_urlencoded ?? [],
      formData: sample.form_data ?? [],
      auth: normalizeAuth(sample.auth),
      checks: sample.checks ?? [],
      verifySsl: sample.verify_ssl ?? true,
      timeoutSec: sample.timeout_sec ?? 30,
      activeCollectionId: collection.id,
      activeRequestId: sample.id,
    };
  }
  return {
    name: "",
    method: "GET" as HttpMethod,
    url: useEnvBaseUrl ? "{{base_url}}/anything" : SAMPLE_REQUEST_URL,
    params: [],
    headers: [{ key: "Accept", value: "application/json", enabled: true }],
    body: "",
    bodyMode: "none",
    rawContentType: "text/plain",
    formUrlEncoded: [],
    formData: [],
    auth: { type: "none" },
    checks: [],
    verifySsl: true,
    timeoutSec: 30,
    activeCollectionId: null,
    activeRequestId: null,
  };
}

function createTab(draft: RequestDraft, dirty = false): RequestTab {
  return {
    id: createId("tab"),
    draft,
    response: null,
    previousResponse: null,
    error: null,
    loading: false,
    dirty,
  };
}

const ONBOARDING_STORAGE_KEY = "tinybadger_onboarding_complete";

function shouldShowOnboarding(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) !== "true";
  } catch {
    return false;
  }
}

export default function App() {
  const defaultCollection = useRef<Collection>(createDefaultCollection()).current;
  const defaultEnvironment = useRef<Environment>(
    createDefaultEnvironment(),
  ).current;
  const initialTab = useRef<RequestTab>(
    createTab(createInitialDraft(defaultCollection)),
  ).current;
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  const [storageDir, setStorageDir] = useState<string | null>(null);
  const [gitStatus, setGitStatus] = useState<GitStatusSummary | null>(null);
  const [gitRefreshing, setGitRefreshing] = useState(false);
  const [memoryMb, setMemoryMb] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [envModalOpen, setEnvModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() =>
    shouldShowOnboarding(),
  );

  const handleCompleteOnboarding = useCallback((openImportAfter = false) => {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
    } catch {
      // Ignore storage access errors
    }
    setOnboardingOpen(false);
    if (openImportAfter) {
      setImportModalOpen(true);
    }
  }, []);

  const [collections, setCollections] = useState<Collection[]>([
    defaultCollection,
  ]);
  const [environments, setEnvironments] = useState<Environment[]>([
    defaultEnvironment,
  ]);
  const [activeEnvId, setActiveEnvId] = useState<string | null>(
    defaultEnvironment.id,
  );
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [tabs, setTabs] = useState<RequestTab[]>([initialTab]);
  const [activeTabId, setActiveTabId] = useState<string>(initialTab.id);
  const [layout, setLayout] = useState<ResponseLayout>("bottom");
  const [theme, setTheme] = useState<ThemePreference>(() =>
    loadThemePreference(),
  );
  const [savePopoverOpen, setSavePopoverOpen] = useState(false);

  // Apply theme & listen to OS color-scheme changes while in "system" mode
  useEffect(() => {
    applyTheme(theme);
    saveThemePreference(theme);

    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  );
  const draft = activeTab.draft;

  const activeEnv = useMemo(
    () => environments.find((e) => e.id === activeEnvId) || null,
    [environments, activeEnvId],
  );

  const updateTab = useCallback(
    (tabId: string, updater: (tab: RequestTab) => RequestTab) => {
      setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
    },
    [],
  );

  const updateActiveDraft = useCallback(
    (updater: (prev: RequestDraft) => RequestDraft) => {
      updateTab(activeTab.id, (tab) => ({
        ...tab,
        dirty: true,
        draft: updater(tab.draft),
      }));
    },
    [activeTab.id, updateTab],
  );

  const refreshGitStatus = useCallback(
    async (dirOverride?: string | null) => {
      const targetDir = dirOverride ?? storageDir;
      if (!targetDir || !isTauriRuntime()) {
        setGitStatus(null);
        return;
      }
      setGitRefreshing(true);
      try {
        const status = await getGitStatus(targetDir);
        setGitStatus(status);
      } catch {
        setGitStatus(null);
      } finally {
        setGitRefreshing(false);
      }
    },
    [storageDir],
  );

  const handleProtectSecrets = useCallback(async (): Promise<boolean> => {
    if (!storageDir || !isTauriRuntime()) return false;
    try {
      await ensureSecretGitignore(storageDir);
      await refreshGitStatus(storageDir);
      return true;
    } catch {
      return false;
    }
  }, [refreshGitStatus, storageDir]);

  const hydrateFromStorage = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const [dir, loadedCollections, loadedEnvs, loadedHistory] =
        await Promise.all([
          getStorageDir(),
          loadCollections(),
          loadEnvironments(),
          loadHistory(),
        ]);
      setStorageDir(dir);
      setHistory(loadedHistory);
      void refreshGitStatus(dir);

      if (loadedCollections.length > 0) {
        setCollections(loadedCollections);
        const firstTab = createTab(createInitialDraft(loadedCollections[0]));
        setTabs([firstTab]);
        setActiveTabId(firstTab.id);
      } else {
        const starter = createDefaultCollection();
        setCollections([starter]);
        const firstTab = createTab(createInitialDraft(starter));
        setTabs([firstTab]);
        setActiveTabId(firstTab.id);
        await saveCollectionIpc(starter);
      }

      if (loadedEnvs.length > 0) {
        setEnvironments(loadedEnvs);
        setActiveEnvId((prev) =>
          prev && loadedEnvs.some((e) => e.id === prev)
            ? prev
            : loadedEnvs[0].id,
        );
      } else {
        const localEnv = createDefaultEnvironment();
        setEnvironments([localEnv]);
        setActiveEnvId(localEnv.id);
        await saveEnvironmentIpc(localEnv);
      }
    } catch (err) {
      updateTab(activeTab.id, (tab) => ({
        ...tab,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load local data from disk.",
      }));
    }
  }, [activeTab.id, updateTab]);

  useEffect(() => {
    void hydrateFromStorage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll live Rust process RSS memory usage every 3 seconds
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;

    const poll = async () => {
      try {
        const mb = await getMemoryUsageMb();
        if (active && Number.isFinite(mb)) {
          setMemoryMb(mb);
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleSend = useCallback(async () => {
    const targetTabId = activeTab.id;
    const currentDraft = activeTab.draft;
    if (activeTab.loading) return;

    updateTab(targetTabId, (tab) => ({ ...tab, loading: true, error: null }));

    try {
      if (!isTauriRuntime()) {
        throw new Error(
          "Tauri backend is not available in browser preview. Run TinyBadger with `npm run tauri dev`.",
        );
      }

      const resolved = resolveRequestForExecution(currentDraft, activeEnv);
      const timeoutMs =
        Math.max(5, Math.min(120, currentDraft.timeoutSec || 30)) * 1000;

      const result = await sendHttpRequest({
        method: resolved.method,
        url: resolved.url,
        params: [],
        headers: resolved.headers,
        body: resolved.body ? resolved.body : null,
        body_mode: resolved.bodyMode,
        raw_content_type: resolved.rawContentType,
        form_urlencoded: resolved.formUrlEncoded,
        form_data: resolved.formData,
        timeout_ms: timeoutMs,
        verify_ssl: currentDraft.verifySsl,
      });

      updateTab(targetTabId, (tab) => ({
        ...tab,
        loading: false,
        error: null,
        previousResponse: tab.response ?? tab.previousResponse,
        response: result,
      }));

      const entry: HistoryEntry = {
        id: createId("hist"),
        method: currentDraft.method,
        url: currentDraft.url,
        params: currentDraft.params,
        headers: currentDraft.headers,
        body: currentDraft.body,
        body_mode: currentDraft.bodyMode,
        raw_content_type: currentDraft.rawContentType,
        form_urlencoded: currentDraft.formUrlEncoded,
        form_data: currentDraft.formData,
        auth: currentDraft.auth,
        checks: currentDraft.checks,
        verify_ssl: currentDraft.verifySsl,
        timeout_sec: currentDraft.timeoutSec,
        status: result.status,
        latency_ms: result.latency_ms,
        size_bytes: result.size_bytes,
        timestamp: Date.now(),
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 100);
        if (isTauriRuntime()) {
          void saveHistoryIpc(next).catch(() => {});
        }
        return next;
      });
    } catch (err) {
      const message =
        typeof err === "string"
          ? err
          : err instanceof Error
            ? err.message
            : "Unknown error while sending request.";

      updateTab(targetTabId, (tab) => ({
        ...tab,
        loading: false,
        error: message,
      }));

      const entry: HistoryEntry = {
        id: createId("hist"),
        method: currentDraft.method,
        url: currentDraft.url,
        params: currentDraft.params,
        headers: currentDraft.headers,
        body: currentDraft.body,
        body_mode: currentDraft.bodyMode,
        raw_content_type: currentDraft.rawContentType,
        form_urlencoded: currentDraft.formUrlEncoded,
        form_data: currentDraft.formData,
        auth: currentDraft.auth,
        checks: currentDraft.checks,
        verify_ssl: currentDraft.verifySsl,
        timeout_sec: currentDraft.timeoutSec,
        status: null,
        latency_ms: null,
        size_bytes: null,
        timestamp: Date.now(),
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 100);
        if (isTauriRuntime()) {
          void saveHistoryIpc(next).catch(() => {});
        }
        return next;
      });
    }
  }, [activeEnv, activeTab, updateTab]);

  const handleSaveToCollection = useCallback(
    async (collectionId: string, name: string) => {
      const currentDraft = activeTab.draft;
      const requestId =
        currentDraft.activeCollectionId === collectionId &&
        currentDraft.activeRequestId
          ? currentDraft.activeRequestId
          : createId("req");

      const savedReq: SavedRequest = {
        id: requestId,
        name: name || currentDraft.url,
        method: currentDraft.method,
        url: currentDraft.url,
        params: currentDraft.params,
        headers: currentDraft.headers,
        body: currentDraft.body,
        body_mode: currentDraft.bodyMode,
        raw_content_type: currentDraft.rawContentType,
        form_urlencoded: currentDraft.formUrlEncoded,
        form_data: currentDraft.formData,
        auth: currentDraft.auth,
        checks: currentDraft.checks,
        verify_ssl: currentDraft.verifySsl,
        timeout_sec: currentDraft.timeoutSec,
      };

      const targetCol = collections.find((col) => col.id === collectionId);
      if (!targetCol) return;

      const exists = targetCol.requests.some((r) => r.id === requestId);
      const nextRequests = exists
        ? targetCol.requests.map((r) => (r.id === requestId ? savedReq : r))
        : [...targetCol.requests, savedReq];
      const updatedCollection: Collection = {
        ...targetCol,
        requests: nextRequests,
        updated_at: Date.now(),
      };

      setCollections((prev) =>
        prev.map((col) => (col.id === collectionId ? updatedCollection : col)),
      );

      updateTab(activeTab.id, (tab) => ({
        ...tab,
        dirty: false,
        draft: {
          ...tab.draft,
          name: savedReq.name,
          activeCollectionId: collectionId,
          activeRequestId: requestId,
        },
      }));

      if (isTauriRuntime()) {
        await saveCollectionIpc(updatedCollection)
          .then(() => refreshGitStatus())
          .catch((err) => {
            updateTab(activeTab.id, (tab) => ({ ...tab, error: String(err) }));
          });
      }
    },
    [activeTab, collections, refreshGitStatus, updateTab],
  );

  const handleNewTab = useCallback(() => {
    const nextTab = createTab(
      createInitialDraft(undefined, undefined, Boolean(activeEnv)),
    );
    setTabs((prev) => [...prev, nextTab]);
    setActiveTabId(nextTab.id);
    requestAnimationFrame(() => {
      urlInputRef.current?.focus();
      urlInputRef.current?.select();
    });
  }, [activeEnv]);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      if (tabs.length === 1) {
        const fresh = createTab(
          createInitialDraft(undefined, undefined, Boolean(activeEnv)),
        );
        setTabs([fresh]);
        setActiveTabId(fresh.id);
        return;
      }
      const idx = tabs.findIndex((t) => t.id === tabId);
      const remaining = tabs.filter((t) => t.id !== tabId);
      setTabs(remaining);
      if (tabId === activeTabId) {
        const nextIdx = Math.min(idx, remaining.length - 1);
        setActiveTabId(remaining[nextIdx].id);
      }
    },
    [activeEnv, activeTabId, tabs],
  );

  // Global keyboard shortcuts (Cmd/Ctrl+Enter, S, L, K, T, W)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();

      if (e.key === "Enter") {
        e.preventDefault();
        void handleSend();
      } else if (key === "s") {
        e.preventDefault();
        if (draft.activeCollectionId && draft.activeRequestId) {
          void handleSaveToCollection(draft.activeCollectionId, draft.name);
        } else {
          setSavePopoverOpen(true);
        }
      } else if (key === "l") {
        e.preventDefault();
        urlInputRef.current?.focus();
        urlInputRef.current?.select();
      } else if (key === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (key === "t") {
        e.preventDefault();
        handleNewTab();
      } else if (key === "w") {
        e.preventDefault();
        handleCloseTab(activeTab.id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTab.id,
    draft,
    handleCloseTab,
    handleNewTab,
    handleSaveToCollection,
    handleSend,
  ]);

  const handleSelectStorageDir = async () => {
    if (!isTauriRuntime()) return;
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Choose TinyBadger Local Storage Folder",
      });
      if (typeof selected === "string" && selected.trim() !== "") {
        await setStorageDirIpc(selected);
        await hydrateFromStorage();
      }
    } catch (err) {
      updateTab(activeTab.id, (tab) => ({ ...tab, error: String(err) }));
    }
  };

  const handleCreateCollection = async (name: string) => {
    const col: Collection = {
      id: createId(
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 24) || "col",
      ),
      name,
      requests: [],
      updated_at: Date.now(),
    };
    setCollections((prev) =>
      [...prev, col].sort((a, b) =>
        a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
      ),
    );
    if (isTauriRuntime()) {
      await saveCollectionIpc(col)
        .then(() => refreshGitStatus())
        .catch((err) =>
          updateTab(activeTab.id, (tab) => ({ ...tab, error: String(err) })),
        );
    }
  };

  const handleDeleteCollection = async (collectionId: string) => {
    setCollections((prev) => prev.filter((c) => c.id !== collectionId));
    setTabs((prev) =>
      prev.map((tab) =>
        tab.draft.activeCollectionId === collectionId
          ? {
              ...tab,
              draft: {
                ...tab.draft,
                activeCollectionId: null,
                activeRequestId: null,
              },
            }
          : tab,
      ),
    );
    if (isTauriRuntime()) {
      await deleteCollectionIpc(collectionId)
        .then(() => refreshGitStatus())
        .catch((err) =>
          updateTab(activeTab.id, (tab) => ({ ...tab, error: String(err) })),
        );
    }
  };

  const handleDeleteSavedRequest = async (
    collectionId: string,
    requestId: string,
  ) => {
    const targetCol = collections.find((col) => col.id === collectionId);
    if (!targetCol) return;

    const updated: Collection = {
      ...targetCol,
      requests: targetCol.requests.filter((r) => r.id !== requestId),
      updated_at: Date.now(),
    };

    setCollections((prev) =>
      prev.map((col) => (col.id === collectionId ? updated : col)),
    );
    setTabs((prev) =>
      prev.map((tab) =>
        tab.draft.activeRequestId === requestId
          ? {
              ...tab,
              draft: {
                ...tab.draft,
                activeCollectionId: null,
                activeRequestId: null,
              },
            }
          : tab,
      ),
    );
    if (isTauriRuntime()) {
      await saveCollectionIpc(updated)
        .then(() => refreshGitStatus())
        .catch((err) =>
          updateTab(activeTab.id, (tab) => ({ ...tab, error: String(err) })),
        );
    }
  };

  const handleCreateEnvironment = async (name: string) => {
    const env: Environment = {
      id: createId(
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 24) || "env",
      ),
      name,
      variables: [],
      updated_at: Date.now(),
    };
    setEnvironments((prev) =>
      [...prev, env].sort((a, b) =>
        a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
      ),
    );
    setActiveEnvId(env.id);
    if (isTauriRuntime()) {
      await saveEnvironmentIpc(env)
        .then(() => refreshGitStatus())
        .catch((err) =>
          updateTab(activeTab.id, (tab) => ({ ...tab, error: String(err) })),
        );
    }
  };

  const handleSaveEnvironment = async (updated: Environment) => {
    setEnvironments((prev) =>
      prev
        .map((env) => (env.id === updated.id ? updated : env))
        .sort((a, b) =>
          a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
        ),
    );
    if (isTauriRuntime()) {
      await saveEnvironmentIpc(updated)
        .then(() => refreshGitStatus())
        .catch((err) =>
          updateTab(activeTab.id, (tab) => ({ ...tab, error: String(err) })),
        );
    }
  };

  const handleDeleteEnvironment = async (id: string) => {
    const remaining = environments.filter((e) => e.id !== id);
    setEnvironments(remaining);
    if (activeEnvId === id) {
      setActiveEnvId(remaining[0]?.id ?? null);
    }
    if (isTauriRuntime()) {
      await deleteEnvironmentIpc(id)
        .then(() => refreshGitStatus())
        .catch((err) =>
          updateTab(activeTab.id, (tab) => ({ ...tab, error: String(err) })),
        );
    }
  };

  const handleExtractToEnv = async (
    varName: string,
    value: string,
    secret: boolean,
  ) => {
    if (!activeEnv) return;
    const trimmedKey = varName.trim();
    if (!trimmedKey) return;

    const existingIdx = activeEnv.variables.findIndex(
      (v) => v.key.trim() === trimmedKey,
    );
    const nextVars =
      existingIdx >= 0
        ? activeEnv.variables.map((v, idx) =>
            idx === existingIdx
              ? { ...v, value, enabled: true, secret: secret || v.secret }
              : v,
          )
        : [
            ...activeEnv.variables,
            { key: trimmedKey, value, enabled: true, secret },
          ];

    await handleSaveEnvironment({
      ...activeEnv,
      variables: nextVars,
      updated_at: Date.now(),
    });
  };

  const handleImportCurl = useCallback(
    (parsed: ParsedCurlRequest) => {
      updateActiveDraft(() => ({
        name: "",
        method: parsed.method,
        url: parsed.url,
        params: parsed.params,
        headers: parsed.headers,
        body: parsed.body,
        bodyMode: inferBodyMode(undefined, parsed.body),
        rawContentType: "text/plain",
        formUrlEncoded: [],
        formData: [],
        auth: normalizeAuth(parsed.auth),
        checks: [],
        verifySsl: true,
        timeoutSec: 30,
        activeCollectionId: null,
        activeRequestId: null,
      }));
      updateTab(activeTab.id, (tab) => ({ ...tab, error: null }));
    },
    [activeTab.id, updateActiveDraft, updateTab],
  );

  const handleImportResult = useCallback(
    async (result: ImportResult): Promise<string> => {
      if (result.kind === "curl") {
        handleImportCurl(result.request);
        return `Imported ${result.request.method} request from cURL`;
      }

      if (result.kind === "environment") {
        setEnvironments((prev) =>
          [...prev, result.environment].sort((a, b) =>
            a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
          ),
        );
        setActiveEnvId(result.environment.id);
        if (isTauriRuntime()) {
          await saveEnvironmentIpc(result.environment);
          void refreshGitStatus();
        }
        return `Imported ${result.variableCount} variable${result.variableCount === 1 ? "" : "s"} into ${result.environment.name}`;
      }

      setCollections((prev) =>
        [...prev, ...result.collections].sort((a, b) =>
          a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
        ),
      );
      if (isTauriRuntime()) {
        for (const col of result.collections) {
          await saveCollectionIpc(col);
        }
        void refreshGitStatus();
      }
      const first = result.collections[0];
      if (first?.requests[0]) {
        const opened = createTab(createInitialDraft(first, first.requests[0]));
        setTabs((prev) => [...prev, opened]);
        setActiveTabId(opened.id);
      }
      return `Imported ${result.requestCount} request${result.requestCount === 1 ? "" : "s"} across ${result.folderCount} folder${result.folderCount === 1 ? "" : "s"}`;
    },
    [handleImportCurl, refreshGitStatus],
  );

  const handleClearHistory = async () => {
    setHistory([]);
    if (isTauriRuntime()) {
      await saveHistoryIpc([]).catch(() => {});
    }
  };

  const handleUrlChange = (nextUrl: string) => {
    updateActiveDraft((prev) => ({
      ...prev,
      url: nextUrl,
      params: parseParamsFromUrl(nextUrl),
    }));
  };

  const handleParamsChange = (nextParams: KeyValuePair[]) => {
    updateActiveDraft((prev) => ({
      ...prev,
      params: nextParams,
      url: syncParamsIntoUrl(prev.url, nextParams),
    }));
  };

  const handleSelectSavedRequest = (
    collectionId: string,
    req: SavedRequest,
  ) => {
    const existing = tabs.find(
      (t) =>
        t.draft.activeCollectionId === collectionId &&
        t.draft.activeRequestId === req.id,
    );
    if (existing) {
      setActiveTabId(existing.id);
      return;
    }

    const col = collections.find((c) => c.id === collectionId);
    const nextDraft = createInitialDraft(
      col ?? { id: collectionId, name: "", requests: [req], updated_at: 0 },
      req,
    );

    if (activeTab.dirty || activeTab.response) {
      const opened = createTab(nextDraft);
      setTabs((prev) => [...prev, opened]);
      setActiveTabId(opened.id);
    } else {
      updateTab(activeTab.id, (tab) => ({
        ...tab,
        draft: nextDraft,
        dirty: false,
        error: null,
      }));
    }
  };

  const handleSelectHistoryEntry = (entry: HistoryEntry) => {
    const nextDraft: RequestDraft = {
      name: "",
      method: entry.method,
      url: entry.url,
      params:
        entry.params.length > 0 ? entry.params : parseParamsFromUrl(entry.url),
      headers: entry.headers,
      body: entry.body,
      bodyMode: inferBodyMode(entry.body_mode, entry.body),
      rawContentType: normalizeRawContentType(entry.raw_content_type),
      formUrlEncoded: entry.form_urlencoded ?? [],
      formData: entry.form_data ?? [],
      auth: normalizeAuth(entry.auth),
      checks: entry.checks ?? [],
      verifySsl: entry.verify_ssl ?? true,
      timeoutSec: entry.timeout_sec ?? 30,
      activeCollectionId: null,
      activeRequestId: null,
    };

    if (activeTab.dirty) {
      const opened = createTab(nextDraft);
      setTabs((prev) => [...prev, opened]);
      setActiveTabId(opened.id);
    } else {
      updateTab(activeTab.id, (tab) => ({
        ...tab,
        draft: nextDraft,
        dirty: false,
        error: null,
      }));
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-base text-fg">
      <Header
        storageDir={storageDir}
        memoryMb={memoryMb}
        environments={environments}
        activeEnvId={activeEnvId}
        theme={theme}
        layout={layout}
        onSelectActiveEnv={setActiveEnvId}
        onOpenEnvModal={() => setEnvModalOpen(true)}
        onSelectStorageDir={() => void handleSelectStorageDir()}
        onOpenPalette={() => setPaletteOpen(true)}
        onChangeTheme={setTheme}
        onReplayOnboarding={() => setOnboardingOpen(true)}
        onToggleLayout={() =>
          setLayout((prev) => (prev === "bottom" ? "right" : "bottom"))
        }
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          collections={collections}
          history={history}
          activeCollectionId={draft.activeCollectionId}
          activeRequestId={draft.activeRequestId}
          gitStatus={gitStatus}
          gitRefreshing={gitRefreshing}
          onRefreshGit={() => void refreshGitStatus()}
          onSelectSavedRequest={handleSelectSavedRequest}
          onSelectHistoryEntry={handleSelectHistoryEntry}
          onCreateCollection={(name) => void handleCreateCollection(name)}
          onDeleteCollection={(id) => void handleDeleteCollection(id)}
          onDeleteSavedRequest={(cid, rid) =>
            void handleDeleteSavedRequest(cid, rid)
          }
          onClearHistory={() => void handleClearHistory()}
          onNewDraft={handleNewTab}
          onOpenImport={() => setImportModalOpen(true)}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <TabBar
            tabs={tabs}
            activeTabId={activeTab.id}
            onSelectTab={setActiveTabId}
            onCloseTab={handleCloseTab}
            onNewTab={handleNewTab}
          />

          <main
            className={`flex min-h-0 min-w-0 flex-1 overflow-hidden ${
              layout === "bottom" ? "flex-col" : "flex-row"
            }`}
          >
            <div
              className={`flex min-h-0 min-w-0 flex-1 overflow-hidden ${
                layout === "bottom"
                  ? "border-b border-line"
                  : "border-r border-line"
              }`}
            >
              <RequestBuilder
                draft={draft}
                collections={collections}
                activeEnv={activeEnv}
                loading={activeTab.loading}
                urlInputRef={urlInputRef}
                savePopoverOpen={savePopoverOpen}
                onSavePopoverChange={setSavePopoverOpen}
                onMethodChange={(method) =>
                  updateActiveDraft((prev) => ({ ...prev, method }))
                }
                onUrlChange={handleUrlChange}
                onParamsChange={handleParamsChange}
                onHeadersChange={(headers) =>
                  updateActiveDraft((prev) => ({ ...prev, headers }))
                }
                onBodyChange={(body) =>
                  updateActiveDraft((prev) => ({ ...prev, body }))
                }
                onBodyModeChange={(bodyMode) =>
                  updateActiveDraft((prev) => ({ ...prev, bodyMode }))
                }
                onRawContentTypeChange={(rawContentType) =>
                  updateActiveDraft((prev) => ({ ...prev, rawContentType }))
                }
                onFormUrlEncodedChange={(formUrlEncoded) =>
                  updateActiveDraft((prev) => ({ ...prev, formUrlEncoded }))
                }
                onFormDataChange={(formData) =>
                  updateActiveDraft((prev) => ({ ...prev, formData }))
                }
                onAuthChange={(auth) =>
                  updateActiveDraft((prev) => ({ ...prev, auth }))
                }
                onChecksChange={(checks) =>
                  updateActiveDraft((prev) => ({ ...prev, checks }))
                }
                onSettingsChange={(patch) =>
                  updateActiveDraft((prev) => ({ ...prev, ...patch }))
                }
                onImportCurl={handleImportCurl}
                onSend={() => void handleSend()}
                onSaveToCollection={(cid, name) =>
                  void handleSaveToCollection(cid, name)
                }
              />
            </div>

            <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
              <ResponseViewer
                response={activeTab.response}
                previousResponse={activeTab.previousResponse}
                checks={draft.checks}
                error={activeTab.error}
                loading={activeTab.loading}
                activeEnv={activeEnv}
                onExtractToEnv={(varName, value, secret) =>
                  void handleExtractToEnv(varName, value, secret)
                }
              />
            </div>
          </main>
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        collections={collections}
        history={history}
        onClose={() => setPaletteOpen(false)}
        onSelectCollectionRequest={handleSelectSavedRequest}
        onSelectHistoryEntry={handleSelectHistoryEntry}
      />

      <EnvironmentModal
        open={envModalOpen}
        environments={environments}
        activeEnvId={activeEnvId}
        gitStatus={gitStatus}
        onProtectSecrets={handleProtectSecrets}
        onClose={() => setEnvModalOpen(false)}
        onSelectActiveEnv={setActiveEnvId}
        onCreateEnvironment={(name) => void handleCreateEnvironment(name)}
        onSaveEnvironment={(env) => void handleSaveEnvironment(env)}
        onDeleteEnvironment={(id) => void handleDeleteEnvironment(id)}
      />

      <ImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportResult}
      />

      <OnboardingModal
        open={onboardingOpen}
        storageDir={storageDir}
        theme={theme}
        onChangeTheme={setTheme}
        onSelectStorageDir={() => void handleSelectStorageDir()}
        onComplete={handleCompleteOnboarding}
      />
    </div>
  );
}
