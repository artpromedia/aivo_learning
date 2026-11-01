"""Gateway diagnostics retain closed routing causes without raw payloads."""

from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.services.gateway_error import gateway_error_reason


def test_self_hosted_error_preserves_the_safety_breaker_cause():
    reason = gateway_error_reason(
        SelfHostedUnavailable(
            attempted=[
                {"model": "aivo-tutor", "outcome": "dual_model_unavailable"},
                {"model": "aivo-reasoner", "outcome": "dual_model_unavailable"},
                {"model": "anthropic/claude-opus-5", "outcome": "skipped_breaker"},
            ]
        )
    )
    assert reason.startswith("gateway_error:SelfHostedUnavailable:")
    assert reason.endswith("[routing_outcomes=dual_model_unavailable,skipped_breaker]")


def test_route_payloads_and_unknown_outcomes_never_enter_the_reason():
    reason = gateway_error_reason(
        SelfHostedUnavailable(
            attempted=[
                {"model": "private-model", "outcome": "skipped_breaker", "body": "private output"},
                {"outcome": "private-output"},
                {"outcome": ["malformed"]},
                "not-a-route",
            ]
        )
    )
    assert "skipped_breaker" in reason
    assert "private" not in reason and "malformed" not in reason


def test_existing_error_redaction_and_message_limit_remain():
    assert (
        gateway_error_reason(RuntimeError("bad sk-abcdefgh1234\nkey"))
        == "gateway_error:RuntimeError:bad sk-*** key"
    )
    assert (
        gateway_error_reason(RuntimeError("x" * 300), limit=5) == "gateway_error:RuntimeError:xxxxx"
    )


def test_non_route_exception_keeps_its_existing_contract():
    assert (
        gateway_error_reason(RuntimeError("budget cap exceeded"))
        == "gateway_error:RuntimeError:budget cap exceeded"
    )
