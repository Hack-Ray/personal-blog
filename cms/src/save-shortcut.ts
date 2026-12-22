type Keys = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

/** Ctrl+S or ⌘+S, also with Caps Lock on. AltGr, which types characters, reports Ctrl and Alt. */
export const isSaveShortcut = (e: Keys): boolean =>
  e.key.toLowerCase() === "s" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey;
