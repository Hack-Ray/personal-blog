"""The About page profile, a single row exported as profile.json."""

from datetime import UTC, datetime
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from blog import images, url_policy
from blog.models import Profile

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Line = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Paragraph = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Tag = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
ImageId = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}\.[a-z]+$", max_length=80)]
Url = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^(https://|mailto:)\S+$", max_length=2000)]


class Link(BaseModel):
    label: Title
    url: Url


class Experience(BaseModel):
    role: Title
    organization: Line = ""
    period: Line = ""
    description: Paragraph = ""


class Project(BaseModel):
    name: Title
    url: Url | None = None
    description: Paragraph = ""
    # One line on the hardest problem solved and what came of it.
    outcome: Line = ""
    demo: Url | None = None
    source: Url | None = None
    # The id of an uploaded image.
    cover: ImageId | None = None
    tags: list[Tag] = Field(default=[], max_length=20)


# Same default as DEFAULT_PROFILE in frontend/src/content/parse.ts.
DEFAULT_SITE_TITLE = "Personal Blog"


class Site(BaseModel):
    """The name and description in page titles, the site header and the RSS feed, and the footer text."""

    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    # "" shows the default "© <year> <name>" on the public site.
    footer: Line = ""
    # Other spellings of the title, for search engines only.
    aliases: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]] = Field(default=[], max_length=10)


def _allowed_urls(markdown: str) -> str:
    if bad := url_policy.blocked(markdown):
        raise ValueError(f"links or images not allowed: {', '.join(bad)}")
    return markdown


class Now(BaseModel):
    """What the author is working on or using these days."""

    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
    # Set by save() when the text changes; a client's value is ignored.
    updated_at: AwareDatetime | None = None

    _text_urls_allowed = field_validator("text")(_allowed_urls)


class ProfileContent(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    headline: Line = ""
    location: Line = ""
    # The id of an uploaded image; None shows the site icon on the public site.
    avatar: ImageId | None = None
    intro: Annotated[str, StringConstraints(strip_whitespace=True, max_length=20000)] = ""
    # None leaves the section out of the About page.
    now: Now | None = None
    links: list[Link] = Field(default=[], max_length=50)
    experience: list[Experience] = Field(default=[], max_length=50)
    projects: list[Project] = Field(default=[], max_length=50)
    # Rows saved before the site fields existed have no "site" key and read as the default.
    site: Site = Field(default_factory=lambda: Site(title=DEFAULT_SITE_TITLE))

    _intro_urls_allowed = field_validator("intro")(_allowed_urls)

    @property
    def image_ids(self) -> set[str]:
        now = images.refs(self.now.text) if self.now else set()
        covers = {p.cover for p in self.projects if p.cover}
        return images.refs(self.intro) | now | covers | ({self.avatar} if self.avatar else set())

    def public(self) -> dict:
        return self.model_dump(mode="json", exclude_none=True)


class ProfileConflict(Exception):
    def __init__(self, current_revision: int):
        super().__init__(f"profile is at revision {current_revision}")
        self.current_revision = current_revision


class MissingImages(Exception):
    pass


def get(session: Session) -> Profile:
    return session.get_one(Profile, 1)


def save(session: Session, revision: int, content: ProfileContent) -> Profile:
    """Rejects a save based on any revision but the current one."""
    row = session.scalars(select(Profile).where(Profile.id == 1).with_for_update()).one()
    if row.revision != revision:
        raise ProfileConflict(row.revision)
    # Every release exports the profile, so a missing image would fail them all.
    if gone := images.missing(session, content.image_ids):
        raise MissingImages(f"images not found: {', '.join(sorted(gone))}")
    if content.now:
        before = ProfileContent.model_validate(row.content).now
        unchanged = before is not None and before.text == content.now.text
        content.now.updated_at = before.updated_at if unchanged else datetime.now(UTC)
    row.content = content.public()
    row.revision += 1
    row.updated_at = func.now()
    images.mark_referenced(session, content.image_ids)
    session.commit()
    session.refresh(row)
    return row
