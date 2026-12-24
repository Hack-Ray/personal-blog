import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from enum import StrEnum

from sqlalchemy import delete as sql_delete
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload
from ulid import ULID

from blog import images, url_policy
from blog.models import Article, ArticleState, ArticleUrl, DraftSnapshot, PublishedVersion, RetiredDocId, Series, Tag, Topic, WorkingDraft

PENDING_DELETION_RETENTION = timedelta(days=30)
SNAPSHOT_INTERVAL = timedelta(minutes=10)
SNAPSHOT_BIG_CHANGE = 500
SNAPSHOT_LIMIT = 50
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
SLUG_MAX_LENGTH = 80
# /posts/page/<n>/ is the article list.
RESERVED_SLUGS = frozenset({"page"})
# Arbitrary key for pg_advisory_xact_lock, distinct from the other LOCK_KEYs.
SLUG_LOCK_KEY = 0x736C_7567


@dataclass(frozen=True)
class Taxon:
    slug: str
    name: str


@dataclass(frozen=True)
class DraftContent:
    title: str
    topic: Taxon
    markdown: str
    tags: list[Taxon] = field(default_factory=list)
    # "" means the public site derives one from the Markdown.
    excerpt: str = ""
    # An image id the Markdown references; None means its first image.
    cover: str | None = None
    series: Taxon | None = None

    @classmethod
    def of(cls, d: WorkingDraft, **changes) -> "DraftContent":
        return cls(
            **{
                "title": d.title,
                "topic": Taxon(d.topic.slug, d.topic.name),
                "tags": [Taxon(t.slug, t.name) for t in d.tags],
                "markdown": d.markdown,
                "excerpt": d.excerpt,
                "cover": d.cover,
                "series": Taxon(d.series.slug, d.series.name) if d.series else None,
                **changes,
            }
        )


class Action(StrEnum):
    EDIT = "edit"
    PUBLISH = "publish"
    ARCHIVE = "archive"
    DELETE = "delete"
    RESTORE = "restore"
    PURGE = "purge"


S = ArticleState
LIVE = frozenset({S.DRAFT, S.PUBLISHED, S.ARCHIVED})

# Baseline 7.1-7.4. Each action lists the states it may start from.
ALLOWED_FROM: dict[Action, frozenset[ArticleState]] = {
    Action.EDIT: LIVE,
    Action.PUBLISH: LIVE,
    Action.ARCHIVE: frozenset({S.PUBLISHED}),
    Action.DELETE: LIVE,
    Action.RESTORE: frozenset({S.PENDING_DELETION}),
    Action.PURGE: frozenset({S.PENDING_DELETION}),
}


class ArticleNotFound(Exception):
    pass


class RevisionConflict(Exception):
    def __init__(self, current_revision: int):
        super().__init__(f"draft is at revision {current_revision}")
        self.current_revision = current_revision


class NotPublishable(Exception):
    pass


class SnapshotNotFound(Exception):
    pass


class InvalidSlug(Exception):
    pass


class SlugTaken(Exception):
    def __init__(self, slug: str, suggestion: str):
        super().__init__(f"slug {slug} is used by another article")
        self.suggestion = suggestion


class InvalidTransition(Exception):
    def __init__(self, action: Action, state: ArticleState):
        super().__init__(f"cannot {action} an article that is {state}")
        self.state = state


def _get_or_create[T: (Topic, Tag, Series)](session: Session, model: type[T], taxa: list[Taxon]) -> list[T]:
    """The name last saved for a slug wins, everywhere the slug is used (BE-003, BE-013).
    Returns the rows in the order of `taxa`, which must not repeat a slug."""
    if not taxa:
        return []
    # Two saves with the same tags in another order would each wait for a row the other has locked.
    stmt = insert(model).values([{"slug": t.slug, "name": t.name} for t in sorted(taxa, key=lambda t: t.slug)])
    stmt = stmt.on_conflict_do_update(index_elements=["slug"], set_={"name": stmt.excluded.name}).returning(model)
    rows = {row.slug: row for row in session.scalars(stmt, execution_options={"populate_existing": True})}
    return [rows[t.slug] for t in taxa]


def _apply(session: Session, draft: WorkingDraft, content: DraftContent) -> None:
    # Before the draft changes: taxa.py locks a taxon and then the drafts that use it.
    [topic] = _get_or_create(session, Topic, [content.topic])
    tags = _get_or_create(session, Tag, list({t.slug: t for t in content.tags}.values()))
    series = _get_or_create(session, Series, [content.series])[0] if content.series else None
    draft.title = content.title
    draft.markdown = content.markdown
    draft.topic = topic
    draft.tags = tags
    draft.excerpt = content.excerpt
    draft.cover = content.cover
    draft.series = series
    draft.updated_at = func.now()
    images.mark_referenced(session, images.refs(content.markdown))


def _locked(session: Session, doc_id: str, action: Action) -> Article:
    """Every write takes the article row lock first, which serializes all
    changes to one article."""
    article = session.scalars(select(Article).where(Article.doc_id == doc_id).with_for_update()).one_or_none()
    if article is None:
        raise ArticleNotFound(doc_id)
    if article.state not in ALLOWED_FROM[action]:
        raise InvalidTransition(action, article.state)
    return article


def _locked_draft(session: Session, doc_id: str, action: Action, base_revision: int) -> WorkingDraft:
    draft = _locked(session, doc_id, action).draft
    if draft.revision != base_revision:
        raise RevisionConflict(draft.revision)
    return draft


def _new_doc_id(session: Session) -> str:
    while True:
        doc_id = str(ULID())
        if session.get(RetiredDocId, doc_id) is None:
            return doc_id


def create_article(session: Session, content: DraftContent) -> WorkingDraft:
    article = Article(doc_id=_new_doc_id(session), state=S.DRAFT)
    draft = WorkingDraft(article=article, revision=1)
    _apply(session, draft, content)
    session.add(article)
    session.commit()
    return draft


def get_article(session: Session, doc_id: str) -> Article:
    article = session.scalars(select(Article).where(Article.doc_id == doc_id)).one_or_none()
    if article is None:
        raise ArticleNotFound(doc_id)
    return article


def list_articles(session: Session, state: ArticleState | None = None) -> list[Article]:
    draft = selectinload(Article.draft)
    query = select(Article).options(draft.selectinload(WorkingDraft.topic), draft.selectinload(WorkingDraft.series)).order_by(Article.created_at.desc())
    if state is not None:
        query = query.where(Article.state == state)
    return list(session.scalars(query))


@dataclass(frozen=True)
class FirstPublication:
    doc_id: str
    title: str
    published_at: datetime


def first_published_between(session: Session, start: datetime, end: datetime) -> list[FirstPublication]:
    """Articles published for the first time from `start` up to `end`, oldest first, without those in the bin."""
    rows = session.execute(
        select(Article.doc_id, WorkingDraft.title, Article.first_published_at)
        .join(Article.draft)
        .where(Article.first_published_at >= start, Article.first_published_at < end, Article.state != ArticleState.PENDING_DELETION)
        .order_by(Article.first_published_at)
    )
    return [FirstPublication(*row) for row in rows]


def _snapshot_before_overwrite(session: Session, draft: WorkingDraft, new_markdown: str, *, always: bool) -> None:
    """Keeps the Markdown an Auto Save is about to replace (Baseline 6.2):
    the first change of an editing cycle, then at most one per 10 minutes,
    plus any single change of 500 characters or more, or always."""
    old = draft.markdown
    if old == new_markdown or not old.strip():
        return
    last = session.scalars(select(DraftSnapshot).where(DraftSnapshot.article_id == draft.article_id).order_by(DraftSnapshot.id.desc()).limit(1)).first()
    if last is not None and last.markdown == old:
        return
    due = last is None or datetime.now(UTC) - last.created_at >= SNAPSHOT_INTERVAL
    big = abs(len(new_markdown) - len(old)) >= SNAPSHOT_BIG_CHANGE
    if not (always or due or big):
        return
    session.add(DraftSnapshot(article_id=draft.article_id, revision=draft.revision, markdown=old))
    session.flush()
    keep = select(DraftSnapshot.id).where(DraftSnapshot.article_id == draft.article_id).order_by(DraftSnapshot.id.desc()).limit(SNAPSHOT_LIMIT)
    session.execute(sql_delete(DraftSnapshot).where(DraftSnapshot.article_id == draft.article_id, DraftSnapshot.id.not_in(keep)))


def save_draft(session: Session, doc_id: str, base_revision: int, content: DraftContent) -> WorkingDraft:
    """Auto Save. Rejects a save based on any revision but the current one."""
    return _save(session, _locked_draft(session, doc_id, Action.EDIT, base_revision), content)


def _save(session: Session, draft: WorkingDraft, content: DraftContent, *, always_snapshot: bool = False) -> WorkingDraft:
    _snapshot_before_overwrite(session, draft, content.markdown, always=always_snapshot)
    _apply(session, draft, content)
    draft.revision += 1
    session.commit()
    return draft


def publish(session: Session, doc_id: str, base_revision: int, content: DraftContent) -> PublishedVersion:
    """Saves the content the author is looking at and copies it into a new
    PublishedVersion in one transaction. Bumping the revision makes any Auto
    Save still in flight from before the publish fail with RevisionConflict.
    Publishing an archived article republishes it under the same doc_id."""
    if not content.title.strip() or not content.markdown.strip():
        raise NotPublishable("title and markdown must not be empty")
    refs = images.refs(content.markdown)
    if content.cover is not None and content.cover not in refs:
        raise NotPublishable("the cover must be an image the article contains")
    if gone := images.missing(session, refs):
        raise NotPublishable(f"images not found: {', '.join(sorted(gone))}")
    if bad := url_policy.blocked(content.markdown):
        raise NotPublishable(f"links or images not allowed: {', '.join(bad)}")
    draft = _locked_draft(session, doc_id, Action.PUBLISH, base_revision)
    _apply(session, draft, content)
    draft.revision += 1
    draft.article.state = S.PUBLISHED
    if draft.article.first_published_at is None:
        # now() is the transaction start, so this equals the version's published_at.
        draft.article.first_published_at = func.now()
    latest = session.scalar(select(func.max(PublishedVersion.version)).where(PublishedVersion.article_id == draft.article_id))
    version = PublishedVersion(
        article_id=draft.article_id,
        version=(latest or 0) + 1,
        title=draft.title,
        topic=draft.topic,
        tags=list(draft.tags),
        markdown=draft.markdown,
        excerpt=draft.excerpt,
        cover=draft.cover,
        series=draft.series,
    )
    session.add(version)
    # The new version is durable once this commits, which ends the editing
    # cycle; its snapshots are no longer needed (Baseline 6.2).
    session.execute(sql_delete(DraftSnapshot).where(DraftSnapshot.article_id == draft.article_id))
    session.commit()
    return version


def latest_published(session: Session, doc_id: str) -> PublishedVersion | None:
    """What the next export would put on the site, or None before the first publish."""
    article = get_article(session, doc_id)
    query = select(PublishedVersion).where(PublishedVersion.article_id == article.id).order_by(PublishedVersion.version.desc()).limit(1)
    return session.scalars(query).one_or_none()


def list_snapshots(session: Session, doc_id: str) -> list[DraftSnapshot]:
    article = get_article(session, doc_id)
    return list(session.scalars(select(DraftSnapshot).where(DraftSnapshot.article_id == article.id).order_by(DraftSnapshot.id.desc())))


def restore_snapshot(session: Session, doc_id: str, snapshot_id: int, base_revision: int) -> WorkingDraft:
    """Writes a snapshot's Markdown back through Auto Save. The content it
    replaces is always snapshotted first, so the restore can be undone."""
    draft = _locked_draft(session, doc_id, Action.EDIT, base_revision)
    snapshot = session.get(DraftSnapshot, snapshot_id)
    if snapshot is None or snapshot.article_id != draft.article_id:
        raise SnapshotNotFound(snapshot_id)
    return _save(session, draft, DraftContent.of(draft, markdown=snapshot.markdown), always_snapshot=True)


def set_pinned(session: Session, doc_id: str, pinned: bool) -> Article:
    """Takes effect on the site at the next export, like any other change."""
    article = _locked(session, doc_id, Action.EDIT)
    if pinned != (article.pinned_at is not None):
        article.pinned_at = func.now() if pinned else None
    session.commit()
    session.refresh(article)
    return article


def _check_slug(slug: str) -> None:
    if len(slug) > SLUG_MAX_LENGTH or not SLUG.fullmatch(slug):
        raise InvalidSlug(f"a slug is up to {SLUG_MAX_LENGTH} lowercase letters, digits and single hyphens")
    if slug in RESERVED_SLUGS:
        raise InvalidSlug(f"{slug} is reserved")


def lock_slugs(session: Session) -> None:
    """Makes slug claims and the recording of exported URLs wait for each other
    until the transaction ends. Take it before any row lock: recording an export
    locks article rows through its foreign keys."""
    session.execute(select(func.pg_advisory_xact_lock(SLUG_LOCK_KEY)))


def _taken(session: Session, slug: str, article_id: int) -> bool:
    """Another article's current slug, or a URL another article was exported under."""
    current = select(Article.id).where(Article.slug == slug, Article.id != article_id)
    exported = select(ArticleUrl.article_id).where(ArticleUrl.segment == slug, ArticleUrl.article_id != article_id)
    return session.scalar(select(current.exists() | exported.exists()))


def _suggest(session: Session, slug: str, article_id: int) -> str:
    n = 2
    while True:
        suffix = f"-{n}"
        candidate = slug[: SLUG_MAX_LENGTH - len(suffix)].rstrip("-") + suffix
        if not _taken(session, candidate, article_id):
            return candidate
        n += 1


def set_slug(session: Session, doc_id: str, slug: str | None) -> Article:
    """None returns the article to its doc_id URL. Takes effect on the site at
    the next export, where every URL it was exported under becomes a redirect."""
    lock_slugs(session)
    article = _locked(session, doc_id, Action.EDIT)
    if slug is not None and slug != article.slug:
        _check_slug(slug)
        if _taken(session, slug, article.id):
            raise SlugTaken(slug, _suggest(session, slug, article.id))
    article.slug = slug
    try:
        session.commit()
    except IntegrityError:
        # Another article took the slug after the check above.
        session.rollback()
        raise SlugTaken(slug, _suggest(session, slug, article.id)) from None
    return article


def archive(session: Session, doc_id: str) -> Article:
    article = _locked(session, doc_id, Action.ARCHIVE)
    article.state = S.ARCHIVED
    session.commit()
    return article


def delete(session: Session, doc_id: str) -> Article:
    """Moves the article to Pending Deletion, keeping everything restore needs."""
    article = _locked(session, doc_id, Action.DELETE)
    article.state_before_deletion = article.state
    article.state = S.PENDING_DELETION
    article.deleted_at = func.now()
    session.commit()
    return article


def restore(session: Session, doc_id: str) -> Article:
    article = _locked(session, doc_id, Action.RESTORE)
    article.state = article.state_before_deletion
    article.state_before_deletion = None
    article.deleted_at = None
    session.commit()
    return article


def _purge(session: Session, article: Article) -> None:
    session.add(RetiredDocId(doc_id=article.doc_id))
    session.delete(article)


def purge(session: Session, doc_id: str) -> None:
    """Permanently deletes a pending-deletion article before its 30 days end."""
    _purge(session, _locked(session, doc_id, Action.PURGE))
    session.commit()


def purge_expired(session: Session, now: datetime) -> list[str]:
    """Permanently deletes articles pending deletion for 30 days or more.
    Safe to run any number of times; blog.maintenance runs it (PUB-005)."""
    expired = session.scalars(
        select(Article).where(Article.state == S.PENDING_DELETION, Article.deleted_at <= now - PENDING_DELETION_RETENTION).with_for_update(skip_locked=True)
    ).all()
    doc_ids = [a.doc_id for a in expired]
    for article in expired:
        _purge(session, article)
    session.commit()
    return doc_ids
