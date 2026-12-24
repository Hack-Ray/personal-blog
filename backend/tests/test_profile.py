import io
import json
import shutil
import subprocess
from pathlib import Path

import pytest
from PIL import Image as Pillow

from blog import articles
from blog.db import SessionLocal
from blog.models import Profile

SEED = {
    "name": "Your Name",
    "headline": "",
    "location": "",
    "intro": "",
    "links": [],
    "experience": [],
    "projects": [],
    "site": {"title": "Personal Blog", "description": "", "footer": "", "aliases": []},
}
EDITED = {
    "name": "Ray",
    "headline": "Backend engineer",
    "location": "Taipei",
    "intro": "I write **Python**.",
    "links": [{"label": "Email", "url": "mailto:me@example.com"}],
    "experience": [{"role": "Engineer", "organization": "Acme", "period": "2023", "description": "APIs"}],
    "projects": [
        {
            "name": "Blog",
            "url": "https://github.com/Hack-Ray/personal-blog",
            "description": "This site",
            "outcome": "Safe edits",
            "demo": "https://demo.example",
            "source": "https://git.example",
            "tags": ["FastAPI"],
        },
        {"name": "Notes", "description": "", "outcome": "", "tags": []},
    ],
    "site": {"title": "Ray's notes", "description": "Software engineering & <backend> notes", "footer": "© Ray · CC BY 4.0", "aliases": ["Rays notes"]},
}
FRONTEND = Path(__file__).resolve().parents[2] / "frontend"


def put(client, content, revision=1):
    return client.put("/api/profile", json={"revision": revision, "content": content})


def test_get_returns_the_seeded_profile(client):
    body = client.get("/api/profile").json()
    assert (body["revision"], body["content"]) == (1, SEED)


def test_a_row_saved_without_site_reads_as_the_default_site(client):
    # The migration seeds the row without "site"; check the stored JSON, not only the API.
    with SessionLocal() as s:
        assert "site" not in s.get_one(Profile, 1).content
    assert client.get("/api/profile").json()["content"]["site"] == SEED["site"]


def test_save_without_site_stores_the_default_site(client):
    content = {k: v for k, v in EDITED.items() if k != "site"}
    assert put(client, content).json()["content"]["site"] == SEED["site"]


def test_save_stores_the_content_and_advances_the_revision(client):
    r = put(client, EDITED)
    assert r.status_code == 200, r.text
    assert (r.json()["revision"], r.json()["content"]) == (2, EDITED)
    assert client.get("/api/profile").json()["content"] == EDITED


def test_save_strips_strings(client):
    content = {**SEED, "name": "  Ray ", "projects": [{"name": " Blog ", "description": " x ", "tags": [" go "]}]}
    saved = put(client, content).json()["content"]
    assert saved["name"] == "Ray"
    assert saved["projects"] == [{"name": "Blog", "description": "x", "outcome": "", "tags": ["go"]}]
    site = {"title": " Notes ", "description": " About code ", "footer": " © Ray ", "aliases": [" Rays notes "]}
    saved = put(client, {**SEED, "site": site}, revision=2).json()["content"]
    assert saved["site"] == {"title": "Notes", "description": "About code", "footer": "© Ray", "aliases": ["Rays notes"]}


@pytest.mark.parametrize("url", ["http://example.com", "javascript:alert(1)", "https://", "/about/", ""])
def test_urls_must_be_https_or_mailto(client, url):
    assert put(client, {**SEED, "links": [{"label": "x", "url": url}]}).status_code == 422
    project = {"name": "x", "url": url, "description": "", "tags": []}
    assert put(client, {**SEED, "projects": [project]}).status_code == 422
    for key in ("demo", "source"):
        assert put(client, {**SEED, "projects": [{"name": "x", key: url}]}).status_code == 422


@pytest.mark.parametrize("intro", ["[x](javascript:alert(1))", "![x](http://example.com/x.png)", "[x](&#106avascript:alert(1))"])
def test_intro_urls_follow_the_article_policy(client, intro):
    assert put(client, {**SEED, "intro": intro}).status_code == 422
    assert client.get("/api/profile").json()["revision"] == 1
    png = io.BytesIO()
    Pillow.new("RGB", (2, 2)).save(png, "PNG")
    image = client.post("/api/images", files={"file": ("x.png", png.getvalue(), "image/png")}).json()["markdown"]
    assert put(client, {**SEED, "intro": f"[x](https://example.com) {image}"}).status_code == 200


@pytest.mark.parametrize(
    "content",
    [
        {**SEED, "name": "   "},
        {**SEED, "links": [{"label": " ", "url": "https://example.com"}]},
        {**SEED, "experience": [{"role": "", "organization": "Acme", "period": "", "description": ""}]},
        {**SEED, "projects": [{"name": "x", "description": "", "tags": [" "]}]},
        {**SEED, "headline": "x" * 201},
        {**SEED, "location": "x" * 201},
        {**SEED, "avatar": "https://example.com/me.png"},
        {**SEED, "site": {"title": "  ", "description": ""}},
        {**SEED, "site": {"description": "x"}},
        {**SEED, "site": {"title": "x" * 101, "description": ""}},
        {**SEED, "site": {"title": "x", "description": "x" * 301}},
        {**SEED, "site": {"title": "x", "description": "", "footer": "x" * 201}},
        {**SEED, "site": {"title": "x", "aliases": [" "]}},
        {**SEED, "site": {"title": "x", "aliases": ["x"] * 11}},
        {**SEED, "site": "Personal Blog"},
    ],
)
def test_rejects_blank_required_fields_and_overlong_text(client, content):
    assert put(client, content).status_code == 422
    assert client.get("/api/profile").json()["revision"] == 1


def test_save_from_a_stale_revision_is_rejected(client):
    put(client, EDITED)
    r = put(client, {**EDITED, "name": "Other"})
    assert r.status_code == 409
    assert r.json()["current_revision"] == 2
    assert client.get("/api/profile").json()["content"]["name"] == "Ray"


def test_profile_requires_sign_in(anon):
    assert anon.get("/api/profile").status_code == 401
    assert put(anon, EDITED).status_code == 401


def test_the_now_section_keeps_its_date_until_its_text_changes(client):
    def saved(revision, **content):
        r = put(client, {**SEED, **content}, revision=revision)
        assert r.status_code == 200, r.text
        return r.json()["content"].get("now")

    first = saved(1, now={"text": " Learning **Go** ", "updated_at": "2001-01-01T00:00:00Z"})
    assert first["text"] == "Learning **Go**"
    assert not first["updated_at"].startswith("2001")
    assert saved(2, now={"text": "Learning **Go**"}, name="Ray") == first
    second = saved(3, now={"text": "Learning Rust"})
    assert second["updated_at"] > first["updated_at"]
    assert saved(4) is None


@pytest.mark.parametrize("text", [" ", "x" * 5001, "[x](javascript:alert(1))"])
def test_the_now_section_rejects_blank_long_or_unsafe_text(client, text):
    assert put(client, {**SEED, "now": {"text": text}}).status_code == 422


def test_images_in_the_now_section_must_exist(client):
    gone = f"![x](images/{'0' * 64}.png)"
    assert put(client, {**SEED, "now": {"text": gone}}).status_code == put(client, {**SEED, "intro": gone}).status_code
    assert client.get("/api/profile").json()["revision"] == 1


def test_export_writes_profile_json(client, content):
    put(client, EDITED)
    content.release()
    exported = content.json("profile.json")
    assert exported == EDITED
    assert list(exported) == ["name", "headline", "location", "intro", "links", "experience", "projects", "site"]


def test_a_profile_only_change_is_new_content(client, content):
    first = content.release()
    assert content.release() is None
    put(client, EDITED)
    second = content.release()
    assert second is not None and second.id != first.id
    assert second.content_parent == first.content_commit


@pytest.mark.skipif(shutil.which("node") is None, reason="node is needed to run the frontend snapshot parser")
def test_frontend_parses_the_exported_profile_and_falls_back_to_the_seed(client, content, tmp_path):
    with SessionLocal() as s:
        doc_id = articles.create_article(s, articles.DraftContent("T", articles.Taxon("backend", "Backend"), "m")).article.doc_id
        articles.publish(s, doc_id, 1, articles.DraftContent("T", articles.Taxon("backend", "Backend"), "m"))
    put(client, EDITED)
    content.release()
    repo = content.checkout(tmp_path / "snapshot")

    def parsed():
        r = subprocess.run(["node", "scripts/check-snapshot.ts", str(repo), "--profile"], cwd=FRONTEND, capture_output=True, text=True)
        assert r.returncode == 0, r.stderr
        return json.loads(r.stdout.splitlines()[1])

    assert parsed() == EDITED
    now = put(client, {**EDITED, "now": {"text": "Learning Go"}}, revision=2).json()["content"]["now"]
    content.release()
    repo = content.checkout(tmp_path / "with-now")
    parsed_now = parsed()["now"]
    assert parsed_now["text"] == "Learning Go"
    assert parsed_now["updatedAt"][:19] == now["updated_at"][:19]
    (repo / "profile.json").unlink()
    assert parsed() == SEED


def test_text_the_database_cannot_store_is_refused_in_one_line(client):
    p = client.get("/api/profile").json()
    r = client.put("/api/profile", json={"revision": p["revision"], "content": p["content"] | {"intro": "secret draft\0"}})
    assert r.status_code == 422
    assert "\n" not in r.json()["detail"] and "secret draft" not in r.json()["detail"]
