"""BX08 item 7 — ai-svc must not boot with a hosted agent tier.

``agent/tiering.py`` keeps every agent and planning tier on AIVO's own
models (aivo-educore, aivo-tutor, aivo-reasoner). ``tier_chain`` already
refuses a hosted ``AIVO_AGENT_MODELS_*`` override at call time in a
production-like env; ``assert_agent_tiers_self_hosted`` turns the same
misconfiguration into one loud rollout failure, so it must actually run
when the pod boots — at module level in ``ai_svc.main``, next to the IX03
guardrail check and ahead of the agentic boot gate and the routers — and
bind in every environment that check binds (``NODE_ENV``/``ENV`` =
production|staging) as well as the guard's own production-like env.
"""

import ast
import os
from pathlib import Path

import pytest

import ai_svc.main as main_module
from ai_svc.agent import tiering

GUARD = "assert_agent_tiers_self_hosted"
HOSTED = "anthropic/claude-opus-5"


def _top_level_statements() -> list[ast.stmt]:
    return ast.parse(Path(main_module.__file__).read_text(encoding="utf-8")).body


def _is_call(node: ast.stmt, name: str) -> bool:
    return (
        isinstance(node, ast.Expr)
        and isinstance(node.value, ast.Call)
        and isinstance(node.value.func, ast.Name)
        and node.value.func.id == name
    )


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
    assert GUARD in calls
    # Next to the IX03 guardrail check, ahead of the agentic boot gate.
    guard = calls.index(GUARD)
    assert calls.index("assert_guardrail_flags_configured") < guard
    assert guard < calls.index("verify_agentic_boot")


def test_main_runs_the_tier_guard_before_any_router_is_mounted():
    statements = _top_level_statements()

    def _index(pred) -> int:
        return next(i for i, node in enumerate(statements) if pred(node))

    def _is_include_router(node: ast.stmt) -> bool:
        return (
            isinstance(node, ast.Expr)
            and isinstance(node.value, ast.Call)
            and isinstance(node.value.func, ast.Attribute)
            and node.value.func.attr == "include_router"
        )

    assert _index(lambda n: _is_call(n, GUARD)) < _index(_is_include_router)


def test_main_calls_the_tiering_guard_itself_once():
    """No local shadow: the name main calls IS tiering's guard, once."""
    assert main_module.assert_agent_tiers_self_hosted is tiering.assert_agent_tiers_self_hosted
    assert _top_level_calls().count(GUARD) == 1


_ENV_KEYS = (*tiering._PRODUCTION_ENV_KEYS, "ENV", *tiering._TIER_ENV.values())


def _run_main_boot_call(monkeypatch: pytest.MonkeyPatch, env: dict[str, str]) -> None:
    """Execute main.py's own module-level tier-guard statement — the exact
    AST node uvicorn runs on import — in main's namespace, against a
    controlled process env (no other boot guard is involved)."""
    (stmt,) = [n for n in _top_level_statements() if _is_call(n, GUARD)]
    for key in _ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    code = compile(ast.Module(body=[stmt], type_ignores=[]), main_module.__file__, "exec")
    exec(code, dict(vars(main_module)))


class TestTheBootCallMainRuns:
    """The env shapes the helm values give ai-svc (NODE_ENV=production in
    values.yaml, NODE_ENV=staging in values-staging.yaml) refuse a hosted
    override, as does every env the IX03 guardrail check binds; dev/test keep
    booting."""

    @pytest.mark.parametrize(
        "env",
        [
            {"NODE_ENV": "production"},
            {"NODE_ENV": "staging"},
            {"ENV": "production"},
            {"ENV": "staging"},
            # The guard's own production-like env still binds on its own.
            {"AIVO_ENV": "prod"},
            {"NODE_ENV": "Production"},
            {"DEPLOY_ENV": "production"},
        ],
        ids=lambda env: ",".join(f"{k}={v}" for k, v in env.items()),
    )
    @pytest.mark.parametrize("tier_env", sorted(tiering._TIER_ENV.values()))
    def test_hosted_override_refuses_to_boot(
        self, monkeypatch: pytest.MonkeyPatch, env: dict[str, str], tier_env: str
    ):
        with pytest.raises(RuntimeError, match="ai-svc refused to boot: AIVO_AGENT_MODELS_"):
            _run_main_boot_call(monkeypatch, {**env, tier_env: f"aivo-educore, {HOSTED}"})

    @pytest.mark.parametrize("node_env", ["production", "staging"])
    def test_aivo_overrides_boot(self, monkeypatch: pytest.MonkeyPatch, node_env: str):
        _run_main_boot_call(
            monkeypatch, {"NODE_ENV": node_env, "AIVO_AGENT_MODELS_PLAN": "aivo-reasoner"}
        )

    @pytest.mark.parametrize("node_env", ["production", "staging"])
    def test_no_overrides_boot(self, monkeypatch: pytest.MonkeyPatch, node_env: str):
        _run_main_boot_call(monkeypatch, {"NODE_ENV": node_env})

    @pytest.mark.parametrize("env", [{"NODE_ENV": "test"}, {"NODE_ENV": "development"}, {}])
    def test_dev_with_hosted_override_boots(
        self, monkeypatch: pytest.MonkeyPatch, env: dict[str, str]
    ):
        # Dev/test only warn: tier_chain drops the hosted entry at call time.
        _run_main_boot_call(
            monkeypatch, {**env, "AIVO_AGENT_MODELS_TEACH": "anthropic/claude-sonnet-4-6"}
        )

    def test_staging_binding_never_leaks_into_the_process_env(
        self, monkeypatch: pytest.MonkeyPatch
    ):
        """The boot call judges a COPY of the env: staging is not turned into
        AIVO_ENV=production for anything else in the pod."""
        _run_main_boot_call(monkeypatch, {"NODE_ENV": "staging"})
        assert "AIVO_ENV" not in os.environ

    def test_tier_chain_call_time_rule_is_unchanged_in_staging(self):
        """Only the boot judgement widens: at call time a staging pod's
        tier_chain still drops a hosted entry rather than raising."""
        env = {"NODE_ENV": "staging", "AIVO_AGENT_MODELS_DECISION": HOSTED}
        assert tiering.tier_chain("decision", env=env) == tiering.MODEL_TIERS["decision"]
