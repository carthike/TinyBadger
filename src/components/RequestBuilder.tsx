import { useMemo, useState, type RefObject } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  AlertCircle,
  Bookmark,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import {
  HTTP_METHODS,
  type AuthConfig,
  type BodyMode,
  type CheckOperator,
  type CheckTarget,
  type Collection,
  type Environment,
  type FormDataEntry,
  type HttpMethod,
  type KeyValuePair,
  type RawContentType,
  type RequestDraft,
  type ResponseCheck,
} from "../types";
import { createEmptyCheck, OPERATORS_BY_TARGET } from "../utils/checks";
import {
  createEmptyFormDataEntry,
  getFolderBasename,
  methodTextColor,
  normalizeAuth,
  resolveRequestForExecution,
  tryFormatJson,
} from "../utils/http";
import {
  isCurlInput,
  parseCurlCommand,
  type ParsedCurlRequest,
} from "../utils/import";
import {
  generateSnippet,
  SNIPPET_OPTIONS,
  type SnippetTarget,
} from "../utils/snippets";
import { KeyValueEditor } from "./KeyValueEditor";

type BuilderTab = "params" | "headers" | "body" | "auth" | "checks";

interface RequestBuilderProps {
  draft: RequestDraft;
  collections: Collection[];
  activeEnv: Environment | null;
  loading: boolean;
  urlInputRef: RefObject<HTMLInputElement | null>;
  savePopoverOpen: boolean;
  onSavePopoverChange: (open: boolean) => void;
  onMethodChange: (method: HttpMethod) => void;
  onUrlChange: (url: string) => void;
  onParamsChange: (params: KeyValuePair[]) => void;
  onHeadersChange: (headers: KeyValuePair[]) => void;
  onBodyChange: (body: string) => void;
  onBodyModeChange: (mode: BodyMode) => void;
  onRawContentTypeChange: (contentType: RawContentType) => void;
  onFormUrlEncodedChange: (pairs: KeyValuePair[]) => void;
  onFormDataChange: (entries: FormDataEntry[]) => void;
  onAuthChange: (auth: AuthConfig) => void;
  onChecksChange: (checks: ResponseCheck[]) => void;
  onSettingsChange: (patch: { verifySsl?: boolean; timeoutSec?: number }) => void;
  onImportCurl: (parsed: ParsedCurlRequest) => void;
  onSend: () => void;
  onSaveToCollection: (collectionId: string, name: string) => void;
}

const BODY_MODES: { id: BodyMode; label: string }[] = [
  { id: "none", label: "None" },
  { id: "json", label: "JSON" },
  { id: "urlencoded", label: "x-www-form-urlencoded" },
  { id: "form_data", label: "form-data" },
  { id: "raw", label: "Raw" },
];

export function RequestBuilder({
  draft,
  collections,
  activeEnv,
  loading,
  urlInputRef,
  savePopoverOpen,
  onSavePopoverChange,
  onMethodChange,
  onUrlChange,
  onParamsChange,
  onHeadersChange,
  onBodyChange,
  onBodyModeChange,
  onRawContentTypeChange,
  onFormUrlEncodedChange,
  onFormDataChange,
  onAuthChange,
  onChecksChange,
  onSettingsChange,
  onImportCurl,
  onSend,
  onSaveToCollection,
}: RequestBuilderProps) {
  const [tab, setTab] = useState<BuilderTab>("params");
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [curlImported, setCurlImported] = useState<string | null>(null);
  const [showAuthSecret, setShowAuthSecret] = useState(false);
  const [saveName, setSaveName] = useState(draft.name || "");
  const [targetCollectionId, setTargetCollectionId] = useState(
    draft.activeCollectionId || collections[0]?.id || "",
  );

  const auth = normalizeAuth(draft.auth);

  const resolvedPreview = useMemo(
    () => resolveRequestForExecution(draft, activeEnv),
    [draft, activeEnv],
  );

  const handleUrlPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    if (!isCurlInput(pasted)) return;
    try {
      const parsed = parseCurlCommand(pasted);
      e.preventDefault();
      onImportCurl(parsed);
      setCurlImported("Imported from cURL");
      setTimeout(() => setCurlImported(null), 2200);
    } catch {
      // Fall back to normal paste if the snippet isn't a complete cURL command
    }
  };

  const handleCopySnippet = async (target: SnippetTarget, label: string) => {
    const snippet = generateSnippet(target, draft, activeEnv);
    setCopyMenuOpen(false);
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedLabel(label);
      setTimeout(() => setCopiedLabel(null), 1600);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const activeParamsCount = draft.params.filter(
    (p) => p.enabled && p.key.trim() !== "",
  ).length;
  const activeHeadersCount = draft.headers.filter(
    (h) => h.enabled && h.key.trim() !== "",
  ).length;
  const activeChecksCount = draft.checks.filter((c) => c.enabled).length;

  const jsonCheck = tryFormatJson(draft.body);
  const bodyHasError =
    draft.bodyMode === "json" &&
    draft.body.trim().length > 0 &&
    !draft.body.includes("{{") &&
    jsonCheck.error !== null;

  const hasBodyContent =
    draft.bodyMode === "urlencoded"
      ? draft.formUrlEncoded.some((p) => p.enabled && p.key.trim() !== "")
      : draft.bodyMode === "form_data"
        ? draft.formData.some((f) => f.enabled && f.key.trim() !== "")
        : draft.bodyMode === "json" || draft.bodyMode === "raw"
          ? draft.body.trim().length > 0
          : false;

  const handleOpenSave = () => {
    setSaveName(draft.name || "");
    setTargetCollectionId(
      draft.activeCollectionId || collections[0]?.id || "",
    );
    setCopyMenuOpen(false);
    setSettingsOpen(false);
    onSavePopoverChange(!savePopoverOpen);
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenId = targetCollectionId || collections[0]?.id;
    if (!chosenId) return;
    onSaveToCollection(chosenId, saveName.trim() || draft.url);
    onSavePopoverChange(false);
  };

  const handleFormatJson = () => {
    if (!draft.body.trim()) return;
    const result = tryFormatJson(draft.body);
    if (!result.error) {
      onBodyChange(result.formatted);
    }
  };

  const handleAuthTypeChange = (nextType: AuthConfig["type"]) => {
    if (nextType === "none") {
      onAuthChange({ type: "none" });
    } else if (nextType === "bearer") {
      onAuthChange({
        type: "bearer",
        token: auth.type === "bearer" ? auth.token : "",
      });
    } else if (nextType === "basic") {
      onAuthChange({
        type: "basic",
        username: auth.type === "basic" ? auth.username : "",
        password: auth.type === "basic" ? auth.password : "",
      });
    } else {
      onAuthChange({
        type: "api_key",
        key: auth.type === "api_key" ? auth.key : "X-API-Key",
        value: auth.type === "api_key" ? auth.value : "",
        add_to: auth.type === "api_key" ? auth.add_to : "header",
      });
    }
  };

  const handleFormDataUpdate = (
    index: number,
    patch: Partial<FormDataEntry>,
  ) => {
    onFormDataChange(
      draft.formData.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    );
  };

  const handlePickFormDataFile = async (index: number) => {
    try {
      const selected = await open({
        multiple: false,
        directory: false,
        title: "Select file to attach",
      });
      if (typeof selected === "string" && selected.trim() !== "") {
        handleFormDataUpdate(index, { value: selected, entry_type: "file" });
      }
    } catch {
      // Dialog unavailable in non-Tauri preview
    }
  };

  const handleUpdateCheck = (index: number, patch: Partial<ResponseCheck>) => {
    onChecksChange(
      draft.checks.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    );
  };

  return (
    <section className="@container flex min-h-0 flex-1 flex-col bg-surface">
      {/* URL Bar */}
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-line px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="flex min-w-0 flex-1 items-center rounded-lg border border-line bg-input transition focus-within:border-emerald-500/60">
            <select
              aria-label="HTTP Method"
              value={draft.method}
              onChange={(e) => onMethodChange(e.target.value as HttpMethod)}
              className={`h-9 cursor-pointer appearance-none rounded-l-lg bg-transparent pl-3 pr-2 font-mono text-[12px] font-semibold focus:outline-none ${methodTextColor(draft.method)}`}
            >
              {HTTP_METHODS.map((m) => (
                <option key={m} value={m} className="bg-surface text-fg">
                  {m}
                </option>
              ))}
            </select>

            <div className="h-5 w-px bg-line" />

            <input
              ref={urlInputRef}
              type="text"
              value={draft.url}
              onChange={(e) => onUrlChange(e.target.value)}
              onPaste={handleUrlPaste}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
              placeholder="{{base_url}}/anything or paste cURL"
              spellCheck={false}
              className="h-9 min-w-0 flex-1 bg-transparent px-3 font-mono text-[13px] text-fg placeholder:text-fg-muted focus:outline-none"
            />
          </div>

          {/* Copy as... Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setCopyMenuOpen((v) => !v);
                setSettingsOpen(false);
                onSavePopoverChange(false);
              }}
              title="Copy resolved request as code snippet"
              className={`flex h-9 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[12px] font-medium transition ${
                copiedLabel
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-line bg-subtle text-fg-secondary hover:border-line-strong hover:text-fg"
              }`}
            >
              {copiedLabel ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Terminal className="h-3.5 w-3.5" />
              )}
              <span className="hidden @[600px]:inline">
                {copiedLabel ? "Copied!" : "Copy as"}
              </span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            {copyMenuOpen && (
              <div className="absolute right-0 top-11 z-20 flex w-44 flex-col rounded-lg border border-line-strong bg-elevated p-1 shadow-xl dark:shadow-2xl">
                {SNIPPET_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void handleCopySnippet(opt.id, opt.label)}
                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[12px] text-fg-secondary transition hover:bg-subtle hover:text-fg"
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Request Settings */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setSettingsOpen((v) => !v);
                setCopyMenuOpen(false);
                onSavePopoverChange(false);
              }}
              title="Request settings (SSL verification & timeout)"
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                !draft.verifySsl
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-line bg-subtle text-fg-secondary hover:border-line-strong hover:text-fg"
              }`}
            >
              {draft.verifySsl ? (
                <Settings2 className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
            </button>

            {settingsOpen && (
              <div className="absolute right-0 top-11 z-20 flex w-64 flex-col gap-3 rounded-lg border border-line-strong bg-elevated p-3 shadow-xl dark:shadow-2xl">
                <div className="text-[11px] font-semibold text-fg">
                  Request Settings
                </div>

                <label className="flex cursor-pointer items-start justify-between gap-2 text-[11px]">
                  <div>
                    <div className="font-medium text-fg">
                      Verify SSL certificates
                    </div>
                    <div className="text-[10px] text-fg-muted">
                      Disable only for self-signed local HTTPS.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.verifySsl}
                    onChange={(e) =>
                      onSettingsChange({ verifySsl: e.target.checked })
                    }
                    className="mt-0.5 h-3.5 w-3.5 rounded border-line-strong bg-input accent-emerald-500"
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-fg">Timeout</span>
                    <span className="font-mono text-fg-secondary">
                      {draft.timeoutSec}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={120}
                    step={5}
                    value={draft.timeoutSec}
                    onChange={(e) =>
                      onSettingsChange({ timeoutSec: Number(e.target.value) })
                    }
                    className="h-1.5 w-full cursor-pointer accent-emerald-500"
                  />
                  <div className="flex justify-between font-mono text-[9px] text-fg-muted">
                    <span>5s</span>
                    <span>30s</span>
                    <span>120s</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={handleOpenSave}
              title="Save request to collection (⌘S)"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-subtle px-2.5 text-[12px] font-medium text-fg-secondary transition hover:border-line-strong hover:text-fg"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="hidden @[600px]:inline">Save</span>
            </button>

            {savePopoverOpen && (
              <form
                onSubmit={handleSaveSubmit}
                className="absolute right-0 top-11 z-20 flex w-72 flex-col gap-2.5 rounded-lg border border-line-strong bg-elevated p-3 shadow-xl dark:shadow-2xl"
              >
                <div className="text-[11px] font-medium text-fg">
                  Save to collection
                </div>
                <input
                  autoFocus
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") onSavePopoverChange(false);
                  }}
                  placeholder="Request name (e.g. Echo Request)"
                  className="h-8 rounded-md border border-line-strong bg-input px-2.5 text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/60 focus:outline-none"
                />
                <select
                  value={targetCollectionId || collections[0]?.id || ""}
                  onChange={(e) => setTargetCollectionId(e.target.value)}
                  className="h-8 rounded-md border border-line-strong bg-input px-2 text-[12px] text-fg focus:border-emerald-500/60 focus:outline-none"
                >
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex justify-end gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onSavePopoverChange(false)}
                    className="rounded-md px-2.5 py-1 text-[11px] text-fg-secondary hover:bg-subtle hover:text-fg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}
          </div>

          <button
            type="button"
            onClick={onSend}
            disabled={loading}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-[12px] font-semibold text-zinc-950 shadow-sm transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>{loading ? "Sending..." : "Send"}</span>
          </button>
        </div>

        {(curlImported ||
          !draft.verifySsl ||
          resolvedPreview.unresolvedVars.length > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {curlImported && (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                <Check className="h-3 w-3" />
                {curlImported}
              </span>
            )}
            {!draft.verifySsl && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                <ShieldAlert className="h-3 w-3" />
                SSL verification off
              </span>
            )}
            {resolvedPreview.unresolvedVars.length > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                <AlertCircle className="h-3 w-3 shrink-0" />
                <span>
                  Unresolved variable
                  {resolvedPreview.unresolvedVars.length > 1 ? "s" : ""}:
                </span>
                <div className="flex flex-wrap gap-1">
                  {resolvedPreview.unresolvedVars.map((name) => (
                    <code
                      key={name}
                      className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.2 font-mono text-[10px] text-amber-800 dark:text-amber-300"
                    >
                      {`{{${name}}}`}
                    </code>
                  ))}
                </div>
                {!activeEnv && (
                  <span className="text-fg-muted">(select an environment)</span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex shrink-0 items-center justify-between border-b border-line px-3.5">
        <div className="flex items-center gap-4">
          {(
            [
              { id: "params", label: "Params", count: activeParamsCount },
              { id: "headers", label: "Headers", count: activeHeadersCount },
              { id: "body", label: "Body", count: 0 },
              { id: "auth", label: "Auth", count: 0 },
              { id: "checks", label: "Checks", count: activeChecksCount },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 border-b-2 py-2 text-[12px] font-medium transition ${
                  active
                    ? "border-emerald-500 text-fg dark:border-emerald-400"
                    : "border-transparent text-fg-muted hover:text-fg-secondary"
                }`}
              >
                <span>{item.label}</span>
                {(item.id === "params" ||
                  item.id === "headers" ||
                  item.id === "checks") &&
                  item.count > 0 && (
                    <span className="rounded bg-subtle px-1.5 py-0.2 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                      {item.count}
                    </span>
                  )}
                {item.id === "body" && hasBodyContent && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      bodyHasError ? "bg-amber-500" : "bg-emerald-500 dark:bg-emerald-400"
                    }`}
                  />
                )}
                {item.id === "auth" && auth.type !== "none" && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        {tab === "body" && draft.bodyMode === "json" && (
          <button
            type="button"
            onClick={handleFormatJson}
            disabled={!draft.body.trim() || bodyHasError}
            className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-fg-secondary transition hover:bg-subtle hover:text-fg disabled:opacity-40"
          >
            <Sparkles className="h-3 w-3" />
            Format JSON
          </button>
        )}

        {tab === "body" && draft.bodyMode === "raw" && (
          <select
            aria-label="Raw Content-Type"
            value={draft.rawContentType}
            onChange={(e) =>
              onRawContentTypeChange(e.target.value as RawContentType)
            }
            className="h-6 rounded border border-line bg-subtle px-2 font-mono text-[10px] text-fg-secondary focus:border-emerald-500/50 focus:outline-none"
          >
            <option value="text/plain">text/plain</option>
            <option value="application/xml">application/xml</option>
            <option value="text/html">text/html</option>
          </select>
        )}
      </div>

      {/* Tab Content */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
        {tab === "params" && (
          <KeyValueEditor
            pairs={draft.params}
            onChange={onParamsChange}
            keyPlaceholder="page"
            valuePlaceholder="{{value}}"
            emptyHint="Add query parameters to append to the request URL."
          />
        )}

        {tab === "headers" && (
          <KeyValueEditor
            pairs={draft.headers}
            onChange={onHeadersChange}
            keyPlaceholder="Content-Type"
            valuePlaceholder="application/json"
            emptyHint="Add custom HTTP request headers."
          />
        )}

        {tab === "body" && (
          <div className="flex h-full min-h-[150px] flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {BODY_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onBodyModeChange(mode.id)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                    draft.bodyMode === mode.id
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-line bg-subtle text-fg-secondary hover:border-line-strong hover:text-fg"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {(draft.method === "GET" || draft.method === "HEAD") &&
              draft.bodyMode !== "none" && (
                <div className="flex items-center gap-2 rounded-md border border-line bg-subtle px-2.5 py-1.5 text-[11px] text-fg-secondary">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
                  <span>
                    {draft.method} requests do not transmit a request body.
                  </span>
                </div>
              )}

            {draft.bodyMode === "none" && (
              <p className="py-2 text-[12px] text-fg-muted">
                This request does not have a body.
              </p>
            )}

            {draft.bodyMode === "json" && (
              <>
                <textarea
                  value={draft.body}
                  onChange={(e) => onBodyChange(e.target.value)}
                  spellCheck={false}
                  placeholder={'{\n  "hello": "{{base_url}}"\n}'}
                  className="min-h-[110px] flex-1 resize-none rounded-lg border border-line bg-input p-3 font-mono text-[12px] leading-relaxed text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
                />
                {bodyHasError ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate font-mono">
                      {jsonCheck.error}
                    </span>
                  </div>
                ) : (
                  <p className="text-[10px] text-fg-muted">
                    Auto-sets{" "}
                    <code className="font-mono text-fg-secondary">
                      Content-Type: application/json
                    </code>{" "}
                    if not overridden in Headers.
                  </p>
                )}
              </>
            )}

            {draft.bodyMode === "raw" && (
              <textarea
                value={draft.body}
                onChange={(e) => onBodyChange(e.target.value)}
                spellCheck={false}
                placeholder={
                  draft.rawContentType === "application/xml"
                    ? "<request><hello>tinybadger</hello></request>"
                    : draft.rawContentType === "text/html"
                      ? "<h1>Hello TinyBadger</h1>"
                      : "Plain text body..."
                }
                className="min-h-[110px] flex-1 resize-none rounded-lg border border-line bg-input p-3 font-mono text-[12px] leading-relaxed text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
              />
            )}

            {draft.bodyMode === "urlencoded" && (
              <KeyValueEditor
                pairs={draft.formUrlEncoded}
                onChange={onFormUrlEncodedChange}
                keyPlaceholder="grant_type"
                valuePlaceholder="{{value}}"
                emptyHint="Add URL-encoded form fields (sent as application/x-www-form-urlencoded)."
              />
            )}

            {draft.bodyMode === "form_data" && (
              <div className="flex flex-col gap-1.5">
                {draft.formData.length === 0 ? (
                  <div className="flex flex-col items-start gap-2 py-2">
                    <p className="text-[12px] text-fg-muted">
                      Add multipart text fields or attach local files.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onFormDataChange([
                          ...draft.formData,
                          createEmptyFormDataEntry(),
                        ])
                      }
                      className="flex items-center gap-1 rounded-md border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-fg-secondary hover:text-fg"
                    >
                      <Plus className="h-3 w-3" />
                      Add field
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-[24px_1fr_68px_1.3fr_28px] items-center gap-2 px-1 text-[10px] font-medium uppercase tracking-wider text-fg-muted">
                      <span />
                      <span>Field</span>
                      <span>Type</span>
                      <span>Value / File</span>
                      <span />
                    </div>
                    {draft.formData.map((entry, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-[24px_1fr_68px_1.3fr_28px] items-center gap-2"
                      >
                        <div className="flex justify-center">
                          <input
                            type="checkbox"
                            checked={entry.enabled}
                            onChange={(e) =>
                              handleFormDataUpdate(idx, {
                                enabled: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5 rounded border-line-strong bg-input accent-emerald-500"
                          />
                        </div>
                        <input
                          type="text"
                          value={entry.key}
                          onChange={(e) =>
                            handleFormDataUpdate(idx, { key: e.target.value })
                          }
                          placeholder="file"
                          spellCheck={false}
                          className="h-8 rounded-md border border-line bg-input px-2.5 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleFormDataUpdate(idx, {
                              entry_type:
                                entry.entry_type === "file" ? "text" : "file",
                              value: "",
                            })
                          }
                          className={`flex h-8 items-center justify-center gap-1 rounded-md border text-[11px] font-medium transition ${
                            entry.entry_type === "file"
                              ? "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                              : "border-line bg-subtle text-fg-secondary hover:text-fg"
                          }`}
                        >
                          {entry.entry_type === "file" ? (
                            <Paperclip className="h-3 w-3" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          <span>
                            {entry.entry_type === "file" ? "File" : "Text"}
                          </span>
                        </button>

                        {entry.entry_type === "file" ? (
                          <button
                            type="button"
                            onClick={() => void handlePickFormDataFile(idx)}
                            title={entry.value || "Choose a local file"}
                            className="flex h-8 items-center gap-1.5 overflow-hidden rounded-md border border-line bg-input px-2.5 text-left font-mono text-[11px] text-fg-secondary transition hover:border-sky-500/40 hover:text-fg"
                          >
                            <Paperclip className="h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400" />
                            <span className="truncate">
                              {entry.value
                                ? getFolderBasename(entry.value)
                                : "Choose file..."}
                            </span>
                          </button>
                        ) : (
                          <input
                            type="text"
                            value={entry.value}
                            onChange={(e) =>
                              handleFormDataUpdate(idx, {
                                value: e.target.value,
                              })
                            }
                            placeholder="{{value}}"
                            spellCheck={false}
                            className="h-8 rounded-md border border-line bg-input px-2.5 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
                          />
                        )}

                        <button
                          type="button"
                          title="Remove field"
                          onClick={() =>
                            onFormDataChange(
                              draft.formData.filter((_, i) => i !== idx),
                            )
                          }
                          className="flex h-7 w-7 items-center justify-center rounded text-fg-muted transition hover:bg-subtle hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onFormDataChange([
                            ...draft.formData,
                            createEmptyFormDataEntry(),
                          ])
                        }
                        className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-fg-secondary transition hover:bg-subtle hover:text-fg"
                      >
                        <Plus className="h-3 w-3" />
                        Add field
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "auth" && (
          <div className="flex max-w-xl flex-col gap-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "none", label: "None" },
                  { id: "bearer", label: "Bearer Token" },
                  { id: "basic", label: "Basic Auth" },
                  { id: "api_key", label: "API Key" },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleAuthTypeChange(option.id)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                    auth.type === option.id
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-line bg-subtle text-fg-secondary hover:border-line-strong hover:text-fg"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {auth.type === "none" && (
              <p className="text-[12px] text-fg-muted">
                No automatic authorization header or parameter will be added.
              </p>
            )}

            {auth.type === "bearer" && (
              <div className="flex flex-col gap-2">
                <label className="text-[11px] font-medium text-fg-secondary">
                  Token (supports{" "}
                  <code className="font-mono text-emerald-600 dark:text-emerald-400">
                    {"{{token}}"}
                  </code>
                  )
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showAuthSecret ? "text" : "password"}
                    value={auth.token}
                    onChange={(e) =>
                      onAuthChange({ type: "bearer", token: e.target.value })
                    }
                    placeholder="{{token}}"
                    spellCheck={false}
                    className="h-9 w-full rounded-md border border-line bg-input px-3 pr-9 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthSecret((v) => !v)}
                    className="absolute right-2.5 text-fg-muted hover:text-fg"
                  >
                    {showAuthSecret ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-fg-muted">
                  Injects{" "}
                  <code className="font-mono text-fg-secondary">
                    Authorization: Bearer &lt;token&gt;
                  </code>{" "}
                  on Send &amp; Copy as...
                </p>
              </div>
            )}

            {auth.type === "basic" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-fg-secondary">
                    Username
                  </label>
                  <input
                    type="text"
                    value={auth.username}
                    onChange={(e) =>
                      onAuthChange({
                        type: "basic",
                        username: e.target.value,
                        password: auth.password,
                      })
                    }
                    placeholder="{{username}}"
                    spellCheck={false}
                    className="h-9 rounded-md border border-line bg-input px-3 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-fg-secondary">
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showAuthSecret ? "text" : "password"}
                      value={auth.password}
                      onChange={(e) =>
                        onAuthChange({
                          type: "basic",
                          username: auth.username,
                          password: e.target.value,
                        })
                      }
                      placeholder="{{password}}"
                      spellCheck={false}
                      className="h-9 w-full rounded-md border border-line bg-input px-3 pr-9 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthSecret((v) => !v)}
                      className="absolute right-2.5 text-fg-muted hover:text-fg"
                    >
                      {showAuthSecret ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-fg-muted sm:col-span-2">
                  Injects{" "}
                  <code className="font-mono text-fg-secondary">
                    Authorization: Basic &lt;base64&gt;
                  </code>{" "}
                  on Send &amp; Copy as...
                </p>
              </div>
            )}

            {auth.type === "api_key" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-fg-secondary">
                    Key Name
                  </label>
                  <input
                    type="text"
                    value={auth.key}
                    onChange={(e) =>
                      onAuthChange({ ...auth, key: e.target.value })
                    }
                    placeholder="X-API-Key"
                    spellCheck={false}
                    className="h-9 rounded-md border border-line bg-input px-3 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium text-fg-secondary">
                    Value
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showAuthSecret ? "text" : "password"}
                      value={auth.value}
                      onChange={(e) =>
                        onAuthChange({ ...auth, value: e.target.value })
                      }
                      placeholder="{{api_key}}"
                      spellCheck={false}
                      className="h-9 w-full rounded-md border border-line bg-input px-3 pr-9 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthSecret((v) => !v)}
                      className="absolute right-2.5 text-fg-muted hover:text-fg"
                    >
                      {showAuthSecret ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2 sm:col-span-2">
                  <span className="text-[11px] font-medium text-fg-secondary">
                    Add to:
                  </span>
                  {(["header", "query"] as const).map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => onAuthChange({ ...auth, add_to: loc })}
                      className={`rounded border px-2.5 py-1 text-[11px] font-medium transition ${
                        auth.add_to === loc
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "border-line bg-subtle text-fg-secondary hover:text-fg"
                      }`}
                    >
                      {loc === "header" ? "Header" : "Query Param"}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "checks" && (
          <div className="flex flex-col gap-2">
            {draft.checks.length === 0 ? (
              <div className="flex flex-col items-start gap-2.5 py-2">
                <p className="text-[12px] text-fg-muted">
                  Add lightweight response assertions (status, latency, header,
                  or JSON dot-path). Stored cleanly in the request JSON.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChecksChange([
                        ...draft.checks,
                        createEmptyCheck("status"),
                      ])
                    }
                    className="flex items-center gap-1 rounded-md border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-fg-secondary hover:text-fg"
                  >
                    <Plus className="h-3 w-3" />
                    Status check
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChecksChange([
                        ...draft.checks,
                        createEmptyCheck("latency_ms"),
                      ])
                    }
                    className="flex items-center gap-1 rounded-md border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-fg-secondary hover:text-fg"
                  >
                    <Plus className="h-3 w-3" />
                    Latency check
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChecksChange([
                        ...draft.checks,
                        createEmptyCheck("json_path"),
                      ])
                    }
                    className="flex items-center gap-1 rounded-md border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-fg-secondary hover:text-fg"
                  >
                    <Plus className="h-3 w-3" />
                    JSON path check
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-[24px_112px_1fr_88px_1fr_28px] items-center gap-2 px-1 text-[10px] font-medium uppercase tracking-wider text-fg-muted">
                  <span />
                  <span>Target</span>
                  <span>Field / Path</span>
                  <span>Op</span>
                  <span>Expected</span>
                  <span />
                </div>
                {draft.checks.map((check, idx) => {
                  const needsField =
                    check.target === "header" || check.target === "json_path";
                  const needsExpected = check.operator !== "exists";
                  const ops = OPERATORS_BY_TARGET[check.target];
                  return (
                    <div
                      key={check.id}
                      className="grid grid-cols-[24px_112px_1fr_88px_1fr_28px] items-center gap-2"
                    >
                      <div className="flex justify-center">
                        <input
                          type="checkbox"
                          checked={check.enabled}
                          onChange={(e) =>
                            handleUpdateCheck(idx, {
                              enabled: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-line-strong bg-input accent-emerald-500"
                        />
                      </div>
                      <select
                        value={check.target}
                        onChange={(e) => {
                          const nextTarget = e.target.value as CheckTarget;
                          const nextOps = OPERATORS_BY_TARGET[nextTarget];
                          handleUpdateCheck(idx, {
                            target: nextTarget,
                            operator: nextOps[0],
                            field:
                              nextTarget === "header"
                                ? "content-type"
                                : nextTarget === "json_path"
                                  ? "json.id"
                                  : "",
                          });
                        }}
                        className="h-8 rounded-md border border-line bg-input px-2 font-mono text-[11px] text-fg focus:border-emerald-500/50 focus:outline-none"
                      >
                        <option value="status">status</option>
                        <option value="latency_ms">latency_ms</option>
                        <option value="header">header</option>
                        <option value="json_path">json_path</option>
                      </select>
                      <input
                        type="text"
                        disabled={!needsField}
                        value={needsField ? check.field : ""}
                        onChange={(e) =>
                          handleUpdateCheck(idx, { field: e.target.value })
                        }
                        placeholder={
                          check.target === "header"
                            ? "content-type"
                            : check.target === "json_path"
                              ? "json.user.id"
                              : "—"
                        }
                        spellCheck={false}
                        className="h-8 rounded-md border border-line bg-input px-2.5 font-mono text-[11px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none disabled:opacity-40"
                      />
                      <select
                        value={check.operator}
                        onChange={(e) =>
                          handleUpdateCheck(idx, {
                            operator: e.target.value as CheckOperator,
                          })
                        }
                        className="h-8 rounded-md border border-line bg-input px-2 font-mono text-[11px] text-fg focus:border-emerald-500/50 focus:outline-none"
                      >
                        {ops.map((op) => (
                          <option key={op} value={op}>
                            {op}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        disabled={!needsExpected}
                        value={needsExpected ? check.expected : ""}
                        onChange={(e) =>
                          handleUpdateCheck(idx, { expected: e.target.value })
                        }
                        placeholder={needsExpected ? "200" : "—"}
                        spellCheck={false}
                        className="h-8 rounded-md border border-line bg-input px-2.5 font-mono text-[11px] text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none disabled:opacity-40"
                      />
                      <button
                        type="button"
                        title="Remove check"
                        onClick={() =>
                          onChecksChange(
                            draft.checks.filter((_, i) => i !== idx),
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded text-fg-muted transition hover:bg-subtle hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onChecksChange([
                        ...draft.checks,
                        createEmptyCheck("status"),
                      ])
                    }
                    className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-fg-secondary transition hover:bg-subtle hover:text-fg"
                  >
                    <Plus className="h-3 w-3" />
                    Add check
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
