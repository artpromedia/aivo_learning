import os

from fastapi import APIRouter

# Mounted under `/api/curriculum` in main.py for the public-API surface,
# and ALSO mounted at root (no prefix) so k8s probes can hit `/health`
# without authenticating.
router = APIRouter()
root_router = APIRouter()


def build_sha() -> str | None:
    """N-10a: the commit this image was built from (docker/Dockerfile.python-service
    sets GIT_SHA from the GIT_COMMIT build arg), or None outside an image."""
    return os.environ.get("GIT_SHA") or os.environ.get("GIT_COMMIT") or None


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "curriculum-svc", "sha": build_sha()}


@root_router.get("/health", include_in_schema=False)
def root_health() -> dict:
    return {"status": "ok", "service": "curriculum-svc", "sha": build_sha()}


@root_router.get("/healthz", include_in_schema=False)
def root_healthz() -> dict:
    return {"status": "ok", "service": "curriculum-svc", "sha": build_sha()}
