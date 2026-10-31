"""The gateway as the IMAGE lays it out, not as the checkout does (P02).

docker/Dockerfile.python-service puts this service's sources at
``/app/src/model_serving_svc/`` — four ancestors — while a checkout has
``services/model-serving-svc/src/model_serving_svc/`` under the repository
root. Fixed-depth ``Path(__file__).parents[N]`` lookups that are right in the
checkout are out of range in the image:

* staging deploy 35769424638 crash-looped on an import-time ``IndexError: 5``
  (guardrails/policy.py, fixed in bb496d41);
* staging audit run 35845416553 observed ``GET
  /api/model-serving/model-program/status/readiness`` answering HTTP 500 on
  the deployed image sha256:c9469b57… — reproduced locally at the image's
  path depth as ``IndexError: 4`` in operator_status.evidence_root.

CI installs aivo_ml editable and runs from the checkout, so neither defect is
visible to the other suites. These tests place the module anchor at the
image's depth, pin the evidence packaging the operator read model depends on,
and ban fixed-depth ancestor indexing in the service sources.
"""

from __future__ import annotations

import ast
import json
import re
from pathlib import Path, PurePosixPath

from fastapi.testclient import TestClient

from model_serving_svc import operator_status as dto
from model_serving_svc.routes import operator_status as operator_status_routes

SERVICE_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = SERVICE_ROOT.parents[1]
SRC = SERVICE_ROOT / "src" / "model_serving_svc"
DOCKERFILE = REPO_ROOT / "docker" / "Dockerfile.python-service"
DOCKERIGNORE = REPO_ROOT / ".dockerignore"
#: Where operator_status.py lives inside the published image.
IMAGE_ANCHOR = PurePosixPath("/app/src/model_serving_svc/operator_status.py")
READINESS = "/api/model-serving/model-program/status/readiness"


def test_evidence_root_does_not_index_past_the_image_root(monkeypatch):
    # parents[4] of the image path does not exist: the pre-fix lookup raised
    # IndexError here, which the route surfaced as HTTP 500.
    assert len(IMAGE_ANCHOR.parents) == 4
    assert dto.evidence_root({}) == REPO_ROOT  # checkout: the repo's own record
    monkeypatch.setattr(dto, "_source_anchor", lambda: Path(IMAGE_ANCHOR))
    # Nothing is packaged at /app on the test host: an honest "no root".
    assert dto.evidence_root({}) is None


def test_evidence_root_finds_the_packaged_record_at_image_depth(tmp_path, monkeypatch):
    """The image's /app, reproduced under tmp_path: sources at app/src/…, the
    committed evidence at the same repo-relative paths under app/ (what the
    Dockerfile COPY lines produce). The walk finds app/, whatever the depth."""
    app_root = tmp_path / "app"
    anchor = app_root / "src" / "model_serving_svc" / "operator_status.py"
    anchor.parent.mkdir(parents=True)
    anchor.write_text("# placeholder\n", encoding="utf-8")
    for rel in dto.EVIDENCE_FILES.values():
        target = app_root / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((REPO_ROOT / rel).read_bytes())
    monkeypatch.setattr(dto, "_source_anchor", lambda: anchor)
    root = dto.evidence_root({})
    assert root == app_root
    evidence = dto.load_committed_evidence(root)
    assert all(evidence[key] is not None for key in dto.EVIDENCE_FILES), evidence.keys()


def test_operator_readiness_answers_at_image_depth_instead_of_500(monkeypatch):
    """The audited GET itself, with the module anchored where the image puts
    it and no registry configured: a truthful readiness/1 document (the
    committed record is simply absent), never the IndexError 500."""
    monkeypatch.setattr(dto, "_source_anchor", lambda: Path(IMAGE_ANCHOR))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv(dto.EVIDENCE_ROOT_ENV, raising=False)
    monkeypatch.setenv("MODEL_SERVING_AUTH_MODE", "dual")
    monkeypatch.delenv("MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC", raising=False)
    monkeypatch.setenv("NODE_ENV", "staging")
    monkeypatch.setattr(operator_status_routes, "get_session", lambda: None)
    from model_serving_svc.main import app

    with TestClient(app) as client:
        response = client.get(READINESS)  # anonymous: the audit's dual-mode read
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["kind"] == "aivo.operator-status.readiness/1"
    assert body["evidenceRoot"] == "unavailable"
    for result in body["results"].values():
        assert result["status"] != "PASS"
        assert "truth-record-unavailable" in result["reasonCodes"]


_FIXED_DEPTH = re.compile(r"\.parents\s*\[\s*-?\d+\s*\]")


def test_no_fixed_depth_ancestor_indexing_in_service_sources():
    """``Path(...).parents[N]`` encodes the checkout's depth; the image is
    shallower (IndexError: 5 at import, IndexError: 4 per request). Resolve
    by walking ancestors for the target file instead."""
    offenders = []
    for path in sorted(SRC.rglob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        source = path.read_text(encoding="utf-8").splitlines()
        for node in ast.walk(tree):
            if (
                isinstance(node, ast.Subscript)
                and isinstance(node.value, ast.Attribute)
                and node.value.attr == "parents"
            ):
                offenders.append(f"{path.relative_to(SERVICE_ROOT)}:{node.lineno}")
        offenders.extend(
            f"{path.relative_to(SERVICE_ROOT)}:{i + 1}"
            for i, line in enumerate(source)
            if _FIXED_DEPTH.search(line) and not line.lstrip().startswith("#")
        )
    assert not sorted(set(offenders)), sorted(set(offenders))


def _dockerignore_excludes(rel: str, patterns: list[str]) -> bool:
    """Docker build-context semantics for the patterns this repository uses:
    ordered, last match wins, ``!`` re-includes, a pattern that matches a
    parent directory excludes everything below it."""
    parts = rel.split("/")
    candidates = ["/".join(parts[: i + 1]) for i in range(len(parts))]
    excluded = False
    for raw in patterns:
        negate = raw.startswith("!")
        pattern = (raw[1:] if negate else raw).strip("/")
        regex = re.escape(pattern).replace(r"\*\*/", "(?:.*/)?").replace(r"\*\*", ".*")
        regex = regex.replace(r"\*", "[^/]*").replace(r"\?", "[^/]")
        compiled = re.compile(f"^{regex}$")
        if any(compiled.match(c) for c in candidates):
            excluded = not negate
    return excluded


def test_image_packages_every_committed_evidence_file():
    """Every operator_status.EVIDENCE_FILES entry is COPY'd to /app/<same
    path> by the python-service Dockerfile AND survives the build context's
    .dockerignore — otherwise the deployed read model silently degrades to
    truth-record-unavailable / missing for that item."""
    dockerfile = DOCKERFILE.read_text(encoding="utf-8")
    patterns = [
        line.strip()
        for line in DOCKERIGNORE.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]
    for key, rel in dto.EVIDENCE_FILES.items():
        assert (REPO_ROOT / rel).is_file(), f"{key}: {rel} is not committed"
        json.loads((REPO_ROOT / rel).read_text(encoding="utf-8"))
        assert re.search(rf"^COPY {re.escape(rel)} \./{re.escape(rel)}$", dockerfile, re.M), (
            f"{key}: docker/Dockerfile.python-service does not COPY {rel} to /app/{rel}"
        )
        assert not _dockerignore_excludes(rel, patterns), f"{key}: .dockerignore excludes {rel}"


def test_dockerignore_emulation_matches_known_cases():
    patterns = [
        "infra",
        "!infra/runpod/aivo_runpod",
        "**/*.md",
        "**/coverage",
        "!ml/evals/coverage/supported-matrix.json",
    ]
    assert _dockerignore_excludes("infra/k8s/x.json", patterns)
    assert not _dockerignore_excludes("infra/runpod/aivo_runpod/a.py", patterns)
    assert _dockerignore_excludes("docs/readme.md", patterns)
    assert _dockerignore_excludes("ml/evals/coverage/other.json", patterns)
    assert not _dockerignore_excludes("ml/evals/coverage/supported-matrix.json", patterns)
    assert not _dockerignore_excludes("docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json", patterns)


def test_the_image_ships_the_eval_suite_registry_where_aivo_ml_looks():
    """aivo_ml is pip-installed in the image, so suite.py's repo-relative
    registry lookup (``parents[3]/evals/registry/suites``) lands under
    /usr/local/lib/pythonX.Y/. Staging refused the tutor's edu-eval/1.0.2
    scorecard as unknown-eval-suite while nothing was there."""
    from aivo_ml.evals import suite

    source = Path(suite.__file__).read_text(encoding="utf-8")
    assert 'Path(__file__).resolve().parents[3] / "evals" / "registry" / "suites"' in source
    text = DOCKERFILE.read_text(encoding="utf-8")
    runtime_from = re.findall(r"^FROM python:(\d+\.\d+)\S*\s*$", text, re.M)
    assert runtime_from, "runtime stage must be a python:X.Y base"
    installed = PurePosixPath(
        f"/usr/local/lib/python{runtime_from[-1]}/site-packages/aivo_ml/evals/suite.py"
    )
    expected = installed.parents[3] / "evals" / "registry" / "suites"
    assert f"COPY ml/evals/registry/suites/ {expected}/" in text
    assert (REPO_ROOT / "ml" / "evals" / "registry" / "suites" / "edu-eval-1.0.2.json").is_file()
