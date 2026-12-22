import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, FileUp, X } from "lucide-react";
import { parseImportInput, type ImportResult } from "../utils/import";

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (result: ImportResult) => Promise<string>;
}

export function ImportModal({ open, onClose, onImport }: ImportModalProps) {
  const [rawText, setRawText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSummary(null);
    setRawText("");
  }, [open]);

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

  const runImport = async (input: string) => {
    setError(null);
    setSummary(null);
    setBusy(true);
    try {
      const parsed = parseImportInput(input);
      const message = await onImport(parsed);
      setSummary(message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to import input.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      setRawText(text);
      await runImport(text);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not read selected file.",
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import collection, environment, or cURL"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px] dark:bg-black/65"
    >
      <div className="flex w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line-strong bg-modal shadow-2xl shadow-black/25 dark:shadow-black/75">
        <div className="flex items-center justify-between border-b border-line bg-header px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-fg">
              Import into TinyBadger
            </h2>
            <p className="text-[11px] text-fg-muted">
              Postman Collection v2.1 JSON, Postman Environment JSON, or a cURL
              command.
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

        <div className="flex flex-col gap-3 bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-fg-secondary">
              Paste raw JSON or cURL
            </span>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json,text/plain"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-subtle px-2.5 text-[11px] font-medium text-fg transition hover:border-emerald-500/40 hover:text-emerald-700 dark:hover:text-emerald-300"
              >
                <FileUp className="h-3.5 w-3.5" />
                Choose .json file
              </button>
            </div>
          </div>

          <textarea
            autoFocus
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            spellCheck={false}
            placeholder={
              '{\n  "info": { "name": "My API", "schema": "...collection/v2.1.0..." },\n  "item": [...]\n}\n\n— or paste: curl -X POST https://httpbin.org/anything -d \'{"hello":"world"}\''
            }
            className="h-52 w-full resize-none rounded-lg border border-line bg-input p-3 font-mono text-[11px] leading-relaxed text-fg placeholder:text-fg-muted focus:border-emerald-500/50 focus:outline-none"
          />

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
              <span className="break-words">{error}</span>
            </div>
          )}

          {summary && (
            <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{summary}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line bg-header px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-md px-3 text-[12px] text-fg-secondary transition hover:bg-subtle hover:text-fg"
          >
            {summary ? "Done" : "Cancel"}
          </button>
          <button
            type="button"
            disabled={busy || !rawText.trim()}
            onClick={() => void runImport(rawText)}
            className="h-8 rounded-md bg-emerald-500 px-3.5 text-[12px] font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Importing..." : "Import"}
          </button>
        </div>
      </div>
    </div>
  );
}
