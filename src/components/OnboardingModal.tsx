import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  FolderOpen,
  GitBranch,
  HardDrive,
  Import,
  Monitor,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import tinybadgerIcon from "../assets/tinybadger-icon.png";
import { isMacPlatform } from "../utils/http";
import type { ThemePreference } from "../utils/theme";

interface OnboardingModalProps {
  open: boolean;
  storageDir: string | null;
  theme: ThemePreference;
  onChangeTheme: (next: ThemePreference) => void;
  onSelectStorageDir: () => void;
  onComplete: (openImportAfter?: boolean) => void;
}

const TOTAL_STEPS = 3;

export function OnboardingModal({
  open,
  storageDir,
  theme,
  onChangeTheme,
  onSelectStorageDir,
  onComplete,
}: OnboardingModalProps) {
  const [step, setStep] = useState(0);
  const isMac = isMacPlatform();
  const modKey = isMac ? "⌘" : "Ctrl+";

  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onComplete(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onComplete]);

  if (!open) return null;

  const shortcuts = [
    { keys: `${modKey}↵`, label: "Send request" },
    { keys: `${modKey}K`, label: "Quick-search collections & history" },
    { keys: `${modKey}T / W`, label: "New / close tab" },
    { keys: `${modKey}F`, label: "Search response body" },
  ];

  const themeOptions: {
    id: ThemePreference;
    label: string;
    Icon: typeof Monitor;
  }[] = [
    { id: "system", label: "System", Icon: Monitor },
    { id: "light", label: "Light", Icon: Sun },
    { id: "dark", label: "Dark", Icon: Moon },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to TinyBadger"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px] dark:bg-black/70"
    >
      <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line-strong bg-modal shadow-2xl shadow-black/25 dark:shadow-black/75">
        {/* Top bar with step label & Skip */}
        <div className="flex items-center justify-between border-b border-line bg-header px-5 py-3">
          <span className="font-mono text-[11px] font-medium text-fg-muted">
            Step {step + 1} of {TOTAL_STEPS}
          </span>
          <button
            type="button"
            onClick={() => onComplete(false)}
            className="rounded-md px-2 py-1 text-[11px] font-medium text-fg-muted transition hover:bg-subtle hover:text-fg"
          >
            Skip
          </button>
        </div>

        {/* Body */}
        <div className="min-h-[290px] bg-surface p-6">
          {step === 0 && (
            <div className="flex flex-col items-center text-center">
              <img
                src={tinybadgerIcon}
                alt="TinyBadger"
                className="h-14 w-14 rounded-2xl shadow-md"
                draggable={false}
              />

              <h2 className="mt-4 text-[18px] font-semibold tracking-tight text-fg">
                Welcome to TinyBadger
              </h2>
              <p className="mt-1.5 max-w-sm text-[13px] text-fg-secondary">
                A fast, local-first, zero-cloud API client.
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  <HardDrive className="h-3 w-3" />
                  Local-first
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-fg-secondary">
                  <GitBranch className="h-3 w-3" />
                  Git-friendly
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-fg-secondary">
                  <ShieldCheck className="h-3 w-3" />
                  Zero telemetry
                </span>
              </div>

              <div className="mt-6 w-full max-w-xs">
                <div className="mb-2 text-[11px] font-medium text-fg-muted">
                  Choose appearance
                </div>
                <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-line bg-header p-1">
                  {themeOptions.map(({ id, label, Icon }) => {
                    const active = theme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeTheme(id)}
                        className={`flex h-8 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition ${
                          active
                            ? "bg-surface text-fg shadow-xs ring-1 ring-emerald-500/40"
                            : "text-fg-secondary hover:text-fg"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-[16px] font-semibold tracking-tight text-fg">
                  Workspace &amp; Quick Start
                </h2>
                <p className="mt-1 text-[12px] text-fg-secondary">
                  Collections and environments save as clean, diffable JSON
                  files on your machine.
                </p>
              </div>

              <div className="rounded-lg border border-line bg-header p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-fg-secondary">
                    Local storage folder
                  </span>
                  <button
                    type="button"
                    onClick={onSelectStorageDir}
                    className="flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 text-[11px] font-medium text-fg transition hover:border-emerald-500/40 hover:text-emerald-700 dark:hover:text-emerald-300"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Choose Folder
                  </button>
                </div>
                <p className="mt-2 break-all rounded-md border border-line bg-input px-2.5 py-2 font-mono text-[11px] text-fg-secondary">
                  {storageDir ?? "Default app data directory (configured on launch)"}
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onComplete(true)}
                  className="flex flex-col items-start gap-1.5 rounded-lg border border-line bg-header p-3.5 text-left transition hover:border-emerald-500/40 hover:bg-subtle"
                >
                  <Import className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div className="text-[12px] font-semibold text-fg">
                    Import from Postman (.json)
                  </div>
                  <p className="text-[11px] text-fg-muted">
                    Bring in v2.1 collections, environments, or cURL snippets.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="flex flex-col items-start gap-1.5 rounded-lg border border-line bg-header p-3.5 text-left transition hover:border-emerald-500/40 hover:bg-subtle"
                >
                  <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div className="text-[12px] font-semibold text-fg">
                    Start with Starter Collection
                  </div>
                  <p className="text-[11px] text-fg-muted">
                    Keep the pre-loaded{" "}
                    <code className="font-mono text-fg-secondary">
                      httpbin.org/anything
                    </code>{" "}
                    request.
                  </p>
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-[16px] font-semibold tracking-tight text-fg">
                  Power-User Shortcuts
                </h2>
                <p className="mt-1 text-[12px] text-fg-secondary">
                  TinyBadger is designed to stay fast under your fingers.
                </p>
              </div>

              <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-header">
                {shortcuts.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between px-4 py-3 text-[12px]"
                  >
                    <span className="text-fg-secondary">{item.label}</span>
                    <kbd className="rounded-md border border-line-strong bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-fg shadow-xs">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-fg-muted">
                You can replay this guide anytime from the{" "}
                <span className="font-medium text-fg-secondary">?</span> button
                in the header.
              </p>
            </div>
          )}
        </div>

        {/* Footer navigation */}
        <div className="flex items-center justify-between border-t border-line bg-header px-5 py-3">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Go to step ${idx + 1}`}
                onClick={() => setStep(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === step
                    ? "w-5 bg-emerald-500 dark:bg-emerald-400"
                    : "w-1.5 bg-zinc-400/60 hover:bg-zinc-500 dark:bg-zinc-700"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="flex h-8 items-center gap-1 rounded-md border border-line bg-surface px-3 text-[12px] font-medium text-fg-secondary transition hover:border-line-strong hover:text-fg"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
            {step < TOTAL_STEPS - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
                className="flex h-8 items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 text-[12px] font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onComplete(false)}
                className="flex h-8 items-center gap-1.5 rounded-md bg-emerald-500 px-4 text-[12px] font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                Start Using TinyBadger
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
