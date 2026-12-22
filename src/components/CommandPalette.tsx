import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Folder, Search } from "lucide-react";
import type { Collection, HistoryEntry, SavedRequest } from "../types";
import {
  extractShortUrl,
  formatRelativeTime,
  methodTextColor,
} from "../utils/http";

type PaletteItem =
  | {
      kind: "collection";
      key: string;
      collectionId: string;
      collectionName: string;
      request: SavedRequest;
      searchText: string;
    }
  | {
      kind: "history";
      key: string;
      entry: HistoryEntry;
      searchText: string;
    };

interface CommandPaletteProps {
  open: boolean;
  collections: Collection[];
  history: HistoryEntry[];
  onClose: () => void;
  onSelectCollectionRequest: (collectionId: string, req: SavedRequest) => void;
  onSelectHistoryEntry: (entry: HistoryEntry) => void;
}

function fuzzyScore(haystack: string, query: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const h = haystack.toLowerCase();
  const directIdx = h.indexOf(q);
  if (directIdx !== -1) {
    return 1000 - directIdx - Math.abs(h.length - q.length) * 0.1;
  }

  let score = 0;
  let lastIdx = -1;
  for (let i = 0; i < q.length; i++) {
    const ch = q[i];
    if (ch === " ") continue;
    const found = h.indexOf(ch, lastIdx + 1);
    if (found === -1) return null;
    if (found === lastIdx + 1) {
      score += 12;
    } else if (found === 0 || /[\s/_.-]/.test(h[found - 1])) {
      score += 8;
    } else {
      score += 2;
    }
    lastIdx = found;
  }
  return score;
}

export function CommandPalette({
  open,
  collections,
  history,
  onClose,
  onSelectCollectionRequest,
  onSelectHistoryEntry,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];
    for (const col of collections) {
      for (const req of col.requests) {
        items.push({
          kind: "collection",
          key: `col:${col.id}:${req.id}`,
          collectionId: col.id,
          collectionName: col.name,
          request: req,
          searchText: `${req.method} ${req.name} ${col.name} ${req.url}`,
        });
      }
    }
    for (const entry of history) {
      items.push({
        kind: "history",
        key: `hist:${entry.id}`,
        entry,
        searchText: `${entry.method} ${entry.url} ${entry.status ?? ""}`,
      });
    }
    return items;
  }, [collections, history]);

  const filteredItems = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return allItems.slice(0, 40);

    const scored: { item: PaletteItem; score: number }[] = [];
    for (const item of allItems) {
      const score = fuzzyScore(item.searchText, trimmed);
      if (score !== null) {
        scored.push({
          item,
          score: score + (item.kind === "collection" ? 5 : 0),
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 40).map((s) => s.item);
  }, [allItems, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const node = itemRefs.current[selectedIndex];
    node?.scrollIntoView({ block: "nearest" });
  }, [open, selectedIndex]);

  if (!open) return null;

  const activateItem = (item: PaletteItem | undefined) => {
    if (!item) return;
    if (item.kind === "collection") {
      onSelectCollectionRequest(item.collectionId, item.request);
    } else {
      onSelectHistoryEntry(item.entry);
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filteredItems.length === 0) return;
      setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredItems.length === 0) return;
      setSelectedIndex(
        (prev) => (prev - 1 + filteredItems.length) % filteredItems.length,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      activateItem(filteredItems[selectedIndex]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick search requests"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 pt-[14vh] backdrop-blur-[2px] dark:bg-black/60"
    >
      <div
        onKeyDown={handleKeyDown}
        className="flex w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line-strong bg-modal shadow-2xl shadow-black/25 dark:shadow-black/70"
      >
        <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-fg-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to saved request or history..."
            spellCheck={false}
            className="h-7 min-w-0 flex-1 bg-transparent text-[13px] text-fg placeholder:text-fg-muted focus:outline-none"
          />
          <kbd className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-fg-muted">
            ESC
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-1.5">
          {filteredItems.length === 0 ? (
            <div className="px-3 py-8 text-center text-[12px] text-fg-muted">
              No matching requests found.
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const active = idx === selectedIndex;
              const isCollection = item.kind === "collection";
              const method = isCollection
                ? item.request.method
                : item.entry.method;
              const url = isCollection ? item.request.url : item.entry.url;
              const title = isCollection
                ? item.request.name || extractShortUrl(url)
                : extractShortUrl(url);

              return (
                <button
                  key={item.key}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => activateItem(item)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                    active ? "bg-subtle text-fg" : "text-fg-secondary"
                  }`}
                >
                  <span
                    className={`w-11 shrink-0 font-mono text-[10px] font-semibold ${methodTextColor(method)}`}
                  >
                    {method}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium text-fg">
                      {title}
                    </div>
                    <div className="truncate font-mono text-[10px] text-fg-muted">
                      {url}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-fg-muted">
                    {isCollection ? (
                      <span className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-fg-secondary">
                        <Folder className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
                        <span className="max-w-[90px] truncate font-sans">
                          {item.collectionName}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-fg-muted">
                        <Clock className="h-2.5 w-2.5" />
                        {item.entry.status !== null && (
                          <span
                            className={
                              item.entry.status >= 200 &&
                              item.entry.status < 300
                                ? "text-emerald-600 dark:text-emerald-400"
                                : item.entry.status >= 400
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-fg-secondary"
                            }
                          >
                            {item.entry.status}
                          </span>
                        )}
                        <span>{formatRelativeTime(item.entry.timestamp)}</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-header px-3.5 py-1.5 text-[10px] text-fg-muted">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono text-fg-secondary">↑↓</kbd> Navigate
            </span>
            <span>
              <kbd className="font-mono text-fg-secondary">↵</kbd> Open
            </span>
          </div>
          <span className="font-mono">{filteredItems.length} results</span>
        </div>
      </div>
    </div>
  );
}
