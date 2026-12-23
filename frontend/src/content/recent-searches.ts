const LIMIT = 5;

/** The list with the query first; one that differs only in case or outer spaces takes the earlier one's place. */
export function withRecent(recent: readonly string[], query: string): string[] {
  const q = query.trim();
  if (!q) return [...recent];
  return [q, ...recent.filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(0, LIMIT);
}

/** Reads the stored list; anything that is not a list of strings counts as empty. */
export function parseRecent(stored: string | null): string[] {
  try {
    const value: unknown = JSON.parse(stored ?? "[]");
    return Array.isArray(value) ? value.filter((v) => typeof v === "string").slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}
