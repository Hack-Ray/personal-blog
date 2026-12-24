"""Run without Docker: python scripts/test-cloud-deploy.py."""

import json
import os
import re
import subprocess
import tempfile
import textwrap
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("deploy-cloud.sh")

DOCKER = """#!/usr/bin/env python3
import json, os, pathlib, sys
args = sys.argv[1:]
root = pathlib.Path(os.environ["STUB_ROOT"])
with (root / "calls").open("a") as log: log.write(json.dumps(args) + "\\n")
state = root / "running"
exists = root / "exists"
if args[0] == "inspect":
    if not exists.exists(): sys.exit(1)
    if "{{.Config.Image}}" in args: print("ghcr.io/example/cms@sha256:abc")
    elif "-f" in args: print("true" if state.exists() else "false")
elif args[0] in ("start", "stop", "rm"):
    if args[0] == "start": state.touch()
    else: state.unlink(missing_ok=True)
    if args[0] == "rm": exists.unlink(missing_ok=True)
elif args[0] == "run":
    if "scripts/backup.sh" in args and os.environ.get("FAIL_STAGE") == "backup": sys.exit(7)
    if "alembic" in args and os.environ.get("FAIL_STAGE") == "migration": sys.exit(8)
    if "scripts/restore.sh" in args and os.environ.get("FAIL_STAGE") == "restore": sys.exit(9)
    if "-d" in args: exists.touch(); state.touch(); print("container-id")
elif args[0] == "exec" and os.environ.get("FAIL_STAGE") == "backup": sys.exit(7)
"""


class DeploymentTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.bin = self.root / "bin"
        self.bin.mkdir()
        self.backups = self.root / "backup files"
        self.backups.mkdir()
        self.secrets = self.root / "secret files"
        self.secrets.mkdir()
        self.env_file = self.root / "cms.env"
        self.env_file.write_text("CMS_ENV=cloud\nCMS_GITHUB_TOKEN=never-print-this\n")
        for name, body in (("docker", DOCKER), ("curl", "#!/bin/sh\nexit 0\n")):
            file = self.bin / name
            file.write_text(body)
            file.chmod(0o755)
        (self.root / "exists").touch()
        (self.root / "running").touch()
        self.env = {**os.environ, "PATH": f"{self.bin}:{os.environ['PATH']}", "STUB_ROOT": str(self.root)}

    def deploy(self, *extra, fail=""):
        return subprocess.run(
            [
                "bash",
                str(SCRIPT),
                "--image",
                "ghcr.io/example/cms@sha256:123",
                "--env-file",
                str(self.env_file),
                "--backup-dir",
                str(self.backups),
                "--secrets-dir",
                str(self.secrets),
                *extra,
            ],
            env={**self.env, "FAIL_STAGE": fail},
            capture_output=True,
            text=True,
        )

    def calls(self):
        log = self.root / "calls"
        return [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []

    def test_success_stops_writer_then_backs_up_migrates_and_starts_loopback_only(self):
        result = self.deploy()
        self.assertEqual(result.returncode, 0, result.stderr)
        calls = self.calls()
        stop = next(i for i, call in enumerate(calls) if call[0] == "stop")
        backup = next(i for i, call in enumerate(calls) if "scripts/backup.sh" in call)
        migration = next(i for i, call in enumerate(calls) if "alembic" in call)
        start = next(i for i, call in enumerate(calls) if "-d" in call)
        self.assertLess(stop, backup)
        self.assertLess(backup, migration)
        self.assertLess(migration, start)
        self.assertIn("127.0.0.1", calls[start])
        self.assertIn(f"type=bind,source={self.secrets},target=/run/secrets,readonly", calls[start])
        self.assertNotIn("never-print-this", result.stdout + result.stderr)
        for call in (calls[backup], calls[migration], calls[start]):
            for flag in ("--read-only", "--cap-drop", "no-new-privileges", "type=volume,target=/tmp"):
                self.assertIn(flag, call)
        self.assertIn("max-size=10m", calls[start])
        self.assertNotIn("--memory", calls[start])

    def test_memory_limit_and_cloudwatch_logs_apply_to_the_cms(self):
        result = self.deploy("--memory", "768m", "--log-group", "/blog/cms", "--log-region", "ap-northeast-1")
        self.assertEqual(result.returncode, 0, result.stderr)
        start = next(call for call in self.calls() if "-d" in call)
        self.assertEqual(start[start.index("--memory") + 1], "768m")
        self.assertEqual(start[start.index("--log-driver") + 1], "awslogs")
        self.assertIn("awslogs-group=/blog/cms", start)
        self.assertIn("awslogs-region=ap-northeast-1", start)

    def test_log_group_without_region_is_rejected_before_docker(self):
        result = self.deploy("--log-group", "/blog/cms")
        self.assertEqual(result.returncode, 2)
        self.assertEqual(self.calls(), [])

    def test_backup_failure_restarts_old_cms_without_migration(self):
        result = self.deploy(fail="backup")
        self.assertEqual(result.returncode, 7)
        self.assertFalse(any("alembic" in call for call in self.calls()))
        self.assertIn(["start", "blog-cms"], self.calls())

    def test_migration_failure_keeps_old_cms_stopped(self):
        result = self.deploy(fail="migration")
        self.assertEqual(result.returncode, 8)
        self.assertFalse(any("-d" in call or call[0] == "start" for call in self.calls()))
        self.assertFalse((self.root / "running").exists())

    def test_dry_run_does_not_invoke_docker(self):
        result = self.deploy("--dry-run")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls(), [])

    def test_invalid_configuration_does_not_stop_cms(self):
        result = self.deploy("--port", "0")
        self.assertEqual(result.returncode, 2)
        self.assertEqual(self.calls(), [])

    def test_scheduled_backup_uploads_only_after_successful_backup(self):
        aws = self.bin / "aws"
        aws.write_text("#!/bin/sh\nprintf '%s\\n' aws >> \"$STUB_ROOT/uploaded\"\n")
        aws.chmod(0o755)
        result = subprocess.run(
            ["bash", str(SCRIPT.with_name("cloud-maintenance.sh")), "backup", "blog-cms", str(self.backups), "s3://test/cms"],
            env=self.env,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls(), [["exec", "blog-cms", "scripts/backup.sh", "--env", "--out", "/backup"]])
        self.assertTrue((self.root / "uploaded").exists())

    def test_failed_scheduled_backup_is_not_uploaded(self):
        aws = self.bin / "aws"
        aws.write_text('#!/bin/sh\ntouch "$STUB_ROOT/uploaded"\n')
        aws.chmod(0o755)
        result = subprocess.run(
            ["bash", str(SCRIPT.with_name("cloud-maintenance.sh")), "backup", "blog-cms", str(self.backups), "s3://test/cms"],
            env={**self.env, "FAIL_STAGE": "backup"},
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 7)
        self.assertFalse((self.root / "uploaded").exists())


class SsmEnvironmentTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "bin").mkdir()
        aws = self.root / "bin" / "aws"
        aws.write_text('#!/bin/sh\nprintf "%s\\n" "$*" > "$STUB_ROOT/aws-args"\ncat "$STUB_ROOT/parameters.json"\n')
        aws.chmod(0o755)
        self.env_file = self.root / "cms.env"
        self.env_file.write_text("CMS_ENV=cloud\nOLD=1\n")

    def render(self, parameters, *extra):
        (self.root / "parameters.json").write_text(json.dumps({"Parameters": [{"Name": f"/blog/cms/{k}", "Value": v} for k, v in parameters.items()]}))
        return subprocess.run(
            ["bash", str(SCRIPT.with_name("ssm-env.sh")), "--path", "/blog/cms", "--env-file", str(self.env_file), *extra],
            env={**os.environ, "PATH": f"{self.root / 'bin'}:{os.environ['PATH']}", "STUB_ROOT": str(self.root)},
            capture_output=True,
            text=True,
        )

    def test_writes_private_env_file_from_parameters(self):
        result = self.render({"CMS_GITHUB_TOKEN": "never-print-this", "CMS_ENV": "cloud"}, "--region", "ap-northeast-1")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.env_file.read_text(), "CMS_ENV=cloud\nCMS_GITHUB_TOKEN=never-print-this\n")
        self.assertEqual(self.env_file.stat().st_mode & 0o777, 0o600)
        self.assertIn("--with-decryption", (self.root / "aws-args").read_text())
        self.assertIn("--region ap-northeast-1", (self.root / "aws-args").read_text())
        self.assertNotIn("never-print-this", result.stdout + result.stderr)

    def test_invalid_parameters_keep_the_previous_file(self):
        for parameters in ({"CMS_ENV": "cloud", "KEY": "a\nb"}, {"CMS_ENV": "local"}, {"CMS_ENV": "cloud", "bad-name": "x"}):
            result = self.render(parameters)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(self.env_file.read_text(), "CMS_ENV=cloud\nOLD=1\n")
        self.assertEqual([p.name for p in self.root.iterdir() if p.name.startswith(".cms.env")], [])


RESTORE_CURL = """#!/usr/bin/env python3
import json, os, pathlib, sys
args = sys.argv[1:]
root = pathlib.Path(os.environ["STUB_ROOT"])
with (root / "curl-calls").open("a") as log: log.write(json.dumps(args) + "\\n")
if "--config" in args:
    (root / "curl-config").write_text(sys.stdin.read())
    pathlib.Path(args[args.index("--output") + 1]).write_bytes(b"dump-bytes")
"""


class CloudRestoreTest(unittest.TestCase):
    URL = "https://bucket.s3.amazonaws.com/cms/blog-20261029T030000Z.dump?X-Amz-Signature=never-print-this"
    SHA = "e9d4a1e7b0f6c0a78bd9e2b1b1e4b1eb4da5a19d9d6dbbbd2b38c4d4d52a3a69"

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.bin = self.root / "bin"
        self.bin.mkdir()
        self.backups = self.root / "backups"
        self.backups.mkdir()
        self.env_file = self.root / "cms.env"
        self.env_file.write_text("CMS_ENV=cloud\n")
        for name, body in (("docker", DOCKER), ("curl", RESTORE_CURL)):
            file = self.bin / name
            file.write_text(body)
            file.chmod(0o755)
        (self.root / "exists").touch()
        (self.root / "running").touch()
        self.env = {**os.environ, "PATH": f"{self.bin}:{os.environ['PATH']}", "STUB_ROOT": str(self.root)}

    def restore(self, *source, fail=""):
        return subprocess.run(
            ["bash", str(SCRIPT.with_name("cloud-restore.sh")), *source, "--env-file", str(self.env_file), "--backup-dir", str(self.backups), "--yes"],
            env={**self.env, "FAIL_STAGE": fail},
            capture_output=True,
            text=True,
        )

    def calls(self):
        log = self.root / "calls"
        return [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []

    def dump(self):
        (self.backups / "blog-1.dump").write_bytes(b"dump-bytes")
        return str(self.backups / "blog-1.dump")

    def test_stops_cms_restores_with_its_image_then_starts_it(self):
        result = self.restore("--dump", self.dump())
        self.assertEqual(result.returncode, 0, result.stderr)
        calls = self.calls()
        stop = calls.index(["stop", "blog-cms"])
        restore = next(i for i, call in enumerate(calls) if "scripts/restore.sh" in call)
        self.assertLess(stop, restore)
        self.assertEqual(calls[restore + 1], ["start", "blog-cms"])
        run = calls[restore]
        self.assertIn("ghcr.io/example/cms@sha256:abc", run)
        self.assertEqual(run[run.index("scripts/restore.sh") :], ["scripts/restore.sh", "/backup/blog-1.dump", "--env", "--yes"])
        self.assertIn("BACKUP_TARGET=/backup", run)
        for flag in ("--read-only", "--cap-drop", "no-new-privileges", "type=volume,target=/tmp", f"type=bind,source={self.backups},target=/backup"):
            self.assertIn(flag, run)

    def test_restore_failure_leaves_cms_stopped(self):
        result = self.restore("--dump", self.dump(), fail="restore")
        self.assertEqual(result.returncode, 1)
        self.assertNotIn(["start", "blog-cms"], self.calls())
        self.assertIn("stays stopped", result.stderr)
        self.assertIn("--dump", result.stderr)

    def test_refuses_without_a_deployed_container(self):
        (self.root / "exists").unlink()
        result = self.restore("--dump", self.dump())
        self.assertEqual(result.returncode, 1)
        self.assertIn("deploy once first", result.stderr)
        self.assertFalse(any(call[0] in ("stop", "run") for call in self.calls()))

    def test_refuses_while_the_lock_is_held(self):
        dump = self.dump()
        with open(self.backups / ".cms-deploy.lock", "w") as lock:
            import fcntl

            fcntl.flock(lock, fcntl.LOCK_EX)
            result = self.restore("--dump", dump)
        self.assertEqual(result.returncode, 1)
        self.assertIn("already running", result.stderr)
        self.assertEqual(self.calls(), [])

    def test_url_download_writes_checksum_and_keeps_signature_off_argv(self):
        import hashlib

        sha = hashlib.sha256(b"dump-bytes").hexdigest()
        result = self.restore("--url", self.URL, "--sha256", sha)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.backups / "blog-20261029T030000Z.dump.sha256").read_text(), f"{sha}  blog-20261029T030000Z.dump\n")
        self.assertIn(self.URL, (self.root / "curl-config").read_text())
        self.assertNotIn("never-print-this", (self.root / "curl-calls").read_text() + json.dumps(self.calls()) + result.stdout + result.stderr)

    def test_checksum_mismatch_does_not_stop_cms(self):
        result = self.restore("--url", self.URL, "--sha256", self.SHA)
        self.assertEqual(result.returncode, 1)
        self.assertNotIn(["stop", "blog-cms"], self.calls())
        self.assertEqual([p.name for p in self.backups.iterdir()], [".cms-deploy.lock"], "a rejected download leaves nothing for the S3 sync")

    def test_url_requires_sha256(self):
        result = self.restore("--url", self.URL)
        self.assertEqual(result.returncode, 2)
        self.assertEqual(self.calls(), [])
        self.assertFalse((self.root / "curl-calls").exists())


SETUP_STUB = """#!/usr/bin/env python3
import json, os, pathlib, sys
tool, args = pathlib.Path(sys.argv[0]).name, sys.argv[1:]
root = pathlib.Path(os.environ["STUB_ROOT"])
with (root / "calls").open("a") as log: log.write(json.dumps([tool, *args]) + "\\n")
containers = root / "containers"
containers.mkdir(exist_ok=True)
if tool == "aws":
    if "get-parameters-by-path" in args: print((root / "parameters.json").read_text())
    else:
        name = args[args.index("--name") + 1]
        print((root / ("pem" if name.endswith("pem") else "gsc" if name.endswith("gsc-credentials") else "token")).read_text())
elif tool == "docker":
    if args[0] == "inspect":
        box = containers / args[-1]
        if not box.exists(): sys.exit(1)
        if "-f" in args: print(box.read_text())
    elif args[0] == "run":
        name = args[args.index("--name") + 1]
        if "--env-file" in args:
            (root / f"{name}-env-file").write_text(pathlib.Path(args[args.index("--env-file") + 1]).read_text())
        (containers / name).write_text("postgres:16" if name == "blog-db" else args[args.index("tunnel") - 1])
    elif args[0] == "rm":
        (containers / args[-1]).unlink()
"""


class HostSetupTest(unittest.TestCase):
    PASSWORD = "never-print-this"

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.bin = self.root / "bin"
        self.bin.mkdir()
        for tool in ("dnf", "systemctl", "docker", "aws", "chown"):
            file = self.bin / tool
            file.write_text(SETUP_STUB)
            file.chmod(0o755)
        self.host = self.root / "host"
        (self.host / "etc/dnf").mkdir(parents=True)
        (self.host / "etc/dnf/automatic.conf").write_text("[commands]\nupgrade_type = default\napply_updates = no\n")
        self.srv = self.root / "srv"
        (self.root / "token").write_text("tunnel-token-1")
        self.parameters(f"postgresql+psycopg://blog:{self.PASSWORD}@127.0.0.1:5432/blog")
        self.env = {**os.environ, "PATH": f"{self.bin}:{os.environ['PATH']}", "STUB_ROOT": str(self.root), "HOST_PREFIX": str(self.host)}

    def parameters(self, database_url):
        values = {"CMS_ENV": "cloud", "DATABASE_URL": database_url}
        (self.root / "parameters.json").write_text(json.dumps({"Parameters": [{"Name": f"/blog/cms/{k}", "Value": v} for k, v in values.items()]}))

    def setup_host(self, *extra):
        return subprocess.run(
            ["bash", str(SCRIPT.with_name("cloud-host-setup.sh")), "--region", "ap-northeast-1", "--root", str(self.srv), *extra],
            env=self.env,
            capture_output=True,
            text=True,
        )

    def calls(self):
        return [json.loads(line) for line in (self.root / "calls").read_text().splitlines()]

    def docker_runs(self):
        return [call for call in self.calls() if call[:2] == ["docker", "run"]]

    def test_first_run_prepares_host_and_local_database(self):
        result = self.setup_host("--tunnel-token-param", "/blog/cloudflared-token")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("upgrade_type = security", (self.host / "etc/dnf/automatic.conf").read_text())
        self.assertIn("apply_updates = yes", (self.host / "etc/dnf/automatic.conf").read_text())
        self.assertEqual((self.host / "etc/dnf/vars/releasever").read_text(), "latest\n")
        self.assertIn(["systemctl", "enable", "--now", "docker", "crond", "dnf-automatic.timer"], self.calls())
        self.assertEqual((self.srv / "cms.env").stat().st_mode & 0o777, 0o600)
        self.assertTrue((self.srv / "cloud-maintenance.sh").exists())
        self.assertEqual((self.srv / "backups").stat().st_mode & 0o777, 0o750)
        self.assertIn(["chown", "1000:1000", str(self.srv / "backups"), str(self.srv / "secrets")], self.calls())
        db = next(call for call in self.docker_runs() if "blog-db" in call)
        self.assertIn("127.0.0.1:5432:5432", db)
        self.assertIn("type=volume,source=blog-pgdata,target=/var/lib/postgresql/data", db)
        self.assertEqual((self.root / "blog-db-env-file").read_text(), f"POSTGRES_USER=blog\nPOSTGRES_PASSWORD={self.PASSWORD}\nPOSTGRES_DB=blog\n")
        self.assertIn(["docker", "exec", "blog-db", "pg_isready", "-q", "-U", "blog"], self.calls())
        self.assertNotIn(self.PASSWORD, (self.root / "calls").read_text() + result.stdout + result.stderr)

    def test_rerun_keeps_database_and_tunnel(self):
        self.assertEqual(self.setup_host("--tunnel-token-param", "/blog/cloudflared-token").returncode, 0)
        (self.root / "calls").unlink()
        result = self.setup_host("--tunnel-token-param", "/blog/cloudflared-token")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.docker_runs(), [])
        self.assertFalse(any(call[:2] == ["docker", "rm"] for call in self.calls()))
        self.assertIn(["docker", "start", "blog-db"], self.calls())
        self.assertNotIn(self.PASSWORD, (self.root / "calls").read_text())

    def test_non_local_database_is_skipped(self):
        self.parameters(f"postgresql+psycopg://blog:{self.PASSWORD}@db.example.rds.amazonaws.com:5432/blog")
        result = self.setup_host()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("skipping the local PostgreSQL container", result.stdout)
        self.assertFalse(any("blog-db" in call for call in self.calls()))

    def test_github_app_key_is_written_for_the_cms_user_only(self):
        (self.root / "pem").write_text("-----BEGIN RSA PRIVATE KEY-----\nkey\n-----END RSA PRIVATE KEY-----")
        result = self.setup_host("--github-app-pem-param", "/blog/cms-github-app-pem")
        self.assertEqual(result.returncode, 0, result.stderr)
        key = self.srv / "secrets/github-app.pem"
        self.assertTrue(key.read_text().startswith("-----BEGIN RSA PRIVATE KEY-----"))
        self.assertEqual(key.stat().st_mode & 0o777, 0o400)
        self.assertTrue(any(call[:2] == ["chown", "1000:1000"] and call[-1].startswith(str(self.srv / "secrets/.github-app.")) for call in self.calls()))

    def test_a_parameter_without_a_key_leaves_no_file(self):
        (self.root / "pem").write_text("not a key")
        result = self.setup_host("--github-app-pem-param", "/blog/cms-github-app-pem")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("does not hold a PEM private key", result.stderr)
        self.assertEqual(list((self.srv / "secrets").iterdir()), [])

    def test_search_console_key_is_written_for_the_cms_user_only(self):
        (self.root / "gsc").write_text('{"type": "service_account", "private_key": "key"}')
        result = self.setup_host("--gsc-credentials-param", "/blog/cms-gsc-credentials")
        self.assertEqual(result.returncode, 0, result.stderr)
        key = self.srv / "secrets/search-console.json"
        self.assertIn('"service_account"', key.read_text())
        self.assertEqual(key.stat().st_mode & 0o777, 0o400)
        temp = str(self.srv / "secrets/.search-console.json.")
        self.assertTrue(any(call[:2] == ["chown", "1000:1000"] and call[-1].startswith(temp) for call in self.calls()))

    def test_a_parameter_without_a_service_account_key_leaves_no_file(self):
        (self.root / "gsc").write_text('{"type": "authorized_user"}')
        result = self.setup_host("--gsc-credentials-param", "/blog/cms-gsc-credentials")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("does not hold a service account JSON key", result.stderr)
        self.assertEqual(list((self.srv / "secrets").iterdir()), [])

    def test_cron_runs_maintenance_hourly_and_backup_daily(self):
        self.assertEqual(self.setup_host().returncode, 0)
        cron = (self.host / "etc/cron.d/blog-cms").read_text().splitlines()
        self.assertEqual(cron[0], "PATH=/usr/local/bin:/usr/bin:/bin")
        self.assertTrue(cron[1].startswith(f"0 * * * * root bash {self.srv}/cloud-maintenance.sh maintenance blog-cms {self.srv}/backups "))
        self.assertTrue(cron[2].startswith(f"30 3 * * * root bash {self.srv}/cloud-maintenance.sh backup blog-cms {self.srv}/backups 2>&1"))
        self.assertEqual(self.setup_host("--s3", "s3://bucket/cms/").returncode, 0)
        cron = (self.host / "etc/cron.d/blog-cms").read_text().splitlines()
        self.assertIn(f"backup blog-cms {self.srv}/backups s3://bucket/cms/ 2>&1", cron[2])

    def test_tunnel_token_is_private_and_off_argv(self):
        result = self.setup_host("--tunnel-token-param", "/blog/cloudflared-token")
        self.assertEqual(result.returncode, 0, result.stderr)
        token_file = self.host / "etc/cloudflared/token.env"
        self.assertEqual(token_file.read_text(), "TUNNEL_TOKEN=tunnel-token-1\n")
        self.assertEqual(token_file.stat().st_mode & 0o777, 0o600)
        run = next(call for call in self.docker_runs() if "blog-cloudflared" in call)
        self.assertEqual(run[-4:], ["cloudflare/cloudflared:2026.12.2", "tunnel", "--no-autoupdate", "run"])
        for flag in ("--network", "--read-only", "ALL", "no-new-privileges", str(token_file)):
            self.assertIn(flag, run)
        self.assertNotIn("tunnel-token-1", (self.root / "calls").read_text() + result.stdout + result.stderr)

    def test_tunnel_is_recreated_when_token_or_image_changes(self):
        self.assertEqual(self.setup_host("--tunnel-token-param", "/blog/cloudflared-token").returncode, 0)
        for change in ("token", "image"):
            with self.subTest(change=change):
                (self.root / "calls").unlink()
                extra = ["--cloudflared-image", "cloudflare/cloudflared:2026.10.5"] if change == "image" else []
                if change == "token":
                    (self.root / "token").write_text("tunnel-token-2")
                result = self.setup_host("--tunnel-token-param", "/blog/cloudflared-token", *extra)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn(["docker", "rm", "-f", "blog-cloudflared"], self.calls())
                self.assertEqual(len([call for call in self.docker_runs() if "blog-cloudflared" in call]), 1)

    def test_missing_region_fails_before_changing_the_host(self):
        result = subprocess.run(["bash", str(SCRIPT.with_name("cloud-host-setup.sh"))], env=self.env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertFalse((self.root / "calls").exists())


class PagesCodeHeadTest(unittest.TestCase):
    """Execute the workflow's code check against controlled GitHub tree responses."""

    def test_site_changes_block_older_builds_but_other_changes_do_not(self):
        import contextlib
        import io
        from unittest.mock import patch

        source = (SCRIPT.parents[2] / ".github/workflows/deploy.yml").read_text()
        block = source.split("      - id: latest-code\n", 1)[1].split("      - id: deployment\n", 1)[0]
        shell = textwrap.dedent(block.split("        run: |\n", 1)[1])
        script = shell.split("python3 - <<'PYCODE'\n", 1)[1].rsplit("PYCODE", 1)[0]
        self.assertIn("steps.latest.outputs.current == 'true' && steps.latest-code.outputs.current == 'true'", source)
        original = {"frontend": "front-v1", ".nvmrc": "node-v1", ".github/workflows/deploy.yml": "workflow-v1", "backend": "back-v1", "docs": "docs-v1"}
        cases = [("same", {}, "true"), ("non-site", {"backend": "back-v2", "docs": "docs-v2"}, "true")]
        cases += [(path, {path: "new"}, "false") for path in ("frontend", ".nvmrc", ".github/workflows/deploy.yml")]
        cases += [("truncated", {}, None), ("missing", {}, None), ("lookup-error", {}, None)]
        for name, changes, expected in cases:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as temp:
                output = Path(temp) / "output"
                latest = {**original, **changes}

                def response(tree, **extra):
                    return {"tree": [{"path": p, "sha": sha} for p, sha in tree.items()], **extra}

                data = response(latest)
                if name == "truncated":
                    data["truncated"] = True
                if name == "missing":
                    data = response({"frontend": "front-v1"})
                replies = [contextlib.closing(io.StringIO(json.dumps(response(original)))), contextlib.closing(io.StringIO(json.dumps(data)))]
                if name == "lookup-error":
                    replies = [OSError("lookup failed")]
                env = {
                    "CODE_TOKEN": "never-print-this",
                    "GITHUB_API_URL": "https://api.github.com",
                    "GITHUB_REPOSITORY": "example/blog",
                    "GITHUB_SHA": "built",
                    "GITHUB_OUTPUT": str(output),
                }
                log = io.StringIO()
                with patch.dict(os.environ, env), patch("urllib.request.urlopen", side_effect=replies), contextlib.redirect_stdout(log):
                    if expected is None:
                        with self.assertRaises((RuntimeError, OSError)):
                            exec(compile(script, "latest-code", "exec"), {})
                        self.assertFalse(output.exists())
                    else:
                        exec(compile(script, "latest-code", "exec"), {})
                        self.assertEqual(output.read_text(), f"current={expected}\n")
                self.assertNotIn("never-print-this", log.getvalue())

    def test_live_check_finds_the_build_id_whatever_characters_it_starts_with(self):
        source = (SCRIPT.parents[2] / ".github/workflows/deploy.yml").read_text()
        block = source.split("      - name: Check the live site\n", 1)[1]
        shell = textwrap.dedent(block.split("        run: |\n", 1)[1])
        cases = [
            ("plain", "abc-1_2", "abc-1_2", 0),
            ("dashes", "--1-v8P_x", "--1-v8P_x", 0),
            ("option", "-e", "-e", 0),
            ("older build", "--1-v8P_x", "abc-1_2", 1),
        ]
        for name, build_id, served, expected in cases:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as temp:
                for command, body in (("curl", 'printf \'<script>{"b":"%s"}</script>\' "$SERVED"'), ("sleep", ":")):
                    stub = Path(temp) / command
                    stub.write_text(f"#!/bin/sh\n{body}\n")
                    stub.chmod(0o755)
                env = {"PATH": f"{temp}:{os.environ['PATH']}", "URL": "https://example.com/", "BUILD_ID": build_id, "SERVED": served, "GITHUB_RUN_ID": "1"}
                result = subprocess.run(["bash", "-e", "-c", shell], env=env, capture_output=True, text=True)
                self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
                self.assertEqual(result.stderr, "")


class WorkflowTest(unittest.TestCase):
    WORKFLOWS = SCRIPT.parents[2] / ".github/workflows"

    def test_every_job_has_a_time_limit(self):
        # GitHub's own limit is six hours, and a hung build holds back every release queued behind it.
        for workflow in sorted(self.WORKFLOWS.glob("*.yml")):
            for job in re.split(r"^  (?=[\w-]+:$)", workflow.read_text().split("\njobs:\n", 1)[1], flags=re.MULTILINE)[1:]:
                if "\n    runs-on:" in job:
                    with self.subTest(workflow=workflow.name, job=job.split(":", 1)[0]):
                        self.assertIn("\n    timeout-minutes:", job)

    def test_only_an_answer_about_the_token_opens_a_token_issue(self):
        shell = textwrap.dedent((self.WORKFLOWS / "token-expiry.yml").read_text().split("        run: |\n", 1)[1])
        for answer, code, opened in (
            ("HTTP/2 200", 0, False),
            ("HTTP/2 200\ngithub-authentication-token-expiration: 2020-01-01 00:00:00 UTC", 0, True),
            ("HTTP/2 401", 0, True),
            ("HTTP/2 404", 0, True),
            ("HTTP/2 429", 1, False),
            ("HTTP/2 503", 1, False),
            ("", 1, False),
        ):
            with self.subTest(answer=answer), tempfile.TemporaryDirectory() as temp:
                stubs = {
                    "curl": 'printf "%s\\n" "$ANSWER"; [ -n "$ANSWER" ]',
                    "gh": 'case "$2" in list) echo 0 ;; create) touch "$ROOT/opened" ;; esac',
                }
                for command, body in stubs.items():
                    stub = Path(temp) / command
                    stub.write_text(f"#!/bin/sh\n{body}\n")
                    stub.chmod(0o755)
                env = {
                    "PATH": f"{temp}:{os.environ['PATH']}",
                    "ROOT": temp,
                    "ANSWER": answer,
                    "WARN_DAYS": "30",
                    "CONTENT_REPO": "o/c",
                    "GITHUB_REPOSITORY": "o/r",
                }
                result = subprocess.run(["bash", "-e", "-c", shell], env=env, capture_output=True, text=True)
                self.assertEqual((result.returncode, (Path(temp) / "opened").exists()), (code, opened), result.stdout + result.stderr)


class IssueAlertTest(unittest.TestCase):
    """Run the steps that open and close issues against a stub gh that knows the REST paths they read."""

    def run_step(self, workflow, name, issues, env):
        source = (SCRIPT.parents[2] / f".github/workflows/{workflow}").read_text()
        shell = textwrap.dedent(source.split(f"      - name: {name}\n", 1)[1].split("        run: |\n", 1)[1].split("\n\n      # ", 1)[0])
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "issues.json").write_text(json.dumps(issues))
            (root / "jobs.json").write_text(
                json.dumps({"jobs": [{"name": "deploy", "conclusion": "success", "steps": [{"name": "Deploy to GitHub Pages", "conclusion": "success"}]}]})
            )
            artifacts = [{"size_in_bytes": env.pop("bytes")}] if "bytes" in env else []
            (root / "artifacts.json").write_text(json.dumps({"artifacts": artifacts}))
            (root / "report.md").write_text(env.pop("report", ""))
            stub = root / "gh"
            stub.write_text("""#!/bin/bash
for last; do :; done
case "$*" in
  *"/issues?state=open&creator=app/github-actions"*) jq -r "$last" "$ROOT/issues.json" ;;
  *"/actions/runs/7/artifacts?name=github-pages"*) jq -r "$last" "$ROOT/artifacts.json" ;;
  *"/actions/runs/7/jobs"*) jq -c "$last" "$ROOT/jobs.json" ;;
  "issue list"*) ;;
  *) echo "$1 $2 $3" >> "$ROOT/writes" ;;
esac
""")
            stub.chmod(0o755)
            env = {
                "PATH": f"{temp}:{os.environ['PATH']}",
                "ROOT": temp,
                "RUNNER_TEMP": temp,
                "GH_REPO": "o/r",
                "RUN_ID": "7",
                "RUN_URL": "u",
                "SHA": "s",
                **env,
            }
            result = subprocess.run(["bash", "-e", "-c", shell], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            writes = root / "writes"
            return writes.read_text().splitlines() if writes.exists() else []

    def test_a_deploy_alert_comments_on_and_closes_its_own_issue(self):
        ours, other = {"number": 5, "title": "網站部署失敗"}, {"number": 6, "title": "其他"}
        for conclusion, issues, expected in (
            ("success", [other, ours], ["issue close 5"]),
            ("success", [other], []),
            ("failure", [other, ours], ["issue comment 5"]),
            ("failure", [other], ["issue create --title"]),
        ):
            with self.subTest(conclusion=conclusion, issues=len(issues)):
                env = {"TITLE": ours["title"], "CONCLUSION": conclusion}
                self.assertEqual(self.run_step("deploy-alert.yml", "Open, comment on or close the issue", issues, env), expected)

    def test_a_site_close_to_the_pages_limit_opens_one_issue_until_it_shrinks(self):
        ours = {"number": 5, "title": "網站大小接近 GitHub Pages 的 1 GB 上限"}
        big, small = {"bytes": 700_000_000}, {"bytes": 699_999_999}
        for size, issues, expected in (
            (big, [], ["issue create --title"]),
            (big, [ours], []),
            (small, [ours], ["issue close 5"]),
            (small, [], []),
            ({}, [ours], []),
        ):
            with self.subTest(size=size, issues=len(issues)):
                env = {"TITLE": ours["title"], "LIMIT_MB": "700", **size}
                self.assertEqual(self.run_step("deploy-alert.yml", "Warn before the site reaches the GitHub Pages limit", issues, env), expected)

    def test_the_external_link_check_updates_and_closes_its_own_issue(self):
        ours = {"number": 5, "title": "網站上有失效的外部連結"}
        for report, issues, expected in (
            ("broken", [ours], ["issue edit 5"]),
            ("broken", [], ["issue create --title"]),
            ("", [ours], ["issue close 5"]),
            ("", [], []),
        ):
            with self.subTest(report=report, issues=len(issues)):
                env = {"TITLE": ours["title"], "report": report}
                self.assertEqual(self.run_step("external-links.yml", "Open, update or close the issue", issues, env), expected)


class BuildTimesTest(unittest.TestCase):
    """Run the step that lists build times against a stub gh with one deploy per given time, newest first."""

    def report(self, times, run_id=0):
        workflows = SCRIPT.parents[2] / ".github/workflows"
        # The step finds the build by the name GitHub gives this line.
        self.assertIn("\n      - run: npm run build\n", (workflows / "deploy.yml").read_text())
        source = (workflows / "deploy-alert.yml").read_text()
        shell = textwrap.dedent(source.split("      - name: Compare recent build times\n", 1)[1].split("        run: |\n", 1)[1])
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            runs = []
            for number, seconds in enumerate(times):
                runs.append({"id": number, "html_url": f"u{number}", "created_at": "2026-12-01T00:00:00Z"})
                step = {"name": "Run npm run build", "started_at": "2026-12-01T00:00:00Z"}
                step["completed_at"] = f"2026-12-01T00:{(seconds or 0) // 60:02}:{(seconds or 0) % 60:02}Z"
                build = {"name": "build", "steps": [] if seconds is None else [step]}
                (root / f"{number}.json").write_text(json.dumps({"jobs": [{"name": "ci / frontend", "steps": [step]}, build]}))
            (root / "runs.json").write_text(json.dumps({"workflow_runs": runs}))
            stub = root / "gh"
            stub.write_text("""#!/bin/bash
case "$2" in
  */actions/workflows/9/runs*) file=runs ;;
  */actions/runs/*/jobs*) file=${2#*/actions/runs/}; file=${file%%/*} ;;
esac
jq -r "$4" "$ROOT/$file.json"
""")
            stub.chmod(0o755)
            summary = root / "summary.md"
            env = {"PATH": f"{temp}:{os.environ['PATH']}", "ROOT": temp, "GH_REPO": "o/r", "RUN_ID": str(run_id), "WORKFLOW_ID": "9"}
            env |= {"SHOWN": "10", "GITHUB_STEP_SUMMARY": str(summary)}
            result = subprocess.run(["bash", "-e", "-c", shell], env=env, capture_output=True, text=True)
            self.assertEqual((result.returncode, result.stderr), (0, ""))
            rows = [line for line in summary.read_text().splitlines() if line.startswith("| [")] if summary.exists() else []
            return rows, result.stdout

    def test_the_newest_ten_builds_are_listed_without_runs_that_did_not_build(self):
        rows, _ = self.report([12, None, 11] + [10] * 12)
        self.assertEqual(rows[:2], ["| [2026-12-01](u0) | 12 |", "| [2026-12-01](u2) | 11 |"])
        self.assertEqual(len(rows), 10)

    def test_a_deploy_without_a_build_reports_nothing(self):
        self.assertEqual(self.report([None, 10, 10]), ([], ""))

    def test_a_list_that_does_not_start_with_this_run_reports_nothing(self):
        self.assertEqual(self.report([100, 10, 10, 10, 10], run_id=1), ([], ""))
        self.assertEqual(self.report([]), ([], ""))

    def test_only_a_build_far_slower_than_usual_is_a_warning(self):
        for times, slow in (
            ([100, 20, 21, 500, 19, 20], True),
            ([100, 60, 60, 60, 60], False),
            ([45, 20, 20, 20, 20], False),
            ([100, 20, 20, 20], False),
            ([100], False),
        ):
            with self.subTest(times=times):
                self.assertEqual("::warning" in self.report(times)[1], slow)


if __name__ == "__main__":
    unittest.main()
