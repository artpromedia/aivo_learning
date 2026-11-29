import os

from fastapi import APIRouter

from ..prompts.versions import PROMPT_VERSIONS

router = APIRouter(prefix="/api/ai", tags=["health"])

# Root-level router exposed for k8s liveness/readiness/startup probes that
# hit /health (without the /api/ai prefix).
root_router = APIRouter(tags=["health"])


def build_sha() -> str | None:
    """N-10a: the commit this image was built from (docker/Dockerfile.python-service
    sets GIT_SHA from the GIT_COMMIT build arg), or None outside an image.
    scripts/e2e/staging-release-verify.mjs compares it with the candidate."""
    return os.environ.get("GIT_SHA") or os.environ.get("GIT_COMMIT") or None


@router.get("/health")
async def health():
    return {"status": "ok", "service": "ai-svc", "sha": build_sha()}


@root_router.get("/health")
async def health_root():
    return {"status": "ok", "service": "ai-svc", "sha": build_sha()}


def _llm_readiness() -> dict:
    """Model-provider readiness: which provider keys are configured, which
    models the safety circuit-breaker currently has disabled, and the prompt
    versions in service. Deliberately does NOT make a live LLM call — a probe
    that spends tokens per scrape is a cost bug — but a keyless pod now
    reports degraded instead of a static ok while every generation 503s.
    """
    from ..services.llm_gateway import MODEL_PRIORITY
    from ..services.moderation_client import is_model_disabled

    providers = {
        "anthropic": bool(os.environ.get("ANTHROPIC_API_KEY")),
        "gemini": bool(os.environ.get("GEMINI_API_KEY")),
        "openai": bool(os.environ.get("OPENAI_API_KEY")),
    }
    disabled = [m for m in MODEL_PRIORITY if is_model_disabled(m)]
    any_key = any(providers.values())
    all_disabled = len(disabled) == len(MODEL_PRIORITY)
    status = "ok" if any_key and not all_disabled else "degraded"
    return {
        "status": status,
        "service": "ai-svc",
        "providersConfigured": providers,
        "modelPriority": MODEL_PRIORITY,
        "circuitBreakerDisabled": disabled,
        "promptVersions": PROMPT_VERSIONS,
        "mockMode": os.environ.get("AI_MOCK") == "1",
    }


@router.get("/health/llm")
async def health_llm():
    return _llm_readiness()


@root_router.get("/health/llm")
async def health_llm_root():
    return _llm_readiness()
