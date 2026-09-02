"""Normalized-record schemas (CC-25): versioned, generated, evaluable by the
house fail-closed evaluator, and drift-pinned against the committed files."""

from __future__ import annotations

import json

import pytest

from aivo_ml.corpus.normalize import schemas
from aivo_ml.corpus.normalize.schemas import (
    CHANNELS,
    EXCLUSION_KINDS,
    NORMALIZATION_SCHEMA_VERSION,
    ROOT_SCHEMAS,
    UNIT_KIND_TO_SCHEMA,
    UNIT_KINDS,
    Detector,
    ExclusionRecord,
    Locator,
    canonical_json,
    digest_of,
    to_json,
)
from aivo_ml.corpus.source_cards import SchemaUnsupported, schema_issues

REQUIRED_ENVELOPE_FIELDS = {
    "unitId",
    "unitKind",
    "schemaVersion",
    "pipelineVersion",
    "derivedVersionId",
    "rawObjectSha256",
    "rawObjectKey",
    "sourceCardId",
    "sourceCardVersion",
    "authorityId",
    "authorityVersion",
    "locator",
    "language",
    "licence",
    "parser",
    "normalization",
    "quality",
    "contentSha256",
    "channels",
    "redacted",
}


def test_committed_schema_files_match_the_generator():
    assert schemas.committed_schema_drift() == []
    for name in ROOT_SCHEMAS:
        path = schemas.SCHEMA_DIR / f"{name}.schema.json"
        doc = json.loads(path.read_text(encoding="utf-8"))
        assert doc["contractVersion"] == NORMALIZATION_SCHEMA_VERSION
        assert doc["$id"].endswith(f":{name}:{NORMALIZATION_SCHEMA_VERSION}")
        assert doc["additionalProperties"] is False
        assert set(doc["required"]) == set(doc["properties"])


def test_every_schema_uses_only_keywords_the_house_evaluator_implements():
    for name, doc in schemas.generate_all_schemas().items():
        try:
            schema_issues(doc, {}, doc)
        except SchemaUnsupported as exc:  # pragma: no cover - the assertion message
            pytest.fail(f"{name}: {exc}")


def test_envelope_carries_every_mandated_provenance_field():
    doc = schemas.generate_schema("CurriculumStandard")
    envelope = doc["definitions"]["Envelope"]
    assert set(envelope["properties"]) >= REQUIRED_ENVELOPE_FIELDS
    assert set(envelope["required"]) == set(envelope["properties"])
    licence = doc["definitions"]["LicenceDecision"]["properties"]
    assert set(licence["classification"]["enum"]) >= {
        "TRAINING_CANDIDATE",
        "REFERENCE_OR_RAG_ONLY",
        "EVALUATION_ONLY",
        "HOLD_RIGHTS_UNCLEAR",
        "REJECTED",
        None,
    }
    assert envelope["properties"]["channels"]["items"]["enum"] == list(CHANNELS)


def test_curriculum_standard_schema_preserves_hierarchy_grade_dates_and_cross_references():
    props = schemas.generate_schema("CurriculumStandard")["properties"]
    assert {
        "code",
        "hierarchyPath",
        "parentCode",
        "gradeOrPhase",
        "subjectOrDomain",
        "strand",
        "objectiveText",
        "notes",
        "effectiveFrom",
        "effectiveUntil",
        "crossReferences",
        "label",
    } <= set(props)
    assert props["gradeOrPhase"]["type"] == ["string", "null"], "a missing grade stays null"


def test_unit_kinds_map_to_a_root_schema_each():
    assert set(UNIT_KIND_TO_SCHEMA) == set(UNIT_KINDS)
    assert set(UNIT_KIND_TO_SCHEMA.values()) <= set(ROOT_SCHEMAS)


def test_exclusion_vocabulary_names_every_required_third_party_class():
    assert {
        "embedded_image",
        "embedded_video",
        "embedded_audio",
        "logo",
        "trademark",
        "external_passage",
        "assessment_or_answer_key",
        "teacher_only",
        "personal_data",
        "secret_material",
        "separately_licensed_component",
        "card_third_party_exclusion",
        "descendant_card_ineligible",
        "descendant_card_unlocatable",
        "raw_digest_mismatch",
        "card_binding_mismatch",
        "near_duplicate",
        "low_quality",
        "ocr_required",
    } <= set(EXCLUSION_KINDS)


def _exclusion_record() -> dict:
    return to_json(
        ExclusionRecord(
            exclusion_id="nx-" + "0" * 24,
            kind="trademark",
            reason="trademark-string",
            disposition="noted",
            raw_object_sha256="a" * 64,
            raw_object_key="raw/" + "a" * 64,
            source_card_id="fx-doc",
            source_card_version="1",
            locator=Locator(None, "html[1]/body[1]/p[1]", 0, 10),
            unit_id=None,
            unit_kind="instructional_section",
            masked_excerpt="Fi***s",
            detector=Detector("exclusions", "1.0.0"),
            withheld_channels=(),
            pipeline_version="1.0.0",
            derived_version_id="dv-" + "0" * 32,
        )
    )


def test_record_validation_fails_closed():
    record = _exclusion_record()
    assert schemas.record_issues("ExclusionRecord", record) == []
    missing = dict(record)
    del missing["detector"]
    assert any("detector" in i for i in schemas.record_issues("ExclusionRecord", missing))
    wrong_enum = dict(record, kind="not-a-kind")
    assert any("not-in-enum" in i for i in schemas.record_issues("ExclusionRecord", wrong_enum))
    extra = dict(record, rawText="never")
    assert any("unknown-field" in i for i in schemas.record_issues("ExclusionRecord", extra))
    too_long = dict(record, maskedExcerpt="x" * 41)
    assert any("longer-than-40" in i for i in schemas.record_issues("ExclusionRecord", too_long))
    with pytest.raises(ValueError, match="ExclusionRecord record invalid"):
        schemas.validate_record("ExclusionRecord", wrong_enum)


def test_to_json_is_camel_case_and_digest_is_canonical():
    loc = to_json(Locator(3, "page:3/line:1-2", 5, 9))
    assert loc == {"page": 3, "itemPath": "page:3/line:1-2", "charStart": 5, "charEnd": 9}
    assert digest_of({"b": 1, "a": [1, 2]}) == digest_of({"a": [1, 2], "b": 1})
    assert canonical_json({"z": "é"}) == '{"z":"é"}'


def test_unit_schema_name_refuses_unknown_kind():
    assert schemas.unit_schema_name({"envelope": {"unitKind": "vocabulary"}}) == "Vocabulary"
    with pytest.raises(ValueError, match="unknown unit kind"):
        schemas.unit_schema_name({"envelope": {"unitKind": "poem"}})


def test_removed_span_carries_the_redaction_flag_and_new_kinds_are_registered():
    props = schemas.generate_schema("RemovedSpan")["properties"]
    assert props["redacted"] == {"type": "boolean"}
    assert {"removedText", "removedSha256", "charStart", "charEnd", "itemPath"} <= set(props)
    assert "card_exclusion_scope_unmatched" in EXCLUSION_KINDS
    assert "card_exclusion_scope_unmatched" in schemas.REVIEW_KINDS
    assert NORMALIZATION_SCHEMA_VERSION == "1.2.0" and schemas.PIPELINE_VERSION == "1.3.0"
