import json
import os
import re
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def serve(log_format):
    """Runs the CMS under uvicorn as the image does, sends three requests, and returns its log and the ids it answered with."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    server = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "blog.api:app", "--host", "127.0.0.1", "--port", str(port)],
        cwd=BACKEND,
        env={**os.environ, "LOG_FORMAT": log_format},
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    base = f"http://127.0.0.1:{port}"

    def send(path, method="GET"):
        try:
            with urllib.request.urlopen(urllib.request.Request(base + path, method=method), timeout=10) as r:
                return r.headers["X-Request-ID"]
        except urllib.error.HTTPError as e:
            return e.headers["X-Request-ID"]

    try:
        deadline = time.monotonic() + 20
        while True:
            try:
                ids = [send("/healthz")]
                break
            except urllib.error.URLError:
                assert time.monotonic() < deadline and server.poll() is None, "the CMS did not start"
                time.sleep(0.1)
        ids.append(send("/api/articles", "POST"))
    finally:
        server.send_signal(signal.SIGTERM)
        output, _ = server.communicate(timeout=20)
    return output.splitlines(), ids


def test_json_log_has_one_object_per_line_and_ties_lines_to_their_request():
    output, (health, refused) = serve("json")
    lines = [json.loads(line) for line in output]
    assert {"uvicorn.error", "uvicorn.access", "blog.audit"} <= {line["logger"] for line in lines}
    assert all(re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z", line["time"]) for line in lines)
    [audit] = [line for line in lines if line["logger"] == "blog.audit"]
    assert {k: audit[k] for k in ("method", "path", "status", "request_id")} == {
        "method": "POST",
        "path": "/api/articles",
        "status": 401,
        "request_id": refused,
    }
    access = [line["request_id"] for line in lines if line["logger"] == "uvicorn.access"]
    assert access == [health, refused] and health != refused
    assert "request_id" not in lines[0], "start-up belongs to no request"


def test_text_log_shows_the_request_id_after_the_message():
    output, (_, refused) = serve("text")
    [audit] = [line for line in output if " blog.audit " in line]
    assert audit.endswith(f"method=POST path=/api/articles status=401 client=127.0.0.1 request_id={refused}")
    assert len([line for line in output if "POST /api/articles" in line]) == 1, "uvicorn's own handler is gone"


def test_an_exception_stays_on_one_json_line():
    code = (
        "import logging; from blog import logs; logs.configure('json')\n"
        "try:\n    raise ValueError('中文')\nexcept ValueError:\n    logging.getLogger('x').exception('failed')"
    )
    run = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, capture_output=True, text=True, check=True)
    [line] = run.stderr.splitlines()
    record = json.loads(line)
    assert (record["level"], record["message"]) == ("ERROR", "failed")
    assert record["exception"].startswith("Traceback") and record["exception"].endswith("ValueError: 中文")
