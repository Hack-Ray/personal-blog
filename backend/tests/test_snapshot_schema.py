import copy
import json
import shutil
import subprocess
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from blog import articles, exporter, snapshot_schema
from blog.db import SessionLocal

REPO = Path(__file__).resolve().parents[2]
SAMPLE = REPO / "frontend" / "sample-site-data"
DOC_ID = "01K7M4Y7P65BDCF8AHRTQY7ZQA"
IMAGE = "images/a.webp"
TAXON = {"slug": "backend", "name": "Backend"}

# Every key the format has, so removing or breaking any of them is one step away.
FULL = {
    "manifest": {
        "schema_version": 1,
        "release_id": "01K82XH4C5V6B7N8M9P0Q1R2S3",
        "created_at": "2026-10-20T00:00:00Z",
        "articles": [{"doc_id": DOC_ID, "version": 2, "slug": "hello", "redirect_from": [DOC_ID, "old-name"]}],
        "archived_articles": [{"doc_id": "01K7M4Y7P65BDCF8AHRTQY7ZQB", "slug": "gone", "redirect_from": ["gone-before"]}],
    },
    "article": {
        "doc_id": DOC_ID,
        "version": 2,
        "title": "Title",
        "topic": TAXON,
        "tags": [TAXON],
        "published_at": "2026-10-01T09:00:00.123456+08:00",
        "updated_at": "2026-10-02T00:00:00Z",
        "markdown": f"![a]({IMAGE})",
        "excerpt": "Summary",
        "cover": IMAGE,
        "series": TAXON,
        "pinned_at": "2026-10-03T00:00Z",
    },
    "profile": {
        "name": "Name",
        "headline": "Headline",
        "location": "Taipei",
        "avatar": IMAGE,
        "intro": "Intro",
        "now": {"text": "Now", "updated_at": "2026-10-04T00:00:00Z"},
        "links": [{"label": "Mail", "url": "mailto:me@example.com"}],
        "experience": [{"role": "Engineer", "organization": "", "period": "", "description": ""}],
        "projects": [
            {
                "name": "Blog",
                "url": "https://example.com",
                "description": "",
                "outcome": "",
                "demo": "https://example.com/demo",
                "source": "https://example.com/source",
                "cover": IMAGE,
                "tags": ["Python"],
            }
        ],
        "site": {"title": "Site", "description": "", "footer": "", "aliases": ["Other"]},
    },
}
# Tried in place of every value. Together they cover each type, and near misses of each string format.
VALUES = [
    None, True, 0, 1, 1.5, [], {}, "", "  ", "text", "page", "Not-A-Slug", "a" * 81, "http://example.com",
    "https://has space", "mailto:", "\x1c", "\ufeff", "https://a\x1cb", "https://a\ufeffb",
    "images/b.webp", DOC_ID, DOC_ID.lower(), "2026-10-20", "2026-10-20T00:00:00", "2026-10-20T00:00:00Z",
]  # fmt: skip


def places(value, path=()):
    """The path of every value inside `value`, containers included."""
    yield path
    children = value.items() if isinstance(value, dict) else enumerate(value) if isinstance(value, list) else ()
    for key, child in children:
        yield from places(child, (*path, key))


def changed(path, value=None, *, remove=False):
    snapshot = copy.deepcopy(FULL)
    *parents, last = path
    target = snapshot
    for key in parents:
        target = target[key]
    if remove:
        del target[last]
    else:
        target[last] = value
    return snapshot


def files(snapshot):
    names = {"manifest": "manifest.json", "article": f"articles/{DOC_ID}.json", "profile": "profile.json"}
    return {names[kind]: json.dumps(data).encode() for kind, data in snapshot.items()}


def test_the_schema_is_valid():
    Draft202012Validator.check_schema(snapshot_schema.SCHEMA)


def test_the_sample_snapshot_follows_the_format():
    paths = [*SAMPLE.glob("*.json"), *SAMPLE.glob("articles/*.json")]
    assert len(paths) == 5
    assert snapshot_schema.problems({p.relative_to(SAMPLE).as_posix(): p.read_bytes() for p in paths}) == []


# Refused by the reader because of what other values say, which a schema cannot tell.
BEYOND_A_SCHEMA = ("manifest expects", "is claimed by both", "is listed more than once", "is not an image the article contains")


@pytest.mark.skipif(shutil.which("node") is None, reason="node is needed to run the frontend snapshot parser")
def test_the_schema_and_the_frontend_parser_refuse_the_same_files():
    cases = {"unchanged": FULL}
    for path in places(FULL):
        if len(path) < 2:
            continue  # the files themselves always exist
        name = ".".join(map(str, path))
        cases[f"{name} removed"] = changed(path, remove=True)
        cases |= {f"{name} = {value!r}": changed(path, value) for value in VALUES}
    run = subprocess.run(["node", "tests/parse_snapshots.mjs"], cwd=REPO / "backend", input=json.dumps(list(cases.values())), capture_output=True, text=True)
    assert run.returncode == 0, run.stderr
    refused = dict(zip(cases, json.loads(run.stdout), strict=True))

    assert refused["unchanged"] is None
    disagree = {}
    for name, reason in refused.items():
        problems = snapshot_schema.problems(files(cases[name]))
        if bool(problems) != bool(reason) and not (reason and any(b in reason for b in BEYOND_A_SCHEMA)):
            disagree[name] = {"parser": reason, "schema": problems}
    assert disagree == {}


def test_a_key_the_reader_does_not_know_is_a_problem():
    [problem] = snapshot_schema.problems(files(changed(("article", "updatedAt"), "2026-10-02T00:00:00Z")))
    assert problem.startswith(f"articles/{DOC_ID}.json: $: ") and "updatedAt" in problem


def test_an_export_that_breaks_the_format_never_reaches_the_content_repository(content, monkeypatch):
    draft = articles.DraftContent(title="Hello", topic=articles.Taxon("backend", "Backend"), markdown="body")
    with SessionLocal() as s:
        doc_id = articles.create_article(s, draft).article.doc_id
        articles.publish(s, doc_id, 1, draft)
    head = content.api.head()
    monkeypatch.setattr(exporter, "_iso", lambda dt: "yesterday")
    with pytest.raises(exporter.ExportError, match=r"breaks its format: articles/.*\$\.published_at"):
        content.release()
    assert content.api.head() == head
