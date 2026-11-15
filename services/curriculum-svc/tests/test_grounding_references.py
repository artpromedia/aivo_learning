"""B21 — the grounding reference provider: verbatim CCSS passages whose
digests the model-serving gateway accepts, selected deterministically inside
the gateway's bounds, gated by the same coverage matrix, service-token only,
and expandable by registry data alone."""

from __future__ import annotations

import ast
import hashlib
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from curriculum_svc import grounding_references as gr
from curriculum_svc.main import app

REPO_ROOT = Path(__file__).resolve().parents[3]
GROUNDING_PY = (
    REPO_ROOT / "services/model-serving-svc/src/model_serving_svc/guardrails/grounding.py"
)
ROUTE = "/internal/grounding/references"
TOKEN = {"X-Service-Token": "aivo-internal-dev-token"}
MATH_35 = {"subject": "math", "gradeBand": "3-5", "language": "en", "jurisdiction": "US", "curriculum": "us-ccss"}

client = TestClient(app)


@pytest.fixture(autouse=True)
def _fresh_provider():
    gr.reset_for_tests()
    yield
    gr.reset_for_tests()


def _gateway_namespace() -> dict:
    """The gateway's own ``passage_digest`` and ``STANDARDS_CODE_RE``, taken
    from grounding.py's source (the package imports aivo_ml, which this
    service's venv does not install)."""
    tree = ast.parse(GROUNDING_PY.read_text(encoding="utf-8"))
    wanted = [
        node
        for node in tree.body
        if (isinstance(node, ast.FunctionDef) and node.name == "passage_digest")
        or (
            isinstance(node, ast.Assign)
            and any(isinstance(t, ast.Name) and t.id == "STANDARDS_CODE_RE" for t in node.targets)
        )
    ]
    assert len(wanted) == 2
    namespace: dict = {}
    exec(
        compile(ast.Module(body=wanted, type_ignores=[]), str(GROUNDING_PY), "exec"),
        {"hashlib": hashlib, "re": __import__("re")},
        namespace,
    )
    return namespace


def post(body: dict, headers: dict | None = None):
    return client.post(ROUTE, json=body, headers=TOKEN if headers is None else headers)


# ── Parity with the gateway ───────────────────────────────────────────────


def test_digests_and_codes_are_the_gateways():
    gateway = _gateway_namespace()
    assert gr.STANDARDS_CODE_RE.pattern == gateway["STANDARDS_CODE_RE"].pattern
    queries = ["how do I add 345 and 278", "fractions on a number line", "area of a rectangle"]
    seen = 0
    for query in queries:
        r = post({**MATH_35, "query": query})
        assert r.status_code == 200, r.text
        for item in r.json()["references"]:
            assert item["passageDigest"] == gateway["passage_digest"](item["passage"])
            assert item["passageDigest"] == gr.passage_digest(item["passage"])
            assert gateway["STANDARDS_CODE_RE"].fullmatch(item["standardCode"])
            assert item["authority"] == "CCSS"
            seen += 1
    assert seen > 0


def test_passages_are_verbatim_source_statements():
    source = json.loads(
        (REPO_ROOT / "packages/content-pack/data/sources/ccss/math-grade-3.json").read_text()
    )
    statements = {
        s["statementNotation"]: s["description"]
        for s in source["data"]["standards"].values()
        if s.get("statementNotation")
    }
    r = post({**MATH_35, "standardCodes": ["3.NBT.A.2"], "query": ""})
    first = r.json()["references"][0]
    assert first["passage"] == statements["CCSS.Math.Content.3.NBT.A.2"]


# ── Selection ─────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "spelling", ["3.NBT.A.2", "CCSS.Math.Content.3.NBT.A.2", "ccss.math.content.3.nbt.a.2", "3.NBT.2"]
)
def test_requested_standard_comes_first(spelling):
    r = post({**MATH_35, "standardCodes": [spelling], "query": "how do I add 345 and 278", "maxReferences": 6})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["coverage"] == "evaluated-limited"
    assert body["references"][0]["standardCode"] == "CCSS.Math.Content.3.NBT.A.2"
    codes = [ref["standardCode"] for ref in body["references"]]
    assert len(codes) == len(set(codes)) and 1 < len(codes) <= 6


def test_skill_id_resolves_through_the_catalogue():
    r = post({**MATH_35, "skillId": "ccss.math.3.nbt.a.2", "query": "anything"})
    assert r.json()["references"][0]["standardCode"] == "CCSS.Math.Content.3.NBT.A.2"


def test_unknown_codes_and_other_band_codes_are_ignored():
    r = post({**MATH_35, "standardCodes": ["8.EE.A.1", "NOPE.1.2"], "query": ""})
    assert r.status_code == 200
    assert r.json()["references"] == []


def test_omitted_curriculum_resolves_to_the_only_registered_one():
    body = {k: v for k, v in MATH_35.items() if k != "curriculum"}
    r = post({**body, "language": "en-US", "query": "add within 1000"})
    out = r.json()
    assert out["scope"]["curriculum"] == "us-ccss" and out["coverage"] == "evaluated-limited"
    assert out["references"]


def test_bounds_are_respected():
    query = "add subtract multiply divide whole numbers fractions decimals place value"
    default = post({**MATH_35, "query": query}).json()["references"]
    assert len(default) == gr.MAX_REFERENCES
    assert sum(len(x["passage"].encode()) for x in default) <= gr.MAX_REFERENCE_BYTES

    three = post({**MATH_35, "query": query, "maxReferences": 3}).json()["references"]
    assert len(three) == 3 and three == default[:3]

    small = post({**MATH_35, "query": query, "maxBytes": 400}).json()["references"]
    assert small and sum(len(x["passage"].encode()) for x in small) <= 400

    for over in ({"maxReferences": 13}, {"maxBytes": 16385}, {"maxReferences": 0}):
        assert post({**MATH_35, "query": query, **over}).status_code == 422
    assert post({**MATH_35, "query": "x" * (gr.MAX_QUERY_CHARS + 1)}).status_code == 422


@pytest.mark.parametrize(
    "scope",
    [
        {**MATH_35, "gradeBand": "9-12"},
        {**MATH_35, "subject": "science"},
        {**MATH_35, "gradeBand": "K-2"},  # sources exist; the matrix has no evidence
        {**MATH_35, "subject": "ela"},
        {**MATH_35, "jurisdiction": "GB"},
    ],
)
def test_unsupported_scopes_get_no_references(scope):
    r = post({**scope, "standardCodes": ["3.NBT.A.2"], "query": "add numbers"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["coverage"] == "unsupported" and body["references"] == []
    assert body["assetDigest"].startswith("sha256:")


def test_output_is_deterministic():
    request = {**MATH_35, "standardCodes": ["3.OA.A.1"], "query": "multiply and divide within 100"}
    first = post(request).json()
    gr.reset_for_tests()
    second = post(request).json()
    assert first == second
    assert first["assetDigest"] == gr.load_provider()[0].asset_digest


# ── Auth and exposure ─────────────────────────────────────────────────────


def test_requires_the_service_token(monkeypatch, sign_token, jwt_public_key_env):
    body = {**MATH_35, "query": "add"}
    assert post(body, headers={}).status_code == 401
    assert post(body, headers={"X-Service-Token": "wrong"}).status_code == 401
    # A verified user JWT authenticates /api/curriculum routes, never /internal.
    bearer = {"Authorization": f"Bearer {sign_token()}"}
    assert client.get(
        "/api/curriculum/lookup", params={"subject": "math", "gradeBand": "K", "zipCode": "55104"},
        headers=bearer,
    ).status_code == 200
    assert post(body, headers=bearer).status_code == 401
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "rotated")
    assert post(body).status_code == 401
    assert post(body, headers={"X-Service-Token": "rotated"}).status_code == 200


def test_route_is_internal_only():
    assert client.post(f"/api/curriculum{ROUTE}", json={**MATH_35, "query": "x"}, headers=TOKEN).status_code in (404, 405)
    # The schema is read in process: /openapi.json is not served outside
    # development/test (X11, curriculum_svc/api_docs.py).
    assert ROUTE not in app.openapi()["paths"]


def test_image_packages_the_sources():
    dockerfile = (REPO_ROOT / "docker/Dockerfile.python-service").read_text()
    assert "COPY packages/content-pack/data/sources/ ./packages/content-pack/data/sources/" in dockerfile
    assert "COPY ml/evals/coverage/supported-matrix.json" in dockerfile
    dockerignore = (REPO_ROOT / ".dockerignore").read_text().splitlines()
    assert not any(line.strip().startswith(("packages", "**/*.json")) for line in dockerignore)


def test_unavailable_sources_answer_503(monkeypatch, tmp_path):
    monkeypatch.setenv(gr.REGISTRY_ENV, str(tmp_path / "missing.json"))
    r = post({**MATH_35, "query": "add"})
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "dependency-unavailable"


def test_production_refuses_to_boot_without_sources(monkeypatch, tmp_path):
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.setenv(gr.REGISTRY_ENV, str(tmp_path / "missing.json"))
    with pytest.raises(RuntimeError, match="grounding references unavailable"):
        gr.verify_grounding_sources_or_raise()
    monkeypatch.delenv(gr.REGISTRY_ENV)
    gr.verify_grounding_sources_or_raise()  # the committed sources load


# ── The registry: coverage expands by data, license provenance gates ──────


def _write_source(tmp_path: Path, *, clearance: str = "cleared", code: str = "NGSS3-PS2-1",
                  pin: str | None = None) -> Path:
    passages = tmp_path / "passages.jsonl"
    passages.write_text(
        json.dumps({"passage": "Plan and conduct an investigation to provide evidence of the effects "
                               "of balanced and unbalanced forces on the motion of an object.",
                    "standardCode": code, "aliases": ["3-PS2-1"]}) + "\n"
        + json.dumps({"passage": "A passage without a code about magnets and forces."}) + "\n",
        encoding="utf-8",
    )
    registry = tmp_path / "registry.json"
    registry.write_text(json.dumps({
        "kind": gr.REGISTRY_KIND,
        "version": "test",
        "sources": [{
            "sourceId": "test-science",
            "authority": "TEST",
            "subject": "science", "language": "en", "jurisdiction": "US", "curriculum": "test-sci",
            "format": gr.FORMAT_REFERENCE_PASSAGES,
            "license": {
                "identifier": "CC0-1.0", "url": "https://example.invalid/license",
                "rightsHolder": "test", "attribution": "test", "servingClearance": clearance,
                "clearanceBasis": "test fixture", "recordedIn": ["test"],
            },
            "files": [{"path": "passages.jsonl", "gradeBand": "3-5",
                       "sha256": pin or hashlib.sha256(passages.read_bytes()).hexdigest()}],
        }],
    }), encoding="utf-8")
    return registry


def _write_matrix(tmp_path: Path) -> Path:
    matrix = json.loads((REPO_ROOT / "ml/evals/coverage/supported-matrix.json").read_text())
    matrix["pools"]["aivo-tutor"]["cells"].append({
        "subject": "science", "gradeBand": "3-5", "language": "en", "jurisdiction": "US",
        "curriculum": "test-sci", "state": "evaluated-limited", "reason": "test", "evidence": ["test"],
    })
    path = tmp_path / "matrix.json"
    path.write_text(json.dumps(matrix), encoding="utf-8")
    return path


def test_a_new_subject_is_registry_data_only(monkeypatch, tmp_path):
    monkeypatch.setenv(gr.REGISTRY_ENV, str(_write_source(tmp_path)))
    monkeypatch.setenv(gr.COVERAGE_MATRIX_ENV, str(_write_matrix(tmp_path)))
    r = post({"subject": "science", "gradeBand": "3-5", "language": "en", "jurisdiction": "US",
              "standardCodes": ["3-PS2-1"], "query": "magnets"})
    body = r.json()
    assert body["coverage"] == "evaluated-limited"
    assert [x["standardCode"] for x in body["references"]] == ["NGSS3-PS2-1", None]
    assert body["references"][0]["authority"] == "TEST"


@pytest.mark.parametrize(
    ("kwargs", "message"),
    [
        ({"clearance": "pending"}, "servingClearance"),
        ({"pin": "0" * 64}, "does not match the registry pin"),
        ({"code": "3.PS2.1"}, "not a shape the gateway accepts"),
    ],
)
def test_registry_refuses_uncleared_tampered_or_unshaped_sources(tmp_path, kwargs, message):
    with pytest.raises(gr.GroundingSourceError, match=message):
        gr.ReferenceIndex(_write_source(tmp_path, **kwargs))


def test_registry_refuses_a_missing_file(tmp_path):
    registry = _write_source(tmp_path)
    (tmp_path / "passages.jsonl").unlink()
    with pytest.raises(gr.GroundingSourceError, match="source file missing"):
        gr.ReferenceIndex(registry)


def test_committed_registry_records_license_provenance_per_source():
    index, _matrix = gr.load_provider()
    assert {s.source_id for s in index.sources} == {"us-ccss-math-k8", "us-ccss-ela-k8"}
    for source in index.sources:
        assert source.license["identifier"] == "CC-BY-3.0-US"
        assert source.license["servingClearance"] == "cleared"
        assert source.license["openReviews"], "the pending source-card review stays visible"
        assert source.grade_bands == ("K-2", "3-5", "6-8")
