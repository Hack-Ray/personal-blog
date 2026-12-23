"""What the CMS's front page says about its own health: the latest backup
and the latest website update that went live."""

import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from blog import analytics, config, infra, release, release_jobs
from blog.backups import BACKEND
from blog.models import Release, ReleaseStatus

# Backups run daily, so by then two are missing.
BACKUP_LATE = timedelta(hours=48)
BACKUP_NAME = re.compile(r"blog-([0-9]{8}T[0-9]{6}Z)\.dump")


@dataclass(frozen=True)
class BackupStatus:
    # False when the CMS cannot see where backups go, so it cannot tell whether there are any.
    known: bool
    at: datetime | None = None
    late: bool = False
    error: str | None = None


@dataclass(frozen=True)
class DeployStatus:
    # When the newest website update that went live was started. The CMS only
    # learns that it is live the next time someone looks, which can be days later.
    live_from: datetime | None
    # The newest website update, live or not.
    latest: ReleaseStatus | None
    # The newest 更新網站 stopped, perhaps before it made a release.
    job_failed: bool


@dataclass(frozen=True)
class SystemStatus:
    backup: BackupStatus
    deploy: DeployStatus


def _newest_in(folder: Path) -> datetime | None:
    names = [m[1] for f in folder.iterdir() if (m := BACKUP_NAME.fullmatch(f.name))] if folder.is_dir() else []
    return datetime.strptime(max(names), "%Y%m%dT%H%M%SZ").replace(tzinfo=UTC) if names else None


def _backup(now: datetime) -> BackupStatus:
    settings = config.settings
    if settings.backup_bucket:
        report = infra.report(min(analytics.RANGES), now)
        if report.error:
            return BackupStatus(known=False, error=report.error)
        at = report.latest_backup.modified if report.latest_backup else None
    elif settings.env == "cloud" or (settings.backup_target or "").startswith("s3://"):
        # The host backs up outside the container (cloud), or into a bucket this CMS has no settings to read.
        return BackupStatus(known=False)
    else:
        try:
            at = _newest_in(BACKEND / (settings.backup_target or "backups"))
        except OSError as e:
            return BackupStatus(known=False, error=str(e))
    late = max(BACKUP_LATE, 2 * timedelta(hours=settings.backup_every_hours))
    return BackupStatus(known=True, at=at, late=at is None or now - at > late)


def _job_failed(session: Session, latest: Release | None) -> bool:
    # A second click right after an update is turned away, which says nothing about the update itself.
    job = next((j for j in release_jobs.recent(session) if not (j.detail or "").startswith(release.JUST_STARTED)), None)
    if job is None or job.status != "failed":
        return False
    # Ids sort by time: a release newer than the job came from somewhere else, such as `after-restore`.
    return latest is None or latest.id <= max(job.id, job.release_id or "")


def _deploy(session: Session) -> DeployStatus:
    # A deployed release that was never dispatched only records the content repository's HEAD after a restore.
    live_from = session.scalar(
        select(Release.dispatched_at).where(Release.status == ReleaseStatus.DEPLOYED, Release.dispatched_at.is_not(None)).order_by(Release.id.desc()).limit(1)
    )
    latest = release.latest(session)
    return DeployStatus(live_from=live_from, latest=latest.status if latest else None, job_failed=_job_failed(session, latest))


def report(session: Session, now: datetime) -> SystemStatus:
    return SystemStatus(backup=_backup(now), deploy=_deploy(session))
