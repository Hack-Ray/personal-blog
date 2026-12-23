from datetime import UTC, date, datetime

import pytest
from sqlalchemy import update

from blog import articles
from blog.db import SessionLocal
from blog.models import Article, SearchDay, TrafficDay

DECEMBER = {"start": "2026-12-01T00:00:00+08:00", "end": "2027-01-01T00:00:00+08:00"}


def publish(title, first_published_at):
    draft = articles.DraftContent(title=title, topic=articles.Taxon("backend", "Backend"), markdown="body")
    with SessionLocal() as s:
        doc_id = articles.create_article(s, draft).article.doc_id
        articles.publish(s, doc_id, 1, draft)
        s.execute(update(Article).where(Article.doc_id == doc_id).values(first_published_at=first_published_at))
        s.commit()
    return doc_id


def test_a_month_holds_the_articles_first_published_in_the_authors_time_zone(client):
    publish("last minute of November", datetime(2026, 11, 30, 15, 59, tzinfo=UTC))
    first = publish("first minute of December", datetime(2026, 11, 30, 16, 0, tzinfo=UTC))
    second = publish("last minute of December", datetime(2026, 12, 31, 15, 59, tzinfo=UTC))
    publish("first minute of January", datetime(2026, 12, 31, 16, 0, tzinfo=UTC))
    binned = publish("deleted", datetime(2026, 12, 10, tzinfo=UTC))
    client.delete(f"/api/articles/{binned}")
    client.post("/api/articles", json={"title": "draft", "topic": {"slug": "backend", "name": "Backend"}})

    found = client.get("/api/review", params=DECEMBER).json()["articles"]
    assert [(a["doc_id"], a["title"]) for a in found] == [(first, "first minute of December"), (second, "last minute of December")]


def test_traffic_and_searches_cover_the_days_of_the_month(client):
    with SessionLocal() as s:
        for day, views in ((date(2026, 11, 30), 1), (date(2026, 12, 1), 10), (date(2026, 12, 31), 100), (date(2027, 1, 1), 1000)):
            s.add(TrafficDay(day=day, requests=views, cached_requests=0, bytes=0, cached_bytes=0, page_views=views, visitors=1, fetched_at=datetime.now(UTC)))
            s.add(SearchDay(day=day, dimension="page", key="https://example.com/a/", clicks=views, impressions=views, position=1))
        s.commit()
    analytics = client.get("/api/review", params=DECEMBER).json()["analytics"]
    assert (analytics["start"], analytics["end"]) == ("2026-12-01", "2026-12-31")
    assert analytics["traffic_totals"]["page_views"] == 110
    assert [(p["key"], p["clicks"]) for p in analytics["top_pages"]] == [("https://example.com/a/", 110)]


@pytest.mark.parametrize(
    "period",
    [
        {"start": DECEMBER["end"], "end": DECEMBER["start"]},
        {"start": DECEMBER["start"], "end": DECEMBER["start"]},
        {"start": "2020-01-01T00:00:00Z", "end": "2026-01-01T00:00:00Z"},
        {"start": "2026-12-01T00:00:00", "end": "2027-01-01T00:00:00"},
        {},
    ],
)
def test_a_period_needs_a_time_zone_and_at_most_a_year(client, period):
    assert client.get("/api/review", params=period).status_code == 422
