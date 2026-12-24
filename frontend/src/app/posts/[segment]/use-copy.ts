import { useCallback, useEffect, useRef, useState } from "react";

const SHOWN_MS = 2000;

export type CopyState = "idle" | "copied" | "failed";

/** Copies text, and for a moment gives the result to show. Each copy starts that moment anew. */
export function useCopy() {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<number>(undefined);
  const show = useCallback((next: CopyState) => {
    clearTimeout(timer.current);
    setState(next);
    if (next !== "idle") timer.current = window.setTimeout(() => setState("idle"), SHOWN_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** Without text there is nothing to copy, which shows as failed. */
  const copy = async (text: string | undefined) => {
    try {
      if (!text) throw new Error("nothing to copy");
      await navigator.clipboard.writeText(text);
      show("copied");
    } catch {
      show("failed");
    }
  };
  const reset = useCallback(() => show("idle"), [show]);
  return { state, copy, reset };
}
