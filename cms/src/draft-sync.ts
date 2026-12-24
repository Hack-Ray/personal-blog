import { ApiError, type Draft, type DraftApi, type DraftContent, type Published } from "./api.ts";
import { sameContent } from "./editor-status.ts";

export type SyncStatus =
  | { kind: "saved" }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "publishing" }
  | { kind: "conflict"; currentRevision: number }
  | { kind: "error"; message: string };

const MAX_UNANSWERED = 50;

/**
 * Keeps one article's Working Draft in sync with the server (ART-021).
 * Every request goes through one queue, so each carries the revision the
 * previous one returned, and Publish always sends what the author sees.
 */
export class DraftSync {
  private revision: number;
  private content: DraftContent;
  private dirty = false;
  private queue: Promise<unknown> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly api: DraftApi;
  private readonly docId: string;
  private readonly onStatus: (s: SyncStatus) => void;
  private readonly debounceMs: number;
  private readonly retryMs: number;
  private failures = 0;
  /** A flush still waiting its turn. It sends whatever is current when it runs, so a second one would add nothing. */
  private queued: Promise<void> | undefined;
  private closed = false;
  /** Saves and publishes since the last answer that never got theirs (network or server error); the server may have stored one. */
  private unanswered: DraftContent[] = [];
  status: SyncStatus = { kind: "saved" };

  constructor(
    api: DraftApi,
    docId: string,
    initial: { revision: number; content: DraftContent },
    onStatus: (s: SyncStatus) => void = () => {},
    debounceMs = 1000,
    retryMs = 2000,
  ) {
    this.api = api;
    this.docId = docId;
    this.revision = initial.revision;
    this.content = initial.content;
    this.onStatus = onStatus;
    this.debounceMs = debounceMs;
    this.retryMs = retryMs;
  }

  get current(): DraftContent {
    return this.content;
  }

  private set(status: SyncStatus) {
    this.status = status;
    this.onStatus(status);
  }

  private get blocked(): boolean {
    return this.status.kind === "conflict";
  }

  edit(content: DraftContent): void {
    if (this.blocked) return;
    this.content = content;
    this.dirty = true;
    if (this.status.kind !== "saving" && this.status.kind !== "publishing") this.set({ kind: "dirty" });
    this.flushIn(this.debounceMs);
  }

  /** Replaces the save that is waiting, so close() can cancel the only one there is. Works after close()
   * too: an edit that could not be sent yet must still be saved. */
  private flushIn(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => {});
    return run;
  }

  private fail(e: unknown): void {
    if (e instanceof ApiError && e.status === 409 && e.body.current_revision !== undefined) {
      this.set({ kind: "conflict", currentRevision: e.body.current_revision });
    } else {
      this.set({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  /** A network error or a server error may pass, so the save is tried again,
   * waiting twice as long each time up to a minute. A 401 waits for sign-in
   * (SIGNED_IN), and other 4xx answers will not change on their own. Text
   * edited during the failed save has not been sent yet, so it does not wait
   * longer than any other edit. */
  private retryLater(e: unknown, edited: boolean): void {
    if (this.closed || (e instanceof ApiError && e.status < 500)) return;
    const delay = Math.min(this.retryMs * 2 ** this.failures, 60_000);
    this.failures += 1;
    this.flushIn(edited ? Math.min(delay, this.debounceMs) : delay);
  }

  /** Saves pending edits one last time and stops retrying, for an editor
   * being closed: a retry left running could raise the revision under the
   * next editor opened on the same article and give it a false conflict. */
  close(): Promise<void> {
    this.closed = true;
    clearTimeout(this.timer);
    return this.flush();
  }

  /** Saves pending edits now. Resolves once they are stored or have failed. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    return (this.queued ??= this.enqueue(() => {
      this.queued = undefined;
      return this.save();
    }));
  }

  /** The save itself; runs only inside the queue. */
  private async save(): Promise<void> {
    if (!this.dirty || this.blocked) return;
    const sent = this.content;
    this.dirty = false;
    this.set({ kind: "saving" });
    try {
      this.revision = (await this.api.save(this.docId, this.revision, sent)).revision;
    } catch (e) {
      this.dirty = true;
      if (await this.storedBefore(e)) {
        this.failures = 0;
        this.set(this.dirty ? { kind: "dirty" } : { kind: "saved" });
        if (this.dirty) this.flushIn(0);
        return;
      }
      this.unsure(e, sent);
      this.fail(e);
      this.retryLater(e, this.content !== sent);
      return;
    }
    this.unanswered = [];
    this.failures = 0;
    this.set(this.dirty ? { kind: "dirty" } : { kind: "saved" });
    if (this.dirty) this.flushIn(this.debounceMs);
  }

  private unsure(e: unknown, sent: DraftContent): void {
    if ((e instanceof ApiError && e.status < 500) || this.unanswered.includes(sent)) return;
    this.unanswered.push(sent);
    if (this.unanswered.length > MAX_UNANSWERED) this.unanswered.shift(); // each is a copy of the whole article
  }

  /** A stale-revision answer after a save whose answer was lost is no
   * conflict when the server holds exactly such a save: carry on from its
   * revision. */
  private async storedBefore(e: unknown): Promise<boolean> {
    if (!(e instanceof ApiError && e.status === 409) || this.unanswered.length === 0) return false;
    let server: Draft;
    try {
      server = await this.api.draft(this.docId);
    } catch {
      return false;
    }
    if (!this.unanswered.some((sent) => sameContent(server, sent))) return false;
    this.revision = server.revision;
    this.unanswered = [];
    this.dirty = !sameContent(server, this.content);
    return true;
  }

  /** Publishes the latest content after any save already in flight. */
  publish(): Promise<Published | undefined> {
    clearTimeout(this.timer);
    return this.enqueue(async () => {
      if (this.blocked) return undefined;
      const sent = this.content;
      this.set({ kind: "publishing" });
      for (let recovered = false; ; recovered = true) {
        try {
          const published = await this.api.publish(this.docId, this.revision, sent);
          this.unanswered = [];
          this.revision = published.revision;
          this.dirty = this.content !== sent;
          this.set(this.dirty ? { kind: "dirty" } : { kind: "saved" });
          return published;
        } catch (e) {
          if (!recovered && (await this.storedBefore(e))) continue;
          this.unsure(e, sent);
          this.fail(e);
          // Publishing cancelled the autosave, so an edit it was to send still has to be saved.
          if (this.dirty && !this.closed) this.flushIn(this.debounceMs);
          return undefined;
        }
      }
    });
  }

  /** Saves pending edits, then restores a snapshot on the server. Restoring
   * replaces the content, so it does not happen while an edit is unsaved. */
  restoreSnapshot(snapshotId: number): Promise<Draft | undefined> {
    clearTimeout(this.timer);
    return this.enqueue(async () => {
      do {
        await this.save();
      } while (this.status.kind === "dirty");
      if (this.dirty || this.blocked) return undefined;
      this.set({ kind: "saving" });
      try {
        const draft = await this.api.restoreSnapshot(this.docId, this.revision, snapshotId);
        this.revision = draft.revision;
        const { title, topic, tags, markdown, excerpt, cover, series } = draft;
        this.content = { title, topic, tags, markdown, excerpt, cover, series };
        this.dirty = false;
        this.set({ kind: "saved" });
        return draft;
      } catch (e) {
        this.fail(e);
        return undefined;
      }
    });
  }
}

