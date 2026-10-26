import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ._observability import add_observability
from .agent.tiering import assert_agent_tiers_self_hosted
from .certification.verify import verify_agentic_boot
from .error_envelopes import install_error_envelope_handlers
from .routes.baseline_images import router as baseline_images_router
from .routes.baseline_presentation import router as baseline_presentation_router
from .routes.brain_generate import router as brain_generate_router
from .routes.budget_admin import router as budget_admin_router
from .routes.curriculum import router as curriculum_router
from .routes.generate import router as generate_router
from .routes.health import root_router as health_root_router, router as health_router
from .routes.homework import router as homework_router
from .routes.iep_agent import router as iep_agent_router
from .routes.multimodal import router as multimodal_router
from .routes.planning_assistant import router as planning_assistant_router
from .routes.routing_admin import router as routing_admin_router
from .routes.speech_buddy import router as speech_buddy_router
from .routes.speech_buddy_dsar import router as speech_buddy_dsar_router
from .routes.term_syllabus import router as term_syllabus_router
from .routes.transcribe import router as transcribe_router
from .routes.tutor_agent import router as tutor_agent_router
from .services.capacity_context import VerifiedCapacityContextMiddleware

app = FastAPI(
    title="AIVO AI Service",
    description="LLM Gateway + Content Generation + Tutor Chat + Homework Helper",
    version="1.1.0",
)

app.add_middleware(VerifiedCapacityContextMiddleware)

# Structured request logging + /metrics for Prometheus scrape (Supp A).
add_observability(app, "ai-svc")

# Ad-hoc error paths answer the frozen ApiErrorEnvelope contract (GL-A9-3).
install_error_envelope_handlers(app)


def _parse_cors_origins() -> list[str]:
    """Parse the ``CORS_ORIGINS`` env var into an explicit allow-list.

    Mirrors the Node services (see services/identity-svc/src/index.ts).
    Production fails closed (no wildcard); dev defaults to localhost.
    """
    raw = os.environ.get("CORS_ORIGINS", "").strip()
    if raw:
        return [s.strip() for s in raw.split(",") if s.strip()]
    if os.environ.get("NODE_ENV") == "production" or os.environ.get("ENV") == "production":
        return []
    return [
        "http://localhost:3000",
        "http://localhost:5000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5000",
    ]


app.add_middleware(
    CORSMiddleware,
    allow_origins=_parse_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def assert_llm_keys_configured(env: dict[str, str] | None = None) -> None:
    """Fail fast when production boots without any LLM provider key.

    This service exists to call an LLM; a keyless production boot means every
    generate / tutor-chat / homework call 503s — hours of silent learner-facing
    failure instead of one loud rollout failure. Mirrors the speech stack's
    enforce-real-providers-in-production behaviour. Keys arrive via the
    aivo-common-env secret (see infra/helm/aivo-service/values-*.yaml).
    AIVO_ALLOW_KEYLESS_AI=1 is the explicit opt-out for keyless demo topologies.
    """
    e = env if env is not None else dict(os.environ)
    is_prod = e.get("NODE_ENV") == "production" or e.get("ENV") == "production"
    if not is_prod:
        return
    if any(e.get(k) for k in ("ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY")):
        return
    if e.get("AIVO_ALLOW_KEYLESS_AI", "").strip().lower() in {"1", "true"}:
        return
    raise RuntimeError(
        "ai-svc booted in production with no LLM provider key set "
        "(ANTHROPIC_API_KEY / GEMINI_API_KEY / OPENAI_API_KEY). Every generation "
        "route would 503. Add the key(s) to the aivo-common-env secret, or set "
        "AIVO_ALLOW_KEYLESS_AI=1 to run keyless intentionally."
    )


def assert_no_mock_provider_in_production(env: dict[str, str] | None = None) -> None:
    """Fail fast when production boots with AI_MOCK set.

    AI_MOCK short-circuits the IEP-draft route to a canned payload for the
    offline smoke gate and local compose stacks. Test providers are a dev/test
    tool only — a production pod silently serving mock drafts would be a
    correctness incident nobody sees in dashboards. Same explicit opt-out as
    the keyless guard for intentionally-degraded demo topologies.
    """
    e = env if env is not None else dict(os.environ)
    is_prod = e.get("NODE_ENV") == "production" or e.get("ENV") == "production"
    if not is_prod or e.get("AI_MOCK") != "1":
        return
    if e.get("AIVO_ALLOW_KEYLESS_AI", "").strip().lower() in {"1", "true"}:
        return
    raise RuntimeError(
        "ai-svc booted in production with AI_MOCK=1. Mock providers are "
        "dev/test-only; unset AI_MOCK, or set AIVO_ALLOW_KEYLESS_AI=1 for an "
        "intentionally keyless demo topology."
    )


def assert_lesson_generation_chain_self_hosted(env: dict[str, str] | None = None) -> None:
    """Fail fast when the lesson-generation model chain names a hosted model.

    BX03: content generation (lesson / practice) is self-hosted only — the
    chain `AIVO_LESSON_GENERATION_MODEL_CHAIN` may contain AIVO-family ids
    exclusively, in EVERY environment. A hosted id here is never a routing
    instruction: a pod that booted with one would be one code path away from
    sending learner-derived curriculum prompts to a third-party vendor, so
    the misconfiguration is refused at boot, not discovered in traffic.
    There is deliberately no opt-out env for this guard.
    """
    from .services.self_hosted_route import hosted_entries_in_lesson_chain

    hosted = hosted_entries_in_lesson_chain(env)
    if hosted:
        raise RuntimeError(
            "ai-svc refused to boot: AIVO_LESSON_GENERATION_MODEL_CHAIN contains "
            f"non-self-hosted model id(s) {hosted!r}. Lesson generation never uses a "
            "hosted vendor (BX03); list AIVO-family ids (aivo-*) only."
        )


#: The flag whose PRESENCE proves the aivo-enterprise-flags ConfigMap mounted.
GUARDRAIL_FLAG_ENV = "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS"
_FLAG_TRUTHY = frozenset({"1", "true", "yes", "on"})
_FLAG_FALSY = frozenset({"0", "false", "no", "off"})


def assert_guardrail_flags_configured(env: dict[str, str] | None = None) -> None:
    """Fail fast when a production/staging pod booted without the flags map.

    IX03: the responsible-AI guardrail plane is gated by
    AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS, which arrives ONLY through the
    aivo-enterprise-flags ConfigMap (infra/k8s/base/enterprise/
    feature-flags-configmap.yaml, envFrom'd by values-<env>-ai-svc.yaml).
    Its consumers (services/responsible_ai_client.responsible_ai_enabled)
    resolve an ABSENT value as OFF, so a pod that never received the map
    used to serve every child-facing reply with the guardrail plane silently
    disabled. Presence of the key is the mount proof (the same trick
    admin-svc /ready uses with AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE).

    Rule, in production OR staging (NODE_ENV / ENV): the key must be present
    and boolean-shaped. An explicit falsy value ("false", "0", "no", "off") is
    a legal operator kill-switch and boots. Unlike the older asserts above
    (production-only), this guard also binds in staging so the rehearsal
    environment refuses the same misconfiguration production would.
    There is deliberately no opt-out env for this guard.
    """
    e = env if env is not None else dict(os.environ)
    prod_like = {e.get("NODE_ENV"), e.get("ENV")} & {"production", "staging"}
    if not prod_like:
        return
    raw = e.get(GUARDRAIL_FLAG_ENV)
    if raw is None or not raw.strip():
        raise RuntimeError(
            f"ai-svc refused to boot: {GUARDRAIL_FLAG_ENV} is not set in a "
            "production/staging pod, so the aivo-enterprise-flags ConfigMap never "
            "mounted and the responsible-AI guardrail plane would run silently OFF. "
            "Mount the map via envFrom (infra/helm/aivo-service/values-<env>-ai-svc.yaml); "
            'an explicit "false" is the operator kill-switch.'
        )
    normalized = raw.strip().lower()
    if normalized not in _FLAG_TRUTHY and normalized not in _FLAG_FALSY:
        raise RuntimeError(
            f"ai-svc refused to boot: {GUARDRAIL_FLAG_ENV}={raw!r} is not a boolean "
            "(expected one of true/false/1/0/yes/no/on/off). An unparseable kill-switch "
            "fails closed at boot instead of guessing."
        )


assert_llm_keys_configured()
assert_no_mock_provider_in_production()
assert_lesson_generation_chain_self_hosted()
assert_guardrail_flags_configured()
# BX08 item 7: agent and planning tiers run only on AIVO's own models. A hosted
# AIVO_AGENT_MODELS_* override refuses to boot (agent/tiering.py) in the guard's
# own production-like env (AIVO_ENV/APP_ENV/ENVIRONMENT/NODE_ENV/DEPLOY_ENV =
# production|prod) AND wherever the guardrail check above binds (NODE_ENV/ENV =
# production|staging), so staging refuses what production refuses. The second
# binding is handed to the guard as a production-like AIVO_ENV on a copy of the
# env, for this boot judgement only: tier_chain's call-time rule is unchanged
# (dev/test warn and drop the entry).
assert_agent_tiers_self_hosted(
    {**os.environ, "AIVO_ENV": "production"}
    if {os.environ.get("NODE_ENV"), os.environ.get("ENV")} & {"production", "staging"}
    else None
)
# Agentic-mode certification gate: when AIVO_FEATURE_TUTOR_AGENTIC_MODE is
# enabled, the deploy must mount a sealed agent-eval scorecard whose
# aiSvcImageDigest matches THIS image (AGENT_IMAGE_DIGEST) and whose per-tutor
# status is "passed" for every tutor in AGENT_ENABLED_TUTORS. Production/
# staging refuses to boot on any mismatch; dev logs and disables the flag.
# No-op while the flag is off. See docs/quality/agent-certification.md.
verify_agentic_boot()

app.include_router(health_router)
app.include_router(health_root_router)
app.include_router(generate_router)
app.include_router(brain_generate_router)
app.include_router(tutor_agent_router)
app.include_router(planning_assistant_router)
app.include_router(iep_agent_router)
app.include_router(homework_router)
app.include_router(transcribe_router)
app.include_router(curriculum_router)
app.include_router(term_syllabus_router)
app.include_router(speech_buddy_router)
app.include_router(speech_buddy_dsar_router)
app.include_router(budget_admin_router)
# ADR 0024: dual-model routing status + the human review queue (internal auth).
app.include_router(routing_admin_router)
app.include_router(baseline_images_router)
app.include_router(baseline_presentation_router)
app.include_router(multimodal_router)
