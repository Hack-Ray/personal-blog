"""Who changed what: one log line for each request that can change
something, and the latest ones in memory for the CMS's 操作紀錄 page.

The memory starts empty with each start of the CMS. The log is the lasting
record (docs/cms-deployment.md, "查稽核紀錄").
"""

import logging
import threading
from collections import deque
from dataclasses import dataclass, replace
from datetime import datetime

log = logging.getLogger("blog.audit")
log.setLevel(logging.INFO)

KEEP = 200
# Sent by the CMS on its own while a page is open; they only fetch data.
AUTOMATIC = frozenset({"/api/releases/refresh", "/api/analytics/sync"})
# A refused request can come from anyone, with a path of any length.
MAX_PATH = 200


@dataclass(frozen=True)
class Entry:
    """`count` equal requests in a row, from `first_at` to `last_at`."""

    method: str
    path: str
    status: int
    client: str
    user: str | None
    first_at: datetime
    last_at: datetime
    # Sent by the author, or the sign-in itself. Anything else can come from anyone.
    signed_in: bool = True
    count: int = 1

    def same_request(self, other: "Entry") -> bool:
        return (self.method, self.path, self.status, self.client, self.user) == (other.method, other.path, other.status, other.client, other.user)


class Trail:
    """Newest last. What anyone can send without signing in is kept apart, so a flood of it cannot push out the changes."""

    def __init__(self, keep: int = KEEP):
        self._done: deque[Entry] = deque(maxlen=keep)
        self._open: deque[Entry] = deque(maxlen=keep)
        self._lock = threading.Lock()

    def add(self, entry: Entry) -> None:
        entries = self._done if entry.signed_in else self._open
        with self._lock:
            # Auto Save sends the same request every few seconds.
            if entries and entries[-1].same_request(entry):
                entries[-1] = replace(entries[-1], last_at=entry.last_at, count=entries[-1].count + 1)
            else:
                entries.append(entry)

    def newest_first(self) -> list[Entry]:
        with self._lock:
            return sorted([*self._done, *self._open], key=lambda e: e.last_at, reverse=True)

    def clear(self) -> None:
        with self._lock:
            self._done.clear()
            self._open.clear()


trail = Trail()


def record(method: str, path: str, status: int, client: str, user: str | None, now: datetime, *, signed_in: bool) -> None:
    """`user` is None for a CMS with a password, which has no named users."""
    fields = {"method": method, "path": path, "status": status, "client": client} | ({"user": user} if user is not None else {})
    log.info(" ".join(f"{k}=%s" for k in fields), *fields.values(), extra={"fields": fields})
    if path not in AUTOMATIC:
        trail.add(Entry(method, path[:MAX_PATH], status, client, user, now, now, signed_in))
