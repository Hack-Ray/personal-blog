"""Images uploaded from the editor (Baseline 5.2, 8.1, 8.3)."""

import hashlib
import io
from dataclasses import dataclass
from datetime import datetime, timedelta
from functools import cache
from typing import Literal, get_args

from PIL import Image as Pillow
from PIL import ImageOps, ImageSequence
from sqlalchemy import func, literal, select, text, union_all, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, aliased

from blog.markdown import parser
from blog.models import Article, ArticleState, DraftSnapshot, Image, ImageData, Profile, PublishedVersion, WorkingDraft

MAX_BYTES = 10 * 1024 * 1024
# Twice the 720px article column, so screenshots stay sharp on HiDPI screens (BE-014).
MAX_WIDTH = 1440
WEBP_QUALITY = 85
# Decoding holds every pixel in memory: about 4 bytes each, so 40M pixels is
# 160 MB. An animation's frames are all decoded, so they share one budget.
MAX_PIXELS = 40_000_000
MAX_FRAMES = 300
Pillow.MAX_IMAGE_PIXELS = MAX_PIXELS
GRACE = timedelta(days=7)

# Detected from the bytes, never from the client's filename or header.
SIGNATURES: list[tuple[bytes, int, str, str]] = [
    (b"\x89PNG\r\n\x1a\n", 0, "png", "image/png"),
    (b"\xff\xd8\xff", 0, "jpg", "image/jpeg"),
    (b"GIF87a", 0, "gif", "image/gif"),
    (b"GIF89a", 0, "gif", "image/gif"),
    (b"WEBP", 8, "webp", "image/webp"),
]
FORMATS = ("PNG", "JPEG", "GIF", "WEBP")

MARKDOWN = parser()
# An image id never needs percent-encoding, which took a quarter of each parse.
MARKDOWN.normalizeLink = lambda url: url


class UnsupportedImage(Exception):
    pass


class ImageTooLarge(Exception):
    pass


def _sniff(data: bytes) -> tuple[str, str]:
    for magic, offset, ext, content_type in SIGNATURES:
        if data[offset : offset + len(magic)] == magic and (ext != "webp" or data[:4] == b"RIFF"):
            return ext, content_type
    raise UnsupportedImage("only PNG, JPEG, GIF and WebP images are accepted")


def _fit(frame: Pillow.Image) -> Pillow.Image:
    if frame.mode.startswith("I;16"):
        # convert() cuts 16-bit greys off at 255, which turns nearly all of them white.
        frame = frame.point(lambda grey: grey / 256).convert("L")
    frame = frame.convert("RGBA" if frame.has_transparency_data else "RGB")
    if frame.width > MAX_WIDTH:
        frame = frame.resize((MAX_WIDTH, max(1, round(frame.height * MAX_WIDTH / frame.width))), Pillow.Resampling.LANCZOS)
    return frame


def _too_many_pixels() -> ImageTooLarge:
    return ImageTooLarge(f"images are limited to {MAX_PIXELS // 1_000_000} million pixels, counting every frame")


def _to_webp(data: bytes) -> bytes:
    """Shrinks to MAX_WIDTH and re-encodes as WebP, keeping animation.

    Re-encoding also drops EXIF metadata such as a photo's GPS location."""
    try:
        # Without this list Pillow tries all its decoders on a file that only starts like one of these.
        with Pillow.open(io.BytesIO(data), formats=FORMATS) as im:
            # A multi-picture JPEG (MPO) is a photo plus extra pictures such as
            # a preview or depth map; only the photo is kept.
            animated = getattr(im, "is_animated", False) and im.format != "MPO"
            frames = im.n_frames if animated else 1
            if frames > MAX_FRAMES:
                raise ImageTooLarge(f"animations are limited to {MAX_FRAMES} frames")
            if im.width * im.height * frames > MAX_PIXELS:
                raise _too_many_pixels()
            out = io.BytesIO()
            if animated:
                first, frames, durations = im.size, [], []
                for frame in ImageSequence.Iterator(im):
                    # A GIF frame can grow the canvas past the size checked above.
                    if frame.size != first:
                        raise UnsupportedImage("every frame of an animation must be the same size")
                    frames.append(_fit(frame))
                    durations.append(frame.info.get("duration", 100))
                frames[0].save(
                    out,
                    "WEBP",
                    save_all=True,
                    append_images=frames[1:],
                    duration=durations,
                    loop=im.info.get("loop", 0),
                    quality=WEBP_QUALITY,
                )
            else:
                _fit(ImageOps.exif_transpose(im)).save(out, "WEBP", quality=WEBP_QUALITY)
            return out.getvalue()
    except Pillow.DecompressionBombError as e:
        raise _too_many_pixels() from e
    except (OSError, SyntaxError, ValueError) as e:
        raise UnsupportedImage("the image could not be read") from e


def store(session: Session, data: bytes) -> Image:
    """Stores an upload as WebP. Uploading the same bytes again returns the same image."""
    if len(data) > MAX_BYTES:
        raise ImageTooLarge(f"images are limited to {MAX_BYTES // (1024 * 1024)} MB")
    _sniff(data)
    data, content_type = _to_webp(data), "image/webp"
    image_id = f"{hashlib.sha256(data).hexdigest()}.webp"
    inserted = session.execute(
        insert(Image).values(id=image_id, content_type=content_type, byte_size=len(data)).on_conflict_do_nothing(index_elements=["id"]).returning(Image.id)
    ).scalar()
    if inserted:
        session.add(ImageData(image_id=image_id, data=data))
    else:
        # The 7 days start again, or cleanup could delete it before the author saves the text that uses it.
        session.execute(update(Image).where(Image.id == image_id, Image.unreferenced_since.is_not(None)).values(unreferenced_since=func.now()))
    session.commit()
    return session.get_one(Image, image_id)


def load(session: Session, image_id: str) -> tuple[Image, bytes] | None:
    row = session.execute(select(Image, ImageData.data).join(ImageData, ImageData.image_id == Image.id).where(Image.id == image_id)).one_or_none()
    return (row[0], row[1]) if row else None


def refs(markdown: str) -> set[str]:
    inline = (child for token in MARKDOWN.parse(markdown) for child in token.children or [])
    srcs = (str(t.attrGet("src")) for t in inline if t.type == "image")
    return {src.removeprefix("images/") for src in srcs if src.startswith("images/")}


def missing(session: Session, ids: set[str]) -> set[str]:
    """The ids that are not stored."""
    return ids - set(session.scalars(select(Image.id).where(Image.id.in_(ids)))) if ids else set()


def mark_referenced(session: Session, ids: set[str]) -> None:
    """Called whenever a draft or the profile is written, so an image's grace period starts
    no earlier than the last time something pointed at it."""
    if ids:
        session.execute(update(Image).where(Image.id.in_(ids)).values(unreferenced_since=None))


Place = Literal["draft", "snapshot", "published"]
ProfilePart = Literal["intro", "now", "avatar", "project"]


@dataclass(frozen=True)
class ArticleReference:
    doc_id: str
    title: str
    """The Working Draft's title, even when only an older text has the image."""
    state: ArticleState
    places: tuple[Place, ...]


@dataclass(frozen=True)
class References:
    articles: tuple[ArticleReference, ...]
    profile: tuple[ProfilePart, ...]


@dataclass(frozen=True)
class ImageUsage:
    id: str
    byte_size: int
    created_at: datetime
    articles: tuple[ArticleReference, ...]
    profile: tuple[ProfilePart, ...]
    delete_after: datetime | None
    """None for a used image, and for an unused one whose grace period garbage collection has not started."""


def references(session: Session) -> dict[str, References]:
    """What points at each image: every Working Draft, Draft Snapshot and retained Published
    Version, and the profile's intro, now section, avatar and project covers. Garbage collection keeps exactly these ids.
    """

    def source(place: Place, model: type[WorkingDraft | DraftSnapshot | PublishedVersion]):
        draft = aliased(WorkingDraft)
        return (
            select(Article.doc_id, Article.state, draft.title, literal(place).label("place"), model.markdown)
            .select_from(model)
            .join(Article, Article.id == model.article_id)
            .outerjoin(draft, draft.article_id == Article.id)
        )

    # A draft usually matches its latest Published Version, so equal Markdown is parsed once.
    parse = cache(refs)
    articles: dict[str, dict[str, tuple[str, ArticleState, set[Place]]]] = {}
    # One statement, so a purge cannot fall between reading the texts and their articles.
    texts = union_all(source("draft", WorkingDraft), source("snapshot", DraftSnapshot), source("published", PublishedVersion))
    for doc_id, state, title, place, markdown in session.execute(texts):
        for image_id in parse(markdown):
            articles.setdefault(image_id, {}).setdefault(doc_id, (title or "", state, set()))[2].add(place)

    content = Profile.content
    intro, now, avatar, projects = session.execute(
        select(content["intro"].astext, content["now"]["text"].astext, content["avatar"].astext, content["projects"])
    ).one()
    parts: dict[ProfilePart, set[str]] = {
        "intro": parse(intro or ""),
        "now": parse(now or ""),
        "avatar": {avatar} if avatar else set(),
        "project": {p["cover"] for p in projects if "cover" in p},
    }

    return {
        image_id: References(
            articles=tuple(
                ArticleReference(doc_id, title, state, tuple(p for p in get_args(Place) if p in places))
                for doc_id, (title, state, places) in sorted(articles.get(image_id, {}).items())
            ),
            profile=tuple(part for part, ids in parts.items() if image_id in ids),
        )
        for image_id in articles.keys() | set().union(*parts.values())
    }


def usage(session: Session) -> list[ImageUsage]:
    """Every stored image with what uses it, newest first."""
    found = references(session)
    unused = References(articles=(), profile=())
    rows = session.execute(select(Image.id, Image.byte_size, Image.created_at, Image.unreferenced_since).order_by(Image.created_at.desc(), Image.id))
    return [
        ImageUsage(
            id=image_id,
            byte_size=byte_size,
            created_at=created_at,
            articles=found.get(image_id, unused).articles,
            profile=found.get(image_id, unused).profile,
            delete_after=since + GRACE if since and image_id not in found else None,
        )
        for image_id, byte_size, created_at, since in rows
    ]


def collect_garbage(session: Session, now: datetime) -> list[str]:
    """Deletes images with no reference for at least 7 days (Baseline 8.3).

    `references` says what counts; articles pending deletion keep their draft, snapshots and
    versions, so their images survive the 30-day restore window. The share locks stop drafts from
    gaining a reference between the scan and the delete. Safe to run any number of times.
    """
    session.execute(text("LOCK TABLE working_drafts, draft_snapshots, published_versions, profile IN SHARE MODE"))
    referenced = set(references(session))

    session.execute(update(Image).where(Image.id.in_(referenced)).values(unreferenced_since=None))
    session.execute(update(Image).where(Image.id.not_in(referenced), Image.unreferenced_since.is_(None)).values(unreferenced_since=now))
    expired = list(session.scalars(select(Image.id).where(Image.id.not_in(referenced), Image.unreferenced_since <= now - GRACE)))
    if expired:
        session.execute(Image.__table__.delete().where(Image.id.in_(expired)))
    session.commit()
    return sorted(expired)
