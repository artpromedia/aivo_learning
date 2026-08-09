"""Every provider call must be bounded.

A provider that accepts a request and then never answers is the one failure
the gateway's model-fallback loop cannot see: that loop only advances on
`except Exception`, so a call that never raises never falls back. Unbounded,
the await hangs until the CALLER's budget dies.

This is not hypothetical. It failed a post-image certification run: one
Gemini turn went out, no completion and no error ever came back, the service
stayed healthy answering /health throughout, and the eval died on its own
180 s socket timeout having scored nothing at all.

These tests pin the bound itself and the env override, so the timeout cannot
be dropped from either call path without a red test.
"""

import ast
import pathlib

import pytest

GATEWAY_SRC = (
    pathlib.Path(__file__).resolve().parents[1]
    / "src"
    / "ai_svc"
    / "services"
    / "llm_gateway.py"
)


def _timeout_fn():
    """Load the helper without dragging in the provider SDK.

    `_upstream_timeout_seconds` is a pure env-parsing function, so its tests
    should not depend on litellm importing cleanly — that pulls a native
    crypto chain whose breakage would masquerade as a missing timeout bound.
    A minimal stub stands in only when the real SDK is unavailable, so CI
    (where it imports fine) exercises the identical code path.
    """
    import sys
    import types

    try:  # pragma: no cover - depends on the toolchain, not on our logic
        import litellm  # noqa: F401
    except BaseException:  # a broken native dep raises PanicException, not ImportError
        stub = types.ModuleType("litellm")
        stub.set_verbose = False  # the only module-level attribute the gateway sets
        sys.modules.setdefault("litellm", stub)

    from ai_svc.services.llm_gateway import _upstream_timeout_seconds

    return _upstream_timeout_seconds


class TestUpstreamTimeoutValue:
    def test_defaults_to_a_positive_bound(self, monkeypatch):
        monkeypatch.delenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", raising=False)
        assert _timeout_fn()() == 45.0

    def test_default_leaves_headroom_under_the_certification_client_budget(self, monkeypatch):
        # The certification runner's own socket budget is 180 s
        # (agent_quality_eval/http_runner.py DEFAULT_TIMEOUT_SECONDS). The
        # upstream bound must be well under it, or a single stuck provider
        # still consumes the caller's whole allowance and scores nothing.
        monkeypatch.delenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", raising=False)
        assert _timeout_fn()() < 180.0

    def test_env_override_is_honored(self, monkeypatch):
        monkeypatch.setenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", "12.5")
        assert _timeout_fn()() == 12.5

    @pytest.mark.parametrize("bad", ["", "   ", "not-a-number", "0", "-5"])
    def test_unusable_override_falls_back_to_the_default_never_unbounded(
        self, monkeypatch, bad
    ):
        # A typo'd or non-positive override must not silently mean "no bound".
        monkeypatch.setenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", bad)
        assert _timeout_fn()() == 45.0


class TestEveryCallSiteIsBounded:
    """Static check: no `litellm.acompletion` may be issued unbounded.

    Asserted against the source rather than by mocking, so a NEW call site
    added later is caught too — the regression this guards against is an
    unbounded call existing at all, not one specific line behaving.
    """

    def test_no_acompletion_call_omits_a_timeout(self):
        tree = ast.parse(GATEWAY_SRC.read_text(encoding="utf-8"))
        unbounded: list[int] = []

        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            func = node.func
            if not (isinstance(func, ast.Attribute) and func.attr == "acompletion"):
                continue

            # Bound either by an explicit timeout= keyword, or by a **kwargs
            # dict that carries "timeout" (how both paths here do it).
            if any(kw.arg == "timeout" for kw in node.keywords):
                continue
            spread_names = {
                kw.value.id
                for kw in node.keywords
                if kw.arg is None and isinstance(kw.value, ast.Name)
            }
            if spread_names and _dicts_with_timeout(tree) & spread_names:
                continue
            unbounded.append(node.lineno)

        assert not unbounded, (
            f"unbounded litellm.acompletion call(s) at line(s) {unbounded} in "
            f"{GATEWAY_SRC.name}: a provider hang there blocks until the caller's "
            "budget expires and the model-fallback loop never engages"
        )


def _dicts_with_timeout(tree: ast.AST) -> set[str]:
    """Names of dict variables assigned a literal carrying a "timeout" key."""
    names: set[str] = set()
    for node in ast.walk(tree):
        if not isinstance(node, (ast.Assign, ast.AnnAssign)):
            continue
        value = node.value
        if not isinstance(value, ast.Dict):
            continue
        has_timeout = any(
            isinstance(k, ast.Constant) and k.value == "timeout" for k in value.keys
        )
        if not has_timeout:
            continue
        targets = node.targets if isinstance(node, ast.Assign) else [node.target]
        for target in targets:
            if isinstance(target, ast.Name):
                names.add(target.id)
    return names
