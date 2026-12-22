import { useEffect, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  Lock,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import type { Environment, EnvVariable, GitStatusSummary } from "../types";
import { createEmptyEnvVariable } from "../utils/http";

interface EnvironmentModalProps {
  open: boolean;
  environments: Environment[];
  activeEnvId: string | null;
  gitStatus: GitStatusSummary | null;
  onProtectSecrets: () => Promise<boolean>;
  onClose: () => void;
  onSelectActiveEnv: (id: string | null) => void;
  onCreateEnvironment: (name: string) => void;
  onSaveEnvironment: (env: Environment) => void;
  onDeleteEnvironment: (id: string) => void;
}

export function EnvironmentModal({
  open,
  environments,
  activeEnvId,
  gitStatus,
  onProtectSecrets,
  onClose,
  onSelectActiveEnv,
  onCreateEnvironment,
  onSaveEnvironment,
  onDeleteEnvironment,
}: EnvironmentModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    activeEnvId || environments[0]?.id || null,
  );
  const [editingName, setEditingName] = useState("");
  const [editingVars, setEditingVars] = useState<EnvVariable[]>([]);
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [newEnvName, setNewEnvName] = useState("");
  const [creating, setCreating] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [protectFeedback, setProtectFeedback] = useState(false);

  const hasSecretVars =
    environments.some((env) => env.variables.some((v) => v.secret)) ||
    editingVars.some((v) => v.secret);
  const showGitignoreWarning =
    !bannerDismissed &&
    !protectFeedback &&
    Boolean(gitStatus?.is_repo) &&
    !gitStatus?.secrets_ignored &&
    hasSecretVars;

  const handleProtectClick = async () => {
    const ok = await onProtectSecrets();
    if (ok) {
      setProtectFeedback(true);
      setTimeout(() => setProtectFeedback(false), 2600);
    }
  };

  const selectedEnv =
    environments.find((e) => e.id === selectedId) || environments[0] || null;

  useEffect(() => {
    if (!open) return;
    const initialId =
      activeEnvId && environments.some((e) => e.id === activeEnvId)
        ? activeEnvId
        : environments[0]?.id || null;
    setSelectedId(initialId);
    setRevealed({});
    setSavedFeedback(false);
    setCreating(false);
  }, [open, activeEnvId]);

  useEffect(() => {
    if (!open) return;
    if (selectedEnv) {
      setEditingName(selectedEnv.name);
      setEditingVars(selectedEnv.variables.map((v) => ({ ...v })));
      setRevealed({});
    } else {
      setEditingName("");
      setEditingVars([]);
    }
  }, [open, selectedEnv?.id, selectedEnv?.updated_at]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleVarChange = (index: number, patch: Partial<EnvVariable>) => {
    setEditingVars((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  };

  const handleRemoveVar = (index: number) => {
    setEditingVars((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddVar = () => {
    setEditingVars((prev) => [...prev, createEmptyEnvVariable()]);
  };

  const handleSave = () => {
    if (!selectedEnv) return;
    const next: Environment = {
      ...selectedEnv,
      name: editingName.trim() || selectedEnv.name,
      variables: editingVars,
      updated_at: Date.now(),
    };
    onSaveEnvironment(next);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1500);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newEnvName.trim();
    if (!trimmed) return;
    onCreateEnvironment(trimmed);
    setNewEnvName("");
    setCreating(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Manage environments"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px] dark:bg-black/65"
    >
      <div className="flex h-[520px] max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-line-strong bg-modal shadow-2xl shadow-black/25 dark:shadow-black/75">
        <div className="flex shrink-0 items-center justify-between border-b border-line bg-header px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-fg">
              Manage Environments
            </h2>
            <p className="text-[11px] text-fg-muted">
              Use{" "}
              <code className="font-mono text-emerald-600 dark:text-emerald-400">
                {"{{var}}"}
              </code>{" "}
              in URLs, params, headers, auth, and body. Stored locally as JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-fg-muted transition hover:bg-subtle hover:text-fg"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Secret-file .gitignore safety banner */}
        {(showGitignoreWarning || protectFeedback) && (
          <div
            className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-[11px] ${
              protectFeedback
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            }`}
          >
            {protectFeedback ? (
              <div className="flex items-center gap-1.5 font-medium">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>Added secret env rules to .gitignore.</span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Secret env values may be tracked by Git. Add to{" "}
                    <code className="font-mono">.gitignore</code>?
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleProtectClick()}
                    className="rounded border border-amber-500/40 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-500/30 dark:text-amber-200"
                  >
                    Protect Secrets
                  </button>
                  <button
                    type="button"
                    title="Dismiss warning"
                    onClick={() => setBannerDismissed(true)}
                    className="rounded p-0.5 opacity-70 transition hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex w-52 shrink-0 flex-col border-r border-line bg-sidebar">
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                Profiles
              </span>
              <button
                type="button"
                onClick={() => setCreating((v) => !v)}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
              >
                <Plus className="h-3 w-3" />
                New
              </button>
            </div>

            {creating && (
              <form
                onSubmit={handleCreateSubmit}
                className="mx-2.5 mb-2 flex items-center gap-1"
              >
                <input
                  autoFocus
                  type="text"
                  value={newEnvName}
                  onChange={(e) => setNewEnvName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setCreating(false);
                      setNewEnvName("");
                    }
                  }}
                  placeholder="Staging..."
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

            <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
              {environments.map((env) => {
                const isSelected = selectedEnv?.id === env.id;
                const isActive = activeEnvId === env.id;
                return (
                  <div
                    key={env.id}
                    className={`group mb-0.5 flex items-center gap-1 rounded-md px-2 py-1.5 transition ${
                      isSelected
                        ? "bg-subtle text-fg shadow-xs"
                        : "text-fg-secondary hover:bg-subtle/70 hover:text-fg"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(env.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left text-[12px]"
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isActive
                            ? "bg-emerald-500 dark:bg-emerald-400"
                            : "bg-zinc-400 dark:bg-zinc-700"
                        }`}
                      />
                      <span className="truncate">{env.name}</span>
                    </button>
                    {environments.length > 1 && (
                      <button
                        type="button"
                        title={`Delete ${env.name}`}
                        onClick={() => onDeleteEnvironment(env.id)}
                        className="rounded p-0.5 text-fg-muted opacity-0 transition hover:text-rose-500 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
            {!selectedEnv ? (
              <div className="flex flex-1 items-center justify-center text-[12px] text-fg-muted">
                Create an environment profile to manage variables.
              </div>
            ) : (
              <>
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    placeholder="Environment name"
                    className="h-8 w-56 rounded-md border border-line bg-input px-2.5 text-[12px] font-medium text-fg focus:border-emerald-500/50 focus:outline-none"
                  />

                  <div className="flex items-center gap-2">
                    {activeEnvId !== selectedEnv.id && (
                      <button
                        type="button"
                        onClick={() => onSelectActiveEnv(selectedEnv.id)}
                        className="h-8 rounded-md border border-line-strong bg-subtle px-2.5 text-[11px] font-medium text-fg-secondary transition hover:border-emerald-500/40 hover:text-emerald-700 dark:hover:text-emerald-300"
                      >
                        Set Active
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSave}
                      className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold transition ${
                        savedFeedback
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                          : "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                      }`}
                    >
                      {savedFeedback && <Check className="h-3.5 w-3.5" />}
                      {savedFeedback ? "Saved" : "Save"}
                    </button>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  {editingVars.length === 0 ? (
                    <div className="flex flex-col items-start gap-2.5 py-2">
                      <p className="text-[12px] text-fg-muted">
                        No variables in this environment yet.
                      </p>
                      <button
                        type="button"
                        onClick={handleAddVar}
                        className="flex items-center gap-1 rounded-md border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-fg-secondary hover:text-fg"
                      >
                        <Plus className="h-3 w-3" />
                        Add variable
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="grid grid-cols-[24px_1fr_1.4fr_56px_28px] items-center gap-2 px-1 text-[10px] font-medium uppercase tracking-wider text-fg-muted">
                        <span />
                        <span>Variable</span>
                        <span>Value</span>
                        <span className="text-center">Secret</span>
                        <span />
                      </div>
                      {editingVars.map((item, idx) => {
                        const isMasked = item.secret && !revealed[idx];
                        return (
                          <div
                            key={idx}
                            className="grid grid-cols-[24px_1fr_1.4fr_56px_28px] items-center gap-2"
                          >
                            <div className="flex justify-center">
                              <input
                                type="checkbox"
                                checked={item.enabled}
                                onChange={(e) =>
                                  handleVarChange(idx, {
                                    enabled: e.target.checked,
                                  })
                                }
                                className="h-3.5 w-3.5 rounded border-line-strong bg-input accent-emerald-500"
                              />
                            </div>
                            <input
                              type="text"
                              value={item.key}
                              onChange={(e) =>
                                handleVarChange(idx, { key: e.target.value })
                              }
                              placeholder="base_url"
                              spellCheck={false}
                              className={`h-8 rounded-md border border-line bg-input px-2.5 font-mono text-[12px] placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none ${
                                item.enabled ? "text-fg" : "text-fg-muted"
                              }`}
                            />
                            <div className="relative flex items-center">
                              <input
                                type={isMasked ? "password" : "text"}
                                value={item.value}
                                onChange={(e) =>
                                  handleVarChange(idx, {
                                    value: e.target.value,
                                  })
                                }
                                placeholder="https://httpbin.org"
                                spellCheck={false}
                                className={`h-8 w-full rounded-md border border-line bg-input px-2.5 font-mono text-[12px] placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none ${
                                  item.secret ? "pr-8" : ""
                                } ${item.enabled ? "text-fg" : "text-fg-muted"}`}
                              />
                              {item.secret && (
                                <button
                                  type="button"
                                  title={
                                    revealed[idx] ? "Hide value" : "Show value"
                                  }
                                  onClick={() =>
                                    setRevealed((prev) => ({
                                      ...prev,
                                      [idx]: !prev[idx],
                                    }))
                                  }
                                  className="absolute right-2 text-fg-muted hover:text-fg"
                                >
                                  {revealed[idx] ? (
                                    <EyeOff className="h-3.5 w-3.5" />
                                  ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                            <button
                              type="button"
                              title={
                                item.secret
                                  ? "Disable secret masking"
                                  : "Mask as secret token"
                              }
                              onClick={() =>
                                handleVarChange(idx, { secret: !item.secret })
                              }
                              className={`mx-auto flex h-7 w-10 items-center justify-center rounded border text-[10px] transition ${
                                item.secret
                                  ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  : "border-line bg-subtle text-fg-muted hover:text-fg"
                              }`}
                            >
                              <Lock className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Delete variable"
                              onClick={() => handleRemoveVar(idx)}
                              className="flex h-7 w-7 items-center justify-center rounded text-fg-muted transition hover:bg-subtle hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                      <div className="pt-1.5">
                        <button
                          type="button"
                          onClick={handleAddVar}
                          className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-fg-secondary transition hover:bg-subtle hover:text-fg"
                        >
                          <Plus className="h-3 w-3" />
                          Add variable
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
