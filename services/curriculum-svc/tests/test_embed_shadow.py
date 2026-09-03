"""CC-31 — curriculum-svc side of the aivo-embed shadow contract: only
redacted records are accepted and logged, the baseline always serves,
and the embedding hook stays disabled."""

from __future__ import annotations

import json
import logging

import pytest

from curriculum_svc.crosswalk_candidates import APPROVED_EMBEDDING_MODELS
from curriculum_svc.embed_shadow import (
    REASON_CODES,
    SHADOW_SCHEMA,
    ShadowComparisonLog,
    ShadowRecordRefused,
    redaction_issues,
    shadow_hook_status,
    validate_shadow_comparison,
)

GOOD = {
    "schema": SHADOW_SCHEMA,
    "version": "1.0.0",
    "outcome": "compared",
    "query_hash": "hmac-sha256:v1:" + "a" * 64,
    "query_language": "en",
    "k": 5,
    "served_by": "baseline",
    "baseline_version": "bm25-lexical/1.0.0",
    "shadow_model_id": "aivo-embed",
    "shadow_artifact_digest": "sha256:" + "b" * 64,
    "shadow_index_digest": "sha256:" + "c" * 64,
    "reason_codes": ["disagree_top1", "low_overlap"],
    "metrics": {
        "overlap_at_k": 0.25,
        "top1_agreement": 0,
        "kendall_tau": None,
        "baseline_count": 5,
        "shadow_count": 5,
        "baseline_latency_ms": 0.3,
        "shadow_latency_ms": 0.9,
    },
    "recorded_at": "2026-09-02T00:00:00Z",
}


def test_a_redacted_record_is_accepted_and_logged_as_canonical_json(caplog):
    sink = ShadowComparisonLog()
    with caplog.at_level(logging.INFO, logger="curriculum_svc.embed_shadow"):
        stored = sink.accept(GOOD)
    assert stored == GOOD and sink.records == [GOOD]
    line = next(
        r.getMessage() for r in caplog.records if "embed_shadow_comparison" in r.getMessage()
    )
    payload = json.loads(line.split(" ", 1)[1])
    assert payload["query_hash"] == GOOD["query_hash"]
    assert set(payload) == set(GOOD)
    summary = sink.summary()
    assert summary == {
        "records": 1,
        "byOutcome": {"compared": 1},
        "byReasonCode": {"disagree_top1": 1, "low_overlap": 1},
        "top1AgreementRate": 0.0,
        "servedBy": "baseline",
    }


@pytest.mark.parametrize(
    ("mutation", "expected"),
    [
        ({"learnerId": "L-1"}, "forbidden-key:$.learnerId"),
        ({"query": "which fractions are bigger"}, "forbidden-key:$.query"),
        ({"metrics": {"text": "compare fractions"}}, "content-field:$.metrics.text"),
        ({"baseline_version": "reach me at kid@example.invalid"}, "pii:email"),
        ({"query_language": "student id 4471-B"}, "pii:student-id"),
        (
            {
                "reason_codes": [
                    "agree_top1",
                    "the learner asked a very long question about the moon and the tides tonight",
                ]
            },
            "free-text",
        ),
        ({"served_by": "shadow"}, "served_by-must-be-baseline"),
        ({"reason_codes": ["served_from_shadow"]}, "reason-code-unknown:served_from_shadow"),
        ({"reason_codes": []}, "reason_codes-empty"),
        ({"outcome": "served"}, "outcome:'served'"),
        ({"query_hash": "sha256:" + "0" * 64}, "query_hash-invalid"),
        ({"shadow_model_id": "aivo-educore"}, "shadow_model_id:'aivo-educore'"),
        ({"metrics": {"overlap_at_k": "high"}}, "metric-not-numeric:overlap_at_k"),
        ({"schema": "aivo.embed-shadow-comparison/2"}, "schema:"),
    ],
)
def test_content_identifiers_pii_and_vocabulary_violations_are_refused(mutation, expected):
    record = {**GOOD, **mutation}
    issues = validate_shadow_comparison(record)
    assert any(expected in issue for issue in issues), issues
    with pytest.raises(ShadowRecordRefused):
        ShadowComparisonLog().accept(record)


def test_an_abstained_record_carries_no_hash_and_nothing_else_is_stored():
    abstained = {
        "schema": SHADOW_SCHEMA,
        "outcome": "abstained",
        "served_by": "baseline",
        "shadow_model_id": "aivo-embed",
        "reason_codes": ["abstained_no_hash_key"],
        "metrics": {},
    }
    assert validate_shadow_comparison(abstained) == []
    assert "query_hash-present-on-non-compared-record" in validate_shadow_comparison(
        {**abstained, "query_hash": GOOD["query_hash"]}
    )
    sink = ShadowComparisonLog()
    sink.accept(abstained)
    with pytest.raises(ShadowRecordRefused):
        sink.accept({**abstained, "ranking": ["e1", "e2"]})
    assert len(sink.records) == 1
    assert redaction_issues({"nested": [{"tenantId": "t"}]}) == [
        "forbidden-key:$.nested[0].tenantId"
    ]


def test_the_embedding_hook_stays_disabled_for_the_shadow_artifact():
    assert APPROVED_EMBEDDING_MODELS == ()
    status = shadow_hook_status(GOOD)
    assert status.enabled is False
    assert status.model_version == "aivo-embed/" + GOOD["shadow_artifact_digest"]
    assert "not a bypass" in status.reason
    assert set(REASON_CODES) >= {"agree_top1", "disagree_top1", "shadow_error"}
