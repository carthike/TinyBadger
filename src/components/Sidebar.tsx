import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Folder,
  GitBranch,
  Import,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type {
  Collection,
  GitFileStatus,
  GitStatusSummary,
  HistoryEntry,
  SavedRequest,
} from "../types";
import {
  extractShortUrl,
  formatRelativeTime,
  methodTextColor,
  slugifyFilename,
} from "../utils/http";

interface SidebarProps {
  collections: Collection[];
  history: HistoryEntry[];
  activeCollectionId: string | null;
  activeRequestId: string | null;
  gitStatus: GitStatusSummary | null;
  gitRefreshing: boolean;
  onRefreshGit: () => void;
  onSelectSavedRequest: (collectionId: string, req: SavedRequest) => void;
  onSelectHistoryEntry: (entry: HistoryEntry) => void;
  onCreateCollection: (name: string) => void;
  onDeleteCollection: (collectionId: string) => void;
  onDeleteSavedRequest: (collectionId: string, requestId: string) => void;
  onClearHistory: () => void;
  onNewDraft: () => void;
  onOpenImport: () => void;
}

type SidebarTab = "collections" | "history";

const STATUS_PRIORITY: Record<GitFileStatus, number> = {
  modified: 4,
  deleted: 3,
  staged: 2,
  untracked: 1,
};

function gitBadge(status: GitFileStatus | null) {
  if (!status) return null;
  const meta: Record<GitFileStatus, { letter: string; cls: string; label: string }> = {
    modified: {
      letter: "M",
      cls: "text-amber-600 dark:text-amber-400",
      label: "Modified in Git",
    },
    untracked: {
      letter: "U",
      cls: "text-emerald-600 dark:text-emerald-400",
      label: "Untracked in Git",
    },
    staged: {
      letter: "S",
      cls: "text-sky-600 dark:text-sky-400",
      label: "Staged in Git",
    },
    deleted: {
      letter: "D",
      cls: "text-rose-600 dark:text-rose-400",
      label: "Deleted in Git",
    },
  };
  const { letter, cls, label } = meta[status];
  return (
    <span
      title={label}
      className={`shrink-0 font-mono text-[10px] font-bold ${cls}`}
    >
      {letter}
    </span>
  );
}

function getCollectionGitStatus(
  collection: Collection,
  gitStatus: GitStatusSummary | null,
): GitFileStatus | null {
  if (!gitStatus?.is_repo) return null;
  const folderPrefix = `collections/${slugifyFilename(collection.name, collection.id)}/`;
  let best: GitFileStatus | null = null;
  for (const [relPath, status] of Object.entries(gitStatus.files)) {
    if (
      relPath.startsWith(folderPrefix) ||
      relPath === `collections/${collection.id}.json`
    ) {
      if (!best || STATUS_PRIORITY[status] > STATUS_PRIORITY[best]) {
        best = status;
      }
    }
  }
  return best;
}

function getRequestGitStatus(
  collection: Collection,
  req: SavedRequest,
  gitStatus: GitStatusSummary | null,
): GitFileStatus | null {
  if (!gitStatus?.is_repo) return null;
  const colSlug = slugifyFilename(collection.name, collection.id);
  const reqSlug = slugifyFilename(req.name, req.id);
  const exactPath = `collections/${colSlug}/${reqSlug}.json`;
  return gitStatus.files[exactPath] ?? null;
}

export function Sidebar({
  collections,
  history,
  activeCollectionId,
  activeRequestId,
  gitStatus,
  gitRefreshing,
  onRefreshGit,
  onSelectSavedRequest,
  onSelectHistoryEntry,
  onCreateCollection,
  onDeleteCollection,
  onDeleteSavedRequest,
  onClearHistory,
  onNewDraft,
  onOpenImport,
}: SidebarProps) {
  const [tab, setTab] = useState<SidebarTab>("collections");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    onCreateCollection(trimmed);
    setNewCollectionName("");
    setCreating(false);
  };

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const changedFileCount = gitStatus?.is_repo
    ? Object.keys(gitStatus.files).length
    : 0;

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-line bg-sidebar">
      <div className="flex items-center border-b border-line px-2 pt-2">
        <button
          type="button"
          onClick={() => setTab("collections")}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2 text-[12px] font-medium transition ${
            tab === "collections"
              ? "border-emerald-500 text-fg dark:border-emerald-400"
              : "border-transparent text-fg-muted hover:text-fg-secondary"
          }`}
        >
          <Folder className="h-3.5 w-3.5" />
          <span>Collections</span>
          <span className="rounded bg-subtle px-1 py-0.2 font-mono text-[10px] text-fg-secondary">
            {collections.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("history")}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2 text-[12px] font-medium transition ${
            tab === "history"
              ? "border-emerald-500 text-fg dark:border-emerald-400"
              : "border-transparent text-fg-muted hover:text-fg-secondary"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          <span>History</span>
          <span className="rounded bg-subtle px-1 py-0.2 font-mono text-[10px] text-fg-secondary">
            {history.length}
          </span>
        </button>
      </div>

      {tab === "collections" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Subtle Git branch bar (read-only) */}
          {gitStatus?.is_repo && (
            <div className="flex items-center justify-between border-b border-line bg-header/60 px-3 py-1.5 text-[10px]">
              <div className="flex min-w-0 items-center gap-1.5 font-mono text-fg-secondary">
                <GitBranch className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="truncate font-medium text-fg">
                  {gitStatus.branch ?? "HEAD"}
                </span>
                {changedFileCount > 0 && (
                  <span className="rounded bg-subtle px-1 py-0.2 text-[9px] text-amber-700 dark:text-amber-300">
                    {changedFileCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onRefreshGit}
                title="Refresh Git status"
                className="flex h-5 w-5 items-center justify-center rounded text-fg-muted transition hover:bg-subtle hover:text-fg"
              >
                <RefreshCw
                  className={`h-2.5 w-2.5 ${gitRefreshing ? "animate-spin" : ""}`}
                />
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-1 px-2.5 py-2">
            <button
              type="button"
              onClick={onNewDraft}
              className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-fg-secondary transition hover:bg-subtle hover:text-fg"
            >
              <Plus className="h-3 w-3" />
              New
            </button>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onOpenImport}
                title="Import Postman v2.1 JSON or cURL"
                className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-fg-secondary transition hover:bg-subtle hover:text-fg"
              >
                <Import className="h-3 w-3" />
                Import
              </button>
              <button
                type="button"
                onClick={() => setCreating((v) => !v)}
                className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-emerald-700 transition hover:bg-emerald-500/10 dark:text-emerald-400"
              >
                <Plus className="h-3 w-3" />
                Collection
              </button>
            </div>
          </div>

          {creating && (
            <form
              onSubmit={handleCreateSubmit}
              className="mx-2.5 mb-2 flex items-center gap-1.5"
            >
              <input
                autoFocus
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setCreating(false);
                    setNewCollectionName("");
                  }
                }}
                placeholder="Collection name..."
                className="h-7 min-w-0 flex-1 rounded border border-line-strong bg-input px-2 text-[12px] text-fg placeholder:text-fg-muted focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="submit"
                className="h-7 rounded bg-emerald-500/20 px-2 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/30 dark:text-emerald-300"
              >
                Add
              </button>
            </form>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
            {collections.length === 0 ? (
              <div className="px-3 py-8 text-center text-[12px] text-fg-muted">
                No collections saved yet.
              </div>
            ) : (
              collections.map((collection) => {
                const isCollapsed = Boolean(collapsed[collection.id]);
                const colStatus = getCollectionGitStatus(collection, gitStatus);
                return (
                  <div key={collection.id} className="mb-1">
                    <div className="group flex items-center gap-1 rounded-md px-1.5 py-1.5 text-[12px] font-medium text-fg-secondary hover:bg-subtle">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(collection.id)}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
                        )}
                        <span className="truncate text-fg">
                          {collection.name}
                        </span>
                        <span className="font-mono text-[10px] text-fg-muted">
                          {collection.requests.length}
                        </span>
                      </button>
                      {gitBadge(colStatus)}
                      <button
                        type="button"
                        title={`Delete ${collection.name}`}
                        onClick={() => onDeleteCollection(collection.id)}
                        className="rounded p-1 text-fg-muted opacity-0 transition hover:bg-surface hover:text-rose-500 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>

                    {!isCollapsed && (
                      <div className="ml-3 border-l border-line pl-1.5">
                        {collection.requests.length === 0 ? (
                          <div className="px-2 py-1.5 text-[11px] text-fg-muted">
                            Empty collection
                          </div>
                        ) : (
                          collection.requests.map((req) => {
                            const isActive =
                              activeCollectionId === collection.id &&
                              activeRequestId === req.id;
                            const reqStatus = getRequestGitStatus(
                              collection,
                              req,
                              gitStatus,
                            );
                            return (
                              <div
                                key={req.id}
                                className={`group my-0.5 flex items-center gap-1 rounded-md px-2 py-1.5 transition ${
                                  isActive
                                    ? "bg-subtle text-fg shadow-xs"
                                    : "text-fg-secondary hover:bg-subtle/70 hover:text-fg"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSelectSavedRequest(collection.id, req)
                                  }
                                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                >
                                  <span
                                    className={`w-10 shrink-0 font-mono text-[10px] font-semibold ${methodTextColor(req.method)}`}
                                  >
                                    {req.method}
                                  </span>
                                  <span className="truncate text-[12px]">
                                    {req.name || extractShortUrl(req.url)}
                                  </span>
                                </button>
                                {gitBadge(reqStatus)}
                                <button
                                  type="button"
                                  title="Delete request"
                                  onClick={() =>
                                    onDeleteSavedRequest(collection.id, req.id)
                                  }
                                  className="rounded p-0.5 text-fg-muted opacity-0 transition hover:text-rose-500 group-hover:opacity-100"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-[11px] font-medium text-fg-muted">
              Recent requests
            </span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="rounded px-1.5 py-0.5 text-[11px] text-fg-muted transition hover:bg-subtle hover:text-rose-500"
              >
                Clear
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
            {history.length === 0 ? (
              <div className="px-3 py-8 text-center text-[12px] text-fg-muted">
                Sent requests will appear here.
              </div>
            ) : (
              history.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectHistoryEntry(entry)}
                  className="mb-0.5 flex w-full flex-col gap-0.5 rounded-md px-2 py-2 text-left transition hover:bg-subtle"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`w-10 shrink-0 font-mono text-[10px] font-semibold ${methodTextColor(entry.method)}`}
                      >
                        {entry.method}
                      </span>
                      <span className="truncate font-mono text-[11px] text-fg">
                        {extractShortUrl(entry.url)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pl-12 font-mono text-[10px] text-fg-muted">
                    {entry.status !== null && (
                      <span
                        className={
                          entry.status >= 200 && entry.status < 300
                            ? "text-emerald-600 dark:text-emerald-400"
                            : entry.status >= 400
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-fg-secondary"
                        }
                      >
                        {entry.status}
                      </span>
                    )}
                    {entry.latency_ms !== null && (
                      <span>{entry.latency_ms}ms</span>
                    )}
                    <span className="ml-auto">
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
