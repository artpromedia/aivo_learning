"""CC-31 — the shadow-comparison contract with the curriculum retrieval
owner: only redacted query hashes, reason codes and comparison metrics
leave; the shadow never serves; failures are invisible; the ml-side
vocabulary is byte-identical to the curriculum-svc twin.
"""

from __future__ import annotations

import ast
import json
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "embed"))

from aivo_ml.corpus.release_gates import LEARNER_IDENTIFIER_PATTERNS
from aivo_ml.corpus.scanners import PII_PATTERNS
from aivo_ml.embed.evaluate import BM25Retriever, IndexEntry
from aivo_ml.embed.shadow import (
    FORBIDDEN_KEYS,
    KILL_SWITCH_ENV,
    OUTCOMES,
    REASON_CODES,
    SHADOW_SCHEMA,
    ShadowComparison,
    ShadowHashKey,
    ShadowRecordRefused,
    ShadowRunner,
    assert_redacted,
    hash_key_from_env,
    log_line,
    query_hash,
    validate_record,
)
from aivo_ml.evals.fingerprints import CONTENT_FIELD_NAMES

REPO = Path(__file__).resolve().parents[2]
TWIN = REPO / "services" / "curriculum-svc" / "src" / "curriculum_svc" / "embed_shadow.py"

ENTRIES = [
    IndexEntry(
        "e1",
        "compare fractions with unlike denominators",
        "en",
        "auth-A",
        "auth-A@2024",
        "3-5",
        "math",
    ),
    IndexEntry("e2", "phases of the moon", "en", "auth-A", "auth-A@2024", "3-5", "science"),
    IndexEntry("e3", "find the area of a rectangle", "en", "auth-A", "auth-A@2024", "3-5", "math"),
]
KEY = ShadowHashKey(version=1, key="test-shadow-hash-key")


class _Reversed:
    version = "test-shadow/1"

    def __init__(self, base):
        self.base = base

    def rank(self, query, k):
        return list(reversed(self.base.rank(query, k)))


class _Broken:
    version = "test-shadow-broken/1"

    def rank(self, query, k):
        raise RuntimeError("index unavailable: " + query)


def _runner(shadow, key=KEY, env=None):
    return ShadowRunner(
        BM25Retriever(ENTRIES),
        shadow,
        shadow_artifact_digest="sha256:" + "a" * 64,
        shadow_index_digest="sha256:" + "b" * 64,
        hash_key=key,
        env=env or {},
        k=3,
    )


def test_a_comparison_emits_only_a_hash_reason_codes_and_metrics():
    baseline = BM25Retriever(ENTRIES)
    record = _runner(_Reversed(baseline)).compare(
        "compare fractions area", "en", now="2026-09-02T00:00:00Z"
    )
    doc = record.to_dict()
    assert doc["schema"] == SHADOW_SCHEMA and doc["outcome"] == "compared"
    assert doc["served_by"] == "baseline" and doc["shadow_model_id"] == "aivo-embed"
    assert doc["query_hash"] == query_hash("compare fractions area", KEY)
    assert doc["query_hash"].startswith("hmac-sha256:v1:")
    assert "disagree_top1" in doc["reason_codes"]
    assert set(doc["reason_codes"]) <= set(REASON_CODES)
    assert doc["metrics"]["overlap_at_k"] == 1.0 and doc["metrics"]["kendall_tau"] == -1.0
    assert doc["metrics"]["top1_agreement"] == 0
    assert validate_record(doc) == []
    line = log_line(record)
    assert "compare fractions" not in line and "e1" not in line
    assert set(json.loads(line)) == set(doc)


def test_the_shadow_never_serves_and_a_shadow_failure_is_invisible():
    record = _runner(_Broken()).compare("phases of the moon", "en")
    assert record.outcome == "error" and record.reason_codes == ["shadow_error"]
    assert "index unavailable" not in json.dumps(record.to_dict())
    assert record.metrics.get("shadow_count") is None
    # nothing on the record could carry a ranking
    assert not set(record.to_dict()) & FORBIDDEN_KEYS
    assert set(OUTCOMES) == {"compared", "abstained", "error"}


def test_without_a_hash_key_or_with_the_kill_switch_the_shadow_abstains():
    record = _runner(_Reversed(BM25Retriever(ENTRIES)), key=None).compare("phases of the moon")
    assert record.outcome == "abstained" and record.reason_codes == ["abstained_no_hash_key"]
    assert record.query_hash is None
    off = _runner(_Reversed(BM25Retriever(ENTRIES)), env={KILL_SWITCH_ENV: "off"}).compare(
        "phases of the moon"
    )
    assert off.outcome == "abstained" and off.reason_codes == ["abstained_kill_switch"]
    assert hash_key_from_env({}) is None
    ring = hash_key_from_env(
        {"AIVO_EMBED_SHADOW_HASH_KEY_V1": "a", "AIVO_EMBED_SHADOW_HASH_KEY_V3": "c"}
    )
    assert ring == ShadowHashKey(version=3, key="c")


def test_query_hash_is_keyed_and_folded():
    assert query_hash("Compare   Fractions", KEY) == query_hash("compare fractions", KEY)
    assert query_hash("compare fractions", KEY) != query_hash(
        "compare fractions", ShadowHashKey(1, "other")
    )
    assert query_hash("compare fractions", KEY) != query_hash("compare fractionz", KEY)


@pytest.mark.parametrize(
    ("mutation", "expected"),
    [
        ({"learnerId": "L-123"}, "forbidden-key:$.learnerId"),
        ({"query": "what is a fraction"}, "forbidden-key:$.query"),
        ({"metrics": {"text": "compare fractions"}}, "content-field:$.metrics.text"),
        ({"reason_codes": ["agree_top1", "email me at kid@example.invalid"]}, "pii:email"),
        ({"baseline_version": "student id 12345678"}, "pii:student-id"),
        (
            {
                "query_language": "the learner typed a long question about fractions and moons and rectangles today"
            },
            "free-text:$.query_language",
        ),
    ],
)
def test_assert_redacted_refuses_content_identifiers_and_pii(mutation, expected):
    base = _runner(_Reversed(BM25Retriever(ENTRIES))).compare("phases of the moon").to_dict()
    base.update(mutation)
    with pytest.raises(ShadowRecordRefused) as excinfo:
        assert_redacted(base)
    assert any(expected in issue for issue in excinfo.value.issues), excinfo.value.issues
    assert any(expected in issue for issue in validate_record(base))


def test_validate_record_enforces_closed_vocabularies_and_the_baseline_serves():
    good = _runner(_Reversed(BM25Retriever(ENTRIES))).compare("phases of the moon").to_dict()
    assert validate_record({**good, "served_by": "shadow"}) == ["served_by-must-be-baseline"]
    assert "reason-code-unknown:promoted" in validate_record({**good, "reason_codes": ["promoted"]})
    assert "reason_codes-empty" in validate_record({**good, "reason_codes": []})
    assert "outcome:'served'" in validate_record({**good, "outcome": "served"})
    assert "query_hash-invalid" in validate_record({**good, "query_hash": "sha256:" + "0" * 64})
    abstained = ShadowComparison(
        outcome="abstained", reason_codes=["abstained_no_hash_key"], baseline_version="b"
    ).to_dict()
    assert validate_record(abstained) == []
    assert "query_hash-present-on-non-compared-record" in validate_record(
        {**abstained, "query_hash": good["query_hash"]}
    )
    with pytest.raises(ShadowRecordRefused):
        log_line(ShadowComparison(outcome="compared", reason_codes=["agree_top1"]))


def _literal(node: ast.expr):
    # frozenset({...}) / tuple((...)) wrappers around a literal
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and len(node.args) == 1:
        return ast.literal_eval(node.args[0])
    return ast.literal_eval(node)


def _twin_constant(name: str):
    tree = ast.parse(TWIN.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(t, ast.Name) and t.id == name for t in node.targets
        ):
            return _literal(node.value)
        if (
            isinstance(node, ast.AnnAssign)
            and isinstance(node.target, ast.Name)
            and node.target.id == name
            and node.value is not None
        ):
            return _literal(node.value)
    raise AssertionError(f"{name} not found in the curriculum-svc twin")


def test_the_curriculum_svc_twin_carries_the_same_contract():
    assert TWIN.exists(), "curriculum-svc embed_shadow.py twin missing"
    assert _twin_constant("SHADOW_SCHEMA") == SHADOW_SCHEMA
    assert tuple(_twin_constant("REASON_CODES")) == REASON_CODES
    assert tuple(_twin_constant("OUTCOMES")) == OUTCOMES
    assert set(_twin_constant("FORBIDDEN_KEYS")) == set(FORBIDDEN_KEYS)
    assert _twin_constant("SERVED_BY") == "baseline"
    # the twin's redaction validator uses the HOUSE patterns and content keys, verbatim
    house = [
        (name, pattern.pattern, bool(pattern.flags & re.IGNORECASE))
        for name, pattern in (*PII_PATTERNS, *LEARNER_IDENTIFIER_PATTERNS)
    ]
    assert [tuple(row) for row in _twin_constant("_PII_PATTERN_TABLE")] == house
    assert set(_twin_constant("CONTENT_KEYS")) == set(CONTENT_FIELD_NAMES)
