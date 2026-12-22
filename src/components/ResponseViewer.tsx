import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  GitCompareArrows,
  Loader2,
  Search,
  Send,
  Variable,
  X,
  XCircle,
} from "lucide-react";
import type {
  Environment,
  HttpResponsePayload,
  ResponseCheck,
} from "../types";
import { evaluateChecks } from "../utils/checks";
import { computeLineDiff } from "../utils/diff";
import {
  extractValueFromResponse,
  formatKb,
  formatLatency,
  statusBadgeClasses,
  tryFormatJson,
} from "../utils/http";
import {
  countSearchMatches,
  highlightJson,
  renderSearchHighlights,
} from "../utils/jsonHighlight";

type ResponseTab = "body" | "headers";

interface ResponseViewerProps {
  response: HttpResponsePayload | null;
  previousResponse: HttpResponsePayload | null;
  checks: ResponseCheck[];
  error: string | null;
  loading: boolean;
  activeEnv: Environment | null;
  onExtractToEnv: (varName: string, value: string, secret: boolean) => void;
}

function getErrorHint(message: string): string | null {
  const lower = message.toLowerCase();
  if (lower.includes("timed out") || lower.includes("timeout")) {
    return "The server didn't respond within the configured timeout. Try increasing Timeout in Request Settings or check host reachability.";
  }
  if (
    lower.includes("dns") ||
    lower.includes("failed to lookup") ||
    lower.includes("nodename nor servname") ||
    lower.includes("no such host") ||
    lower.includes("name or service not known")
  ) {
    return "Could not resolve the domain name. Check for typos in the URL, VPN configuration, or internet connectivity.";
  }
  if (
    lower.includes("connection refused") ||
    lower.includes("os error 61") ||
    lower.includes("econnrefused")
  ) {
    return "Connection was refused by the host. Confirm your local or remote server is running and listening on that port.";
  }
  if (
    lower.includes("tls") ||
    lower.includes("ssl") ||
    lower.includes("certificate") ||
    lower.includes("handshake")
  ) {
    return "TLS/SSL negotiation failed. For self-signed local HTTPS certs, you can toggle Verify SSL off in Request Settings.";
  }
  if (
    lower.includes("invalid url") ||
    lower.includes("unsupported url scheme") ||
    lower.includes("cannot be empty") ||
    lower.includes("missing a valid host")
  ) {
    return "Make sure the URL starts with http:// or https:// and includes a valid hostname.";
  }
  if (lower.includes("{{")) {
    return "An unresolved {{variable}} remained in the request. Select an environment or define the variable in Manage Environments.";
  }
  return null;
}

export function ResponseViewer({
  response,
  previousResponse,
  checks,
  error,
  loading,
  activeEnv,
  onExtractToEnv,
}: ResponseViewerProps) {
  const [tab, setTab] = useState<ResponseTab>("body");
  const [prettyMode, setPrettyMode] = useState(true);
  const [diffMode, setDiffMode] = useState(false);
  const [checksOpen, setChecksOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const [extractOpen, setExtractOpen] = useState(false);
  const [extractPath, setExtractPath] = useState("json.token");
  const [extractVarName, setExtractVarName] = useState("");
  const [extractSecret, setExtractSecret] = useState(false);
  const [savedVarToast, setSavedVarToast] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const sectionRef = useRef<HTMLElement | null>(null);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const formattedBody = useMemo(() => {
    if (!response) return { formatted: "", isJson: false, error: null };
    return tryFormatJson(response.body);
  }, [response]);

  const previousDisplayText = useMemo(() => {
    if (!previousResponse) return "";
    const parsed = tryFormatJson(previousResponse.body);
    return prettyMode && parsed.isJson
      ? parsed.formatted
      : previousResponse.body;
  }, [previousResponse, prettyMode]);

  const displayText = useMemo(() => {
    if (!response) return "";
    return prettyMode && formattedBody.isJson
      ? formattedBody.formatted
      : response.body;
  }, [response, prettyMode, formattedBody]);

  const diffResult = useMemo(() => {
    if (!diffMode || !response || !previousResponse) return null;
    return computeLineDiff(previousDisplayText, displayText);
  }, [diffMode, response, previousResponse, previousDisplayText, displayText]);

  const checkSummary = useMemo(() => {
    if (!response) return null;
    const summary = evaluateChecks(checks, response);
    return summary.total > 0 ? summary : null;
  }, [checks, response]);

  useEffect(() => {
    if (!previousResponse) {
      setDiffMode(false);
    }
  }, [previousResponse]);

  const totalMatches = useMemo(() => {
    if (!searchOpen || !searchQuery || diffMode) return 0;
    return countSearchMatches(displayText, searchQuery);
  }, [displayText, searchOpen, searchQuery, diffMode]);

  useEffect(() => {
    setActiveMatchIdx(0);
  }, [searchQuery, displayText]);

  useEffect(() => {
    if (!searchOpen || totalMatches === 0) return;
    const target = bodyScrollRef.current?.querySelector(
      `[data-match-idx="${activeMatchIdx}"]`,
    );
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [searchOpen, activeMatchIdx, totalMatches]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "f") return;
      if (!response) return;

      const activeEl = document.activeElement;
      const focusInResponse =
        sectionRef.current &&
        activeEl &&
        sectionRef.current.contains(activeEl);
      const focusInOtherInput =
        !focusInResponse &&
        activeEl &&
        (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");

      if (focusInOtherInput) return;

      e.preventDefault();
      setTab("body");
      setDiffMode(false);
      setSearchOpen(true);
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [response]);

  const highlightedNodes = useMemo(() => {
    if (!response || diffMode) return null;
    if (searchOpen && searchQuery) {
      return renderSearchHighlights(displayText, searchQuery, activeMatchIdx);
    }
    if (prettyMode && formattedBody.isJson) {
      return highlightJson(formattedBody.formatted);
    }
    return null;
  }, [
    response,
    diffMode,
    searchOpen,
    searchQuery,
    displayText,
    activeMatchIdx,
    prettyMode,
    formattedBody,
  ]);

  const extractPreview = useMemo(() => {
    if (!response || !extractOpen) return { found: false, value: "" };
    return extractValueFromResponse(response, extractPath);
  }, [response, extractOpen, extractPath]);

  const handleCopy = async () => {
    if (!response) return;
    try {
      await navigator.clipboard.writeText(displayText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const handleExtractSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetName = extractVarName.trim();
    if (!activeEnv || !targetName || !extractPreview.found) return;
    onExtractToEnv(targetName, extractPreview.value, extractSecret);
    setSavedVarToast(targetName);
    setExtractVarName("");
    setTimeout(() => setSavedVarToast(null), 2200);
  };

  const stepMatch = (delta: number) => {
    if (totalMatches === 0) return;
    setActiveMatchIdx((prev) => (prev + delta + totalMatches) % totalMatches);
  };

  const openSearch = () => {
    setTab("body");
    setDiffMode(false);
    setSearchOpen(true);
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  };

  if (loading) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-base p-6 text-fg-secondary">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-500 dark:text-emerald-400" />
        <p className="text-[12px]">Sending request via Rust backend...</p>
      </section>
    );
  }

  if (error) {
    const hint = getErrorHint(error);
    return (
      <section className="flex min-h-0 flex-1 flex-col bg-base p-5">
        <div className="mx-auto my-auto flex max-w-lg items-start gap-3 rounded-lg border border-rose-500/35 bg-rose-500/10 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="min-w-0">
            <h3 className="text-[13px] font-medium text-rose-800 dark:text-rose-200">
              Request failed
            </h3>
            {hint && (
              <p className="mt-1 text-[12px] leading-relaxed text-fg">
                {hint}
              </p>
            )}
            <p className="mt-2 break-words rounded border border-rose-500/25 bg-surface/70 px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-rose-700 dark:bg-black/25 dark:text-rose-300">
              {error}
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (!response) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 bg-base p-6 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-fg-muted">
          <Send className="h-4 w-4" />
        </div>
        <p className="text-[13px] font-medium text-fg">Ready to send</p>
        <p className="text-[12px] text-fg-muted">
          Hit <span className="font-medium text-fg">Send</span> or press{" "}
          <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary">
            ⌘↵
          </kbd>{" "}
          to inspect the response.
        </p>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col bg-base focus:outline-none"
    >
      {/* Metrics & Tabs Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-header px-3.5 py-1.5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setTab("body")}
            className={`border-b-2 py-1 text-[12px] font-medium transition ${
              tab === "body"
                ? "border-emerald-500 text-fg dark:border-emerald-400"
                : "border-transparent text-fg-muted hover:text-fg-secondary"
            }`}
          >
            Pretty JSON Body
          </button>
          <button
            type="button"
            onClick={() => setTab("headers")}
            className={`flex items-center gap-1.5 border-b-2 py-1 text-[12px] font-medium transition ${
              tab === "headers"
                ? "border-emerald-500 text-fg dark:border-emerald-400"
                : "border-transparent text-fg-muted hover:text-fg-secondary"
            }`}
          >
            <span>Headers</span>
            <span className="rounded bg-subtle px-1.5 py-0.2 font-mono text-[10px] text-fg-secondary">
              {response.headers.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${statusBadgeClasses(response.status)}`}
          >
            {response.status} {response.status_text}
          </span>

          {checkSummary && (
            <button
              type="button"
              onClick={() => setChecksOpen((v) => !v)}
              title="Toggle assertion check breakdown"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-sans text-[11px] font-medium transition ${
                checkSummary.failed === 0
                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                  : "border-rose-500/35 bg-rose-500/15 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
              }`}
            >
              {checkSummary.failed === 0 ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <XCircle className="h-3 w-3" />
              )}
              <span>
                {checkSummary.failed === 0
                  ? `${checkSummary.passed}/${checkSummary.total} passed`
                  : `${checkSummary.failed} failed`}
              </span>
            </button>
          )}

          <span className="rounded-md border border-line bg-surface px-2 py-0.5 text-fg-secondary">
            {formatLatency(response.latency_ms)}
          </span>
          <span
            title={`${response.size_bytes.toLocaleString()} bytes`}
            className="rounded-md border border-line bg-surface px-2 py-0.5 text-fg-secondary"
          >
            {formatKb(response.size_bytes)}
          </span>

          {previousResponse && tab === "body" && (
            <button
              type="button"
              onClick={() => setDiffMode((v) => !v)}
              title="Compare current response body against previous run"
              className={`flex h-6 items-center gap-1 rounded-md border px-2 font-sans text-[11px] font-medium transition ${
                diffMode
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : "border-line bg-surface text-fg-secondary hover:border-line-strong hover:text-fg"
              }`}
            >
              <GitCompareArrows className="h-3 w-3" />
              <span className="hidden md:inline">Diff</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setExtractOpen((v) => !v)}
            title="Extract a JSON field or response header into the active environment"
            className={`flex h-6 items-center gap-1 rounded-md border px-2 font-sans text-[11px] font-medium transition ${
              extractOpen
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "border-line bg-surface text-fg-secondary hover:border-line-strong hover:text-fg"
            }`}
          >
            <Variable className="h-3 w-3" />
            <span className="hidden lg:inline">Extract</span>
          </button>

          {tab === "body" && (
            <>
              <button
                type="button"
                onClick={openSearch}
                title="Find in response (⌘F / Ctrl+F)"
                className={`flex h-6 w-6 items-center justify-center rounded-md border transition ${
                  searchOpen
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "border-line bg-surface text-fg-secondary hover:border-line-strong hover:text-fg"
                }`}
              >
                <Search className="h-3 w-3" />
              </button>
              {formattedBody.isJson && (
                <button
                  type="button"
                  onClick={() => setPrettyMode((v) => !v)}
                  className="rounded-md border border-line bg-surface px-2 py-0.5 font-sans text-[11px] font-medium text-fg-secondary transition hover:border-line-strong hover:text-fg"
                >
                  {prettyMode ? "Raw" : "Pretty"}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy()}
                title="Copy response body"
                className="flex h-6 w-6 items-center justify-center rounded-md border border-line bg-surface text-fg-secondary transition hover:border-line-strong hover:text-fg"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Expandable Checks Breakdown */}
      {checksOpen && checkSummary && (
        <div className="flex shrink-0 flex-col gap-1 border-b border-line bg-surface px-3.5 py-2">
          {checkSummary.results.map((res) => (
            <div
              key={res.id}
              className="flex items-center justify-between gap-3 font-mono text-[11px]"
            >
              <div className="flex min-w-0 items-center gap-2">
                {res.passed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                )}
                <span className="truncate text-fg">{res.label}</span>
                <span className="text-fg-muted">{res.expectedLabel}</span>
              </div>
              <span
                className={`truncate ${
                  res.passed
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-rose-700 dark:text-rose-300"
                }`}
              >
                actual: {res.actual}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Diff Summary Bar */}
      {diffMode && diffResult && tab === "body" && (
        <div className="flex shrink-0 items-center justify-between border-b border-line bg-surface px-3.5 py-1.5 text-[11px]">
          <span className="text-fg-secondary">
            Inline diff vs. previous run
          </span>
          <div className="flex items-center gap-2 font-mono">
            <span className="text-emerald-700 dark:text-emerald-400">
              +{diffResult.added}
            </span>
            <span className="text-rose-700 dark:text-rose-400">
              -{diffResult.removed}
            </span>
          </div>
        </div>
      )}

      {/* Inline Search Find Bar */}
      {searchOpen && tab === "body" && !diffMode && (
        <div className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setSearchOpen(false);
                setSearchQuery("");
              } else if (e.key === "Enter") {
                e.preventDefault();
                stepMatch(e.shiftKey ? -1 : 1);
              }
            }}
            placeholder="Find in response..."
            spellCheck={false}
            className="h-7 min-w-0 flex-1 bg-transparent font-mono text-[12px] text-fg placeholder:text-fg-muted focus:outline-none"
          />
          <span className="font-mono text-[11px] tabular-nums text-fg-secondary">
            {searchQuery
              ? totalMatches > 0
                ? `${activeMatchIdx + 1} / ${totalMatches}`
                : "0 matches"
              : ""}
          </span>
          <button
            type="button"
            disabled={totalMatches === 0}
            onClick={() => stepMatch(-1)}
            title="Previous match (Shift+Enter)"
            className="flex h-6 w-6 items-center justify-center rounded border border-line bg-subtle text-fg-secondary hover:text-fg disabled:opacity-40"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={totalMatches === 0}
            onClick={() => stepMatch(1)}
            title="Next match (Enter)"
            className="flex h-6 w-6 items-center justify-center rounded border border-line bg-subtle text-fg-secondary hover:text-fg disabled:opacity-40"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
            title="Close find bar (Esc)"
            className="flex h-6 w-6 items-center justify-center rounded text-fg-muted hover:bg-subtle hover:text-fg"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Quick-Extract Bar */}
      {extractOpen && (
        <form
          onSubmit={handleExtractSubmit}
          className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-3.5 py-2 text-[11px]"
        >
          <span className="font-medium text-fg-secondary">Path</span>
          <input
            type="text"
            value={extractPath}
            onChange={(e) => setExtractPath(e.target.value)}
            placeholder="json.token or headers.x-request-id"
            spellCheck={false}
            className="h-7 w-48 rounded border border-line-strong bg-input px-2 font-mono text-[11px] text-fg placeholder:text-fg-muted focus:border-emerald-500/60 focus:outline-none"
          />

          <span className="font-medium text-fg-muted">→</span>
          <input
            type="text"
            value={extractVarName}
            onChange={(e) => setExtractVarName(e.target.value)}
            placeholder="var_name"
            spellCheck={false}
            className="h-7 w-32 rounded border border-line-strong bg-input px-2 font-mono text-[11px] text-fg placeholder:text-fg-muted focus:border-emerald-500/60 focus:outline-none"
          />

          <label className="flex cursor-pointer items-center gap-1 text-fg-secondary">
            <input
              type="checkbox"
              checked={extractSecret}
              onChange={(e) => setExtractSecret(e.target.checked)}
              className="h-3 w-3 rounded border-line-strong bg-input accent-emerald-500"
            />
            <span>Secret</span>
          </label>

          <button
            type="submit"
            disabled={
              !activeEnv || !extractPreview.found || !extractVarName.trim()
            }
            className="h-7 rounded bg-emerald-500 px-2.5 text-[11px] font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {activeEnv ? `Save to ${activeEnv.name}` : "No Active Env"}
          </button>

          {savedVarToast ? (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
              <Check className="h-3 w-3" />
              {`Saved {{${savedVarToast}}}`}
            </span>
          ) : extractPath.trim() ? (
            extractPreview.found ? (
              <span
                title={extractPreview.value}
                className="max-w-[200px] truncate rounded border border-line bg-subtle px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300"
              >
                = {extractPreview.value}
              </span>
            ) : (
              <span className="text-[10px] text-amber-700 dark:text-amber-400">
                No match
              </span>
            )
          ) : null}
        </form>
      )}

      {/* Body or Headers Content */}
      <div ref={bodyScrollRef} className="min-h-0 flex-1 overflow-auto p-3.5">
        {tab === "body" ? (
          diffMode && diffResult ? (
            <pre className="font-mono text-[12px] leading-relaxed">
              {diffResult.lines.map((line, idx) => (
                <div
                  key={idx}
                  className={`flex whitespace-pre-wrap break-words px-2 ${
                    line.kind === "add"
                      ? "bg-emerald-500/15 text-emerald-900 dark:text-emerald-200"
                      : line.kind === "remove"
                        ? "bg-rose-500/15 text-rose-900 dark:text-rose-200"
                        : "text-fg-secondary"
                  }`}
                >
                  <span className="mr-2.5 w-3 shrink-0 select-none opacity-60">
                    {line.kind === "add"
                      ? "+"
                      : line.kind === "remove"
                        ? "-"
                        : " "}
                  </span>
                  <span className="min-w-0 flex-1">{line.text}</span>
                </div>
              ))}
            </pre>
          ) : response.body.length === 0 ? (
            <div className="py-6 text-[12px] text-fg-muted">
              Empty response body ({response.size_bytes} bytes).
            </div>
          ) : highlightedNodes ? (
            <pre className="whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed">
              {highlightedNodes}
            </pre>
          ) : (
            <pre className="whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-fg">
              {response.body}
            </pre>
          )
        ) : response.headers.length === 0 ? (
          <div className="py-6 text-[12px] text-fg-muted">
            No response headers returned.
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <table className="w-full border-collapse text-left font-mono text-[12px]">
              <thead className="bg-header text-[10px] uppercase tracking-wider text-fg-muted">
                <tr>
                  <th className="w-1/3 border-b border-line px-3 py-2 font-medium">
                    Name
                  </th>
                  <th className="border-b border-line px-3 py-2 font-medium">
                    Value
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {response.headers.map((header, idx) => (
                  <tr
                    key={`${header.key}-${idx}`}
                    className="hover:bg-subtle/60"
                  >
                    <td className="px-3 py-2 align-top text-sky-700 dark:text-sky-300">
                      {header.key}
                    </td>
                    <td className="break-all px-3 py-2 align-top text-fg-secondary">
                      {header.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
