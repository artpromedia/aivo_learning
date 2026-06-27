from fastapi import APIRouter

# Mounted under `/api/curriculum` in main.py for the public-API surface,
# and ALSO mounted at root (no prefix) so k8s probes can hit `/health`
# without authenticating.
router = APIRouter()
root_router = APIRouter()


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "curriculum-svc"}


@root_router.get("/health", include_in_schema=False)
def root_health() -> dict:
    return {"status": "ok", "service": "curriculum-svc"}


@root_router.get("/healthz", include_in_schema=False)
def root_healthz() -> dict:
    return {"status": "ok", "service": "curriculum-svc"}
