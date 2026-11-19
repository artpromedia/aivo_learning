"""GL-A8-2 — self-hosted-first routing switch.

Conservative by construction: only an explicitly-allowlisted model is tried
on the self-hosted plane, and ANY problem there (unavailable envelope,
error, timeout, junk) falls back to the hosted cascade rather than failing
a learner's request. Every fallback is counted and logged with its reason,
so residual vendor egress is a measured number, not an assumption.
"""
import json
import logging

import httpx
import pytest

from ai_svc.services import self_hosted_route as route


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_MODELS",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_MODEL_GATEWAY_URL",
        "INTERNAL_SERVICE_TOKEN",
    ):
        monkeypatch.delenv(var, raising=False)
    route._reset_counters_for_tests()
    yield
    route._reset_counters_for_tests()


def _configure(monkeypatch, models="aivo-educore"):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", models)


def test_default_is_no_behavior_change(monkeypatch):
    # Empty allowlist (the default) => the hosted cascade handles everything.
    assert route.should_try_self_hosted("aivo-educore") is False
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    assert route.should_try_self_hosted("aivo-educore") is False


def test_only_allowlisted_models_are_tried(monkeypatch):
    _configure(monkeypatch, models="aivo-educore")
    assert route.should_try_self_hosted("aivo-educore") is True
    # Never guessed from a name — a model not on the list is not tried.
    assert route.should_try_self_hosted("aivo-embed") is False
    assert route.should_try_self_hosted("anthropic/claude-opus-4-7") is False


def test_kill_switch_disables_self_hosted_routing(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "off")
    assert route.should_try_self_hosted("aivo-educore") is False


class _Resp:
    def __init__(self, status_code: int, payload=None, raises=False):
        self.status_code = status_code
        self._payload = payload
        self._raises = raises

    def json(self):
        if self._raises:
            raise ValueError("not json")
        return self._payload


def _stub_post(monkeypatch, result):
    class _Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, *a, **k):
            if isinstance(result, Exception):
                raise result
            return result

    monkeypatch.setattr(route.httpx, "AsyncClient", _Client)


@pytest.mark.asyncio
async def test_serves_from_the_self_hosted_plane(monkeypatch):
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_1", "stage": "production"}),
    )
    result = await route.try_self_hosted("aivo-educore", {"input": "x"})
    assert result is not None
    assert result["deploymentId"] == "dep_1"
    assert route.routing_counters() == {
        "attempted": 1, "served": 1, "fell_back": 0, "suppressed": 0,
        "halted_skips": 0, "not_in_rollout": 0,
    }


@pytest.mark.asyncio
async def test_unavailable_envelope_falls_back_and_records_the_reason(monkeypatch, caplog):
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(503, {"unavailable": {"reasonCodes": ["no-active-traffic-deployment"]}}),
    )
    with caplog.at_level(logging.WARNING, logger="ai-svc.self_hosted_route"):
        result = await route.try_self_hosted("aivo-educore", {})
    assert result is None  # caller uses the hosted cascade
    assert route.routing_counters()["fell_back"] == 1
    line = next(
        json.loads(r.message)
        for r in caplog.records
        if r.message.startswith("{") and json.loads(r.message).get("event") == "self_hosted_fallback"
    )
    # The gateway's own reason is preserved, not flattened to "failed".
    assert "no-active-traffic-deployment" in line["reason"]


@pytest.mark.asyncio
async def test_transport_failure_falls_back_never_raises(monkeypatch):
    _configure(monkeypatch)
    _stub_post(monkeypatch, httpx.ConnectError("refused"))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert route.routing_counters()["fell_back"] == 1


@pytest.mark.asyncio
async def test_error_status_and_junk_body_both_fall_back(monkeypatch):
    _configure(monkeypatch)
    # Breaker off for this test: both failure shapes must actually reach the
    # gateway; the breaker's own behavior is tested separately below.
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")
    _stub_post(monkeypatch, _Resp(500, None))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    _stub_post(monkeypatch, _Resp(200, None, raises=True))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert route.routing_counters()["fell_back"] == 2
    assert route.routing_counters()["served"] == 0


@pytest.mark.asyncio
async def test_unconfigured_model_is_not_even_attempted(monkeypatch):
    _configure(monkeypatch, models="aivo-embed")
    assert await route.try_self_hosted("aivo-educore", {}) is None
    # Not a fallback — it was never a self-hosted candidate.
    assert route.routing_counters() == {
        "attempted": 0, "served": 0, "fell_back": 0, "suppressed": 0,
        "halted_skips": 0, "not_in_rollout": 0,
    }


# ── Default-first routing (AIVO engine as the default) ───────────────


def test_default_model_qualifies_without_the_allowlist(monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "aivo-educore")
    assert route.default_self_hosted_model() == "aivo-educore"
    assert route.should_try_self_hosted("aivo-educore") is True
    # The default names ONE model; nothing else is guessed from it.
    assert route.should_try_self_hosted("aivo-embed") is False


def test_default_model_needs_a_gateway_and_respects_the_kill_switch(monkeypatch):
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "aivo-educore")
    # No gateway URL: no default — there is nowhere to route to.
    assert route.default_self_hosted_model() is None
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    assert route.default_self_hosted_model() == "aivo-educore"
    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "off")
    assert route.default_self_hosted_model() is None


def test_a_hosted_id_as_default_is_ignored_not_honored(monkeypatch):
    # Honoring it would send vendor traffic through the AIVO gateway.
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "anthropic/claude-opus-4-7")
    assert route.default_self_hosted_model() is None


def test_is_aivo_model_recognizes_the_family():
    assert route.is_aivo_model("aivo-educore") is True
    assert route.is_aivo_model("anthropic/claude-opus-4-7") is False


# ── The circuit breaker ──────────────────────────────────────────────


@pytest.mark.asyncio
async def test_a_fallback_opens_the_breaker_and_suppression_is_counted(monkeypatch):
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(503, {"unavailable": {"reasonCodes": ["no-active-traffic-deployment"]}}),
    )
    assert await route.try_self_hosted("aivo-educore", {}) is None  # real attempt
    assert await route.try_self_hosted("aivo-educore", {}) is None  # suppressed
    assert await route.try_self_hosted("aivo-educore", {}) is None  # suppressed
    # One HTTP round-trip, not three — and the skips are measured, not silent.
    assert route.routing_counters() == {
        "attempted": 1, "served": 0, "fell_back": 1, "suppressed": 2,
        "halted_skips": 0, "not_in_rollout": 0,
    }


@pytest.mark.asyncio
async def test_the_breaker_is_per_model(monkeypatch):
    _configure(monkeypatch, models="aivo-educore,aivo-embed")
    _stub_post(monkeypatch, httpx.ConnectError("refused"))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    # educore's breaker is open; embed has its own and is still attempted.
    _stub_post(
        monkeypatch,
        _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_9", "stage": "production"}),
    )
    result = await route.try_self_hosted("aivo-embed", {})
    assert result is not None and result["deploymentId"] == "dep_9"
    assert route.routing_counters()["suppressed"] == 0


@pytest.mark.asyncio
async def test_the_breaker_reopens_after_its_window(monkeypatch):
    _configure(monkeypatch)
    _stub_post(monkeypatch, _Resp(500, None))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert await route.try_self_hosted("aivo-educore", {}) is None  # suppressed

    # The window elapses: the next call is a REAL attempt again, and a live
    # deployment is served the moment it exists — no restart, no flag flip.
    now = route.time.monotonic()
    monkeypatch.setattr(route.time, "monotonic", lambda: now + 31.0)
    _stub_post(
        monkeypatch,
        _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_2", "stage": "production"}),
    )
    result = await route.try_self_hosted("aivo-educore", {})
    assert result is not None
    counters = route.routing_counters()
    assert counters["attempted"] == 2 and counters["served"] == 1


@pytest.mark.asyncio
async def test_retry_seconds_zero_disables_the_back_off(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")
    _stub_post(monkeypatch, _Resp(500, None))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert route.routing_counters()["attempted"] == 2
    assert route.routing_counters()["suppressed"] == 0


# ── C11: guardrail refusals are TERMINAL — never re-sent to a hosted provider ──


@pytest.mark.asyncio
async def test_guardrail_refusal_is_terminal_and_never_falls_back(monkeypatch):
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(
            422,
            {
                "unavailable": {
                    "state": "refused",
                    "capabilityId": "model-serving.invoke.aivo-educore",
                    "reasonCodes": ["privacy.cross_learner_request"],
                    "fallback": "none",
                    "message": "I can't share information about another learner.",
                    "guardrail": {"kind": "aivo.guardrail-receipt/1"},
                }
            },
        ),
    )
    result = await route.try_self_hosted("aivo-educore", {"prompt": "x"})
    assert result is not None and result["terminalRefusal"] is True
    assert result["state"] == "refused"
    assert result["reasonCodes"] == ["privacy.cross_learner_request"]
    assert result["message"] == "I can't share information about another learner."
    assert result["output"] is None
    # A refusal is the plane's served decision: no fallback, no breaker.
    assert route.routing_counters() == {
        "attempted": 1, "served": 1, "fell_back": 0, "suppressed": 0,
        "halted_skips": 0, "not_in_rollout": 0,
    }
    again = await route.try_self_hosted("aivo-educore", {"prompt": "x"})
    assert again is not None and again["terminalRefusal"] is True


@pytest.mark.asyncio
async def test_guardrail_unavailable_reason_codes_are_terminal_too(monkeypatch):
    """A grounding decision (`grounding.references_required`) rides on the 503
    unavailable envelope; its reason-code prefix makes it terminal."""
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(
            503,
            {
                "unavailable": {
                    "state": "unavailable",
                    "reasonCodes": ["grounding.references_required"],
                    "fallback": "none",
                    "message": "I don't have the lesson material for that question yet.",
                }
            },
        ),
    )
    result = await route.try_self_hosted("aivo-educore", {"prompt": "x"})
    assert result is not None and result["terminalRefusal"] is True
    assert result["state"] == "unavailable"
    assert route.routing_counters()["fell_back"] == 0


@pytest.mark.asyncio
async def test_ordinary_unavailable_envelopes_still_fall_back(monkeypatch):
    """No deployment / runtime unreachable keep the documented hosted fallback."""
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(
            503,
            {
                "unavailable": {
                    "state": "unavailable",
                    "reasonCodes": ["no-active-traffic-deployment:aivo-educore"],
                    "fallback": "none",
                }
            },
        ),
    )
    assert await route.try_self_hosted("aivo-educore", {"prompt": "x"}) is None
    assert route.routing_counters()["fell_back"] == 1


def test_is_terminal_refusal_classifies_only_guardrail_envelopes():
    assert route.is_terminal_refusal({"state": "refused", "fallback": "none"})
    assert route.is_terminal_refusal({"state": "unsupported", "fallback": "none"})
    assert route.is_terminal_refusal(
        {"state": "unavailable", "reasonCodes": ["tools.write_not_permitted"], "fallback": "none"}
    )
    assert not route.is_terminal_refusal({"state": "unavailable", "reasonCodes": ["kill-switch"]})
    assert not route.is_terminal_refusal({"state": "refused", "fallback": "hosted"})
    assert not route.is_terminal_refusal("not-an-envelope")


# ── Signed serving ceiling: a policy refusal is not a plane failure ──────────
#
# model-serving-svc refuses a traffic class its signed ceiling forbids with
# HTTP 503 {"unavailable": {"state": "unavailable", "reasonCodes":
# ["serving-ceiling-refused:ceiling:<name>:traffic-data-class-forbidden:<class>"],
# "fallback": "none"}}. The plane is healthy; only that REQUEST was refused.

_CEILING_REFUSAL = {
    "unavailable": {
        "state": "unavailable",
        "capabilityId": "model-serving.invoke.aivo-tutor",
        "reasonCodes": [
            "serving-ceiling-refused:ceiling:internal_eval:traffic-data-class-forbidden:real_learner"
        ],
        "fallback": "none",
    }
}


@pytest.mark.asyncio
async def test_a_ceiling_refusal_does_not_open_the_breaker_or_enter_the_slo_window(monkeypatch):
    _configure(monkeypatch, models="aivo-tutor")
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "60")
    _stub_post(monkeypatch, _Resp(503, _CEILING_REFUSAL))

    refused = await route.try_self_hosted(
        "aivo-tutor", {"input": "x", "trafficDataClass": "real_learner"}
    )

    assert refused is None  # the caller applies operator fallback policy
    assert route.take_fallback_reason_class() == "serving_ceiling_refused"
    assert route.take_fallback_reason_class() is None  # read once
    counters = route.routing_counters()
    assert counters["attempted"] == 1 and counters["fell_back"] == 1

    # A synthetic request the SAME ceiling permits is attempted straight
    # away and served: the refusal above suppressed nothing.
    _stub_post(
        monkeypatch,
        _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_eval", "stage": "shadow"}),
    )
    served = await route.try_self_hosted(
        "aivo-tutor", {"input": "x", "trafficDataClass": "synthetic"}
    )

    assert served is not None and served["deploymentId"] == "dep_eval"
    counters = route.routing_counters()
    assert counters["suppressed"] == 0 and counters["halted_skips"] == 0
    assert counters["attempted"] == 2 and counters["served"] == 1
    assert route.take_fallback_reason_class() is None
    assert route.halt_status() == {}


@pytest.mark.asyncio
async def test_a_real_outage_still_opens_the_breaker(monkeypatch):
    """The paired case: an availability failure keeps its breaker."""
    _configure(monkeypatch, models="aivo-tutor")
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "60")
    _stub_post(
        monkeypatch,
        _Resp(503, {"unavailable": {"reasonCodes": ["runtime-unreachable:ConnectError"]}}),
    )

    assert await route.try_self_hosted("aivo-tutor", {"input": "x"}) is None
    assert route.take_fallback_reason_class() is None

    _stub_post(monkeypatch, _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_1"}))
    assert await route.try_self_hosted("aivo-tutor", {"input": "x"}) is None
    assert route.routing_counters()["suppressed"] == 1


@pytest.mark.asyncio
async def test_many_ceiling_refusals_never_halt_the_model(monkeypatch):
    _configure(monkeypatch, models="aivo-tutor")
    _stub_post(monkeypatch, _Resp(503, _CEILING_REFUSAL))

    for _ in range(40):
        assert await route.try_self_hosted("aivo-tutor", {"trafficDataClass": "real_learner"}) is None

    counters = route.routing_counters()
    assert counters["attempted"] == 40 and counters["suppressed"] == 0
    assert route.halt_status() == {}


@pytest.mark.asyncio
async def test_a_ceiling_refusal_is_never_reported_as_a_terminal_guardrail_refusal(monkeypatch):
    """A guardrail refusal is the plane's answer to the learner; a ceiling
    refusal is a routing fact. They stay distinguishable."""
    assert route.is_terminal_refusal(_CEILING_REFUSAL["unavailable"]) is False
    assert route.is_terminal_refusal(
        {"state": "refused", "reasonCodes": ["grounding.unsupported-claim"], "fallback": "none"}
    ) is True
