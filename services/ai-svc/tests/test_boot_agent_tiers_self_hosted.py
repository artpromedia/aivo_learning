"""BX08 item 7 — ai-svc must not boot with a hosted agent tier.

``agent/tiering.py`` keeps every agent and planning tier on AIVO's own
models (aivo-educore, aivo-tutor, aivo-reasoner). ``tier_chain`` already
refuses a hosted ``AIVO_AGENT_MODELS_*`` override at call time in a
production-like env; ``assert_agent_tiers_self_hosted`` turns the same
misconfiguration into one loud rollout failure, so it must actually run
when the pod boots — at module level in ``ai_svc.main``, next to the IX03
guardrail check and ahead of the agentic boot gate and the routers.
"""

import ast
from pathlib import Path

import pytest

import ai_svc.main as main_module
from ai_svc.agent import tiering


def _top_level_statements() -> list[ast.stmt]:
    return ast.parse(Path(main_module.__file__).read_text(encoding="utf-8")).body


def _top_level_calls() -> list[str]:
    return [
        node.value.func.id
        for node in _top_level_statements()
        if isinstance(node, ast.Expr)
        and isinstance(node.value, ast.Call)
        and isinstance(node.value.func, ast.Name)
    ]


def test_main_module_runs_the_tier_guard_at_import_time():
    """The pod itself refuses to boot: uvicorn imports ai_svc.main, and the
    guard is a module-level call there, not only a helper nobody calls."""
    calls = _top_level_calls()
    assert "assert_agent_tiers_self_hosted" in calls
    # Next to the IX03 guardrail check, ahead of the agentic boot gate.
    guard = calls.index("assert_agent_tiers_self_hosted")
    assert calls.index("assert_guardrail_flags_configured") < guard
    assert guard < calls.index("verify_agentic_boot")


def test_main_runs_the_tier_guard_before_any_router_is_mounted():
    statements = _top_level_statements()

    def _index(pred) -> int:
        return next(i for i, node in enumerate(statements) if pred(node))

    def _is_call(node: ast.stmt, name: str) -> bool:
        return (
            isinstance(node, ast.Expr)
            and isinstance(node.value, ast.Call)
            and isinstance(node.value.func, ast.Name)
            and node.value.func.id == name
        )

    def _is_include_router(node: ast.stmt) -> bool:
        return (
            isinstance(node, ast.Expr)
            and isinstance(node.value, ast.Call)
            and isinstance(node.value.func, ast.Attribute)
            and node.value.func.attr == "include_router"
        )

    assert _index(lambda n: _is_call(n, "assert_agent_tiers_self_hosted")) < _index(
        _is_include_router
    )


def test_main_calls_the_tiering_guard_itself():
    """No local shadow: the name main calls IS tiering's guard, called with
    no argument so it judges the pod's real environment."""
    assert main_module.assert_agent_tiers_self_hosted is tiering.assert_agent_tiers_self_hosted
    (call,) = [
        node.value
        for node in _top_level_statements()
        if isinstance(node, ast.Expr)
        and isinstance(node.value, ast.Call)
        and isinstance(node.value.func, ast.Name)
        and node.value.func.id == "assert_agent_tiers_self_hosted"
    ]
    assert not call.args and not call.keywords


class TestTheGuardMainRuns:
    """The env shapes the helm values give ai-svc (NODE_ENV=production in
    values.yaml) refuse a hosted override; dev/test keep booting."""

    def test_production_pod_with_hosted_override_refuses(self):
        env = {"NODE_ENV": "production", "AIVO_AGENT_MODELS_DECISION": "anthropic/claude-opus-5"}
        with pytest.raises(RuntimeError, match="ai-svc refused to boot: AIVO_AGENT_MODELS_"):
            main_module.assert_agent_tiers_self_hosted(env)

    def test_production_pod_with_aivo_overrides_boots(self):
        main_module.assert_agent_tiers_self_hosted(
            {"NODE_ENV": "production", "AIVO_AGENT_MODELS_PLAN": "aivo-reasoner"}
        )

    def test_production_pod_without_overrides_boots(self):
        main_module.assert_agent_tiers_self_hosted({"NODE_ENV": "production"})

    def test_dev_with_hosted_override_boots(self):
        # Dev/test only warn: tier_chain drops the hosted entry at call time.
        main_module.assert_agent_tiers_self_hosted(
            {"NODE_ENV": "test", "AIVO_AGENT_MODELS_TEACH": "anthropic/claude-sonnet-4-6"}
        )
