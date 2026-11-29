import os

from fastapi import APIRouter

router = APIRouter()


def build_sha() -> str | None:
    """N-10a: the commit this image was built from (docker/Dockerfile.python-service
    sets GIT_SHA from the GIT_COMMIT build arg), or None outside an image."""
    return os.environ.get("GIT_SHA") or os.environ.get("GIT_COMMIT") or None


@router.get("/health")
async def health():
    return {"status": "healthy", "service": "brain-svc", "sha": build_sha()}
