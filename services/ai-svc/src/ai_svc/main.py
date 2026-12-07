import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ._observability import add_observability
from .agent.tiering import assert_agent_tiers_self_hosted
from .api_docs import fastapi_docs_kwargs
from .certification.verify import verify_agentic_boot
from .error_envelopes import install_error_envelope_handlers
from .routes.baseline_images import router as baseline_images_router
from .routes.baseline_presentation import router as baseline_presentation_router
from .routes.brain_generate import router as brain_generate_router
from .routes.budget_admin import router as budget_admin_router
from .routes.curriculum import router as curriculum_router
from .routes.discovery_studio import router as discovery_studio_router
from .routes.generate import router as generate_router
from .routes.health import root_router as health_root_router, router as health_router
from .routes.homework import router as homework_router
from .routes.homework_solution import router as homework_solution_router
from .routes.iep_agent import router as iep_agent_router
from .routes.lesson_overview import router as lesson_overview_router
from .routes.lesson_overview_verification import router as lesson_overview_verification_router
from .routes.lesson_video_shots import router as lesson_video_shots_router
from .routes.monitor_evaluate import router as monitor_evaluate_router
from .routes.multimodal import router as multimodal_router
from .routes.planning_assistant import router as planning_assistant_router
from .routes.redteam_review import router as redteam_review_router
from .routes.routing_admin import router as routing_admin_router
from .routes.speech_buddy import router as speech_buddy_router
from .routes.speech_buddy_dsar import router as speech_buddy_dsar_router
from .routes.speech_tts import router as speech_tts_router
from .routes.term_syllabus import router as term_syllabus_router
from .routes.transcribe import router as transcribe_router
from .routes.tutor_agent import router as tutor_agent_router
from .routes.video_clip_gates import router as video_clip_gates_router
from .routes.video_clips import router as video_clips_router
from .services.anthropic_fallback import assert_anthropic_fallback_boot_viable
from .services.capacity_context import VerifiedCapacityContextMiddleware
from .services.llm_gateway import COST_PER_1K_TOKENS
from .services.owned_first_timeout import assert_owned_first_timeouts_valid
from .speech_buddy.events import (
    assert_safety_fallback_queue_writable,
    assert_safety_queue_insert_privilege,
)
from .speech_buddy.tts import validate_tts_startup_config

app = FastAPI(
    # /docs, /redoc and /openapi.json only outside production (X11, api_docs.py).
    **fastapi_docs_kwargs(),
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
    """Require the owned inference boundary in production, not vendor keys."""
    e = env if env is not None else dict(os.environ)
    if not any(
        e.get(k, "").strip().lower() in {"production", "staging"} for k in ("NODE_ENV", "ENV")
    ):
        return
    gateway = e.get("AIVO_MODEL_GATEWAY_URL", "").strip()
    models = [m.strip() for m in e.get("AIVO_SELF_HOSTED_MODELS", "").split(",") if m.strip()]
    if not gateway or not models or any(not m.startswith("aivo-") for m in models):
        raise RuntimeError(
            "ai-svc requires AIVO_MODEL_GATEWAY_URL and an owned AIVO_SELF_HOSTED_MODELS allowlist"
        )
    if not e.get("AIVO_WORKLOAD_TOKEN_FILE", "").strip():
        raise RuntimeError(
            "ai-svc requires AIVO_WORKLOAD_TOKEN_FILE for owned inference in production/staging"
        )


def assert_no_mock_provider_in_production(env: dict[str, str] | None = None) -> None:
    """Production and staging may not serve mock drafts through a bypass."""
    e = env if env is not None else dict(os.environ)
    if (
        any(e.get(k, "").strip().lower() in {"production", "staging"} for k in ("NODE_ENV", "ENV"))
        and e.get("AI_MOCK") == "1"
    ):
        raise RuntimeError("ai-svc: AI_MOCK is development/test only")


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
# X13: a deployed pod whose Speech Buddy safety fallback directory is not
# writable refuses to boot, instead of losing a hard flag on its first write.
assert_safety_fallback_queue_writable()
# X13: ...and one whose database role may not INSERT into comms-svc's durable
# hard-flag queue (safety_hard_flag_queue) refuses to boot too.
assert_safety_queue_insert_privilege()
# BX08 item 7: agent and planning tiers run only on AIVO's own models. A hosted
# AIVO_AGENT_MODELS_* override refuses to boot (agent/tiering.py) in the guard's
# own production-like env (AIVO_ENV/APP_ENV/ENVIRONMENT/NODE_ENV/DEPLOY_ENV =
# production|prod) AND wherever the guardrail check above binds (NODE_ENV/ENV =
# production|staging), so staging refuses what production refuses. The guard
# owns both bindings; tier_chain's call-time rule is unchanged (dev/test and
# staging warn and drop the entry).
assert_agent_tiers_self_hosted()
# Agentic-mode certification gate: when AIVO_FEATURE_TUTOR_AGENTIC_MODE is
# enabled, the deploy must mount a sealed agent-eval scorecard whose
# aiSvcImageDigest matches THIS image (AGENT_IMAGE_DIGEST) and whose per-tutor
# status is "passed" for every tutor in AGENT_ENABLED_TUTORS. Production/
# staging refuses to boot on any mismatch; dev logs and disables the flag.
# No-op while the flag is off. See docs/quality/agent-certification.md.
verify_agentic_boot()
assert_anthropic_fallback_boot_viable(COST_PER_1K_TOKENS)
# Serving plan A7: the one per-surface owned-first timeout. A malformed value,
# or either of the two knobs it replaced still being set, refuses boot.
assert_owned_first_timeouts_valid()
# WS3: fail fast at boot when SPEECH_BUDDY_TTS_PROVIDER=owned lacks a bound
# aivo-tts model/gateway, or when production tries to use mock/openai TTS.
validate_tts_startup_config()

app.include_router(health_router)
app.include_router(health_root_router)
app.include_router(generate_router)
app.include_router(brain_generate_router)
app.include_router(tutor_agent_router)
app.include_router(planning_assistant_router)
app.include_router(iep_agent_router)
app.include_router(homework_router)
app.include_router(homework_solution_router)
app.include_router(transcribe_router)
app.include_router(curriculum_router)
app.include_router(term_syllabus_router)
app.include_router(speech_buddy_router)
app.include_router(speech_buddy_dsar_router)
app.include_router(speech_tts_router)
app.include_router(video_clips_router)
app.include_router(video_clip_gates_router)
app.include_router(budget_admin_router)
# ADR 0024: dual-model routing status + the human review queue (internal auth).
app.include_router(routing_admin_router)
app.include_router(baseline_images_router)
app.include_router(baseline_presentation_router)
app.include_router(discovery_studio_router)
app.include_router(redteam_review_router)
app.include_router(lesson_overview_router)
app.include_router(lesson_overview_verification_router)
app.include_router(lesson_video_shots_router)
app.include_router(multimodal_router)
app.include_router(monitor_evaluate_router)
