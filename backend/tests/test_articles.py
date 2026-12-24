import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Event

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import DBAPIError

from blog import articles, taxa
from blog.db import SessionLocal, engine
from blog.models import PublishedVersion, Topic

BACKEND = {"slug": "backend", "name": "Backend"}


def draft(**overrides):
    return {"title": "Hello", "topic": BACKEND, "tags": [], "markdown": "first", **overrides}


def create(client, **overrides):
    r = client.post("/api/articles", json=draft(**overrides))
    assert r.status_code == 201, r.text
    return r.json()


def test_create_assigns_a_ulid_doc_id_and_revision_1(client):
    body = create(client, tags=[{"slug": "python", "name": "Python"}])
    assert re.fullmatch(r"[0-7][0-9A-HJKMNP-TV-Z]{25}", body["doc_id"])
    assert body["revision"] == 1
    assert body["topic"] == BACKEND
    assert body["tags"] == [{"slug": "python", "name": "Python"}]


def test_saving_a_new_name_for_an_existing_slug_renames_it_everywhere(client):
    a = create(client, tags=[{"slug": "test", "name": "Old"}])
    b = create(client, tags=[{"slug": "test", "name": "Old"}])
    client.post(f"/api/articles/{a['doc_id']}/publish", json=draft(tags=[{"slug": "test", "name": "Old"}], base_revision=1))

    renamed = draft(topic={"slug": "backend", "name": "後端"}, tags=[{"slug": "test", "name": "測試"}], base_revision=1)
    assert client.put(f"/api/articles/{b['doc_id']}/draft", json=renamed).status_code == 200

    for doc_id in (a["doc_id"], b["doc_id"]):
        body = client.get(f"/api/articles/{doc_id}/draft").json()
        assert body["topic"] == {"slug": "backend", "name": "後端"}
        assert body["tags"] == [{"slug": "test", "name": "測試"}]


def test_topic_is_required_to_create_a_draft(client):
    r = client.post("/api/articles", json={"title": "x", "markdown": "y"})
    assert r.status_code == 422


def test_autosave_advances_the_revision(client):
    a = create(client)
    r = client.put(f"/api/articles/{a['doc_id']}/draft", json=draft(markdown="second", base_revision=1))
    assert r.status_code == 200
    assert r.json()["revision"] == 2
    assert client.get(f"/api/articles/{a['doc_id']}/draft").json()["markdown"] == "second"


def test_autosave_from_a_stale_revision_is_rejected(client):
    a = create(client)
    client.put(f"/api/articles/{a['doc_id']}/draft", json=draft(markdown="second", base_revision=1))
    r = client.put(f"/api/articles/{a['doc_id']}/draft", json=draft(markdown="stale", base_revision=1))
    assert r.status_code == 409
    assert r.json()["current_revision"] == 2
    assert client.get(f"/api/articles/{a['doc_id']}/draft").json()["markdown"] == "second"


def test_autosave_that_arrives_after_publish_does_not_overwrite_it(client):
    """Baseline section 13: Auto Save starts at 14:00:00, Publish at 14:00:01,
    and the Auto Save request lands at 14:00:03."""
    a = create(client)
    published = client.post(f"/api/articles/{a['doc_id']}/publish", json=draft(markdown="what I saw", base_revision=1))
    assert published.status_code == 201
    late = client.put(f"/api/articles/{a['doc_id']}/draft", json=draft(markdown="older keystrokes", base_revision=1))
    assert late.status_code == 409
    assert client.get(f"/api/articles/{a['doc_id']}/draft").json()["markdown"] == "what I saw"


def test_publish_numbers_versions_per_article(client):
    a = create(client)
    v1 = client.post(f"/api/articles/{a['doc_id']}/publish", json=draft(base_revision=1)).json()
    v2 = client.post(f"/api/articles/{a['doc_id']}/publish", json=draft(markdown="edit", base_revision=v1["revision"])).json()
    b = create(client)
    other = client.post(f"/api/articles/{b['doc_id']}/publish", json=draft(base_revision=1)).json()
    assert (v1["version"], v2["version"], other["version"]) == (1, 2, 1)
    assert v2["revision"] == 3


def test_the_latest_published_version_can_be_read_beside_a_newer_draft(client):
    doc_id = create(client)["doc_id"]
    url = f"/api/articles/{doc_id}"
    assert client.get(f"{url}/published").json() is None
    client.post(f"{url}/publish", json=draft(markdown="one", base_revision=1))
    second = draft(title="Two", markdown="two", tags=[{"slug": "python", "name": "Python"}], excerpt="short", series={"slug": "s", "name": "S"})
    client.post(f"{url}/publish", json={**second, "base_revision": 2})
    client.put(f"{url}/draft", json=draft(markdown="three", base_revision=3))
    assert client.get(f"{url}/published").json() == {"version": 2, "cover": None, **second}
    assert client.get("/api/articles/01ARZ3NDEKTSV4RRFFQ69G5FAV/published").status_code == 404


def test_publish_requires_title_and_markdown(client):
    a = create(client)
    r = client.post(f"/api/articles/{a['doc_id']}/publish", json=draft(title=" ", base_revision=1))
    assert r.status_code == 422
    assert client.get(f"/api/articles/{a['doc_id']}/draft").json()["revision"] == 1


def test_publish_rejects_urls_the_site_would_not_output(client):
    a = create(client)
    r = client.post(f"/api/articles/{a['doc_id']}/publish", json=draft(markdown="[x](javascript:alert(1))", base_revision=1))
    assert r.status_code == 422
    assert "javascript:alert(1)" in r.text
    assert client.get(f"/api/articles/{a['doc_id']}/draft").json()["revision"] == 1
    with SessionLocal() as session:
        assert session.scalar(select(func.count()).select_from(PublishedVersion)) == 0
    ok = draft(markdown="[x](https://x.dev) [y](#top) ![z](https://x.dev/z.png)", base_revision=1)
    assert client.post(f"/api/articles/{a['doc_id']}/publish", json=ok).status_code == 201


def test_unknown_article_is_404(client):
    assert client.get("/api/articles/01K7M4Y7P65BDCF8AHRTQY7ZQF/draft").status_code == 404


def test_published_versions_reject_update(client):
    a = create(client)
    client.post(f"/api/articles/{a['doc_id']}/publish", json=draft(base_revision=1))
    with pytest.raises(DBAPIError, match="published_versions rows are immutable"):
        with engine.begin() as conn:
            conn.execute(text("UPDATE published_versions SET markdown = 'rewritten'"))


def test_concurrent_publishes_from_one_revision_produce_one_version(client):
    a = create(client)
    start = Barrier(2)
    content = articles.DraftContent(title="t", topic=articles.Taxon("backend", "Backend"), markdown="m")

    def attempt(_):
        with SessionLocal() as session:
            start.wait()
            try:
                return articles.publish(session, a["doc_id"], 1, content).version
            except articles.RevisionConflict as e:
                return f"conflict@{e.current_revision}"

    with ThreadPoolExecutor(2) as pool:
        results = sorted(map(str, pool.map(attempt, range(2))))
    assert results == ["1", "conflict@2"]


@pytest.mark.parametrize("bad", ["\0", "\ud800"], ids=["NUL", "half a surrogate pair"])
@pytest.mark.parametrize("field", ["title", "markdown", "excerpt"])
def test_text_the_database_cannot_store_is_refused_with_the_reason(client, field, bad):
    doc = client.post("/api/articles", json=draft()).json()
    # json.dumps escapes the character, as the browser's JSON.stringify does.
    body = json.dumps(draft(**{field: f"a{bad}b", "base_revision": 1}))
    r = client.put(f"/api/articles/{doc['doc_id']}/draft", content=body, headers={"content-type": "application/json"})
    assert r.status_code == 422
    assert "cannot store this" in r.json()["detail"]
    assert client.get(f"/api/articles/{doc['doc_id']}/draft").json()["revision"] == 1


def test_a_path_the_database_cannot_look_up_is_not_a_crash(client):
    assert client.get("/api/articles/a%00b/draft").status_code == 422


def test_concurrent_saves_of_the_same_tags_in_another_order_both_succeed(client):
    tags = [articles.Taxon(f"t{i}", f"T{i}") for i in range(1000)]
    ids = [create(client, title=str(n))["doc_id"] for n in range(2)]
    start = Barrier(2)

    def attempt(n):
        with SessionLocal() as session:
            for revision in range(1, 6):
                start.wait(10)
                content = articles.DraftContent("t", articles.Taxon(f"topic{n}", "T"), "m", tags=tags[:: 1 if n else -1])
                articles.save_draft(session, ids[n], revision, content)

    with ThreadPoolExecutor(2) as pool:
        list(pool.map(attempt, range(2)))


def test_saving_a_draft_and_renaming_its_topic_at_once_do_not_deadlock(client, monkeypatch):
    doc_id = create(client)["doc_id"]
    renaming = Event()
    get_or_create = articles._get_or_create

    def slow(session, model, taxa_):
        # The rename has locked the topic, so this save waits for it. It must not hold the draft meanwhile.
        if model is articles.Topic:
            assert renaming.wait(5)
        return get_or_create(session, model, taxa_)

    def rename():
        with SessionLocal() as session:
            taxa._get(session, taxa.Kind.TOPICS, "backend").name = "Server"
            session.flush()
            renaming.set()
            time.sleep(0.3)
            taxa._invalidate_drafts(session, taxa.Kind.TOPICS, session.scalar(select(Topic.id)))
            session.commit()

    def save():
        with SessionLocal() as session:
            articles.save_draft(session, doc_id, 1, articles.DraftContent("t", articles.Taxon("backend", "Backend"), "changed"))

    monkeypatch.setattr(articles, "_get_or_create", slow)
    with ThreadPoolExecutor(2) as pool:
        for job in [pool.submit(rename), pool.submit(save)]:
            job.result()
