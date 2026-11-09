"""CC-33 — the ``aivo-policy`` feature contract: a closed allowlist, a
categorised denylist that runs FIRST, binary ``barriers`` (CC-21 F4), a
closed candidate-key shape, and byte-identical vocabulary with the
learning-svc shadow seam."""

from __future__ import annotations

import math
import re
from pathlib import Path

import pytest

from aivo_ml.policy.features import (
    ALLOWED_FEATURES,
    CANDIDATE_KEYS,
    DENYLIST,
    FEATURE_DIMENSION,
    FEATURE_ORDER,
    FEATURE_SCHEMA_VERSION,
    FEATURE_SPECS,
    assert_allowlist_is_clean,
    candidate_key_issues,
    denylist_hits,
    feature_issues,
    feature_schema,
    feature_schema_digest,
    feature_vector,
)

REPO = Path(__file__).resolve().parents[2]
SEAM = REPO / "services" / "learning-svc" / "src" / "services" / "shadow-ranker.ts"
CLEAN = {"mastery": 0.5, "informativeness": 1.0, "recency": 0.0, "fallback": 1.0, "barriers": 0.0}


def test_the_allowlist_is_closed_ordered_and_clean_of_the_denylist():
    assert {"mastery", "informativeness", "recency", "fallback", "barriers"} == ALLOWED_FEATURES
    assert tuple(sorted(ALLOWED_FEATURES)) == FEATURE_ORDER
    assert FEATURE_DIMENSION == 5
    assert {s.name for s in FEATURE_SPECS} == ALLOWED_FEATURES
    assert all(s.computed_at == "decision-time" for s in FEATURE_SPECS)
    for name in ALLOWED_FEATURES:
        assert denylist_hits(name) == []
    assert_allowlist_is_clean()
    assert feature_issues(CLEAN) == []


@pytest.mark.parametrize(
    ("planted", "category"),
    [
        ("gender", "demographic"),
        ("free_lunch_status", "demographic"),
        ("ell_flag", "demographic"),
        ("age", "demographic"),
        ("disability_flag", "disability"),
        ("aac_user", "disability"),
        ("support_level", "disability"),
        ("diagnosis_code", "diagnosis"),
        ("icd_10", "diagnosis"),
        ("iep_goal_count", "iep_504"),
        ("has_504_plan", "iep_504"),
        ("present_level", "iep_504"),
        ("sexual_orientation", "protected_trait"),
        ("school_id", "school_district_shortcut"),
        ("district_code", "school_district_shortcut"),
        ("teacher_rating", "school_district_shortcut"),
        ("zip_code", "precise_geography"),
        ("latitude", "precise_geography"),
        ("home_city", "precise_geography"),
        ("note_text", "free_text"),
        ("explanation", "free_text"),
        ("mastery_after", "post_outcome"),
        ("reward", "post_outcome"),
        ("next_correct", "post_outcome"),
        ("outcome_delta", "post_outcome"),
        ("learner_id", "identifier"),
        ("session_key", "identifier"),
    ],
)
def test_a_planted_sensitive_or_proxy_feature_is_refused_with_its_category(planted, category):
    issues = feature_issues({**CLEAN, planted: 1.0}, prefix="dec-1")
    assert len(issues) == 1
    assert issues[0].startswith(f"dec-1:sensitive-feature-refused:{planted}:")
    assert category in issues[0].split(":")[-1].split("+")
    assert category in denylist_hits(planted)


def test_every_denylist_category_is_named_and_the_denylist_runs_before_the_allowlist():
    categories = [c for c, _p in DENYLIST]
    assert categories == [
        "demographic",
        "disability",
        "diagnosis",
        "iep_504",
        "protected_trait",
        "school_district_shortcut",
        "precise_geography",
        "free_text",
        "post_outcome",
        "identifier",
    ]
    # An unknown but innocuous name is "not allowlisted"; a sensitive one is
    # refused by category even though it is ALSO not allowlisted.
    assert feature_issues({"difficulty": 0.5}) == ["feature-not-allowlisted:difficulty"]
    assert feature_issues({"iep_status": 0.5}) == ["sensitive-feature-refused:iep_status:iep_504"]


def test_barriers_is_binary_and_ranges_are_enforced():
    # A COUNT (CC-21 F4) is refused whether it exceeds the range or sits inside it.
    assert feature_issues({**CLEAN, "barriers": 3.0}) == ["feature-out-of-range:barriers:3.0"]
    assert feature_issues({**CLEAN, "barriers": 0.5}) == ["feature-not-binary:barriers:0.5"]
    assert feature_issues({**CLEAN, "barriers": 1.0}) == []
    assert feature_issues({**CLEAN, "recency": 0.5}) == ["feature-not-binary:recency:0.5"]
    assert feature_issues({**CLEAN, "mastery": 1.5}) == ["feature-out-of-range:mastery:1.5"]
    assert feature_issues({**CLEAN, "mastery": -0.1}) == ["feature-out-of-range:mastery:-0.1"]


@pytest.mark.parametrize("value", [math.nan, math.inf, "0.5", True, None, [0.5]])
def test_non_numeric_values_are_refused(value):
    assert feature_issues({**CLEAN, "mastery": value}) == ["non-numeric-feature:mastery"]


def test_candidate_keys_are_closed_free_text_and_jurisdiction_proxies_refused_by_name():
    assert {
        "skillId",
        "features",
        "gradeBand",
        "eligible",
        "viaFallback",
        "reasonCodes",
    } == CANDIDATE_KEYS
    clean = {"skillId": "skill-a", "features": CLEAN, "reasonCodes": ["in-window"]}
    assert candidate_key_issues(clean) == []
    issues = candidate_key_issues({**clean, "title": "Fractions", "graphFramework": "CCSS"})
    assert "candidate-key-refused:title:free_text" in issues
    assert any(i.startswith("candidate-key-refused:graphFramework") for i in issues)
    assert candidate_key_issues({**clean, "reasonCodes": ["Has a space"]}) == [
        "reason-code-not-a-token:'Has a space'"
    ]
    assert candidate_key_issues({**clean, "reasonCodes": "in-window"}) == [
        "reason-codes-not-a-list"
    ]
    assert candidate_key_issues({**clean, "skillId": "bad id!"}) == ["skill-id-invalid"]


def test_feature_vector_is_ordered_missing_contributes_zero_unknown_is_an_error():
    assert feature_vector(CLEAN) == [0.0, 1.0, 1.0, 0.5, 0.0]
    assert feature_vector({"mastery": 0.25}) == [0.0, 0.0, 0.0, 0.25, 0.0]
    with pytest.raises(ValueError, match="unknown features"):
        feature_vector({"mastery": 0.5, "zip_code": 1.0})


def test_the_schema_document_is_pinned_and_content_addressed():
    doc = feature_schema()
    assert doc["schemaVersion"] == FEATURE_SCHEMA_VERSION == "aivo-policy-features/2.0.0"
    assert doc["order"] == list(FEATURE_ORDER)
    assert doc["computedAt"] == "decision-time"
    assert doc["denylistCategories"] == [c for c, _p in DENYLIST]
    assert re.fullmatch(r"sha256:[0-9a-f]{64}", feature_schema_digest())
    assert feature_schema_digest() == feature_schema_digest()


def test_the_learning_svc_seam_speaks_the_same_schema_version_and_order():
    src = SEAM.read_text(encoding="utf-8")
    assert f'FEATURE_SCHEMA_VERSION = "{FEATURE_SCHEMA_VERSION}"' in src
    block = re.search(r"FEATURE_ORDER = \[(.*?)\] as const", src, re.S)
    assert block is not None
    assert re.findall(r'"([a-z]+)"', block.group(1)) == list(FEATURE_ORDER)
    # The seam derives BINARY barriers for the trained path (CC-21 F4).
    assert "barriers: barrierCount > 0 ? 1 : 0" in src
