import os

from fastapi import APIRouter

from mastery_svc import config

router = APIRouter()


def build_sha() -> str | None:
    """N-10a: the commit this image was built from (docker/Dockerfile.python-service
    sets GIT_SHA from the GIT_COMMIT build arg), or None outside an image."""
    return os.environ.get("GIT_SHA") or os.environ.get("GIT_COMMIT") or None


@router.get("/health")
def health() -> dict:
    return {
        "status": "healthy",
        "service": "mastery-svc",
        "sha": build_sha(),
        "model_version": config.MODEL_VERSION,
        "model_enabled": config.mastery_model_enabled(),
    }
