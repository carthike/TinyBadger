import { Plus, Trash2 } from "lucide-react";
import type { KeyValuePair } from "../types";
import { createEmptyPair } from "../utils/http";

interface KeyValueEditorProps {
  pairs: KeyValuePair[];
  onChange: (next: KeyValuePair[]) => void;
  keyPlaceholder: string;
  valuePlaceholder: string;
  emptyHint: string;
}

export function KeyValueEditor({
  pairs,
  onChange,
  keyPlaceholder,
  valuePlaceholder,
  emptyHint,
}: KeyValueEditorProps) {
  const handleUpdate = (index: number, patch: Partial<KeyValuePair>) => {
    const next = pairs.map((item, i) =>
      i === index ? { ...item, ...patch } : item,
    );
    onChange(next);
  };

  const handleRemove = (index: number) => {
    onChange(pairs.filter((_, i) => i !== index));
  };

  const handleAdd = () => {
    onChange([...pairs, createEmptyPair()]);
  };

  return (
    <div className="flex h-full flex-col">
      {pairs.length === 0 ? (
        <div className="flex flex-col items-start gap-2.5 py-2">
          <p className="text-[12px] text-fg-muted">{emptyHint}</p>
          <button
            type="button"
            onClick={handleAdd}
            className="flex items-center gap-1 rounded-md border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-fg-secondary transition hover:border-line-strong hover:text-fg"
          >
            <Plus className="h-3 w-3" />
            Add row
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-[24px_1fr_1fr_28px] items-center gap-2 px-1 text-[10px] font-medium uppercase tracking-wider text-fg-muted">
            <span />
            <span>Key</span>
            <span>Value</span>
            <span />
          </div>
          {pairs.map((row, index) => (
            <div
              key={index}
              className="grid grid-cols-[24px_1fr_1fr_28px] items-center gap-2"
            >
              <div className="flex justify-center">
                <input
                  type="checkbox"
                  checked={row.enabled}
                  onChange={(e) =>
                    handleUpdate(index, { enabled: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-line-strong bg-input accent-emerald-500"
                />
              </div>
              <input
                type="text"
                value={row.key}
                onChange={(e) => handleUpdate(index, { key: e.target.value })}
                placeholder={keyPlaceholder}
                spellCheck={false}
                className={`h-8 rounded-md border border-line bg-input px-2.5 font-mono text-[12px] placeholder:text-fg-muted focus:border-emerald-500/60 focus:outline-none ${
                  row.enabled ? "text-fg" : "text-fg-muted"
                }`}
              />
              <input
                type="text"
                value={row.value}
                onChange={(e) => handleUpdate(index, { value: e.target.value })}
                placeholder={valuePlaceholder}
                spellCheck={false}
                className={`h-8 rounded-md border border-line bg-input px-2.5 font-mono text-[12px] placeholder:text-fg-muted focus:border-emerald-500/60 focus:outline-none ${
                  row.enabled ? "text-fg" : "text-fg-muted"
                }`}
              />
              <button
                type="button"
                title="Remove row"
                onClick={() => handleRemove(index)}
                className="flex h-7 w-7 items-center justify-center rounded text-fg-muted transition hover:bg-subtle hover:text-rose-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <div className="pt-1">
            <button
              type="button"
              onClick={handleAdd}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-fg-secondary transition hover:bg-subtle hover:text-fg"
            >
              <Plus className="h-3 w-3" />
              Add row
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
