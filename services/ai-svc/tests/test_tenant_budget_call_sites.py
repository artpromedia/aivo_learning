"""CC-07 follow-up — tenant-budget call-site regression pins.

NEW-AI-SVC-CALLS-WITHOUT-TENANT-BUDGET: every ``generate_completion`` /
``generate_chat_completion`` call site in ``services/ai-svc/src`` must name
``tenant_id=`` (or be a verbatim ``**kwargs`` forwarder whose own callers
name it), so a hosted completion can never again reach the gateway with the
tenant silently dropped. The scan is AST-based (no allowlist): a new call
site that forgets the tenant fails this suite.

NEW-AI-SVC-STREAM-PATH-UNRECEIPTED: the streaming branch that returned the
raw provider stream without a receipt/ledger record is removed — ``stream``
is not a parameter of ``generate_chat_completion`` any more.

Plus the typed refusal contract: the gateway's strict mode, the boundary
helper, and the remediated routes (curriculum parse, homework OCR/adapt,
term-syllabus parse) refusing — or, for the term parser, honestly running
the local heuristic — instead of making an unbudgeted hosted call.
"""

from __future__ import annotations

import ast
import inspect
import os
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.curriculum as curriculum_mod
import ai_svc.routes.homework as homework_mod
import ai_svc.routes.term_syllabus as term_route_mod
import ai_svc.services.llm_gateway as llm_gateway
import ai_svc.services.term_syllabus_parser as term_parser_mod
import ai_svc.vision.homework_adapter as adapter_mod
import ai_svc.vision.ocr_processor as ocr_mod
from ai_svc.services import budget_caps
from ai_svc.services.budget_caps import (
    TenantBudgetRequired,
    require_tenant_budget,
    tenant_budget_required_envelope,
)

SRC = Path(__file__).resolve().parents[1] / "src" / "ai_svc"
# HW-1: the Aivo-hosted homework reading model entry egresses the learner's
# photo too, so it is held to the same "names tenant_id=" rule.
GATEWAY_FUNCS = frozenset(
    {"generate_completion", "generate_chat_completion", "read_homework_image"}
)
DEV_TOKEN = "dev-tutor-svc-internal"
TENANT = "tenant-callsite-test"

# The five call sites the gap ledger named (must all be present in the scan).
LEDGER_FILES = (
    "routes/curriculum.py",
    "routes/baseline_presentation.py",
    "services/term_syllabus_parser.py",
    "vision/homework_adapter.py",
    "vision/ocr_processor.py",
)


def _call_name(node: ast.Call) -> str | None:
    func = node.func
    if isinstance(func, ast.Name):
        return func.id
    if isinstance(func, ast.Attribute):
        return func.attr
    return None


class _SiteCollector(ast.NodeVisitor):
    """Collect gateway call sites with their enclosing function name."""

    def __init__(self) -> None:
        self.stack: list[str] = []
        self.sites: list[tuple[int, ast.Call, str | None]] = []
        self.calls: list[tuple[int, ast.Call]] = []

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self.stack.append(node.name)
        self.generic_visit(node)
        self.stack.pop()

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self.stack.append(node.name)
        self.generic_visit(node)
        self.stack.pop()

    def visit_Call(self, node: ast.Call) -> None:
        self.calls.append((node.lineno, node))
        if _call_name(node) in GATEWAY_FUNCS:
            self.sites.append((node.lineno, node, self.stack[-1] if self.stack else None))
        self.generic_visit(node)


def _passes_tenant(node: ast.Call) -> bool:
    return any(kw.arg == "tenant_id" for kw in node.keywords)


def _is_splat_forwarder(node: ast.Call) -> bool:
    return any(kw.arg is None for kw in node.keywords)


def _scan() -> tuple[list[str], list[str]]:
    """Return (all call sites as 'rel:line', violations)."""
    seen: list[str] = []
    violations: list[str] = []
    for path in sorted(SRC.rglob("*.py")):
        rel = path.relative_to(SRC).as_posix()
        if rel == "services/llm_gateway.py":
            continue  # the definitions themselves
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        collector = _SiteCollector()
        collector.visit(tree)
        for lineno, node, enclosing in collector.sites:
            label = f"{rel}:{lineno}"
            seen.append(label)
            if _passes_tenant(node):
                continue
            if _is_splat_forwarder(node) and enclosing:
                # A verbatim **kwargs forwarder is fine only when every call
                # of the forwarder in this module names tenant_id= itself.
                forward_calls = [c for _l, c in collector.calls if _call_name(c) == enclosing]
                if forward_calls and all(_passes_tenant(c) for c in forward_calls):
                    continue
                violations.append(
                    f"{label}: **kwargs forwarder `{enclosing}` has a caller without tenant_id="
                )
                continue
            violations.append(f"{label}: gateway call without tenant_id=")
    return seen, violations


def test_every_gateway_call_site_names_tenant_id():
    seen, violations = _scan()
    assert not violations, "\n".join(violations)
    # Sanity: the scan actually looked at the surface (no silent pass).
    assert len(seen) >= 20, seen
    for ledger_file in LEDGER_FILES:
        assert any(site.startswith(ledger_file + ":") for site in seen), ledger_file


def test_scanner_catches_a_planted_unbudgeted_call(tmp_path, monkeypatch):
    planted = tmp_path / "planted.py"
    planted.write_text(
        "async def f():\n"
        "    return await generate_completion(system_prompt='s', user_prompt='u')\n",
        encoding="utf-8",
    )
    monkeypatch.setattr("tests.test_tenant_budget_call_sites.SRC", tmp_path, raising=False)
    globals()["SRC"] = tmp_path
    try:
        _seen, violations = _scan()
    finally:
        globals()["SRC"] = Path(__file__).resolve().parents[1] / "src" / "ai_svc"
    assert violations == ["planted.py:2: gateway call without tenant_id="]


# ---------------------------------------------------------------------------
# Stream path removed (NEW-AI-SVC-STREAM-PATH-UNRECEIPTED)
# ---------------------------------------------------------------------------


def test_chat_completion_has_no_stream_parameter():
    params = inspect.signature(llm_gateway.generate_chat_completion).parameters
    assert "stream" not in params
    assert "tenant_id" in params


def test_gateway_source_has_no_streaming_provider_call():
    """No call in the gateway passes ``stream`` to the provider (AST, so the
    docstring that documents the removal cannot trip it)."""
    tree = ast.parse(inspect.getsource(llm_gateway))
    streaming_calls = [
        node.lineno
        for node in ast.walk(tree)
        if isinstance(node, ast.Call) and any(kw.arg == "stream" for kw in node.keywords)
    ]
    assert streaming_calls == []
    assert "stream" not in inspect.signature(llm_gateway.generate_chat_completion).parameters


@pytest.mark.asyncio
async def test_stream_keyword_is_a_type_error_and_never_reaches_the_provider(monkeypatch):
    async def boom(**_kwargs):
        raise AssertionError("provider must not be called")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", boom)
    with pytest.raises(TypeError):
        await llm_gateway.generate_chat_completion(
            messages=[{"role": "user", "content": "u"}], stream=True, tenant_id=TENANT
        )


# ---------------------------------------------------------------------------
# Typed refusal helper + gateway strict mode
# ---------------------------------------------------------------------------


def test_require_tenant_budget_refuses_empty_and_returns_trimmed():
    assert require_tenant_budget("  t-1 ", purpose="x") == "t-1"
    for empty in (None, "", "   "):
        with pytest.raises(TenantBudgetRequired) as info:
            require_tenant_budget(empty, purpose="curriculum.parse")
        assert info.value.purpose == "curriculum.parse"


def test_refusal_envelope_uses_closed_vocabulary():
    exc = TenantBudgetRequired("homework.ocr")
    body = tenant_budget_required_envelope(exc)
    assert body["error"]["code"] == "validation-failed"
    assert body["error"]["retryable"] is False
    assert body["error"]["details"] == {
        "reason": "tenant-budget-required",
        "purpose": "homework.ocr",
    }
    scoped = tenant_budget_required_envelope(exc, code="tenant-scope-violation")
    assert scoped["error"]["code"] == "tenant-scope-violation"
    with pytest.raises(ValueError):
        tenant_budget_required_envelope(exc, code="tenant-budget-required")


@pytest.fixture
def _fresh_ledger(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    budget_caps._reset_ledger_for_tests()
    yield
    budget_caps._reset_ledger_for_tests()


class _Resp:
    def __init__(self, content: str) -> None:
        self.choices = [type("C", (), {"message": type("M", (), {"content": content})()})()]
        self.usage = None


@pytest.mark.asyncio
async def test_strict_mode_refuses_an_empty_tenant_before_any_provider_call(
    monkeypatch, _fresh_ledger
):
    monkeypatch.setenv("AIVO_LLM_REQUIRE_TENANT_BUDGET", "1")
    monkeypatch.delenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", raising=False)
    calls: list[dict] = []

    async def fake_acompletion(**kwargs):
        calls.append(kwargs)
        return _Resp("answer")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)
    # The owned serving plane stands in for model-serving-svc; the vendor
    # SDK stub above exists only to prove it is never consulted.
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "aivo-educore")
    plane_calls: list[str] = []

    async def fake_plane(model_id, payload, tenant_id=None):
        plane_calls.append(model_id)
        return {"output": {"text": "answer"}, "deploymentId": "dep", "stage": "production"}

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_plane)

    with pytest.raises(TenantBudgetRequired):
        await llm_gateway.generate_completion(system_prompt="s", user_prompt="u", tenant_id=None)
    with pytest.raises(TenantBudgetRequired):
        await llm_gateway.generate_chat_completion(
            messages=[{"role": "user", "content": "u"}], tenant_id=""
        )
    assert calls == []
    assert plane_calls == []

    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=TENANT
    )
    assert result["content"] == "answer"
    assert calls == []
    assert len(plane_calls) == 1


@pytest.mark.asyncio
async def test_default_mode_keeps_the_historical_no_tenant_pass_through(monkeypatch, _fresh_ledger):
    monkeypatch.delenv("AIVO_LLM_REQUIRE_TENANT_BUDGET", raising=False)
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "aivo-educore")

    async def fake_plane(model_id, payload, tenant_id=None):
        return {"output": {"text": "answer"}, "deploymentId": "dep", "stage": "production"}

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_plane)
    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=None
    )
    assert result["content"] == "answer"


# ---------------------------------------------------------------------------
# Route boundaries: refuse (or honestly degrade) instead of unbudgeted egress
# ---------------------------------------------------------------------------


def _client(router) -> TestClient:
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def _recording_gateway(calls: list[dict], content: str):
    async def fake(**kwargs):
        calls.append(kwargs)
        return {
            "content": content,
            "model": "fake-model",
            "prompt_tokens": 1,
            "completion_tokens": 1,
        }

    return fake


@pytest.fixture(autouse=True)
def _dev_internal_token(monkeypatch):
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "test")


HEADERS = {"X-Internal-Auth": DEV_TOKEN}
CURRICULUM_JSON = (
    '{"title": "Week 1", "subject": "math", "topics": ["fractions"], "confidence": 0.9}'
)
LONG_TEXT = "Week 1: Fractions. Students will compare fractions with like denominators. " * 3


def test_curriculum_parse_refuses_without_tenant(monkeypatch):
    calls: list[dict] = []
    monkeypatch.setattr(
        curriculum_mod, "generate_completion", _recording_gateway(calls, CURRICULUM_JSON)
    )
    res = _client(curriculum_mod.router).post(
        "/api/ai/curriculum/parse", json={"text": LONG_TEXT}, headers=HEADERS
    )
    assert res.status_code == 400, res.text
    detail = res.json()
    err = detail.get("error") or detail.get("detail", {}).get("error")
    assert err["details"]["reason"] == "tenant-budget-required"
    assert calls == []


def test_curriculum_parse_charges_the_asserted_tenant(monkeypatch):
    calls: list[dict] = []
    monkeypatch.setattr(
        curriculum_mod, "generate_completion", _recording_gateway(calls, CURRICULUM_JSON)
    )
    res = _client(curriculum_mod.router).post(
        "/api/ai/curriculum/parse", json={"text": LONG_TEXT, "tenant_id": TENANT}, headers=HEADERS
    )
    assert res.status_code == 200, res.text
    assert calls and calls[0]["tenant_id"] == TENANT


# ADR 0024: uploads are validated (MIME allowlist, size, file signature) BEFORE
# the tenant/budget checks, so the fixture must be a real JPEG-signed payload.
JPEG_B64 = __import__("base64").b64encode(b"\xff\xd8\xff\xe0" + b"\x00" * 16).decode()


def test_homework_ocr_image_refuses_without_tenant_but_text_needs_none(monkeypatch):
    import ai_svc.vision.aivo_ocr as aivo_ocr_mod

    async def never(*_args, **_kwargs):
        raise AssertionError("vision model must not be reached without a tenant")

    # HW-1: the reading model is reached only through the Aivo gateway POST in
    # aivo_ocr; stub that transport so ANY model call fails the test.
    monkeypatch.setattr(aivo_ocr_mod.httpx.AsyncClient, "post", never)
    client = _client(homework_mod.router)
    res = client.post(
        "/api/ai/homework/ocr",
        json={"image_base64": JPEG_B64, "mime_type": "image/jpeg"},
        headers=HEADERS,
    )
    assert res.status_code == 400, res.text
    detail = res.json()
    err = detail.get("error") or detail.get("detail", {}).get("error")
    assert err["details"]["reason"] == "tenant-budget-required"

    # Pasted text never calls the model, so it needs no tenant.
    res = client.post("/api/ai/homework/ocr", json={"text_input": "1) 2 + 2 = ?"}, headers=HEADERS)
    assert res.status_code == 200, res.text
    assert res.json()["problems"][0]["problem_text"] == "2 + 2 = ?"


def test_homework_ocr_image_passes_the_tenant(monkeypatch):
    calls: list[dict] = []

    async def recording_read(**kwargs):
        calls.append(kwargs)
        return ocr_mod.OcrReading(
            text="1) 2+2 = ?",
            lines=None,
            truncated=False,
            model="aivo-vision",
            deployment_id="dep-1",
            artifact_digest=None,
            model_version=None,
        )

    monkeypatch.setattr(ocr_mod, "read_homework_image", recording_read)

    async def no_subject(_text):
        return None

    monkeypatch.setattr(ocr_mod, "detect_subject", no_subject)
    res = _client(homework_mod.router).post(
        "/api/ai/homework/ocr",
        json={"image_base64": JPEG_B64, "mime_type": "image/jpeg", "tenant_id": TENANT},
        headers=HEADERS,
    )
    assert res.status_code == 200, res.text
    assert calls and calls[0]["tenant_id"] == TENANT


ADAPT_OUTPUT = (
    '{"original_summary": "x", "adapted_problems": [{"problem_number": 1, '
    '"original": "2+2", "adapted": "2 + 2 = ?"}], "parent_guide": "", "estimated_minutes": 5}'
)


def test_homework_adapt_refuses_without_tenant_and_passes_it_when_present(monkeypatch):
    calls: list[dict] = []
    monkeypatch.setattr(adapter_mod, "generate_completion", _recording_gateway(calls, ADAPT_OUTPUT))
    client = _client(homework_mod.router)
    problems = [{"number": 1, "problem_text": "2+2"}]
    res = client.post(
        "/api/ai/homework/adapt",
        json={"extracted_problems": problems, "brain_context": {}},
        headers=HEADERS,
    )
    assert res.status_code == 400, res.text
    assert calls == []

    res = client.post(
        "/api/ai/homework/adapt",
        json={"extracted_problems": problems, "brain_context": {}, "tenant_id": TENANT},
        headers=HEADERS,
    )
    assert res.status_code == 200, res.text
    assert calls and calls[0]["tenant_id"] == TENANT

    # The brain context's tenant is an accepted fallback (same field the
    # sibling routes trust under the internal credential).
    res = client.post(
        "/api/ai/homework/adapt",
        json={"extracted_problems": problems, "brain_context": {"tenant_id": "t-brain"}},
        headers=HEADERS,
    )
    assert res.status_code == 200, res.text
    assert calls[-1]["tenant_id"] == "t-brain"


TERM_DOC = "\n".join(
    f"Week {i}: Topic {i}\n- Students will do thing {i}\nStandards: 3.NF.A.{i}" for i in range(1, 6)
)
TERM_LLM_OUTPUT = (
    '{"units": [{"title": "Fractions", "duration_weeks": 2, "topics": ["halves"], '
    '"learning_objectives": ["students will compare"], "standards_addressed": [], '
    '"key_vocabulary": []}]}'
)


def test_term_parse_without_tenant_runs_the_local_parser_and_says_so(monkeypatch):
    calls: list[dict] = []
    monkeypatch.setattr(
        llm_gateway, "generate_completion_self_hosted", _recording_gateway(calls, TERM_LLM_OUTPUT)
    )
    res = _client(term_route_mod.router).post(
        "/api/ai/curriculum/parse-term",
        json={"text": TERM_DOC, "subject": "math", "use_llm": True},
        headers=HEADERS,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["parser"] == "heuristic"
    assert body["llm_skipped_reason"] == "tenant-budget-required"
    assert body["unit_count"] == 5
    assert calls == [], "no model call without a tenant"


def test_term_parse_with_tenant_charges_it(monkeypatch):
    calls: list[dict] = []
    monkeypatch.setattr(
        llm_gateway, "generate_completion_self_hosted", _recording_gateway(calls, TERM_LLM_OUTPUT)
    )
    res = _client(term_route_mod.router).post(
        "/api/ai/curriculum/parse-term",
        json={"text": TERM_DOC, "subject": "math", "use_llm": True, "tenant_id": TENANT},
        headers=HEADERS,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["parser"] == "llm"
    assert body["llm_skipped_reason"] is None
    assert calls and all(c["tenant_id"] == TENANT for c in calls)


@pytest.mark.asyncio
async def test_term_parser_heuristic_path_is_unchanged_when_llm_is_off():
    scope = await term_parser_mod.parse_term_syllabus(TERM_DOC, subject="math", use_llm=False)
    assert scope["parser"] == "heuristic"
    assert "llm_skipped_reason" not in scope
    assert sum(len(t["units"]) for t in scope["terms"]) == 5


def test_no_env_leak_between_tests():
    # Guard: the strict switch must never be left on for the rest of the suite.
    assert os.environ.get("AIVO_LLM_REQUIRE_TENANT_BUDGET") in (None, "")
