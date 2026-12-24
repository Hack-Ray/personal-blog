import type { Release, ReleaseStatus } from "../api.ts";

export const SLOW_AFTER_MINUTES = 10;
/** Handed to GitHub, with the outcome still to come. */
export const deploying = (status: ReleaseStatus): boolean => status === "dispatched" || status === "building";

/** Whether a release has waited on GitHub for SLOW_AFTER_MINUTES or more since it was last dispatched. */
export function isSlow(releases: Release[], now: Date): boolean {
  const limit = SLOW_AFTER_MINUTES * 60 * 1000;
  return releases.some((r) => deploying(r.status) && now.getTime() - new Date(r.dispatched_at ?? r.created_at).getTime() >= limit);
}
