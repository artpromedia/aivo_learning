"""Python vocabulary + shape parity with the FROZEN @aivo/iep-contracts
ModelTurnRequest / ModelTurnResult contracts.

ai_svc.contracts.iep_agent restates the wire shapes as pydantic models; this
gate reads the generated JSON Schema artifacts under
packages/iep-contracts/schemas/ (themselves generated from
packages/iep-contracts/src/agent.ts + vocabulary.ts, the TypeScript source
of truth) and pins the Python restatement equal to them — every required
field, every property name, and every closed vocabulary — so a drift on
either side fails CI (the ADR 0042 twin-literal pattern, with the frozen
artifacts as the reference instead of a second literal block; same approach
as tests/test_tutor_agent_contract_parity.py and
model-serving-svc/tests/test_contract_parity.py).

Run with:  python3 -m pytest tests/test_iep_agent_contract_parity.py -q
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ai_svc.contracts.iep_agent import (
    AGENT_ACTIONS,
    AGENT_AUDIENCES,
    AGENT_MODES,
    AGENT_REASON_CODES,
    AGENT_REFUSAL_CODES,
    EVIDENCE_REF_KINDS,
    HOSTING_MODES,
    PROVENANCE_LABELS,
    RECOMMENDATION_MATERIALITY,
    AgentAnswerSegment,
    AgentProposal,
    AgentRefusal,
    AgentResponseEnvelope,
    EvidenceExtract,
    EvidenceRef,
    Fact,
    ModelTurnRequest,
    ModelTurnResult,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMAS = REPO_ROOT / "packages" / "iep-contracts" / "schemas"


def _load(artifact: str) -> dict[str, Any]:
    return json.loads((SCHEMAS / artifact).read_text())


def _resolve(doc: dict[str, Any], node: Any) -> Any:
    """Follow same-document ``$ref`` pointers (draft-07, ``#/a/b/c`` form)."""
    seen: set[str] = set()
    while isinstance(node, dict) and "$ref" in node:
        pointer = node["$ref"]
        assert pointer.startswith("#/"), f"unsupported $ref: {pointer}"
        assert pointer not in seen, f"circular $ref: {pointer}"
        seen.add(pointer)
        target: Any = doc
        for part in pointer[2:].split("/"):
            target = target[int(part)] if isinstance(target, list) else target[part]
        node = target
    return node


def _definition(doc: dict[str, Any], name: str) -> dict[str, Any]:
    return _resolve(doc, doc["definitions"][name])


def _required(model: type) -> set[str]:
    return {name for name, info in model.model_fields.items() if info.is_required()}


def _properties(model: type) -> set[str]:
    return set(model.model_fields)


REQUEST_DOC = _load("ModelTurnRequest.schema.json")
RESULT_DOC = _load("ModelTurnResult.schema.json")
REQUEST_SCHEMA = _definition(REQUEST_DOC, "ModelTurnRequest")
RESULT_SCHEMA = _definition(RESULT_DOC, "ModelTurnResult")
ENVELOPE_SCHEMA = _resolve(REQUEST_DOC, REQUEST_SCHEMA["properties"]["envelope"])


# ── ModelTurnRequest: field set + required set ───────────────────────────────


def test_model_turn_request_field_set_matches_schema():
    assert _properties(ModelTurnRequest) == set(REQUEST_SCHEMA["properties"])


def test_model_turn_request_required_fields_match_schema():
    assert _required(ModelTurnRequest) == set(REQUEST_SCHEMA["required"])


def test_evidence_extract_matches_schema():
    item_schema = _resolve(REQUEST_DOC, REQUEST_SCHEMA["properties"]["evidence"]["items"])
    assert _properties(EvidenceExtract) == set(item_schema["properties"])
    assert _required(EvidenceExtract) == set(item_schema["required"])


def test_fact_matches_schema():
    item_schema = _resolve(REQUEST_DOC, REQUEST_SCHEMA["properties"]["facts"]["items"])
    assert _properties(Fact) == set(item_schema["properties"])
    assert _required(Fact) == set(item_schema["required"])


# ── Envelope: field set + required set ───────────────────────────────────────


def test_envelope_field_set_matches_schema():
    assert _properties(AgentResponseEnvelope) == set(ENVELOPE_SCHEMA["properties"])


def test_envelope_required_fields_match_schema():
    assert _required(AgentResponseEnvelope) == set(ENVELOPE_SCHEMA["required"])


# ── ModelTurnResult: field set + required set (incl. nested shapes) ─────────


def test_model_turn_result_field_set_matches_schema():
    assert _properties(ModelTurnResult) == set(RESULT_SCHEMA["properties"])


def test_model_turn_result_required_fields_match_schema():
    assert _required(ModelTurnResult) == set(RESULT_SCHEMA["required"])


def test_answer_segment_matches_schema():
    item_schema = _resolve(RESULT_DOC, RESULT_SCHEMA["properties"]["answer"]["items"])
    assert _properties(AgentAnswerSegment) == set(item_schema["properties"])
    assert _required(AgentAnswerSegment) == set(item_schema["required"])


def test_evidence_ref_matches_schema():
    cites_schema = _resolve(
        RESULT_DOC,
        _resolve(RESULT_DOC, RESULT_SCHEMA["properties"]["answer"]["items"])["properties"]["cites"],
    )
    ref_schema = _resolve(RESULT_DOC, cites_schema["items"])
    assert _properties(EvidenceRef) == set(ref_schema["properties"])
    assert _required(EvidenceRef) == set(ref_schema["required"])


def test_refusal_matches_schema():
    refusal_schema = next(
        v for v in RESULT_SCHEMA["properties"]["refusal"]["anyOf"] if v.get("type") == "object"
    )
    assert _properties(AgentRefusal) == set(refusal_schema["properties"])
    assert _required(AgentRefusal) == set(refusal_schema["required"])


def test_proposal_matches_schema():
    proposal_schema = next(
        v for v in RESULT_SCHEMA["properties"]["proposal"]["anyOf"] if v.get("type") == "object"
    )
    assert _properties(AgentProposal) == set(proposal_schema["properties"])
    assert _required(AgentProposal) == set(proposal_schema["required"])


# ── Closed vocabularies: every enum, both directions ─────────────────────────


def test_audience_vocabulary_matches_schema():
    assert tuple(ENVELOPE_SCHEMA["properties"]["audience"]["enum"]) == AGENT_AUDIENCES


def test_mode_vocabulary_matches_schema():
    assert tuple(ENVELOPE_SCHEMA["properties"]["mode"]["enum"]) == AGENT_MODES


def test_hosting_mode_vocabulary_matches_schema():
    assert tuple(ENVELOPE_SCHEMA["properties"]["hostingMode"]["enum"]) == HOSTING_MODES
    assert tuple(RESULT_SCHEMA["properties"]["hostingMode"]["enum"]) == HOSTING_MODES


def test_allowed_actions_vocabulary_matches_schema():
    items = _resolve(REQUEST_DOC, REQUEST_SCHEMA["properties"]["allowedActions"]["items"])
    assert tuple(items["enum"]) == AGENT_ACTIONS


def test_action_vocabulary_matches_schema():
    assert tuple(RESULT_SCHEMA["properties"]["action"]["enum"]) == AGENT_ACTIONS


def test_refusal_codes_vocabulary_matches_schema():
    items = _resolve(REQUEST_DOC, REQUEST_SCHEMA["properties"]["refusalCodes"]["items"])
    assert tuple(items["enum"]) == AGENT_REFUSAL_CODES
    refusal_schema = next(
        v for v in RESULT_SCHEMA["properties"]["refusal"]["anyOf"] if v.get("type") == "object"
    )
    assert tuple(refusal_schema["properties"]["code"]["enum"]) == AGENT_REFUSAL_CODES


def test_reason_code_vocabulary_matches_schema():
    proposal_schema = next(
        v for v in RESULT_SCHEMA["properties"]["proposal"]["anyOf"] if v.get("type") == "object"
    )
    proposal_reason_items = _resolve(RESULT_DOC, proposal_schema["properties"]["reasonCodes"]["items"])
    assert tuple(proposal_reason_items["enum"]) == AGENT_REASON_CODES
    top_level_items = _resolve(RESULT_DOC, RESULT_SCHEMA["properties"]["reasonCodes"]["items"])
    assert tuple(top_level_items["enum"]) == AGENT_REASON_CODES


def test_provenance_label_vocabulary_matches_schema():
    item_schema = _resolve(RESULT_DOC, RESULT_SCHEMA["properties"]["answer"]["items"])
    assert tuple(item_schema["properties"]["label"]["enum"]) == PROVENANCE_LABELS


def test_evidence_ref_kind_vocabulary_matches_schema():
    answer_item = _resolve(RESULT_DOC, RESULT_SCHEMA["properties"]["answer"]["items"])
    cites_schema = _resolve(RESULT_DOC, answer_item["properties"]["cites"])
    ref_schema = _resolve(RESULT_DOC, cites_schema["items"])
    assert tuple(ref_schema["properties"]["kind"]["enum"]) == EVIDENCE_REF_KINDS


def test_recommendation_materiality_vocabulary_matches_schema():
    proposal_schema = next(
        v for v in RESULT_SCHEMA["properties"]["proposal"]["anyOf"] if v.get("type") == "object"
    )
    assert tuple(proposal_schema["properties"]["materiality"]["enum"]) == RECOMMENDATION_MATERIALITY
