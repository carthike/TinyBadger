import { Plus, X } from "lucide-react";
import type { RequestTab } from "../types";
import { extractShortUrl, methodTextColor } from "../utils/http";

interface TabBarProps {
  tabs: RequestTab[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
}

export function TabBar({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onNewTab,
}: TabBarProps) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line bg-tabbar px-1.5 select-none">
      {tabs.map((tab) => {
        const active = tab.id === activeTabId;
        const label = tab.draft.name.trim() || extractShortUrl(tab.draft.url);
        return (
          <div
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            title={tab.draft.url}
            className={`group flex h-7 max-w-[200px] min-w-[110px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-[11px] transition ${
              active
                ? "border-line-strong bg-surface text-fg shadow-xs"
                : "border-transparent bg-transparent text-fg-muted hover:bg-subtle/80 hover:text-fg-secondary"
            }`}
          >
            <span
              className={`shrink-0 font-mono text-[9px] font-bold ${methodTextColor(tab.draft.method)}`}
            >
              {tab.draft.method}
            </span>
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {tab.dirty && (
              <span
                title="Unsaved changes"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400"
              />
            )}
            <button
              type="button"
              title="Close tab (⌘W)"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(tab.id);
              }}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded text-fg-muted transition hover:bg-subtle hover:text-fg ${
                active ? "opacity-80" : "opacity-0 group-hover:opacity-100"
              }`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={onNewTab}
        title="New tab (⌘T)"
        className="ml-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-muted transition hover:bg-subtle hover:text-fg"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
