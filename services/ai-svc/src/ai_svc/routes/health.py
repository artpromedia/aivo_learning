import os

from fastapi import APIRouter

from ..prompts.versions import PROMPT_VERSIONS

router = APIRouter(prefix="/api/ai", tags=["health"])

# Root-level router exposed for k8s liveness/readiness/startup probes that
# hit /health (without the /api/ai prefix).
root_router = APIRouter(tags=["health"])


@router.get("/health")
async def health():
    return {"status": "ok", "service": "ai-svc"}


@root_router.get("/health")
async def health_root():
    return {"status": "ok", "service": "ai-svc"}


def _llm_readiness() -> dict:
    """Model-provider readiness: which provider keys are configured, which
    models the safety circuit-breaker currently has disabled, and the prompt
    versions in service. Deliberately does NOT make a live LLM call — a probe
    that spends tokens per scrape is a cost bug — but a keyless pod now
    reports degraded instead of a static ok while every generation 503s.
    """
    from ..services import inference_policy
    from ..services.llm_gateway import model_priority
    from ..services.moderation_client import is_model_disabled

    chain = model_priority()
    disabled = [m for m in chain if is_model_disabled(m)]
    all_disabled = len(disabled) == len(chain)
    posture = inference_policy.posture()
    if inference_policy.self_hosted_only():
        # B08: readiness is the self-hosted plane being configured; vendor
        # keys are not a readiness signal (they are a boot failure).
        ready = bool(posture["gatewayConfigured"]) and not posture["aiKilled"]
        providers: dict[str, bool] = {"selfHosted": bool(posture["gatewayConfigured"])}
    else:
        providers = {
            "anthropic": bool(os.environ.get("ANTHROPIC_API_KEY")),
            "gemini": bool(os.environ.get("GEMINI_API_KEY")),
            "openai": bool(os.environ.get("OPENAI_API_KEY")),
        }
        ready = any(providers.values())
    status = "ok" if ready and not all_disabled else "degraded"
    return {
        "status": status,
        "service": "ai-svc",
        "providersConfigured": providers,
        "modelPriority": chain,
        "inference": posture,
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
