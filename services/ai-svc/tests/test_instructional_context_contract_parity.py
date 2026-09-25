"""Contract parity for ``SubjectInstructionalContext`` (four-area Discovery P04).

The shared golden corpus
(packages/aivo-intelligence-contracts/schemas/golden/instructional-context.cases.json)
is the single reference: every ``cases[].context`` must be accepted by the
generated draft-07 schema, the pydantic twin and the twin's cross-field rules,
and its fingerprint must recompute byte-for-byte; every ``rejectCases[].context``
must be rejected with exactly its ``rule``; ``subjectResolutions`` pins the
Python port of ``resolveDiscoverySubject``. The vocabularies restated in the
twin are diffed against the schema enums so a drift on either side fails here.

ImportError on jsonschema is a hard failure, never a skip (model-serving parity
pattern): ``jsonschema>=4.20`` is pinned in requirements-dev.txt.

Run with:  python3 -m pytest tests/test_instructional_context_contract_parity.py -q
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import jsonschema
import pytest
from pydantic import ValidationError

from ai_svc.contracts.instructional_context import (
    ACCESS_BREAK_POLICIES,
    ACCESS_HINT_POLICIES,
    ACCESS_PLAN_RESPONSE_MODES,
    ACCESS_SCAFFOLD_TIERS,
    ACCESS_STEP_SIZES,
    ACCESS_SUPPORT_LEVELS,
    DELIVERY_BAND_SOURCES,
    DISCOVERY_AREA_KEYS,
    DISCOVERY_SECTION_KEYS,
    ELA_SUBDOMAIN_KEYS,
    EVIDENCE_SUFFICIENCY_LEVELS,
    INSTRUCTIONAL_ACADEMIC_STATES,
    MEASUREMENT_CLAIM_KINDS,
    NON_ACADEMIC_CONTEXT_STATES,
    OPERATIONAL_GRADE_BANDS,
    compute_fingerprint,
    instructional_context_issues,
    parse_context,
    resolve_discovery_subject,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
CONTRACTS = REPO_ROOT / "packages" / "aivo-intelligence-contracts"
SCHEMA_PATH = CONTRACTS / "schemas" / "SubjectInstructionalContext.schema.json"
GOLDEN_PATH = CONTRACTS / "schemas" / "golden" / "instructional-context.cases.json"


def _json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text())


SCHEMA = _json(SCHEMA_PATH)
GOLDEN = _json(GOLDEN_PATH)
CASES = GOLDEN["cases"]
REJECT_CASES = GOLDEN["rejectCases"]
VALIDATOR = jsonschema.Draft7Validator(SCHEMA)


def _def() -> dict[str, Any]:
    return SCHEMA["definitions"]["SubjectInstructionalContext"]


def _prop_enum(*path: str) -> list[str]:
    node: Any = _def()["properties"]
    for i, part in enumerate(path):
        node = node[part]
        if i < len(path) - 1:
            node = node.get("properties", node)
    return list(node["enum"])


# --------------------------------------------------------------------------- #
# Vocabulary parity: twin tuples equal the generated schema enums.
# --------------------------------------------------------------------------- #

def test_grade_band_enum_matches_schema() -> None:
    node = _def()["properties"]["classObjective"]["properties"]["enrolledGrade"]
    schema_bands = next(b["enum"] for b in node["anyOf"] if "enum" in b)
    assert list(OPERATIONAL_GRADE_BANDS) == schema_bands


def test_academic_state_enum_matches_schema() -> None:
    assert list(INSTRUCTIONAL_ACADEMIC_STATES) == _prop_enum("academic", "state")


def test_claim_kind_enum_matches_schema() -> None:
    node = _def()["properties"]["academic"]["properties"]["claimKind"]
    enum = next(b["enum"] for b in node["anyOf"] if "enum" in b)
    assert list(MEASUREMENT_CLAIM_KINDS) == enum


def test_delivery_band_source_enum_matches_schema() -> None:
    assert list(DELIVERY_BAND_SOURCES) == _prop_enum("operational", "deliveryBandSource")


def test_area_and_section_enums_match_schema() -> None:
    area_node = _def()["properties"]["area"]
    area_enum = next(b["enum"] for b in area_node["anyOf"] if "enum" in b)
    assert list(DISCOVERY_AREA_KEYS) == area_enum
    section_node = _def()["properties"]["missingEvidence"]["items"]
    assert list(DISCOVERY_SECTION_KEYS) == section_node["enum"]


def test_response_mode_enum_matches_schema() -> None:
    node = _def()["properties"]["access"]["properties"]["responseModes"]["items"]
    assert list(ACCESS_PLAN_RESPONSE_MODES) == node["enum"]


def test_non_academic_and_subdomain_enums_match_schema() -> None:
    comm = _def()["properties"]["communication"]["properties"]["state"]
    assert list(NON_ACADEMIC_CONTEXT_STATES) == comm["enum"]
    sub_node = _def()["properties"]["subdomain"]
    sub_enum = next(b["enum"] for b in sub_node["anyOf"] if "enum" in b)
    assert list(ELA_SUBDOMAIN_KEYS) == sub_enum


def test_access_plan_enums_present_in_twin() -> None:
    # These are exercised by the golden access plans below; assert the tuples
    # are non-empty and sane so a future edit cannot silently empty them.
    for vocab in (ACCESS_SUPPORT_LEVELS, ACCESS_STEP_SIZES, ACCESS_HINT_POLICIES,
                  ACCESS_BREAK_POLICIES, ACCESS_SCAFFOLD_TIERS, EVIDENCE_SUFFICIENCY_LEVELS):
        assert len(vocab) >= 3


# --------------------------------------------------------------------------- #
# Valid cases: schema-valid, pydantic-valid, no cross-field issues, fingerprint.
# --------------------------------------------------------------------------- #

@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_valid_case_passes_schema_pydantic_and_fingerprint(case: dict[str, Any]) -> None:
    ctx = case["context"]
    VALIDATOR.validate(ctx)  # draft-07
    parse_context(ctx)  # pydantic structural
    assert instructional_context_issues(ctx) == []  # cross-field
    assert compute_fingerprint(ctx) == ctx["fingerprint"]  # byte-for-byte


# --------------------------------------------------------------------------- #
# Reject cases: rejected with exactly the stated rule.
# --------------------------------------------------------------------------- #

@pytest.mark.parametrize("rc", REJECT_CASES, ids=[c["id"] for c in REJECT_CASES])
def test_reject_case_rejected_with_expected_rule(rc: dict[str, Any]) -> None:
    ctx = rc["context"]
    rule = rc["rule"]

    structural = False
    try:
        parse_context(ctx)
    except ValidationError:
        structural = True

    if rule == "structural":
        assert structural, f"{rc['id']}: expected a structural (shape) rejection"
        return

    # A non-structural rule must be reported by the cross-field checker on an
    # otherwise structurally-valid context.
    assert not structural, f"{rc['id']}: unexpected structural rejection for rule {rule}"
    codes = [i["code"] for i in instructional_context_issues(ctx)]
    assert rule in codes, f"{rc['id']}: expected {rule}, got {codes}"

    # When the JSON Schema can express the rule, draft-07 must also reject.
    if rc.get("jsonSchemaRejects"):
        assert not VALIDATOR.is_valid(ctx), f"{rc['id']}: draft-07 should reject"


# --------------------------------------------------------------------------- #
# Subject resolution parity with resolveDiscoverySubject.
# --------------------------------------------------------------------------- #

@pytest.mark.parametrize(
    "res", GOLDEN["subjectResolutions"], ids=[r["requested"] for r in GOLDEN["subjectResolutions"]]
)
def test_subject_resolution_parity(res: dict[str, Any]) -> None:
    got = resolve_discovery_subject(res["requested"])
    assert got == {
        "recognized": res["recognized"],
        "canonical": res["canonical"],
        "umbrella": res["umbrella"],
        "area": res["area"],
        "subdomain": res["subdomain"],
    }
