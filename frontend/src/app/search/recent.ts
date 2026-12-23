import { parseRecent, withRecent } from "../../content/recent-searches.ts";

const KEY = "recent-searches";

// Storage can be blocked, e.g. by the browser's privacy settings; then nothing is remembered.
export function readRecent(): string[] {
  try {
    return parseRecent(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

export function rememberSearch(query: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(withRecent(readRecent(), query)));
  } catch {}
}

export function forgetSearches(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
