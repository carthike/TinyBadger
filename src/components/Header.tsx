import {
  Columns2,
  FolderOpen,
  HelpCircle,
  Layers,
  Monitor,
  Moon,
  Rows2,
  Search,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import tinybadgerIcon from "../assets/tinybadger-icon.png";
import type { Environment, ResponseLayout } from "../types";
import { getFolderBasename, isMacPlatform } from "../utils/http";
import {
  nextThemePreference,
  type ThemePreference,
} from "../utils/theme";

interface HeaderProps {
  storageDir: string | null;
  memoryMb: number | null;
  environments: Environment[];
  activeEnvId: string | null;
  theme: ThemePreference;
  layout: ResponseLayout;
  onSelectActiveEnv: (id: string | null) => void;
  onOpenEnvModal: () => void;
  onSelectStorageDir: () => void;
  onOpenPalette: () => void;
  onChangeTheme: (next: ThemePreference) => void;
  onReplayOnboarding: () => void;
  onToggleLayout: () => void;
}

export function Header({
  storageDir,
  memoryMb,
  environments,
  activeEnvId,
  theme,
  layout,
  onSelectActiveEnv,
  onOpenEnvModal,
  onSelectStorageDir,
  onOpenPalette,
  onChangeTheme,
  onReplayOnboarding,
  onToggleLayout,
}: HeaderProps) {
  const folderLabel = storageDir ? getFolderBasename(storageDir) : "Local JSON";
  const isMac = isMacPlatform();
  const modKey = isMac ? "⌘" : "Ctrl+";
  const nextTheme = nextThemePreference(theme);

  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const themeLabel =
    theme === "light" ? "Light" : theme === "dark" ? "Dark" : "System";

  return (
    <header
      data-tauri-drag-region
      className={`flex h-11 shrink-0 items-center justify-between border-b border-line bg-header pr-3.5 select-none ${
        isMac ? "pl-[78px]" : "pl-3.5"
      }`}
    >
      <div data-tauri-drag-region className="flex items-center gap-2.5">
        <img
          data-tauri-drag-region
          src={tinybadgerIcon}
          alt="TinyBadger"
          className="h-6 w-6 shrink-0 rounded-md shadow-xs"
          draggable={false}
        />
        <span
          data-tauri-drag-region
          className="text-[13px] font-semibold tracking-tight text-fg"
        >
          TinyBadger
        </span>
        <span
          data-tauri-drag-region
          className="rounded border border-line bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-fg-secondary"
        >
          v0.7
        </span>

        {memoryMb !== null && (
          <span
            data-tauri-drag-region
            title={`Process resident memory (RSS): ${memoryMb.toFixed(1)} MB`}
            className="hidden items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-emerald-700 dark:text-emerald-300 md:inline-flex"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
            ~{Math.round(memoryMb)} MB RAM
          </span>
        )}
      </div>

      {/* Expandable middle drag region */}
      <div data-tauri-drag-region className="h-full min-w-3 flex-1" />

      <div className="flex items-center gap-1.5">
        {/* Environment Switcher + Manage */}
        <div className="flex h-7 items-center overflow-hidden rounded-md border border-line bg-surface">
          <div className="flex items-center pl-2 text-emerald-600 dark:text-emerald-400">
            <Layers className="h-3 w-3" />
          </div>
          <select
            aria-label="Active Environment"
            value={activeEnvId ?? ""}
            onChange={(e) => onSelectActiveEnv(e.target.value || null)}
            className="h-full cursor-pointer bg-transparent pl-1.5 pr-1 text-[11px] font-medium text-fg focus:outline-none"
          >
            <option value="" className="bg-surface text-fg-muted">
              No Env
            </option>
            {environments.map((env) => (
              <option key={env.id} value={env.id} className="bg-surface text-fg">
                {env.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onOpenEnvModal}
            title="Manage Environments"
            className="flex h-full w-6 items-center justify-center border-l border-line text-fg-secondary transition hover:bg-subtle hover:text-fg"
          >
            <SlidersHorizontal className="h-3 w-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenPalette}
          title={`Quick search collections & history (${modKey}K)`}
          className="flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[11px] font-medium text-fg-secondary transition hover:border-line-strong hover:bg-subtle hover:text-fg"
        >
          <Search className="h-3 w-3" />
          <kbd className="rounded bg-subtle px-1 font-mono text-[10px] text-fg-secondary">
            {modKey}K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onSelectStorageDir}
          title={
            storageDir
              ? `Storage folder: ${storageDir} (click to change)`
              : "Choose local folder for collections, environments & history JSON files"
          }
          className="flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[11px] font-medium text-fg-secondary transition hover:border-line-strong hover:bg-subtle hover:text-fg"
        >
          <FolderOpen className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <span className="hidden max-w-[110px] truncate font-mono sm:inline">
            {folderLabel}
          </span>
        </button>

        {/* 3-State Theme Toggle (System -> Light -> Dark) */}
        <button
          type="button"
          onClick={() => onChangeTheme(nextTheme)}
          title={`Theme: ${themeLabel} (click to switch to ${nextTheme[0].toUpperCase()}${nextTheme.slice(1)})`}
          aria-label={`Theme: ${themeLabel}`}
          className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-fg-secondary transition hover:border-line-strong hover:bg-subtle hover:text-fg"
        >
          <ThemeIcon className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onReplayOnboarding}
          title="Replay Onboarding"
          aria-label="Replay Onboarding"
          className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-fg-secondary transition hover:border-line-strong hover:bg-subtle hover:text-fg"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleLayout}
          title={
            layout === "bottom"
              ? "Switch response pane to right split"
              : "Switch response pane to bottom split"
          }
          className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-fg-secondary transition hover:border-line-strong hover:bg-subtle hover:text-fg"
        >
          {layout === "bottom" ? (
            <Columns2 className="h-3.5 w-3.5" />
          ) : (
            <Rows2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </header>
  );
}
