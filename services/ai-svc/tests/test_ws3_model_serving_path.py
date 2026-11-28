"""WS3 (Model Serving Path) verification suite.

Covers all 10 WS3 requirements:
  1. Mandatory consent check (missing learner_ref refused; unauthorized
     hosted_allowed=True refused; allow-listed caller_service emits audit event).
  2. Serving-ceiling preflight short-circuits owned plane in < 200ms (no 5s wait)
     and stays in exact parity with model_serving_svc.serving_ceiling.SIGNED_CEILINGS.
  3. Explicit tenant allow-list (unset/empty => False), per-tenant cutover
     (AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS), and lesson-generation exclusion.
  4. TTS startup config validation (TTSConfigurationError when owned lacks aivo-tts
     or gateway URL; passes when bound; main.py startup hook verified).
  5. Owned role split config (ml/model-registry/owned-role-split.json + loader)
     and Helm values-*-ai-svc.yaml lesson-generation chain check (no hosted model IDs).
  6. Omni-Edu acquisition unblocking (omni-edu-9b.json & omni-edu-27b.json +
     scripts/ml/verify-omni-edu-acquisition.py --validate-schema vs --strict).
  7. Serving plane preparation (dual-model-pools.yaml topologySpreadConstraints
     across topology.kubernetes.io/zone, shadow-to-canary binding template,
     and OWNER_EVAL_CHECKLIST.md).
  8. Anthropic fallback retirement plan & cutover proof.
  9. Owned speech route (separate_owned_asr_tts) Dockerfile.media-worker &
     values-staging-media-worker.yaml.
 10. Dead MODEL_PRIORITY / VISION_MODEL_PRIORITY legacy path isolation.
"""

from __future__ import annotations

import ast
import asyncio
import json
import subprocess
import sys
import time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
import yaml

from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.services import llm_gateway as gateway, moderation_client
from ai_svc.services.anthropic_fallback import (
    anthropic_fallback_config,
    is_lesson_generation_purpose,
)
from ai_svc.services.owned_role_split import (
    is_hosted_model_id,
    load_owned_role_split,
    validate_lesson_generation_chain,
)
from ai_svc.services.serving_ceiling_preflight import (
    OWNED_SERVING_CEILINGS,
    chain_refused_by_ceiling,
    model_refused_by_ceiling,
)
from ai_svc.speech_buddy.tts import (
    TTSConfigurationError,
    validate_tts_startup_config,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
MODEL = "anthropic/claude-sonnet-4-6"
TEXT = "Try drawing two circles. What do you notice?"


def _vendor_reply(content: str = TEXT):
    return SimpleNamespace(
        id="msg_test_1",
        model="claude-sonnet-4-6",
        content=[SimpleNamespace(type="text", text=content)],
        stop_reason="end_turn",
        stop_details=None,
        usage=SimpleNamespace(input_tokens=100, output_tokens=20),
    )


@pytest.fixture
def ws3_bridge(monkeypatch):
    from ai_svc.services import third_party_ai_permission as permissions

    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "true")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_MODEL", MODEL)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only-secret")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", "tenant-a,tenant-b")
    monkeypatch.delenv("AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS", raising=False)
    monkeypatch.delenv("AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES", raising=False)
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS", "5")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS", "5")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-tutor,aivo-reasoner")
    monkeypatch.setenv("AIVO_LESSON_GENERATION_MODEL_CHAIN", "aivo-tutor,aivo-reasoner")
    monkeypatch.setenv("AIVO_DUAL_MODEL_ROLLOUT_STAGE", "internal_eval")

    vendor = AsyncMock(return_value=_vendor_reply())
    ledger = SimpleNamespace(check=AsyncMock(), record=AsyncMock())
    receipts = Mock(return_value="receipt-ws3")
    perm = AsyncMock(return_value=True)
    monkeypatch.setattr(gateway, "_anthropic_fallback_messages", vendor)
    monkeypatch.setattr(gateway, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway.hosted_reservations, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway, "emit_routing_receipt", receipts)
    monkeypatch.setattr(moderation_client, "is_model_disabled", lambda _m: False)
    monkeypatch.setattr(permissions, "has_third_party_ai_permission", perm)
    return SimpleNamespace(vendor=vendor, ledger=ledger, receipts=receipts, perm=perm)


# ── WS3 #1: Mandatory consent check & restricted hosted_allowed=True bypass ───


@pytest.mark.asyncio
async def test_ws3_1_missing_learner_ref_refuses_hosted_routing(ws3_bridge):
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref=None,
        is_synthetic=False,
    )
    with pytest.raises(SelfHostedUnavailable) as exc:
        await gateway.generate_completion(
            "Teach.", "Explain fractions.", tenant_id="tenant-a", routing=routing
        )
    assert exc.value.attempted[-1]["outcome"] == "third_party_ai_learner_ref_missing"
    ws3_bridge.vendor.assert_not_awaited()
    ws3_bridge.perm.assert_not_awaited()


@pytest.mark.asyncio
async def test_ws3_1_missing_learner_ref_refused_even_with_hosted_allowed_true(
    ws3_bridge, monkeypatch
):
    monkeypatch.setenv("AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES", "brain-svc")
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="   ",
        is_synthetic=False,
        caller_service="brain-svc",
    )
    with pytest.raises(SelfHostedUnavailable) as exc:
        await gateway.generate_completion(
            "Teach.",
            "Explain fractions.",
            tenant_id="tenant-a",
            routing=routing,
            hosted_allowed=True,
        )
    assert exc.value.attempted[-1]["outcome"] == "third_party_ai_learner_ref_missing"
    ws3_bridge.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_ws3_1_unauthorized_hosted_allowed_true_bypass_refused(ws3_bridge, caplog):
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="learner-1",
        caller_service="untrusted-caller",
    )
    with (
        caplog.at_level("WARNING", logger="ai-svc.llm_gateway"),
        pytest.raises(SelfHostedUnavailable) as exc,
    ):
        await gateway.generate_completion(
            "Teach.",
            "Explain fractions.",
            tenant_id="tenant-a",
            routing=routing,
            hosted_allowed=True,
        )
    assert exc.value.attempted[-1]["outcome"] == "third_party_ai_bypass_unauthorized"
    ws3_bridge.vendor.assert_not_awaited()
    assert any("hosted_consent_bypass_denied" in r.message for r in caplog.records)


@pytest.mark.asyncio
async def test_ws3_1_allowlisted_service_identity_emits_audit_event(
    ws3_bridge, monkeypatch, caplog
):
    monkeypatch.setenv("AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES", "brain-svc,tutor-svc")
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="learner-1",
        caller_service="brain-svc",
    )
    with caplog.at_level("INFO", logger="ai-svc.llm_gateway"):
        result = await gateway.generate_completion(
            "Teach.",
            "Explain fractions.",
            tenant_id="tenant-a",
            routing=routing,
            hosted_allowed=True,
        )
    assert result["provider"] == "anthropic"
    ws3_bridge.perm.assert_not_awaited()
    audit_events = [
        json.loads(r.message)
        for r in caplog.records
        if "hosted_consent_bypass_authorized" in r.message
    ]
    assert len(audit_events) == 1
    assert audit_events[0]["service"] == "brain-svc"
    assert audit_events[0]["task_type"] == "tutor_conversation"
    assert audit_events[0]["tenant_id"] in {"tenant-a"} or str(
        audit_events[0]["tenant_id"]
    ).startswith("id:")


# ── WS3 #2: Short-circuit owned plane on serving ceiling (< 200ms, no 5s wait)


@pytest.mark.asyncio
async def test_ws3_2_serving_ceiling_short_circuits_without_5s_timeout(
    ws3_bridge, monkeypatch
):
    async def hanging_owned(*_args, **_kwargs):
        await asyncio.sleep(10)
        raise AssertionError("owned plane must not be invoked when ceiling refuses")

    owned_mock = AsyncMock(side_effect=hanging_owned)
    monkeypatch.setattr(gateway, "generate_completion_self_hosted", owned_mock)

    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="learner-1",
        is_synthetic=False,
    )
    t0 = time.monotonic()
    result = await gateway.generate_completion(
        "Teach.", "Explain circles.", tenant_id="tenant-a", routing=routing
    )
    elapsed_ms = (time.monotonic() - t0) * 1000.0

    assert elapsed_ms < 200.0, f"short-circuit took {elapsed_ms:.1f}ms (expected < 200ms)"
    owned_mock.assert_not_awaited()
    assert result["provider"] == "anthropic"
    route = ws3_bridge.receipts.call_args.kwargs["route"]
    assert route[:2] == [
        {
            "model": "aivo-tutor",
            "outcome": "self_hosted_fell_back",
            "reason": "serving_ceiling_refused",
        },
        {
            "model": "aivo-reasoner",
            "outcome": "self_hosted_fell_back",
            "reason": "serving_ceiling_refused",
        },
    ]


@pytest.mark.asyncio
async def test_ws3_2_synthetic_traffic_is_not_short_circuited_at_shadow(
    ws3_bridge, monkeypatch
):
    owned_result = {"content": "Owned synthetic answer", "model": "aivo-tutor", "self_hosted": True}
    owned_mock = AsyncMock(return_value=owned_result)
    monkeypatch.setattr(gateway, "generate_completion_self_hosted", owned_mock)

    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        is_synthetic=True,
    )
    result = await gateway.generate_completion(
        "Teach.", "Synthetic eval prompt.", tenant_id="tenant-a", routing=routing
    )
    assert result is owned_result
    owned_mock.assert_awaited_once()
    ws3_bridge.vendor.assert_not_awaited()


def test_ws3_2_ceiling_preflight_matches_model_serving_svc_signed_ceilings():
    """Twin-literal drift guard: ai-svc's preflight ceilings MUST match
    model-serving-svc's signed ceilings exactly."""
    ms_src = REPO_ROOT / "services" / "model-serving-svc" / "src"
    if str(ms_src) not in sys.path:
        sys.path.insert(0, str(ms_src))
    from model_serving_svc import serving_ceiling as plane_ceiling

    plane_tuples = {
        (c.model_id, c.name, c.max_stage, c.allowed_data_classes)
        for c in plane_ceiling.SIGNED_CEILINGS
    }
    preflight_tuples = {
        (c.model_id, c.name, c.max_stage, c.allowed_data_classes)
        for c in OWNED_SERVING_CEILINGS
    }
    assert preflight_tuples == plane_tuples
    assert model_refused_by_ceiling("aivo-tutor", traffic_data_class="real_learner") is True
    assert model_refused_by_ceiling("aivo-tutor", traffic_data_class="synthetic", stage="shadow") is False
    assert model_refused_by_ceiling("aivo-tutor", traffic_data_class="synthetic", stage="canary") is True
    assert chain_refused_by_ceiling(["aivo-tutor", "aivo-reasoner"], traffic_data_class="real_learner") is not None


# ── WS3 #3 & #8: Explicit allow-list, per-tenant cutover, lesson exclusion ───


def test_ws3_3_unset_or_empty_allowlist_denies_all_tenants():
    base = {
        "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
        "AIVO_ANTHROPIC_FALLBACK_MODEL": MODEL,
        "ANTHROPIC_API_KEY": "test-secret",
    }
    cfg_unset = anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, base)
    assert cfg_unset is not None
    assert cfg_unset.allows("tenant-a") is False
    assert cfg_unset.allows("demo") is False

    cfg_empty = anthropic_fallback_config(
        gateway.COST_PER_1K_TOKENS, {**base, "AIVO_ANTHROPIC_FALLBACK_TENANTS": " , "}
    )
    assert cfg_empty is not None
    assert cfg_empty.allows("tenant-a") is False


def test_ws3_3_explicit_allowlist_and_cutover_exclusion():
    env = {
        "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
        "AIVO_ANTHROPIC_FALLBACK_MODEL": MODEL,
        "ANTHROPIC_API_KEY": "test-secret",
        "AIVO_ANTHROPIC_FALLBACK_TENANTS": "tenant-a,tenant-b",
        "AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS": "tenant-b",
    }
    cfg = anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, env)
    assert cfg is not None
    assert cfg.allows("tenant-a") is True
    assert cfg.allows("tenant-b") is False  # cut over to owned canary
    assert cfg.allows("tenant-c") is False  # not allow-listed


@pytest.mark.parametrize(
    "purpose",
    [
        "lesson_generation",
        "lesson-generation",
        "lesson_script",
        "lesson-studio/aivo.lesson.v1/2026-11-24.1",
        "content-generation/2026-11-24.1",
        "generated_lesson",
    ],
)
def test_ws3_3_lesson_generation_purpose_always_excluded(purpose):
    assert is_lesson_generation_purpose(purpose) is True
    env = {
        "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
        "AIVO_ANTHROPIC_FALLBACK_MODEL": MODEL,
        "ANTHROPIC_API_KEY": "test-secret",
        "AIVO_ANTHROPIC_FALLBACK_TENANTS": "tenant-a",
    }
    cfg = anthropic_fallback_config(gateway.COST_PER_1K_TOKENS, env)
    assert cfg is not None
    assert cfg.allows("tenant-a", purpose=purpose) is False


@pytest.mark.asyncio
async def test_ws3_3_cutover_tenant_and_lesson_purpose_blocked_in_gateway(
    ws3_bridge, monkeypatch
):
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS", "tenant-b")
    routing = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"),
        learner_ref="learner-1",
    )
    # tenant-b is cut over -> never reaches Anthropic
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach.", "Explain circles.", tenant_id="tenant-b", routing=routing
        )
    # tenant-a with lesson_generation purpose -> never reaches Anthropic
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach.",
            "Generate a lesson.",
            tenant_id="tenant-a",
            routing=routing,
            purpose="lesson_generation",
        )
    ws3_bridge.vendor.assert_not_awaited()


# ── WS3 #4: TTS startup config validation ───────────────────────────────────


def test_ws3_4_tts_startup_validation_raises_when_owned_missing_binding():
    # Missing aivo-tts in AIVO_SELF_HOSTED_MODELS
    with pytest.raises(TTSConfigurationError, match="aivo-tts"):
        validate_tts_startup_config(
            {
                "SPEECH_BUDDY_TTS_PROVIDER": "owned",
                "AIVO_MODEL_GATEWAY_URL": "http://model-serving-svc:3000",
                "AIVO_SELF_HOSTED_MODELS": "aivo-tutor,aivo-reasoner",
            }
        )
    # Missing gateway URL
    with pytest.raises(TTSConfigurationError, match="AIVO_MODEL_GATEWAY_URL"):
        validate_tts_startup_config(
            {
                "SPEECH_BUDDY_TTS_PROVIDER": "owned",
                "AIVO_SELF_HOSTED_MODELS": "aivo-tutor,aivo-tts",
            }
        )
    # Production refuses mock and openai
    with pytest.raises(TTSConfigurationError):
        validate_tts_startup_config({"NODE_ENV": "production"})
    with pytest.raises(TTSConfigurationError):
        validate_tts_startup_config(
            {"NODE_ENV": "production", "SPEECH_BUDDY_TTS_PROVIDER": "openai", "OPENAI_API_KEY": "k"}
        )


def test_ws3_4_tts_startup_validation_passes_when_bound_or_dev_mock():
    assert validate_tts_startup_config({}) == "mock"
    assert (
        validate_tts_startup_config(
            {
                "NODE_ENV": "production",
                "SPEECH_BUDDY_TTS_PROVIDER": "owned",
                "AIVO_MODEL_GATEWAY_URL": "http://model-serving-svc:3000",
                "AIVO_SELF_HOSTED_MODELS": "aivo-tutor,aivo-reasoner,aivo-tts",
            }
        )
        == "owned"
    )


def test_ws3_4_main_calls_validate_tts_startup_config_at_boot():
    main_path = REPO_ROOT / "services" / "ai-svc" / "src" / "ai_svc" / "main.py"
    tree = ast.parse(main_path.read_text(encoding="utf-8"))
    top_level_calls = [
        node.value.func.id
        for node in tree.body
        if isinstance(node, ast.Expr)
        and isinstance(node.value, ast.Call)
        and isinstance(node.value.func, ast.Name)
    ]
    assert "validate_tts_startup_config" in top_level_calls


# ── WS3 #5: Owned role split config & Helm lesson-generation chain guard ────


def test_ws3_5_owned_role_split_declares_qwen_and_omniedu_roles():
    split = load_owned_role_split()
    assert split.decision == "D1"
    assert split.speech_route == "separate_owned_asr_tts"
    assert set(split.roles) == {
        "aivo-tutor",
        "aivo-reasoner",
        "omniedu-9b-routine-tutor",
        "omniedu-27b-deeper-teaching",
        "aivo-video",
    }
    # The video clip role never joins a text chain and never falls back to a hosted model.
    assert split.roles["aivo-video"].pool == "video-clip-reserve"
    assert "aivo-video" not in split.lesson_generation_allowed_role_ids
    assert "aivo-video" not in split.lesson_script_roles
    assert "aivo-video" not in split.tutoring_roles
    assert split.raw["taskRoleAssignments"]["explainerSceneClips"]["hostedFallbackAllowed"] is False
    assert split.roles["aivo-tutor"].upstream_model == "Qwen3.5-35B-A3B-FP8"
    assert split.roles["aivo-tutor"].pool == "default-tutoring"
    assert split.roles["aivo-reasoner"].upstream_model == "Qwen3.8-27B"
    assert split.roles["aivo-reasoner"].pool == "advanced-reasoning"
    assert split.roles["omniedu-9b-routine-tutor"].pool == "default-tutoring"
    assert split.roles["omniedu-27b-deeper-teaching"].pool == "advanced-reasoning"
    assert "aivo-tutor" in split.lesson_script_roles
    assert "aivo-tutor" in split.content_leveling_roles
    assert "omniedu-9b-routine-tutor" in split.tutoring_roles
    assert "omniedu-27b-deeper-teaching" in split.tutoring_roles

    # Cross-family review notes WS9 lineage audit open item
    cross = split.raw["taskRoleAssignments"]["crossFamilyReview"]
    assert cross["independenceVerified"] is False
    assert "WS9" in cross["note"]


def test_ws3_5_all_helm_ai_svc_values_lesson_chains_are_owned_only():
    split = load_owned_role_split()
    helm_dir = REPO_ROOT / "infra" / "helm" / "aivo-service"
    values_files = sorted(helm_dir.glob("values-*-ai-svc.yaml"))
    assert values_files, "expected values-*-ai-svc.yaml Helm overrides"

    for path in values_files:
        doc = yaml.safe_load(path.read_text(encoding="utf-8"))
        env = doc.get("env") or {}
        raw_chain = str(env.get("AIVO_LESSON_GENERATION_MODEL_CHAIN") or "").strip()
        assert raw_chain, f"{path.name} missing AIVO_LESSON_GENERATION_MODEL_CHAIN"
        chain = [m.strip() for m in raw_chain.split(",") if m.strip()]
        assert validate_lesson_generation_chain(chain, split) == [], (
            f"{path.name} lesson chain invalid: {chain}"
        )
        for model_id in chain:
            assert not is_hosted_model_id(model_id), f"hosted model {model_id} in {path.name}"

    # Verify validator rejects every hosted vendor prefix
    for hosted in ("anthropic/claude-sonnet-4-6", "openai/gpt-5.5", "gemini/gemini-3.0-pro"):
        issues = validate_lesson_generation_chain(["aivo-tutor", hosted], split)
        assert any("hosted-model-forbidden-in-lesson-chain" in i for i in issues)


# ── WS3 #6: Omni-Edu acquisition verifier ───────────────────────────────────


def test_ws3_6_omni_edu_acquisition_script_schema_vs_strict():
    script = REPO_ROOT / "scripts" / "ml" / "verify-omni-edu-acquisition.py"
    assert script.is_file()

    schema_run = subprocess.run(
        [sys.executable, str(script), "--validate-schema"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert schema_run.returncode == 0, schema_run.stdout + schema_run.stderr
    schema_report = json.loads(schema_run.stdout)
    assert schema_report["allSchemaValid"] is True
    assert schema_report["allPromotionReady"] is False
    assert len(schema_report["candidates"]) == 2
    for cand in schema_report["candidates"]:
        gate_names = {g["gate"] for g in cand["openGates"]}
        assert {
            "sourceRevisionPinning",
            "weightLicenseAndLegalReview",
            "offlineSafetensorsVerification",
            "fourReviewerLadder",
            "baseModelLineageAudit",
        } <= gate_names

    strict_run = subprocess.run(
        [sys.executable, str(script), "--strict"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert strict_run.returncode != 0, "strict mode must fail while acquisition gates are open"


# ── WS3 #7 & #9: Dual-model zone spread & media worker manifests ────────────


def test_ws3_7_dual_model_pools_split_across_zones_without_faking_placeholders():
    manifest = REPO_ROOT / "infra" / "k8s" / "model-serving" / "dual-model-pools.yaml"
    docs = list(yaml.safe_load_all(manifest.read_text(encoding="utf-8")))
    deployments = [d for d in docs if isinstance(d, dict) and d.get("kind") == "Deployment"]
    assert len(deployments) == 4
    for dep in deployments:
        constraints = dep["spec"]["template"]["spec"].get("topologySpreadConstraints") or []
        assert any(
            c.get("topologyKey") == "topology.kubernetes.io/zone" and c.get("maxSkew") == 1
            for c in constraints
        ), f"{dep['metadata']['name']} missing zone topologySpreadConstraints"

    # Placeholders remain honest (never invented)
    binding_cms = [
        d
        for d in docs
        if isinstance(d, dict)
        and d.get("kind") == "ConfigMap"
        and d["metadata"]["name"].startswith("aivo-ali-binding-")
    ]
    assert len(binding_cms) == 4
    assert all("PLACEHOLDER" in cm["data"]["deploymentId"] for cm in binding_cms)

    # Binding template & owner eval checklist exist
    template = json.loads(
        (
            REPO_ROOT
            / "docs"
            / "aivo-model-program"
            / "bindings"
            / "shadow-to-canary-binding-template.json"
        ).read_text(encoding="utf-8")
    )
    assert set(template["bindings"]) == {"aivo-tutor", "aivo-reasoner"}
    checklist = (
        REPO_ROOT / "docs" / "aivo-model-program" / "OWNER_EVAL_CHECKLIST.md"
    ).read_text(encoding="utf-8")
    for required_term in ("generated-lesson pilot", "curriculum_grounding", "pii_leakage"):
        assert required_term in checklist


def test_ws3_9_media_worker_dockerfile_and_staging_values():
    dockerfile = (REPO_ROOT / "docker" / "Dockerfile.media-worker").read_text(encoding="utf-8")
    assert "HF_HUB_OFFLINE=1" in dockerfile
    assert "TRANSFORMERS_OFFLINE=1" in dockerfile
    assert "USER appuser" in dockerfile
    assert "/healthz" in dockerfile
    assert "media_worker.py" in dockerfile

    values_path = (
        REPO_ROOT / "infra" / "helm" / "aivo-service" / "values-staging-media-worker.yaml"
    )
    values = yaml.safe_load(values_path.read_text(encoding="utf-8"))
    assert values["serviceName"] == "media-worker"
    assert values["env"]["HF_HUB_OFFLINE"] == "1"
    assert values["env"]["AIVO_SPEECH_ROUTE"] == "separate_owned_asr_tts"
    assert values["podSecurityContext"]["runAsNonRoot"] is True
    assert "aivo-tts" in values_path.read_text(encoding="utf-8")


# ── WS3 #10: Dead MODEL_PRIORITY / VISION_MODEL_PRIORITY isolation ──────────


def test_ws3_10_live_gateway_functions_are_isolated_from_legacy_model_priority():
    src = (
        REPO_ROOT / "services" / "ai-svc" / "src" / "ai_svc" / "services" / "llm_gateway.py"
    ).read_text(encoding="utf-8")
    tree = ast.parse(src)
    live_funcs = {
        "generate_completion",
        "generate_completion_self_hosted",
        "generate_chat_completion",
        "_anthropic_fallback_completion",
    }
    forbidden_names = {
        "MODEL_PRIORITY",
        "VISION_MODEL_PRIORITY",
        "_generate_completion_legacy",
        "_generate_chat_completion_legacy",
    }
    seen: set[str] = set()
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name in live_funcs:
            seen.add(node.name)
            used = {n.id for n in ast.walk(node) if isinstance(n, ast.Name)}
            overlap = used & forbidden_names
            assert not overlap, f"{node.name} must not reference legacy paths: {overlap}"
    assert seen == live_funcs
    assert getattr(gateway, "_LEGACY_CHAINS_ISOLATED", False) is True
    assert (REPO_ROOT / "docs" / "aivo-model-program" / "LEGACY_PROVIDER_AUDIT.md").is_file()
