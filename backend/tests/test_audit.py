from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from blog import articles, audit, auth, config
from blog.api import app
from tests.conftest import ADMIN_PASSWORD, BASE_URL

NOW = datetime(2026, 12, 23, 12, 0, tzinfo=UTC)
ARTICLE = {"title": "Hello", "topic": {"slug": "backend", "name": "Backend"}, "markdown": "body"}


def requests(client):
    return [(e["method"], e["path"], e["status"], e["count"]) for e in client.get("/api/audit").json()["entries"]]


def entry(path="/api/articles", status=200, second=0, signed_in=True):
    at = NOW + timedelta(seconds=second)
    return audit.Entry("POST", path, status, "127.0.0.1", None, at, at, signed_in)


def test_changes_are_listed_newest_first_and_reads_are_not(client):
    doc_id = client.post("/api/articles", json=ARTICLE).json()["doc_id"]
    client.get(f"/api/articles/{doc_id}/draft")
    client.put(f"/api/articles/{doc_id}/pinned", json={"pinned": True})
    assert requests(client) == [
        ("PUT", f"/api/articles/{doc_id}/pinned", 200, 1),
        ("POST", "/api/articles", 201, 1),
        ("POST", "/api/session", 204, 1),
    ]


def test_repeated_saves_become_one_entry_with_both_times(client):
    doc_id = client.post("/api/articles", json=ARTICLE).json()["doc_id"]
    for revision in (1, 2, 3):
        client.put(f"/api/articles/{doc_id}/draft", json={**ARTICLE, "base_revision": revision})
    saved = client.get("/api/audit").json()["entries"][0]
    assert (saved["path"], saved["count"]) == (f"/api/articles/{doc_id}/draft", 3)
    assert saved["first_at"] < saved["last_at"]


def test_a_conflict_is_not_merged_with_the_saves_around_it(client):
    doc_id = client.post("/api/articles", json=ARTICLE).json()["doc_id"]
    for revision in (1, 1, 2):
        client.put(f"/api/articles/{doc_id}/draft", json={**ARTICLE, "base_revision": revision})
    assert [r[2] for r in requests(client)[:3]] == [200, 409, 200]


def test_requests_the_page_sends_by_itself_are_left_out(client):
    client.post("/api/releases/refresh")
    client.post("/api/analytics/sync")
    assert requests(client) == [("POST", "/api/session", 204, 1)]


def test_needs_a_sign_in(anon):
    assert anon.get("/api/audit").status_code == 401


def test_refused_requests_are_listed_but_cannot_push_out_changes():
    trail = audit.Trail(keep=3)
    trail.add(entry())
    for n in range(10):
        trail.add(entry(path=f"/api/x{n}", status=401, second=n + 1, signed_in=False))
    assert [e.path for e in trail.newest_first()] == ["/api/x9", "/api/x8", "/api/x7", "/api/articles"]


def test_what_anyone_can_send_to_the_session_cannot_push_out_changes(client):
    client.post("/api/articles", json=ARTICLE)
    anyone = TestClient(app, base_url=BASE_URL)
    for _ in range(audit.KEEP):
        anyone.post("/api/session", json={})
        anyone.delete("/api/session")
    assert ("POST", "/api/articles", 201, 1) in requests(client)


def test_what_anyone_can_send_while_the_sign_in_check_is_broken_cannot_push_out_changes(client, monkeypatch):
    client.post("/api/articles", json=ARTICLE)

    def crash(*args):
        raise RuntimeError("database is down")

    anyone = TestClient(app, base_url=BASE_URL, cookies={config.settings.session_cookie: "junk"}, raise_server_exceptions=False)
    with monkeypatch.context() as m:
        m.setattr(auth, "session_expiry", crash)
        for n in range(audit.KEEP):
            assert anyone.post(f"/api/x{n}").status_code == 500
    assert ("POST", "/api/articles", 201, 1) in requests(client)


def test_a_long_path_is_cut(client, anon):
    TestClient(app, base_url=BASE_URL).post("/api/" + "x" * 5000)
    assert len(requests(client)[0][1]) == audit.MAX_PATH


def test_a_request_that_crashes_the_cms_is_recorded_as_a_500(client, monkeypatch):
    def crash(*args):
        raise RuntimeError("boom")

    monkeypatch.setattr(articles, "create_article", crash)
    answer = TestClient(app, base_url=BASE_URL, cookies=client.cookies, raise_server_exceptions=False).post("/api/articles", json=ARTICLE)
    assert answer.status_code == 500 and answer.headers["X-Request-ID"] in answer.json()["detail"]
    assert requests(client)[0] == ("POST", "/api/articles", 500, 1)


def test_wrong_passwords_show_up(anon):
    for _ in range(2):
        anon.post("/api/session", json={"password": "wrong password!!"})
    anon.post("/api/session", json={"password": ADMIN_PASSWORD})
    assert requests(anon) == [("POST", "/api/session", 204, 1), ("POST", "/api/session", 401, 2)]
