import json

import pytest

from blog import auth, body_limit
from tests.conftest import ADMIN_PASSWORD


def test_a_long_sign_in_body_is_refused(anon):
    r = anon.post("/api/session", content=b"a" * (body_limit.SIGN_IN_BYTES + 1), headers={"content-type": "application/json"})
    assert r.status_code == 413
    assert "Content-Security-Policy" in r.headers


def test_the_limit_does_not_rely_on_content_length(anon):
    r = anon.post("/api/session", content=(b"a" * 1024 for _ in range(100)), headers={"content-type": "application/json"})
    assert r.status_code == 413


def test_the_longest_password_fits_however_it_is_escaped(anon):
    body = json.dumps({"password": "😀" * auth.MAX_PASSWORD_LENGTH})
    assert anon.post("/api/session", content=body, headers={"content-type": "application/json"}).status_code == 401
    assert anon.post("/api/session", json={"password": ADMIN_PASSWORD}).status_code == 204


@pytest.mark.parametrize("kind", ["json", "multipart"])
def test_a_signed_in_request_is_limited_too(client, kind):
    big = b"a" * (body_limit.MAX_BYTES + 1)
    r = (
        client.post("/api/images", files={"file": ("x.png", big)})
        if kind == "multipart"
        else client.post("/api/articles", content=big, headers={"content-type": "application/json"})
    )
    assert r.status_code == 413
    assert "10 MB" in r.json()["detail"]


def test_without_a_sign_in_the_body_is_not_judged(anon):
    assert anon.post("/api/articles", content=b"a" * (body_limit.MAX_BYTES + 1)).status_code == 401
