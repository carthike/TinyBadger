import type { ReactNode } from "react";

const JSON_TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

/**
 * Zero-dependency, XSS-safe JSON syntax highlighter returning theme-aware React elements.
 */
export function highlightJson(jsonText: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const match of jsonText.matchAll(JSON_TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      nodes.push(
        <span key={key++} className="text-fg-muted">
          {jsonText.slice(lastIndex, index)}
        </span>,
      );
    }

    const token = match[0];
    const isObjectKey = Boolean(match[2]);

    if (isObjectKey) {
      const colonIdx = token.lastIndexOf(":");
      nodes.push(
        <span key={key++} className="text-sky-700 dark:text-sky-300">
          {token.slice(0, colonIdx)}
        </span>,
      );
      nodes.push(
        <span key={key++} className="text-fg-muted">
          {token.slice(colonIdx)}
        </span>,
      );
    } else if (token.startsWith('"')) {
      nodes.push(
        <span key={key++} className="text-emerald-700 dark:text-emerald-300">
          {token}
        </span>,
      );
    } else if (token === "true" || token === "false") {
      nodes.push(
        <span key={key++} className="text-violet-700 dark:text-violet-300">
          {token}
        </span>,
      );
    } else if (token === "null") {
      nodes.push(
        <span key={key++} className="italic text-fg-secondary">
          {token}
        </span>,
      );
    } else {
      nodes.push(
        <span key={key++} className="text-amber-700 dark:text-amber-300">
          {token}
        </span>,
      );
    }

    lastIndex = index + token.length;
  }

  if (lastIndex < jsonText.length) {
    nodes.push(
      <span key={key++} className="text-fg-muted">
        {jsonText.slice(lastIndex)}
      </span>,
    );
  }

  return nodes;
}

export function countSearchMatches(text: string, query: string): number {
  if (!query) return 0;
  const hay = text.toLowerCase();
  const needle = query.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos <= hay.length - needle.length) {
    const idx = hay.indexOf(needle, pos);
    if (idx === -1) break;
    count++;
    pos = idx + needle.length;
  }
  return count;
}

/**
 * XSS-safe React highlighter for case-insensitive response search matches.
 */
export function renderSearchHighlights(
  text: string,
  query: string,
  activeMatchIndex: number,
): ReactNode[] {
  if (!query) return [text];

  const hay = text.toLowerCase();
  const needle = query.toLowerCase();
  const nodes: ReactNode[] = [];
  let lastIdx = 0;
  let matchIdx = 0;
  let key = 0;

  while (lastIdx <= hay.length - needle.length) {
    const found = hay.indexOf(needle, lastIdx);
    if (found === -1) break;

    if (found > lastIdx) {
      nodes.push(
        <span key={key++} className="text-fg-secondary">
          {text.slice(lastIdx, found)}
        </span>,
      );
    }

    const isActive = matchIdx === activeMatchIndex;
    nodes.push(
      <mark
        key={key++}
        data-match-idx={matchIdx}
        className={`rounded-[2px] px-[1px] ${
          isActive
            ? "bg-amber-400 text-zinc-950 ring-1 ring-amber-500 dark:ring-amber-300"
            : "bg-emerald-500/25 text-emerald-950 dark:bg-emerald-500/30 dark:text-emerald-100"
        }`}
      >
        {text.slice(found, found + needle.length)}
      </mark>,
    );

    matchIdx++;
    lastIdx = found + needle.length;
  }

  if (lastIdx < text.length) {
    nodes.push(
      <span key={key++} className="text-fg-secondary">
        {text.slice(lastIdx)}
      </span>,
    );
  }

  return nodes;
}
