"""Refuses a request body before it fills the host's memory or disk."""

from fastapi import HTTPException, status
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from blog import auth, images

# A character of the password takes at most 12 bytes as JSON, as an escaped surrogate pair.
SIGN_IN_BYTES = 12 * auth.MAX_PASSWORD_LENGTH + 1024
# An image and the multipart form around it. A draft is far smaller.
MAX_BYTES = images.MAX_BYTES + 1024 * 1024


class BodyLimit:
    """Counts what arrives, as Content-Length may be missing."""

    def __init__(self, app: ASGIApp, open_paths: frozenset[str]):
        self.app = app
        # What anyone can send without signing in gets the smaller limit.
        self.open_paths = open_paths

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        limit = SIGN_IN_BYTES if scope["path"] in self.open_paths else MAX_BYTES
        received = 0

        async def limited() -> Message:
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > limit:
                # FastAPI answers this while it reads the body, so the other middleware still logs it and adds its headers.
                raise HTTPException(
                    status.HTTP_413_CONTENT_TOO_LARGE, f"the request is too large; images are limited to {images.MAX_BYTES // (1024 * 1024)} MB"
                )
            return message

        await self.app(scope, limited, send)
