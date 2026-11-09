"""BX10 follow-up — ai-svc calls curriculum-svc under ``/api/curriculum``.

curriculum-svc mounts every router under ``/api/curriculum``
(curriculum_svc/main.py) and production sets ``CURRICULUM_SVC_URL`` to the
service ROOT (``http://curriculum-svc:3000``, svc-urls-configmap). The
grounding client used to call ``{base}/lookup``, ``{base}/jurisdictions/
resolve`` and ``{base}/districts/resolve`` — three 404s in production, so
every learner's grounding degraded to ``unavailable``. Pinned here:

  * the exact URL of all three calls (US ZIP path, non-US path, US pins
    without a ZIP), built by ONE helper that joins base + prefix + path;
  * a trailing slash on the base never doubles the separator; the base is
    read at call time; the unset default keeps the dev port;
  * curriculum-svc's own sources still mount those routers under the prefix
    and still declare those paths and every query param ai-svc sends, and
    the lookup still sends the ``standardsProvenance`` keys ai-svc reads.

Run with:  pytest services/ai-svc/tests/test_bx10_curriculum_svc_paths.py -v
"""

from __future__ import annotations

import ast
from pathlib import Path

import httpx
import pytest

from ai_svc.services import curriculum_client

BASE = "http://curriculum-svc:3000"
LOOKUP = f"{BASE}/api/curriculum/lookup"
JURISDICTIONS_RESOLVE = f"{BASE}/api/curriculum/jurisdictions/resolve"
DISTRICTS_RESOLVE = f"{BASE}/api/curriculum/districts/resolve"

REPO_ROOT = Path(__file__).resolve().parents[3]
CURRICULUM_SRC = REPO_ROOT / "services" / "curriculum-svc" / "src" / "curriculum_svc"


def _patch_async_client(monkeypatch: pytest.MonkeyPatch, transport: httpx.MockTransport) -> None:
    real_init = httpx.AsyncClient.__init__

    def _wrapped(self, *args, **kwargs):  # type: ignore[no-untyped-def]
        kwargs["transport"] = transport
        real_init(self, *args, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "__init__", _wrapped)


class _Recorder:
    """Every (url-without-query, params) pair curriculum-svc would have seen."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, str]]] = []

    def record(self, request: httpx.Request) -> str:
        url = str(request.url.copy_with(query=None))
        self.calls.append((url, dict(request.url.params.items())))
        return url

    def urls(self) -> list[str]:
        return [u for u, _ in self.calls]


_SKILL = {"id": "ccss.math.k.cc.a.1", "label": "Count to 100", "prerequisites": []}


def _handler(rec: _Recorder):
    def handler(request: httpx.Request) -> httpx.Response:
        url = rec.record(request)
        if url.endswith("/api/curriculum/districts/resolve"):
            return httpx.Response(
                200, json={"district": {"id": "mn-stpaul", "name": "SPPS", "state": "MN"}}
            )
        if url.endswith("/api/curriculum/jurisdictions/resolve"):
            return httpx.Response(
                200, json={"status": "resolved", "districtId": "ae-dubai", "region": "Dubai"}
            )
        if url.endswith("/api/curriculum/lookup"):
            if request.url.params.get("subject") == "math":
                return httpx.Response(200, json={"skills": [_SKILL]})
            return httpx.Response(200, json={"skills": []})
        # Anything else is the production 404 this file guards against.
        return httpx.Response(404)

    return handler


@pytest.fixture
def prod_base(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AIVO_FEATURE_CURRICULUM_GROUNDING", raising=False)
    monkeypatch.setenv("CURRICULUM_SVC_URL", BASE)


@pytest.fixture
def rec(monkeypatch: pytest.MonkeyPatch, prod_base: None) -> _Recorder:
    recorder = _Recorder()
    _patch_async_client(monkeypatch, httpx.MockTransport(_handler(recorder)))
    return recorder


class TestExactUrls:
    @pytest.mark.asyncio
    async def test_us_zip_path(self, rec: _Recorder) -> None:
        out = await curriculum_client.load_curriculum_grounding(
            zip_code="55101", grade_level="K", subjects=("math", "ela")
        )
        assert out["status"] == "grounded"
        assert rec.calls == [
            (DISTRICTS_RESOLVE, {"zipCode": "55101"}),
            (LOOKUP, {"zipCode": "55101", "subject": "math", "gradeBand": "K"}),
            (LOOKUP, {"zipCode": "55101", "subject": "ela", "gradeBand": "K"}),
        ]

    @pytest.mark.asyncio
    async def test_non_us_path(self, rec: _Recorder) -> None:
        out = await curriculum_client.load_curriculum_grounding(
            country="AE", region="Dubai", grade_level="Grade-1", subjects=("math",)
        )
        assert out["status"] == "grounded"
        assert rec.calls == [
            (JURISDICTIONS_RESOLVE, {"country": "AE", "region": "Dubai"}),
            (
                LOOKUP,
                {"country": "AE", "region": "Dubai", "subject": "math", "gradeBand": "Grade-1"},
            ),
        ]

    @pytest.mark.asyncio
    async def test_us_pins_without_zip(self, rec: _Recorder) -> None:
        out = await curriculum_client.load_curriculum_grounding(
            grade_level="3", district_id="4823640", subjects=("math",)
        )
        assert out["status"] == "grounded"
        assert rec.urls() == [JURISDICTIONS_RESOLVE, LOOKUP]
        assert rec.calls[0][1] == {"country": "US", "districtId": "4823640"}

    @pytest.mark.asyncio
    async def test_split_zip_falls_back_under_the_prefix(
        self, monkeypatch: pytest.MonkeyPatch, prod_base: None
    ) -> None:
        rec = _Recorder()

        def handler(request: httpx.Request) -> httpx.Response:
            url = rec.record(request)
            if url == DISTRICTS_RESOLVE:
                return httpx.Response(409, json={"detail": {"code": "postal_code_spans_districts"}})
            if url == JURISDICTIONS_RESOLVE:
                return httpx.Response(200, json={"status": "resolved", "districtId": "tx-1"})
            if url == LOOKUP:
                return httpx.Response(200, json={"skills": [_SKILL]})
            return httpx.Response(404)

        _patch_async_client(monkeypatch, httpx.MockTransport(handler))
        await curriculum_client.load_curriculum_grounding(
            zip_code="77002", grade_level="3", district_id="4823640", subjects=("math",)
        )
        assert rec.urls() == [DISTRICTS_RESOLVE, JURISDICTIONS_RESOLVE, LOOKUP]


class TestUrlHelper:
    def test_joins_base_prefix_and_path(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("CURRICULUM_SVC_URL", BASE)
        assert curriculum_client._curriculum_url("/lookup") == LOOKUP
        assert curriculum_client.CURRICULUM_API_PREFIX == "/api/curriculum"

    def test_trailing_slash_never_doubles(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("CURRICULUM_SVC_URL", f"{BASE}/")
        assert curriculum_client._curriculum_url("/districts/resolve") == DISTRICTS_RESOLVE

    def test_base_is_read_at_call_time(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("CURRICULUM_SVC_URL", "http://a:1")
        assert curriculum_client._curriculum_url("/lookup") == "http://a:1/api/curriculum/lookup"
        monkeypatch.setenv("CURRICULUM_SVC_URL", "http://b:2")
        assert curriculum_client._curriculum_url("/lookup") == "http://b:2/api/curriculum/lookup"

    @pytest.mark.parametrize("unset", [None, ""])
    def test_unset_base_keeps_the_dev_default(
        self, monkeypatch: pytest.MonkeyPatch, unset: str | None
    ) -> None:
        if unset is None:
            monkeypatch.delenv("CURRICULUM_SVC_URL", raising=False)
        else:
            monkeypatch.setenv("CURRICULUM_SVC_URL", unset)
        assert (
            curriculum_client._curriculum_url("/jurisdictions/resolve")
            == "http://localhost:3013/api/curriculum/jurisdictions/resolve"
        )


# ── curriculum-svc's own route table (source, not a running service) ──


def _parse(name: str) -> ast.Module:
    path = CURRICULUM_SRC / name
    if not path.is_file():  # pragma: no cover - service-only checkout
        pytest.skip(f"curriculum-svc source not in this checkout: {path}")
    return ast.parse(path.read_text(encoding="utf-8"))


def _route_params(module: ast.Module, route: str) -> set[str]:
    """Parameter names of the ``@router.get(route)`` handler in ``module``."""
    for node in module.body:
        if not isinstance(node, ast.FunctionDef):
            continue
        for deco in node.decorator_list:
            if (
                isinstance(deco, ast.Call)
                and isinstance(deco.func, ast.Attribute)
                and deco.func.attr == "get"
                and deco.args
                and isinstance(deco.args[0], ast.Constant)
                and deco.args[0].value == route
            ):
                return {a.arg for a in node.args.args}
    raise AssertionError(f"curriculum-svc declares no GET {route}")


def test_curriculum_svc_mounts_these_routers_under_the_prefix() -> None:
    prefixes: dict[str, str | None] = {}
    for node in ast.walk(_parse("main.py")):
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Attribute)
            and node.func.attr == "include_router"
            and node.args
            and isinstance(node.args[0], ast.Attribute)
            and isinstance(node.args[0].value, ast.Name)
        ):
            prefix = next(
                (
                    kw.value.value
                    for kw in node.keywords
                    if kw.arg == "prefix" and isinstance(kw.value, ast.Constant)
                ),
                None,
            )
            prefixes[node.args[0].value.id] = prefix
    assert prefixes["lookup"] == curriculum_client.CURRICULUM_API_PREFIX
    assert prefixes["jurisdictions"] == curriculum_client.CURRICULUM_API_PREFIX


def test_curriculum_svc_declares_every_path_and_param_ai_svc_sends() -> None:
    lookup = _parse("routes/lookup.py")
    jurisdictions = _parse("routes/jurisdictions.py")
    pins = {"districtId", "schoolId", "language"}
    assert {"zipCode", "districtId"} <= _route_params(lookup, "/districts/resolve")
    assert {"country", "region", *pins} <= _route_params(jurisdictions, "/jurisdictions/resolve")
    assert {
        "zipCode",
        "country",
        "region",
        "subject",
        "gradeBand",
        "learnerId",
        "classId",
        *pins,
    } <= _route_params(lookup, "/lookup")


def test_curriculum_svc_lookup_still_sends_the_provenance_keys_ai_svc_reads() -> None:
    """``_normalize_provenance`` reads ``resolution.standardsProvenance``'s
    ``provenance`` and ``stateCode``: the lookup's resolution model still
    declares the field and ``standards_provenance`` still returns both keys."""
    lookup = _parse("routes/lookup.py")
    (resolution_model,) = [
        node
        for node in lookup.body
        if isinstance(node, ast.ClassDef) and node.name == "LookupResolutionOut"
    ]
    assert "standardsProvenance" in {
        stmt.target.id
        for stmt in resolution_model.body
        if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name)
    }
    (provenance_fn,) = [
        node
        for node in _parse("state_standards.py").body
        if isinstance(node, ast.FunctionDef) and node.name == "standards_provenance"
    ]
    returned_keys = {
        key.value
        for node in ast.walk(provenance_fn)
        if isinstance(node, ast.Return) and isinstance(node.value, ast.Dict)
        for key in node.value.keys
        if isinstance(key, ast.Constant)
    }
    assert {"provenance", "stateCode"} <= returned_keys
