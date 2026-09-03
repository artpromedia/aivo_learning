"""CC-12 — Python / TypeScript / JSON-Schema parity for the authority contracts.

The frozen contract package publishes `CurriculumAuthorityResolution`,
`CurriculumAuthorityRecord` and `CurriculumAuthorityCoverage` as JSON Schema
artifacts generated from the Zod definitions. This suite validates the REAL
Python output — every committed golden response, every bundled authority
record, and a live coverage summary — against those artifacts, so the three
descriptions of the wire shape are proven to agree rather than assumed to.

A missing artifact is a hard failure (never a skip): parity is the claim.
"""

from __future__ import annotations

import json
from pathlib import Path

import jsonschema
import pytest

from curriculum_svc.authority_graph import authority_to_dict, get_graph
from curriculum_svc.catalogue import get_catalogue
from curriculum_svc.coverage import authority_coverage

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCHEMAS = _REPO_ROOT / "packages" / "aivo-intelligence-contracts" / "schemas"
_GOLDEN = (
    _REPO_ROOT
    / "services"
    / "curriculum-svc"
    / "src"
    / "curriculum_svc"
    / "data"
    / "authority_resolver_golden_cases.json"
)


def _schema(name: str) -> dict:
    path = _SCHEMAS / f"{name}.schema.json"
    assert path.exists(), (
        f"{path} is missing — run `pnpm --filter @aivo/aivo-intelligence-contracts build schemas:generate`"
    )
    return json.loads(path.read_text(encoding="utf-8"))


def _validator(name: str) -> jsonschema.Draft7Validator:
    return jsonschema.Draft7Validator(_schema(name))


_GOLDEN_CASES = json.loads(_GOLDEN.read_text(encoding="utf-8"))["cases"]


@pytest.mark.parametrize("case", _GOLDEN_CASES, ids=lambda c: c["id"])
def test_every_golden_resolution_validates_against_the_frozen_json_schema(case):
    errors = sorted(
        _validator("CurriculumAuthorityResolution").iter_errors(case["response"]), key=str
    )
    assert errors == [], "\n".join(e.message for e in errors)


def test_the_resolution_schema_is_a_closed_discriminated_union():
    schema = _schema("CurriculumAuthorityResolution")
    body = schema["definitions"]["CurriculumAuthorityResolution"]
    variants = body.get("anyOf") or body.get("oneOf")
    assert variants and len(variants) == 2
    statuses = {v["properties"]["status"]["const"] for v in variants}
    assert statuses == {"resolved", "unresolved"}
    # Unknown keys are rejected on both branches (strict contract).
    assert all(v.get("additionalProperties") is False for v in variants)
    resolved = next(v for v in variants if v["properties"]["status"]["const"] == "resolved")
    for pin in ("authorityId", "authorityVersionId", "language", "gradeScheme", "coverage"):
        assert pin in resolved["required"], pin
    unresolved = next(v for v in variants if v["properties"]["status"]["const"] == "unresolved")
    for key in ("reason", "selectionRequired", "candidates"):
        assert key in unresolved["required"], key


def test_the_record_schema_requires_evidenced_subjects_and_at_least_one_language():
    schema = _schema("CurriculumAuthorityRecord")
    body = schema["definitions"]["CurriculumAuthorityRecord"]
    assert "subjects" in body["required"] and "subjectsEvidence" in body["required"]
    assert body["properties"]["languages"]["minItems"] == 1
    # The subjects ↔ subjectsEvidence agreement is a cross-field rule the
    # generator carries into the artifact (draft-07 if/then/else), so a
    # non-TypeScript consumer rejects the same records the Zod layer rejects.
    assert any("subjectsEvidence" in json.dumps(clause) for clause in body.get("allOf", []))
    validator = _validator("CurriculumAuthorityRecord")
    good = authority_to_dict(get_graph().authority("gb-eng-dfe"))
    assert validator.is_valid(good)
    assert not validator.is_valid({**good, "subjects": [], "subjectsEvidence": "catalogue:x"})
    assert not validator.is_valid({**good, "subjectsEvidence": "not_evidenced"})
    assert validator.is_valid({**good, "subjects": [], "subjectsEvidence": "not_evidenced"})
    assert not validator.is_valid({**good, "languages": []})
    assert not validator.is_valid({**good, "subjects": ["Math"]})
    # Editions carry `subjects` too (the edition schema is inlined by the generator).
    assert "subjects" in json.dumps(body["properties"]["editions"])
    bad_edition = {**good, "editions": [{**good["editions"][0], "subjects": ["Math"]}]}
    assert not validator.is_valid(bad_edition)


def test_the_resolution_schema_never_defaults_a_language():
    schema = _schema("CurriculumAuthorityResolution")
    body = schema["definitions"]["CurriculumAuthorityResolution"]
    variants = body.get("anyOf") or body.get("oneOf")
    resolved = next(v for v in variants if v["properties"]["status"]["const"] == "resolved")
    unresolved = next(v for v in variants if v["properties"]["status"]["const"] == "unresolved")
    assert "languageDefaulted" not in resolved["properties"]
    assert resolved["properties"]["language"]["minLength"] == 2
    assert "availableLanguages" in unresolved["required"]
    assert "language_selection_required" in unresolved["properties"]["reason"]["enum"]
    assert "subdivisionName" in json.dumps(resolved["properties"]["resolvedJurisdiction"])
    validator = _validator("CurriculumAuthorityResolution")
    good = next(c["response"] for c in _GOLDEN_CASES if c["response"]["status"] == "resolved")
    assert not validator.is_valid({**good, "languageDefaulted": True})
    sel = next(
        c["response"]
        for c in _GOLDEN_CASES
        if c["response"].get("reason") == "language_selection_required"
    )
    assert validator.is_valid(sel) and len(sel["availableLanguages"]) > 1


def test_a_tampered_resolution_fails_the_schema():
    validator = _validator("CurriculumAuthorityResolution")
    good = next(c["response"] for c in _GOLDEN_CASES if c["response"]["status"] == "resolved")
    assert validator.is_valid(good)
    assert not validator.is_valid({**good, "status": "seeded"})
    assert not validator.is_valid({**good, "authorityVersionId": None})
    assert not validator.is_valid({**good, "certifiedCurriculum": True})
    bad_unresolved = next(
        c["response"] for c in _GOLDEN_CASES if c["response"]["status"] == "unresolved"
    )
    assert not validator.is_valid({**bad_unresolved, "reason": "guessed"})


@pytest.mark.parametrize("authority_id", sorted(get_graph().authorities))
def test_every_bundled_authority_record_validates(authority_id):
    record = authority_to_dict(get_graph().authority(authority_id))
    errors = sorted(_validator("CurriculumAuthorityRecord").iter_errors(record), key=str)
    assert errors == [], "\n".join(e.message for e in errors)


def test_live_coverage_validates():
    validator = _validator("CurriculumAuthorityCoverage")
    cat = get_catalogue()
    for aid in ("gb-eng-dfe", "us-tx-tea", "sa-moe", "us-ccss"):
        cov = authority_coverage(cat, aid)
        errors = sorted(validator.iter_errors(cov), key=str)
        assert errors == [], f"{aid}: " + "\n".join(e.message for e in errors)
    # And the ladder vocabulary matches the Python one exactly.
    schema = _schema("CurriculumAuthorityCoverage")
    states = schema["definitions"]["CurriculumAuthorityCoverage"]["properties"]["state"]["enum"]
    from curriculum_svc.authority_graph import COVERAGE_STATES

    assert list(states) == list(COVERAGE_STATES)
