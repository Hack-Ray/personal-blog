from datetime import UTC, datetime, timedelta

import pytest

from blog import infra, release, system_status
from blog.db import SessionLocal
from blog.models import Release, ReleaseJob, ReleaseStatus

NOW = datetime(2026, 12, 23, 12, 0, tzinfo=UTC)


def report():
    with SessionLocal() as s:
        return system_status.report(s, NOW)


@pytest.fixture
def folder(tmp_path, configure):
    configure(backup_target=str(tmp_path), backup_every_hours=24)

    def add(*names):
        for name in names:
            (tmp_path / name).touch()

    return add


def test_the_newest_finished_backup_in_the_folder_counts(folder):
    folder("blog-20261221T000000Z.dump", "blog-20261223T010203Z.dump", "blog-20261223T010203Z.dump.sha256", "blog-20261223T110000Z.dump.partial", "notes.txt")
    backup = report().backup
    assert backup.at == datetime(2026, 12, 23, 1, 2, 3, tzinfo=UTC)
    assert (backup.known, backup.late) == (True, False)


def test_a_backup_is_late_after_two_days_or_two_of_a_longer_interval(folder, configure):
    folder("blog-20261221T110000Z.dump")
    assert report().backup.late
    configure(backup_every_hours=72)
    assert not report().backup.late


def test_no_backup_at_all_is_late(folder, configure):
    assert (report().backup.at, report().backup.late) == (None, True)
    configure(backup_target="/does/not/exist")
    assert (report().backup.known, report().backup.late) == (True, True)


@pytest.mark.parametrize("settings", [{"env": "cloud"}, {"backup_target": "s3://bucket/cms"}])
def test_backups_the_cms_cannot_see_are_unknown_not_missing(configure, settings):
    configure(**settings)
    assert report().backup == system_status.BackupStatus(known=False)


def infrastructure(**values):
    return lambda days, now: infra.Infrastructure(configured=True, start=NOW.date(), end=NOW.date(), **values)


def test_a_cloud_cms_reads_its_backup_bucket(configure, monkeypatch):
    configure(env="cloud", backup_bucket="blog-backups")
    at = NOW - timedelta(hours=8)
    monkeypatch.setattr(infra, "report", infrastructure(latest_backup=infra.Backup("cms/x.dump", 1, at)))
    assert report().backup == system_status.BackupStatus(known=True, at=at)
    monkeypatch.setattr(infra, "report", infrastructure(error="AccessDenied"))
    assert report().backup == system_status.BackupStatus(known=False, error="AccessDenied")


def add_release(id_, status, dispatched_at):
    with SessionLocal() as s:
        s.add(Release(id=id_, content_commit="c" * 40, status=status, dispatched_at=dispatched_at))
        s.commit()


def test_shows_the_live_update_and_what_became_of_a_newer_one(folder):
    assert report().deploy == system_status.DeployStatus(live_from=None, latest=None, job_failed=False)
    add_release("1", ReleaseStatus.DEPLOYED, NOW - timedelta(days=3))
    add_release("2", ReleaseStatus.DEPLOYED, NOW - timedelta(days=2))
    add_release("3", ReleaseStatus.FAILED, NOW - timedelta(days=1))
    assert report().deploy == system_status.DeployStatus(live_from=NOW - timedelta(days=2), latest=ReleaseStatus.FAILED, job_failed=False)


def test_an_update_that_stopped_before_making_a_release_shows_until_the_next_one_works(folder):
    for id_, status, failed in (("1", "failed", True), ("2", "completed", False)):
        with SessionLocal() as s:
            s.add(ReleaseJob(id=id_, action="create", status=status))
            s.commit()
        assert report().deploy.job_failed is failed


def add_failed_job(id_, detail=None):
    with SessionLocal() as s:
        s.add(ReleaseJob(id=id_, action="create", status="failed", detail=detail))
        s.commit()


def test_a_second_click_does_not_hide_the_failure_before_it(folder):
    add_failed_job("1")
    add_failed_job("2", f"{release.JUST_STARTED}; try again in 9 seconds")
    assert report().deploy.job_failed is True


def test_a_release_newer_than_the_failed_job_ends_the_warning(folder):
    add_failed_job("1")
    add_release("2", ReleaseStatus.DEPLOYED, None)
    assert report().deploy.job_failed is False


def test_the_head_recorded_after_a_restore_is_not_a_website_update(folder):
    add_release("1", ReleaseStatus.DEPLOYED, None)
    assert report().deploy.live_from is None


def test_the_api_asks_github_about_an_update_still_on_its_way(client, folder, monkeypatch):
    add_release("1", ReleaseStatus.DISPATCHED, NOW)

    class Deployer:
        def find_run(self, *args):
            return release.Run(7, "https://example.com/run", "completed", "success")

        def deploy_step_conclusion(self, run_id):
            return "success"

    monkeypatch.setattr(release, "deployer_from_env", Deployer)
    body = client.get("/api/system-status").json()
    assert body["deploy"] == {"live_from": "2026-12-23T12:00:00Z", "latest": "deployed", "job_failed": False}
    assert body["backup"]["known"] is True
