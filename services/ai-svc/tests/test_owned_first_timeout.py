"""Serving plan A7 / E2E-12: one owned-first timeout per surface.

The gateway tests drive ``generate_completion`` with a fake owned plane and a
fake vendor, so they prove the timeout a request actually gets, and what the
gateway does when consent or tenant listing refuses the hosted backup.
"""

import asyncio
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
import yaml

from ai_svc import _observability
from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import TASK_TYPES, RoutingSignals
from ai_svc.services import (
    anthropic_test_bridge as tb,
    llm_gateway as gateway,
    moderation_client,
    owned_first_timeout as oft,
    third_party_ai_permission as permissions,
)
from ai_svc.services.anthropic_fallback import anthropic_fallback_config

LEGACY_MODEL = "anthropic/claude-sonnet-4-6"
OWNED_RESULT = {"content": "Owned answer.", "model": "aivo-tutor", "self_hosted": True}
#: A slow owned generation: longer than the short timeouts below, far shorter
#: than the long ones, so each case shows which value the request was given.
OWNED_SECONDS = 0.15
SHORT = "0.03"
LONG = "5"


# ── the setting ───────────────────────────────────────────────────────────


def test_unset_keeps_the_previous_five_seconds_on_every_surface():
    assert oft.owned_first_timeouts({}) == dict.fromkeys(oft.SURFACES, 5.0)


def test_a_bare_number_applies_to_every_surface():
    assert oft.owned_first_timeouts({oft.ENV: "12"}) == dict.fromkeys(oft.SURFACES, 12.0)


def test_a_map_sets_named_surfaces_and_leaves_the_rest_at_the_default():
    timeouts = oft.owned_first_timeouts({oft.ENV: " tutoring=8, lesson_generation=150 ,"})
    assert timeouts == {
        "tutoring": 8.0,
        "hints": 5.0,
        "explanations": 5.0,
        "lesson_generation": 150.0,
        "other": 5.0,
    }


@pytest.mark.parametrize(
    "value",
    [
        "nan",
        "inf",
        "0",
        "-1",
        "601",
        "soon",
        "tutoring=abc",
        "tutoring=0",
        "tutoring=601",
        "tutoring",
        "tutoring=5,7",
        "homework=5",
        "tutoring=5,tutoring=6",
    ],
)
def test_a_malformed_setting_is_refused(value):
    with pytest.raises(oft.OwnedFirstTimeoutConfigError):
        oft.owned_first_timeouts({oft.ENV: value})


@pytest.mark.parametrize("old_name", oft.REPLACED_ENVS)
def test_a_replaced_knob_that_is_still_set_refuses_boot(old_name):
    with pytest.raises(oft.OwnedFirstTimeoutConfigError, match=oft.ENV):
        oft.assert_owned_first_timeouts_valid({old_name: "5"})


def test_the_legacy_fallback_config_no_longer_reads_an_owned_timeout():
    cfg = anthropic_fallback_config(
        gateway.COST_PER_1K_TOKENS,
        {
            "AIVO_ANTHROPIC_FALLBACK_ENABLED": "true",
            "AIVO_ANTHROPIC_FALLBACK_MODEL": LEGACY_MODEL,
            "ANTHROPIC_API_KEY": "test-only-secret",
        },
    )
    assert cfg is not None and not hasattr(cfg, "owned_timeout")


@pytest.mark.parametrize("environment", ["staging", "production"])
def test_committed_values_carry_the_new_setting_and_neither_replaced_knob(environment):
    root = Path(__file__).resolve().parents[3]
    values = yaml.safe_load(
        (root / f"infra/helm/aivo-service/values-{environment}-ai-svc.yaml").read_text()
    )
    env = values["env"]
    assert not [name for name in oft.REPLACED_ENVS if name in env]
    timeouts = oft.assert_owned_first_timeouts_valid(env)
    # Interactive surfaces keep the wait a learner had before this change.
    assert timeouts["tutoring"] == timeouts["hints"] == timeouts["explanations"] == 5.0
    # A long generation is given the owned runtime's own deadline (A7).
    assert timeouts["lesson_generation"] == 150.0


# ── which surface a request is ────────────────────────────────────────────


@pytest.mark.parametrize(
    "kwargs,surface",
    [
        ({"task_type": "tutor_conversation"}, "tutoring"),
        ({"task_type": "encouragement"}, "tutoring"),
        ({"task_type": "hint"}, "hints"),
        ({"task_type": "tutor_conversation", "purpose": "homework"}, "hints"),
        ({"task_type": "hint", "prompt_version": "homework_coaching/3"}, "hints"),
        ({"task_type": "curriculum_question"}, "explanations"),
        ({"task_type": "multi_step_reasoning"}, "explanations"),
        ({"task_type": "misconception_diagnosis"}, "explanations"),
        ({"task_type": "lesson_delivery"}, "lesson_generation"),
        ({"task_type": "practice_generation"}, "lesson_generation"),
        ({"task_type": "tutor_conversation", "purpose": "lesson_script"}, "lesson_generation"),
        ({"prompt_version": "lesson-studio-v1/2"}, "lesson_generation"),
        ({"purpose": "leveling"}, "lesson_generation"),
        ({"task_type": "iep_adaptation"}, "other"),
        ({"task_type": "not-a-task"}, "other"),
        ({}, "other"),
    ],
)
def test_surface_resolution(kwargs, surface):
    assert oft.resolve_surface(**kwargs) == surface


def test_every_routing_task_type_resolves_to_a_known_surface():
    assert {oft.resolve_surface(task_type=task) for task in TASK_TYPES} <= set(oft.SURFACES)


# ── the gateway: each surface gets its own value ──────────────────────────


def _vendor_reply():
    return SimpleNamespace(
        id="msg_test_1",
        model="claude-sonnet-4-6",
        content=[SimpleNamespace(type="text", text="Try drawing two circles.")],
        stop_reason="end_turn",
        stop_details=None,
        usage=SimpleNamespace(input_tokens=100, output_tokens=20),
    )


@pytest.fixture
def plane(monkeypatch):
    """A slow owned plane, the legacy fallback for tenant ``demo`` and the
    test bridge for tenant ``bridge-tenant``, both with consent granted."""
    for name in (*oft.REPLACED_ENVS, "AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.delenv("AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES", raising=False)
    monkeypatch.delenv("AIVO_TEST_BRIDGE_CUTOVER_TENANTS", raising=False)
    monkeypatch.delenv("AIVO_TEST_BRIDGE_KILL_SWITCH", raising=False)
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_ENABLED", "true")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_MODEL", LEGACY_MODEL)
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", "demo")
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS", "1")
    monkeypatch.setenv("AIVO_TEST_BRIDGE_ENABLED", "true")
    monkeypatch.setenv("AIVO_TEST_BRIDGE_TENANTS", "bridge-tenant")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only-secret")

    finished = asyncio.Event()

    async def slow_owned(*args, **kwargs):
        await asyncio.sleep(OWNED_SECONDS)
        finished.set()
        return OWNED_RESULT

    owned = AsyncMock(side_effect=slow_owned)
    vendor = AsyncMock(return_value=_vendor_reply())
    bridge_call = AsyncMock(return_value={"content": "Bridge answer.", "served_by": "test_bridge"})
    ledger = SimpleNamespace(check=AsyncMock(), record=AsyncMock())
    consent = AsyncMock(return_value=True)
    monkeypatch.setattr(gateway, "generate_completion_self_hosted", owned)
    monkeypatch.setattr(gateway, "_anthropic_fallback_messages", vendor)
    monkeypatch.setattr(gateway, "_anthropic_test_bridge_completion", bridge_call)
    monkeypatch.setattr(gateway, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway.hosted_reservations, "get_ledger", lambda: ledger)
    monkeypatch.setattr(gateway, "emit_routing_receipt", Mock(return_value="receipt-1"))
    monkeypatch.setattr(moderation_client, "is_model_disabled", lambda model: False)
    monkeypatch.setattr(permissions, "has_third_party_ai_permission", consent)
    monkeypatch.setattr(tb, "hosted_vendors_permitted", lambda *a, **k: True)
    return SimpleNamespace(
        owned=owned, vendor=vendor, bridge=bridge_call, consent=consent, finished=finished
    )


async def complete(task_type, *, tenant_id="demo", learner_ref="learner-1", **kwargs):
    return await gateway.generate_completion(
        "Teach with nature examples.",
        "Explain circles.",
        tenant_id=tenant_id,
        routing=RoutingContext(
            signals=RoutingSignals(task_type=task_type), learner_ref=learner_ref
        ),
        **kwargs,
    )


def _timeout_counts() -> dict[tuple[str, str], float]:
    counts: dict[tuple[str, str], float] = {}
    for line in _observability.export_metrics().splitlines():
        if line.startswith(oft.METRIC + "{"):
            labels, value = line[len(oft.METRIC) + 1 :].rsplit("} ", 1)
            pairs = dict(part.split("=", 1) for part in labels.split(","))
            counts[(pairs["surface"].strip('"'), pairs["outcome"].strip('"'))] = float(value)
    return counts


#: (surface, task type, tenant, extra gateway kwargs). Lesson generation is
#: excluded from the legacy fallback, so its hosted path is the test bridge.
SURFACE_CASES = [
    ("tutoring", "tutor_conversation", "demo", {}),
    ("hints", "hint", "demo", {}),
    ("explanations", "curriculum_question", "demo", {}),
    ("lesson_generation", "lesson_delivery", "bridge-tenant", {"purpose": "lesson_script"}),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("surface,task_type,tenant,extra", SURFACE_CASES)
async def test_a_short_timeout_on_one_surface_moves_only_that_surface_to_the_backup(
    plane, monkeypatch, surface, task_type, tenant, extra
):
    others = ",".join(f"{name}={LONG}" for name in oft.SURFACES if name != surface)
    monkeypatch.setenv(oft.ENV, f"{surface}={SHORT},{others}")
    before = _timeout_counts().get((surface, "hosted_backup"), 0)

    result = await asyncio.wait_for(complete(task_type, tenant_id=tenant, **extra), timeout=2)

    assert result is not OWNED_RESULT
    hosted = plane.bridge if tenant == "bridge-tenant" else plane.vendor
    hosted.assert_awaited_once()
    assert not plane.finished.is_set()  # the slow owned call was cancelled, not awaited
    assert _timeout_counts()[(surface, "hosted_backup")] == before + 1


@pytest.mark.asyncio
@pytest.mark.parametrize("surface,task_type,tenant,extra", SURFACE_CASES)
async def test_a_long_timeout_on_one_surface_keeps_that_surface_on_the_owned_model(
    plane, monkeypatch, surface, task_type, tenant, extra
):
    others = ",".join(f"{name}={SHORT}" for name in oft.SURFACES if name != surface)
    monkeypatch.setenv(oft.ENV, f"{surface}={LONG},{others}")

    result = await asyncio.wait_for(complete(task_type, tenant_id=tenant, **extra), timeout=2)

    assert result is OWNED_RESULT
    plane.vendor.assert_not_awaited()
    plane.bridge.assert_not_awaited()
    plane.consent.assert_not_awaited()  # consent is read only when the backup is considered


# ── refusals: a missing consent or listing never costs the owned answer ──


@pytest.mark.asyncio
@pytest.mark.parametrize("tenant", ["demo", "bridge-tenant"])
async def test_without_consent_a_slow_owned_generation_is_kept_not_abandoned(
    plane, monkeypatch, caplog, tenant
):
    monkeypatch.setenv(oft.ENV, SHORT)
    plane.consent.return_value = False
    before = _timeout_counts().get(("tutoring", "owned_kept"), 0)

    with caplog.at_level("INFO", logger="ai-svc.llm_gateway"):
        result = await asyncio.wait_for(complete("tutor_conversation", tenant_id=tenant), timeout=2)

    assert result is OWNED_RESULT and plane.finished.is_set()
    plane.consent.assert_awaited_once_with(tenant, "learner-1")
    plane.vendor.assert_not_awaited()
    plane.bridge.assert_not_awaited()
    assert _timeout_counts()[("tutoring", "owned_kept")] == before + 1
    assert "owned_first_wait_extended" in caplog.text
    assert "third_party_ai_permission_missing" in caplog.text
    assert "learner-1" not in caplog.text


@pytest.mark.asyncio
async def test_without_a_learner_reference_a_slow_owned_generation_is_kept(plane, monkeypatch):
    monkeypatch.setenv(oft.ENV, SHORT)

    result = await asyncio.wait_for(complete("tutor_conversation", learner_ref=None), timeout=2)

    assert result is OWNED_RESULT
    plane.consent.assert_not_awaited()
    plane.vendor.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "tenant,code",
    [
        ("demo", "third_party_ai_permission_missing"),
        ("bridge-tenant", "third_party_ai_permission_missing"),
    ],
)
async def test_without_consent_an_unavailable_owned_plane_is_a_typed_refusal(
    plane, monkeypatch, tenant, code
):
    monkeypatch.setenv(oft.ENV, SHORT)
    plane.consent.return_value = False
    plane.owned.side_effect = SelfHostedUnavailable(
        attempted=[{"model": "aivo-tutor", "outcome": "self_hosted_fell_back"}]
    )

    with pytest.raises(SelfHostedUnavailable) as exc:
        await complete("tutor_conversation", tenant_id=tenant)

    assert [a["outcome"] for a in exc.value.attempted] == ["self_hosted_fell_back", code]
    plane.vendor.assert_not_awaited()
    plane.bridge.assert_not_awaited()


@pytest.mark.asyncio
async def test_without_consent_an_owned_plane_that_fails_after_the_timeout_is_a_typed_refusal(
    plane, monkeypatch
):
    monkeypatch.setenv(oft.ENV, SHORT)
    plane.consent.return_value = False

    async def slow_then_unavailable(*args, **kwargs):
        await asyncio.sleep(OWNED_SECONDS)
        raise SelfHostedUnavailable(
            attempted=[{"model": "aivo-tutor", "outcome": "dual_model_deadline"}]
        )

    plane.owned.side_effect = slow_then_unavailable

    with pytest.raises(SelfHostedUnavailable) as exc:
        await asyncio.wait_for(complete("hint"), timeout=2)

    assert [a["outcome"] for a in exc.value.attempted] == [
        "dual_model_deadline",
        "third_party_ai_permission_missing",
    ]
    plane.consent.assert_awaited_once()  # read once, reused for the refusal
    plane.vendor.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "fallback_tenants,bridge_tenants",
    [("other-tenant", "another-tenant"), ("", "")],
)
async def test_an_unlisted_tenant_waits_for_the_owned_model_with_no_clock(
    plane, monkeypatch, fallback_tenants, bridge_tenants
):
    monkeypatch.setenv(oft.ENV, SHORT)
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", fallback_tenants)
    monkeypatch.setenv("AIVO_TEST_BRIDGE_TENANTS", bridge_tenants)

    result = await asyncio.wait_for(complete("tutor_conversation"), timeout=2)

    assert result is OWNED_RESULT and plane.finished.is_set()
    plane.consent.assert_not_awaited()
    plane.vendor.assert_not_awaited()
    plane.bridge.assert_not_awaited()


@pytest.mark.asyncio
async def test_an_unlisted_tenant_with_no_owned_model_gets_a_typed_refusal(plane, monkeypatch):
    monkeypatch.setenv("AIVO_ANTHROPIC_FALLBACK_TENANTS", "other-tenant")
    monkeypatch.setenv("AIVO_TEST_BRIDGE_TENANTS", "another-tenant")
    plane.owned.side_effect = SelfHostedUnavailable(
        attempted=[{"model": "aivo-tutor", "outcome": "self_hosted_fell_back"}]
    )

    with pytest.raises(SelfHostedUnavailable) as exc:
        await complete("tutor_conversation")

    assert exc.value.envelope()["code"] == "self_hosted_unavailable"
    plane.vendor.assert_not_awaited()
    plane.bridge.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_caller_veto_waits_for_the_owned_model_with_no_clock(plane, monkeypatch):
    monkeypatch.setenv(oft.ENV, SHORT)

    result = await asyncio.wait_for(complete("tutor_conversation", hosted_allowed=False), timeout=2)

    assert result is OWNED_RESULT
    plane.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_an_owned_answer_that_lands_while_consent_is_read_is_served(plane, monkeypatch):
    monkeypatch.setenv(oft.ENV, SHORT)

    async def slow_consent(tenant_id, learner_id):
        await asyncio.sleep(OWNED_SECONDS * 2)
        return True

    plane.consent.side_effect = slow_consent

    result = await asyncio.wait_for(complete("tutor_conversation"), timeout=2)

    assert result is OWNED_RESULT
    plane.vendor.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_cancelled_request_cancels_the_owned_generation(plane, monkeypatch):
    monkeypatch.setenv(oft.ENV, LONG)
    cancelled = asyncio.Event()

    async def never(*args, **kwargs):
        try:
            await asyncio.Event().wait()
        finally:
            cancelled.set()

    plane.owned.side_effect = never
    request = asyncio.ensure_future(complete("tutor_conversation"))
    await asyncio.sleep(0.02)
    request.cancel()
    with pytest.raises(asyncio.CancelledError):
        await request
    assert cancelled.is_set()
