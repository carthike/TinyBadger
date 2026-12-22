export type DiffLineKind = "same" | "add" | "remove";

export interface DiffLine {
  kind: DiffLineKind;
  text: string;
}

export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
}

const MAX_LCS_LINES = 500;

/**
 * Tiny client-side line-by-line diff (LCS for normal payloads, positional fallback for huge responses).
 */
export function computeLineDiff(prevText: string, nextText: string): DiffResult {
  const a = prevText.split("\n");
  const b = nextText.split("\n");

  if (a.length > MAX_LCS_LINES || b.length > MAX_LCS_LINES) {
    const lines: DiffLine[] = [];
    let added = 0;
    let removed = 0;
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      const la = a[i];
      const lb = b[i];
      if (la === lb) {
        lines.push({ kind: "same", text: la ?? "" });
      } else {
        if (la !== undefined) {
          lines.push({ kind: "remove", text: la });
          removed++;
        }
        if (lb !== undefined) {
          lines.push({ kind: "add", text: lb });
          added++;
        }
      }
    }
    return { lines, added, removed };
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from(
    { length: m + 1 },
    () => new Uint16Array(n + 1),
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines: DiffLine[] = [];
  let added = 0;
  let removed = 0;
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ kind: "remove", text: a[i] });
      removed++;
      i++;
    } else {
      lines.push({ kind: "add", text: b[j] });
      added++;
      j++;
    }
  }

  while (i < m) {
    lines.push({ kind: "remove", text: a[i++] });
    removed++;
  }
  while (j < n) {
    lines.push({ kind: "add", text: b[j++] });
    added++;
  }

  return { lines, added, removed };
}
