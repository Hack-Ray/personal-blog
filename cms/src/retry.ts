import { useEffect } from "react";
import { SIGNED_IN } from "./api.ts";

/** Loads again what `failed` to load, once the author signs in again: the session may have ended before the request. */
export function useRetryAfterSignIn(failed: boolean, load: () => void): void {
  useEffect(() => {
    if (!failed) return;
    addEventListener(SIGNED_IN, load);
    return () => removeEventListener(SIGNED_IN, load);
  }, [failed, load]);
}
