"""GL-A8-2 — the two LLM gateways must not drift.

brain-svc restates ai-svc's MODEL_PRIORITY as a twin literal (no
cross-service Python imports exist in this repo). This test parses the
ai-svc source with `ast` and pins the two chains equal, the same drift gate
the ADR 0042 approval contract uses. It also pins the upstream timeout
default so brain-svc keeps the hang-to-error conversion ai-svc relies on.
"""
import ast
from pathlib import Path

from brain_svc.services.llm_gateway import (
    MODEL_PRIORITY,
    _upstream_timeout_seconds,
    build_model_chain,
)

AI_SVC_GATEWAY = (
    Path(__file__).resolve().parents[2]
    / "ai-svc"
    / "src"
    / "ai_svc"
    / "services"
    / "llm_gateway.py"
)


def _ai_svc_model_priority() -> list[str]:
    tree = ast.parse(AI_SVC_GATEWAY.read_text())
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id == "MODEL_PRIORITY":
                    value = ast.literal_eval(node.value)
                    assert isinstance(value, list)
                    return value
    raise AssertionError(f"MODEL_PRIORITY not found in {AI_SVC_GATEWAY}")


def test_model_priority_matches_ai_svc():
    assert MODEL_PRIORITY == _ai_svc_model_priority(), (
        "brain-svc MODEL_PRIORITY drifted from ai-svc — update BOTH twin "
        "literals together (services/ai-svc and services/brain-svc llm_gateway.py)"
    )


def test_upstream_timeout_default_is_bounded(monkeypatch):
    monkeypatch.delenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", raising=False)
    assert _upstream_timeout_seconds() == 45.0
    monkeypatch.setenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", "12.5")
    assert _upstream_timeout_seconds() == 12.5
    monkeypatch.setenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", "-3")
    assert _upstream_timeout_seconds() == 45.0
    monkeypatch.setenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", "banana")
    assert _upstream_timeout_seconds() == 45.0


def test_preferred_model_not_double_tried():
    chain = build_model_chain("anthropic/claude-sonnet-4-6")
    assert chain[0] == "anthropic/claude-sonnet-4-6"
    assert chain.count("anthropic/claude-sonnet-4-6") == 1
