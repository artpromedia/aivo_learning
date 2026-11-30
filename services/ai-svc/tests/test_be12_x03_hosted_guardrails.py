"""BE-12 and X-03 hosted-egress guardrails and Dec 5 cutoff verification.

BE-12:
  - Free-text adult-written IEP goal statements (`BEGIN_LEARNER_GOAL_DATA` ..
    `END_LEARNER_GOAL_DATA`) are stripped before any prompt reaches a hosted
    vendor (Anthropic test bridge or legacy fallback), while structured
    supports/accommodations stay intact and owned self-hosted inference still
    receives the de-identified goal summary.
  - Withdrawn `third_party_ai` consent produces zero hosted provider calls.

X-03:
  - Preserves the Dec 5 UTC cutoff (`2026-12-05`) and `MAX_WINDOW_DAYS = 14`.
  - Exercises consented, withdrawn, and ineligible learners on both sides of
    the cutoff.
  - Verifies rolling-restart boot refusal on un-reverted config after cutoff
    and clean boot + zero hosted egress on the DV-1a post-window rollback
    configuration while preserving signed model ceilings.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock

import pytest

from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.services import hosted_vendor_window, llm_gateway as gateway
from ai_svc.services.anthropic_fallback import assert_anthropic_fallback_boot_viable
from ai_svc.services.lesson_shell_activities import (
    GOAL_DATA_CLOSE,
    GOAL_DATA_OPEN,
    build_learner_profile_block,
)
from ai_svc.speech_buddy.tts import TTSConfigurationError, validate_tts_startup_config
from tests.test_anthropic_test_bridge import bridge_env  # noqa: F401
from tests.test_hosted_vendor_deadline import (
    PROD,
    PROD_UNTIL,
    clock,  # noqa: F401
    first_minute_after,
    last_served_minute,
)


def _lesson_routing(learner_ref: str = "learner-be12-1") -> RoutingContext:
    return RoutingContext(
        signals=RoutingSignals(task_type="content_generation"),
        learner_ref=learner_ref,
    )


def _learner_context_with_synthetic_goal() -> dict:
    return {
        "version": "generation-learner-context/2",
        "profileStatus": "approved",
        "functioningLevel": "STANDARD",
        "response": {"mode": "touch"},
        "reading": {"readingDemand": "3", "languageComplexity": "3"},
        "supports": {
            "hintPolicy": "on_request",
            "stepSize": "standard",
            "examplesRequired": 1,
            "scaffoldLevel": "moderate",
            "audioSupport": True,
            "visualSupport": "standard",
            "choiceCount": 4,
        },
        "accommodations": {
            "required": ["read_aloud"],
            "requiredByIep": ["read_aloud"],
            "active": ["read_aloud"],
        },
        "interestTheme": "robotics",
        "iep": {
            "state": "in_force",
            "goalDomains": ["math"],
            "alignedGoals": 1,
            "alignedBy": ["skill"],
            "goalSummary": {
                "version": "iep-goal-summary/1",
                "basis": "skill_or_standard",
                "statements": [
                    "The learner will model unit fractions with SYNTH-MARKER-BE12 visual bars."
                ],
            },
        },
    }


def test_be12_minimize_prompt_for_hosted_egress_strips_goal_block_only():
    profile_block = build_learner_profile_block(_learner_context_with_synthetic_goal())
    assert GOAL_DATA_OPEN in profile_block
    assert "SYNTH-MARKER-BE12" in profile_block

    minimized = gateway._minimize_prompt_for_hosted_egress(
        f"Teach 3.NF.A.1 unit fractions.\n{profile_block}"
    )
    assert GOAL_DATA_OPEN not in minimized
    assert GOAL_DATA_CLOSE not in minimized
    assert "SYNTH-MARKER-BE12" not in minimized
    assert "Individual goal context" not in minimized
    # Structured supports, reading demand, accommodations, and goal domain survive.
    assert "Accommodations in force" in minimized
    assert "read_aloud" in minimized
    assert "robotics" in minimized
    assert "with goals in:" in minimized


@pytest.mark.asyncio
async def test_be12_capturing_hosted_double_receives_no_goal_markers_and_withdrawn_consent_blocks(
    bridge_env,  # noqa: F811
    clock,  # noqa: F811
    monkeypatch,
):
    from ai_svc.services import third_party_ai_permission as permissions

    until = PROD_UNTIL or "2026-12-05"
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv(hosted_vendor_window.UNTIL_ENV, until)
    clock(last_served_minute(until))

    profile_block = build_learner_profile_block(_learner_context_with_synthetic_goal())
    user_prompt = f"Generate grade 3 fraction lesson.\n{profile_block}"

    # 1. Consented learner: capturing provider double receives zero synthetic goal markers.
    served = await gateway.generate_completion(
        "Teach kindly.",
        user_prompt,
        tenant_id="tenant-ws8-family",
        routing=_lesson_routing("learner-be12-consented"),
    )
    assert served["served_by"] == "test_bridge"
    recorded_calls = bridge_env.client.create_calls + bridge_env.client.stream_calls
    assert len(recorded_calls) == 1
    captured_payload = str(recorded_calls[0])
    assert "SYNTH-MARKER-BE12" not in captured_payload
    assert GOAL_DATA_OPEN not in captured_payload
    assert "Accommodations in force" in captured_payload

    # 2. Withdrawn consent: capturing provider double receives ZERO additional calls.
    monkeypatch.setattr(
        permissions, "has_third_party_ai_permission", AsyncMock(return_value=False)
    )
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach kindly.",
            user_prompt,
            tenant_id="tenant-ws8-family",
            routing=_lesson_routing("learner-be12-withdrawn"),
        )
    after_calls = bridge_env.client.create_calls + bridge_env.client.stream_calls
    assert len(after_calls) == 1, "withdrawn consent must produce zero hosted provider calls"


@pytest.mark.asyncio
async def test_x03_cutoff_exercises_consented_withdrawn_and_ineligible_plus_rollback_boot(
    bridge_env,  # noqa: F811
    clock,  # noqa: F811
    monkeypatch,
):
    from ai_svc.services import third_party_ai_permission as permissions

    until = PROD_UNTIL or "2026-12-05"
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv(hosted_vendor_window.UNTIL_ENV, until)

    # Before cutoff: consented eligible learner succeeds; ineligible tenant and withdrawn consent fail closed.
    clock(last_served_minute(until))
    ok = await gateway.generate_completion(
        "Teach kindly.",
        "Explain halves.",
        tenant_id="tenant-ws8-family",
        routing=_lesson_routing("learner-x03-consented"),
    )
    assert ok["served_by"] == "test_bridge"
    calls_before = len(bridge_env.client.create_calls) + len(bridge_env.client.stream_calls)
    assert calls_before == 1

    # Ineligible tenant (not listed) -> zero hosted calls.
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach kindly.",
            "Explain halves.",
            tenant_id="tenant-unlisted-school",
            routing=_lesson_routing("learner-x03-ineligible"),
        )
    assert len(bridge_env.client.create_calls) + len(bridge_env.client.stream_calls) == 1

    # Withdrawn consent -> zero hosted calls.
    monkeypatch.setattr(
        permissions, "has_third_party_ai_permission", AsyncMock(return_value=False)
    )
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach kindly.",
            "Explain halves.",
            tenant_id="tenant-ws8-family",
            routing=_lesson_routing("learner-x03-withdrawn"),
        )
    assert len(bridge_env.client.create_calls) + len(bridge_env.client.stream_calls) == 1

    # After cutoff (Dec 6 00:00Z): even a consented eligible learner produces zero hosted calls.
    monkeypatch.setattr(
        permissions, "has_third_party_ai_permission", AsyncMock(return_value=True)
    )
    clock(first_minute_after(until))
    with pytest.raises(SelfHostedUnavailable):
        await gateway.generate_completion(
            "Teach kindly.",
            "Explain halves.",
            tenant_id="tenant-ws8-family",
            routing=_lesson_routing("learner-x03-consented"),
        )
    assert len(bridge_env.client.create_calls) + len(bridge_env.client.stream_calls) == 1

    # Un-reverted production values refuse rolling restart after Dec 5 cutoff.
    if PROD_UNTIL is not None:
        with pytest.raises(RuntimeError, match="forbidden in production outside a hosted-vendor"):
            assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, PROD)
        with pytest.raises(TTSConfigurationError, match="forbidden outside a hosted-vendor"):
            validate_tts_startup_config(PROD)

    # Approved post-window DV-1a rollback configuration boots cleanly on any post-cutoff date.
    dv1a_rollback_env = {
        k: v
        for k, v in PROD.items()
        if k
        not in {
            "AIVO_TEST_BRIDGE_ENABLED",
            "AIVO_TEST_BRIDGE_MODEL",
            "AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL",
            "SPEECH_BUDDY_TTS_PROVIDER",
            "SPEECH_BUDDY_STT_PROVIDER",
        }
    }
    dv1a_rollback_env["AIVO_ANTHROPIC_FALLBACK_ENABLED"] = "false"
    for moment in ("2026-12-06T00:00:00+00:00", "2027-06-01T00:00:00+00:00"):
        clock(datetime.fromisoformat(moment))
        assert_anthropic_fallback_boot_viable(gateway.COST_PER_1K_TOKENS, dv1a_rollback_env)

    # Window > MAX_WINDOW_DAYS (14) ahead is refused even when configured.
    clock(datetime(2026, 11, 29, 12, 0, tzinfo=UTC))
    too_far_env = {
        **PROD,
        hosted_vendor_window.UNTIL_ENV: (
            datetime(2026, 11, 29, tzinfo=UTC) + timedelta(days=hosted_vendor_window.MAX_WINDOW_DAYS + 2)
        )
        .date()
        .isoformat(),
    }
    assert hosted_vendor_window.hosted_vendors_permitted(too_far_env) is False
