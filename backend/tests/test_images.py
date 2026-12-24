import base64
import hashlib
import io
import json
import shutil
import struct
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from PIL import Image as Pillow
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from blog import images, maintenance
from blog.db import SessionLocal, engine
from blog.exporter import ExportError


def encode(fmt, size=(8, 4), color="red", **save):
    out = io.BytesIO()
    Pillow.new("RGB", size, color).save(out, fmt, **save)
    return out.getvalue()


def animated_gif(size):
    out = io.BytesIO()
    first, second = Pillow.new("RGB", size, "red"), Pillow.new("RGB", size, "blue")
    first.save(out, "GIF", save_all=True, append_images=[second], duration=[50, 70], loop=0)
    return out.getvalue()


def opened(client, image_id):
    return Pillow.open(io.BytesIO(client.get(f"/api/images/{image_id}").content))


PNG, JPEG, WEBP = encode("PNG"), encode("JPEG"), encode("WEBP", color="blue")
BACKEND = {"slug": "backend", "name": "Backend"}
FRONTEND = Path(__file__).resolve().parents[2] / "frontend"


def upload(client, data, name="x.png"):
    return client.post("/api/images", files={"file": (name, data, "application/octet-stream")})


def draft(markdown, **overrides):
    return {"title": "T", "topic": BACKEND, "tags": [], "markdown": markdown, **overrides}


def set_unreferenced_since(image_id, days_ago):
    with engine.begin() as conn:
        conn.execute(
            text("UPDATE images SET unreferenced_since = now() - make_interval(days => :d) WHERE id = :id"),
            {"d": days_ago, "id": image_id},
        )


def gc(days_from_now=0):
    with SessionLocal() as s:
        return images.collect_garbage(s, datetime.now(UTC) + timedelta(days=days_from_now))


def exists(image_id):
    with SessionLocal() as s:
        return images.load(s, image_id) is not None


@pytest.mark.parametrize("data", [PNG, JPEG, WEBP, encode("GIF")])
def test_upload_is_stored_as_webp_named_by_its_content_hash(client, data):
    r = upload(client, data, name="whatever.gif")
    assert r.status_code == 201
    served = client.get(f"/api/images/{r.json()['id']}")
    assert served.headers["content-type"] == "image/webp"
    assert served.content[:4] == b"RIFF" and served.content[8:12] == b"WEBP"
    image_id = f"{hashlib.sha256(served.content).hexdigest()}.webp"
    assert r.json() == {"id": image_id, "markdown": f"![](images/{image_id})"}


def test_wide_image_shrinks_to_max_width_keeping_its_ratio(client):
    image_id = upload(client, encode("PNG", size=(2560, 1316))).json()["id"]
    assert opened(client, image_id).size == (1440, 740)


def test_narrow_image_is_not_enlarged(client):
    image_id = upload(client, encode("PNG", size=(300, 200))).json()["id"]
    assert opened(client, image_id).size == (300, 200)


def test_animated_gif_stays_animated(client):
    image_id = upload(client, animated_gif((2000, 100))).json()["id"]
    im = opened(client, image_id)
    assert (im.is_animated, im.n_frames, im.size) == (True, 2, (1440, 72))


def test_images_over_the_pixel_budget_are_refused(client, monkeypatch):
    monkeypatch.setattr(images, "MAX_PIXELS", 2000 * 100 * 2 - 1)
    assert upload(client, encode("PNG", size=(2000, 100))).status_code == 201
    r = upload(client, animated_gif((2000, 100)))
    assert (r.status_code, r.json()["detail"]) == (413, "images are limited to 0 million pixels, counting every frame")


def test_animations_with_too_many_frames_are_refused(client, monkeypatch):
    monkeypatch.setattr(images, "MAX_FRAMES", 1)
    r = upload(client, animated_gif((4, 4)))
    assert (r.status_code, r.json()["detail"]) == (413, "animations are limited to 1 frames")


def test_animations_whose_frames_grow_the_canvas_are_refused(client):
    out = io.BytesIO()
    frames = [Pillow.new("RGB", (10, 10), c) for c in ("red", "blue")]
    frames[0].save(out, "GIF", save_all=True, append_images=frames[1:], disposal=1)
    gif = bytearray(out.getvalue())
    # Place the second frame at (500, 500), past the 10x10 screen.
    second = [i for i in range(len(gif) - 2) if gif[i : i + 3] == b"\x21\xf9\x04"][1] + 8
    gif[second + 1 : second + 5] = (500).to_bytes(2, "little") * 2
    r = upload(client, bytes(gif))
    assert (r.status_code, r.json()["detail"]) == (415, "every frame of an animation must be the same size")


def test_decompression_bombs_are_refused_as_too_large(client, monkeypatch):
    monkeypatch.setattr(Pillow, "MAX_IMAGE_PIXELS", 100)
    assert upload(client, encode("PNG", size=(20, 20))).status_code == 413


def test_multi_picture_jpegs_keep_only_the_photo(client):
    out = io.BytesIO()
    Pillow.new("RGB", (40, 30), "red").save(out, "MPO", save_all=True, append_images=[Pillow.new("RGB", (8, 6), "blue")])
    r = upload(client, out.getvalue())
    assert r.status_code == 201
    im = opened(client, r.json()["id"])
    assert (getattr(im, "is_animated", False), im.size) == (False, (40, 30))


def test_16_bit_greys_keep_their_brightness(client):
    im = Pillow.new("I;16", (3, 1))
    im.putdata([0, 0x8000, 0xFFFF])
    out = io.BytesIO()
    im.save(out, "PNG")
    stored = opened(client, upload(client, out.getvalue()).json()["id"]).convert("L")
    assert [abs(stored.getpixel((x, 0)) - grey) <= 3 for x, grey in enumerate((0, 128, 255))] == [True] * 3


def test_transparency_is_kept(client):
    out = io.BytesIO()
    Pillow.new("RGBA", (4, 4), (0, 0, 0, 0)).save(out, "PNG")
    image_id = upload(client, out.getvalue()).json()["id"]
    assert opened(client, image_id).convert("RGBA").getpixel((0, 0))[3] == 0


def test_exif_is_dropped_and_orientation_applied(client):
    exif = Pillow.Exif()
    exif[0x0112] = 6  # Orientation: rotate 90° clockwise to display
    exif[0x010F] = "Camera Maker"
    image_id = upload(client, encode("JPEG", size=(40, 20), exif=exif)).json()["id"]
    im = opened(client, image_id)
    assert im.size == (20, 40)
    assert not im.getexif()


def test_unreadable_image_with_a_valid_signature_is_rejected(client):
    assert upload(client, PNG[:20]).status_code == 415


def test_uploading_the_same_bytes_twice_returns_the_same_image(client):
    assert upload(client, PNG).json() == upload(client, PNG).json()


def test_upload_rejects_non_images_and_svg(client):
    assert upload(client, b"<svg xmlns='http://www.w3.org/2000/svg'/>", "a.svg").status_code == 415
    assert upload(client, b"hello", "a.png").status_code == 415


def test_upload_rejects_images_over_10_mb(client):
    assert upload(client, PNG + b"\x00" * images.MAX_BYTES).status_code == 413


def test_a_file_of_another_format_with_a_jpeg_signature_is_rejected(client):
    # Pillow recognizes an FLI animation by bytes 4 and 5, so its first bytes can be those of a JPEG.
    pixels = struct.pack("<IH", 6 + 64, 16) + bytes(64)
    frame = struct.pack("<IHH8x", 16 + len(pixels), 0xF1FA, 1) + pixels
    header = b"\xff\xd8\xff\x00" + struct.pack("<6HI", 0xAF11, 1, 8, 8, 8, 3, 100)
    fli = header.ljust(128, b"\x00") + frame
    with Pillow.open(io.BytesIO(fli)) as im:
        assert im.format == "FLI"
    assert upload(client, fli, "a.jpg").status_code == 415


def test_image_bytes_are_immutable(client):
    upload(client, PNG)
    with pytest.raises(DBAPIError, match="image_data rows are immutable"):
        with engine.begin() as conn:
            conn.execute(text("UPDATE image_data SET data = 'x'"))


def test_never_referenced_upload_is_kept_for_7_days(client):
    image_id = upload(client, PNG).json()["id"]
    assert gc(days_from_now=6) == []
    assert gc(days_from_now=8) == [image_id]
    assert not exists(image_id)


def test_uploading_an_unused_image_again_restarts_its_7_days(client):
    image_id = upload(client, PNG).json()["id"]
    set_unreferenced_since(image_id, 8)
    assert upload(client, PNG).json()["id"] == image_id
    assert gc() == []
    assert gc(days_from_now=8) == [image_id]


def test_uploading_a_used_image_again_does_not_start_its_7_days(client):
    ref = upload(client, PNG).json()
    client.post("/api/articles", json=draft(ref["markdown"]))
    upload(client, PNG)
    [image] = client.get("/api/images").json()
    assert image["delete_after"] is None and image["articles"]


@pytest.mark.parametrize("note", ["[^1]: {}", "[^1]: See this.\n\n    {}"], ids=["alone", "in a later paragraph"])
def test_image_in_a_footnote_is_kept_and_exported(client, content, note):
    ref = upload(client, PNG).json()
    set_unreferenced_since(ref["id"], 30)
    body = draft("Text[^1]\n\n" + note.format(ref["markdown"]))
    doc_id = client.post("/api/articles", json=body).json()["doc_id"]
    assert gc(days_from_now=30) == []
    assert client.post(f"/api/articles/{doc_id}/publish", json=body | {"base_revision": 1}).status_code == 201
    content.release()
    assert content.images() == [ref["id"]]


def test_image_referenced_by_a_draft_is_kept(client):
    ref = upload(client, PNG).json()
    set_unreferenced_since(ref["id"], 30)
    client.post("/api/articles", json=draft(ref["markdown"]))
    assert gc() == []
    assert gc(days_from_now=30) == []
    assert exists(ref["id"])


def test_grace_period_starts_when_the_last_reference_goes_away(client):
    ref = upload(client, PNG).json()
    set_unreferenced_since(ref["id"], 30)
    doc_id = client.post("/api/articles", json=draft(ref["markdown"])).json()["doc_id"]
    client.put(f"/api/articles/{doc_id}/draft", json=draft("no image", base_revision=1))
    # Publishing ends the editing cycle and drops the snapshot that still had the image.
    client.post(f"/api/articles/{doc_id}/publish", json=draft("no image", base_revision=2))

    assert gc() == []
    assert gc(days_from_now=6) == []
    assert gc(days_from_now=8) == [ref["id"]]


def test_image_kept_while_a_draft_snapshot_references_it(client):
    ref = upload(client, PNG).json()
    doc_id = client.post("/api/articles", json=draft(ref["markdown"])).json()["doc_id"]
    client.put(f"/api/articles/{doc_id}/draft", json=draft("image removed", base_revision=1))
    assert [s["markdown"] for s in client.get(f"/api/articles/{doc_id}/snapshots").json()] == [ref["markdown"]]
    assert gc() == []
    assert gc(days_from_now=30) == []
    assert exists(ref["id"])


def test_image_kept_while_a_published_version_references_it(client):
    ref = upload(client, PNG).json()
    doc_id = client.post("/api/articles", json=draft(ref["markdown"])).json()["doc_id"]
    client.post(f"/api/articles/{doc_id}/publish", json=draft(ref["markdown"], base_revision=1))
    client.put(f"/api/articles/{doc_id}/draft", json=draft("image removed from draft", base_revision=2))
    assert gc() == []
    assert gc(days_from_now=30) == []
    assert exists(ref["id"])


def profile_with_intro(client, intro):
    save_profile(client, intro=intro)


def save_profile(client, **changes):
    content = {**client.get("/api/profile").json()["content"], **changes}
    r = client.put("/api/profile", json={"revision": client.get("/api/profile").json()["revision"], "content": content})
    assert r.status_code == 200, r.text


def test_image_kept_while_the_profile_intro_references_it(client):
    ref = upload(client, PNG).json()
    set_unreferenced_since(ref["id"], 30)
    profile_with_intro(client, ref["markdown"])
    assert gc(days_from_now=30) == []
    profile_with_intro(client, "no image")
    assert gc() == []
    assert gc(days_from_now=8) == [ref["id"]]


def test_image_kept_and_exported_while_the_now_section_references_it(client, content):
    ref = upload(client, PNG).json()
    set_unreferenced_since(ref["id"], 30)
    save_profile(client, now={"text": ref["markdown"]})
    assert gc(days_from_now=30) == []
    content.release()
    assert content.images() == [ref["id"]]
    save_profile(client, now=None)
    assert gc() == []
    assert gc(days_from_now=8) == [ref["id"]]


def test_profile_intro_cannot_reference_a_missing_image(client):
    missing = f"images/{'0' * 64}.webp"
    r = client.put("/api/profile", json={"revision": 1, "content": {**client.get("/api/profile").json()["content"], "intro": f"![x]({missing})"}})
    assert r.status_code == 422
    assert missing.removeprefix("images/") in r.json()["detail"]
    assert client.get("/api/profile").json()["revision"] == 1


def put_avatar(client, avatar):
    saved = client.get("/api/profile").json()
    return client.put("/api/profile", json={"revision": saved["revision"], "content": {**saved["content"], "avatar": avatar}})


def test_image_kept_while_it_is_the_avatar(client):
    image_id = upload(client, PNG).json()["id"]
    set_unreferenced_since(image_id, 30)
    assert put_avatar(client, image_id).json()["content"]["avatar"] == image_id
    assert gc(days_from_now=30) == []
    assert "avatar" not in put_avatar(client, None).json()["content"]
    assert gc() == []
    assert gc(days_from_now=8) == [image_id]


def test_the_avatar_must_be_a_stored_image(client):
    missing = f"{'0' * 64}.webp"
    r = put_avatar(client, missing)
    assert r.status_code == 422
    assert missing in r.json()["detail"]


def put_project_cover(client, cover):
    saved = client.get("/api/profile").json()
    projects = [{"name": "Plain"}, {"name": "Blog", "cover": cover}]
    return client.put("/api/profile", json={"revision": saved["revision"], "content": {**saved["content"], "projects": projects}})


def test_image_kept_while_it_is_a_project_cover(client):
    image_id = upload(client, PNG).json()["id"]
    set_unreferenced_since(image_id, 30)
    assert put_project_cover(client, image_id).json()["content"]["projects"][1]["cover"] == image_id
    assert gc(days_from_now=30) == []
    assert "cover" not in put_project_cover(client, None).json()["content"]["projects"][1]
    assert gc() == []
    assert gc(days_from_now=8) == [image_id]


def test_a_project_cover_must_be_a_stored_image(client):
    missing = f"{'0' * 64}.webp"
    r = put_project_cover(client, missing)
    assert r.status_code == 422
    assert missing in r.json()["detail"]


def test_pending_deletion_keeps_images_until_purge(client):
    ref = upload(client, PNG).json()
    doc_id = client.post("/api/articles", json=draft(ref["markdown"])).json()["doc_id"]
    client.delete(f"/api/articles/{doc_id}")
    assert gc() == []
    assert gc(days_from_now=29) == []

    client.post(f"/api/articles/{doc_id}/purge")
    assert gc() == []
    assert gc(days_from_now=8) == [ref["id"]]


def test_maintenance_collects_garbage(client):
    image_id = upload(client, PNG).json()["id"]
    set_unreferenced_since(image_id, 8)
    assert maintenance.run()
    assert not exists(image_id)


def test_export_includes_only_images_of_published_versions(client, content):
    used, draft_only = upload(client, PNG).json(), upload(client, JPEG).json()
    doc_id = client.post("/api/articles", json=draft(used["markdown"])).json()["doc_id"]
    client.post(f"/api/articles/{doc_id}/publish", json=draft(used["markdown"], base_revision=1))
    client.put(f"/api/articles/{doc_id}/draft", json=draft(draft_only["markdown"], base_revision=2))

    content.release()

    assert content.images() == [used["id"]]
    assert content.read_bytes(f"images/{used['id']}") == client.get(f"/api/images/{used['id']}").content


def test_export_uploads_only_images_the_repo_lacks(client, content):
    first, second = upload(client, PNG).json(), upload(client, JPEG).json()
    doc_id = client.post("/api/articles", json=draft(first["markdown"])).json()["doc_id"]
    client.post(f"/api/articles/{doc_id}/publish", json=draft(first["markdown"], base_revision=1))
    content.release()

    both = f"{first['markdown']}\n\n{second['markdown']}"
    client.post(f"/api/articles/{doc_id}/publish", json=draft(both, base_revision=2))
    content.api.calls.clear()
    content.release()

    first_bytes, second_bytes = (client.get(f"/api/images/{i['id']}").content for i in (first, second))
    uploaded = [base64.b64decode(body["content"]) for method, path, body in content.api.calls if method == "POST" and path.endswith("/git/blobs")]
    assert [data for data in uploaded if data in (first_bytes, second_bytes)] == [second_bytes]
    assert content.images() == sorted([first["id"], second["id"]])


@pytest.mark.skipif(shutil.which("node") is None, reason="node is needed to run the frontend snapshot parser")
def test_frontend_parser_accepts_exported_images(client, content, tmp_path):
    ref = upload(client, PNG).json()
    doc_id = client.post("/api/articles", json=draft(ref["markdown"])).json()["doc_id"]
    client.post(f"/api/articles/{doc_id}/publish", json=draft(f"text\n\n{ref['markdown']}", base_revision=1))

    content.release()

    result = subprocess.run(["node", "scripts/check-snapshot.ts", str(content.checkout(tmp_path / "snapshot"))], cwd=FRONTEND, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr


def test_export_includes_images_of_the_profile_intro(client, content):
    ref = upload(client, PNG).json()
    profile_with_intro(client, f"hello\n\n{ref['markdown']}")

    content.release()

    assert content.images() == [ref["id"]]


@pytest.mark.skipif(shutil.which("node") is None, reason="node is needed to run the frontend snapshot parser")
def test_export_includes_the_avatar_as_the_frontend_reads_it(client, content, tmp_path):
    image_id = upload(client, PNG).json()["id"]
    assert put_avatar(client, image_id).status_code == 200

    content.release()

    assert content.images() == [image_id]
    command = ["node", "scripts/check-snapshot.ts", str(content.checkout(tmp_path / "snapshot")), "--profile"]
    result = subprocess.run(command, cwd=FRONTEND, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert json.loads(result.stdout.splitlines()[1])["avatar"] == f"images/{image_id}"


@pytest.mark.skipif(shutil.which("node") is None, reason="node is needed to run the frontend snapshot parser")
def test_export_includes_project_covers_as_the_frontend_reads_them(client, content, tmp_path):
    image_id = upload(client, PNG).json()["id"]
    assert put_project_cover(client, image_id).status_code == 200

    content.release()

    assert content.images() == [image_id]
    command = ["node", "scripts/check-snapshot.ts", str(content.checkout(tmp_path / "snapshot")), "--profile"]
    result = subprocess.run(command, cwd=FRONTEND, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert [p.get("cover") for p in json.loads(result.stdout.splitlines()[1])["projects"]] == [None, f"images/{image_id}"]


def test_export_fails_without_writing_when_an_image_is_missing(client, content):
    # Publishing checks the images exist, so remove one behind its back.
    head = content.api.head()
    missing = upload(client, PNG).json()["id"]
    doc_id = client.post("/api/articles", json=draft("x")).json()["doc_id"]
    client.post(f"/api/articles/{doc_id}/publish", json=draft(f"![](images/{missing})", base_revision=1))
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM image_data WHERE image_id = :id"), {"id": missing})
        conn.execute(text("DELETE FROM images WHERE id = :id"), {"id": missing})

    with pytest.raises(ExportError, match=missing):
        content.release()
    assert content.api.head() == head


def test_publishing_an_article_whose_image_is_missing_is_rejected(client):
    image_id = upload(client, PNG).json()["id"]
    doc_id = client.post("/api/articles", json=draft("x")).json()["doc_id"]
    body = f"![a](images/{image_id}) ![b](images/{'0' * 64}.webp)"
    r = client.post(f"/api/articles/{doc_id}/publish", json={"base_revision": 1, **draft(body)})
    assert r.status_code == 422
    assert f"{'0' * 64}.webp" in r.text and image_id not in r.text
    ok = client.post(f"/api/articles/{doc_id}/publish", json={"base_revision": 1, **draft(f"![a](images/{image_id})")})
    assert ok.status_code == 201


def listing(client):
    r = client.get("/api/images")
    assert r.status_code == 200, r.text
    return {image["id"]: image for image in r.json()}


def places(client, image_id):
    return [(a["doc_id"], a["places"]) for a in listing(client)[image_id]["articles"]]


def test_list_says_which_article_texts_use_an_image(client):
    ref = upload(client, PNG).json()
    doc_id = client.post("/api/articles", json=draft(ref["markdown"], title="標題")).json()["doc_id"]
    image = listing(client)[ref["id"]]
    assert image["articles"] == [{"doc_id": doc_id, "title": "標題", "state": "draft", "places": ["draft"]}]
    assert (image["profile"], image["delete_after"]) == ([], None)
    assert image["byte_size"] == len(client.get(f"/api/images/{ref['id']}").content)

    client.post(f"/api/articles/{doc_id}/publish", json=draft(ref["markdown"], base_revision=1))
    assert places(client, ref["id"]) == [(doc_id, ["draft", "published"])]

    client.put(f"/api/articles/{doc_id}/draft", json=draft("removed", base_revision=2, title="新標題"))
    assert places(client, ref["id"]) == [(doc_id, ["snapshot", "published"])]
    assert listing(client)[ref["id"]]["articles"][0]["title"] == "新標題"


def test_list_finds_images_only_a_snapshot_or_only_a_published_version_has(client):
    snapshot, published = upload(client, PNG).json(), upload(client, JPEG).json()
    first = client.post("/api/articles", json=draft(snapshot["markdown"])).json()["doc_id"]
    client.put(f"/api/articles/{first}/draft", json=draft("removed", base_revision=1))
    second = client.post("/api/articles", json=draft(published["markdown"])).json()["doc_id"]
    client.post(f"/api/articles/{second}/publish", json=draft(published["markdown"], base_revision=1))
    # A new editing cycle: its snapshot is taken from the draft that no longer has the image.
    client.put(f"/api/articles/{second}/draft", json=draft("removed", base_revision=2))
    client.post(f"/api/articles/{second}/publish", json=draft("removed", base_revision=3))
    assert places(client, published["id"]) == [(second, ["published"])]
    assert places(client, snapshot["id"]) == [(first, ["snapshot"])]


def test_list_keeps_articles_pending_deletion(client):
    ref = upload(client, PNG).json()
    doc_id = client.post("/api/articles", json=draft(ref["markdown"])).json()["doc_id"]
    client.delete(f"/api/articles/{doc_id}")
    [article] = listing(client)[ref["id"]]["articles"]
    assert (article["doc_id"], article["state"]) == (doc_id, "pending_deletion")


def test_list_names_every_article_sharing_an_image(client):
    ref = upload(client, PNG).json()
    ids = [client.post("/api/articles", json=draft(ref["markdown"])).json()["doc_id"] for _ in range(2)]
    assert places(client, ref["id"]) == [(doc_id, ["draft"]) for doc_id in sorted(ids)]


def test_list_says_when_the_profile_uses_an_image(client):
    ref = upload(client, PNG).json()
    profile_with_intro(client, ref["markdown"])
    assert listing(client)[ref["id"]]["profile"] == ["intro"]
    save_profile(client, now={"text": ref["markdown"]})
    assert listing(client)[ref["id"]]["profile"] == ["intro", "now"]
    assert put_avatar(client, ref["id"]).status_code == 200
    assert put_project_cover(client, ref["id"]).status_code == 200
    image = listing(client)[ref["id"]]
    assert (image["profile"], image["articles"], image["delete_after"]) == (["intro", "now", "avatar", "project"], [], None)


def test_list_gives_an_unused_image_its_deletion_date(client):
    image_id = upload(client, PNG).json()["id"]
    set_unreferenced_since(image_id, 3)
    image = listing(client)[image_id]
    assert (image["articles"], image["profile"]) == ([], [])
    left = datetime.fromisoformat(image["delete_after"]) - datetime.now(UTC)
    assert timedelta(days=3, hours=23) < left <= timedelta(days=4)


def test_list_has_no_date_until_garbage_collection_notices_an_image_is_unused(client):
    ref = upload(client, PNG).json()
    profile_with_intro(client, ref["markdown"])
    profile_with_intro(client, "no image")
    image = listing(client)[ref["id"]]
    assert (image["articles"], image["profile"], image["delete_after"]) == ([], [], None)
    gc()
    assert listing(client)[ref["id"]]["delete_after"] is not None


def test_list_does_not_count_an_image_mentioned_in_code(client):
    ref = upload(client, PNG).json()
    client.post("/api/articles", json=draft(f"```md\n{ref['markdown']}\n```"))
    assert listing(client)[ref["id"]]["articles"] == []


def test_list_is_newest_first_then_by_id(client):
    ids = [upload(client, encode("PNG", color=c)).json()["id"] for c in ("red", "green", "blue")]
    with engine.begin() as conn:
        conn.execute(text("UPDATE images SET created_at = '2026-01-02' WHERE id = :id"), {"id": ids[0]})
        conn.execute(text("UPDATE images SET created_at = '2026-01-01' WHERE id <> :id"), {"id": ids[0]})
    assert [image["id"] for image in client.get("/api/images").json()] == [ids[0], *sorted(ids[1:])]
