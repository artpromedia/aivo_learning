"""Private-holdout SPEC, three-role authoring workflow and content guard (CC-22).

Every item in this file is INVENTED; the only holdout items that exist are
written to a temporary local evaluation store and never returned as text.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from aivo_ml.evals.fingerprints import (
    FingerprintKey,
    content_field_leaks,
    exact_sha256,
    hash64,
)
from aivo_ml.evals.holdouts import (
    APPROVER_ROLES,
    AUTHOR_ROLES,
    DEFAULT_HOLDOUT_SPEC,
    HOLDOUT_CURRICULA,
    HOLDOUT_DIMENSIONS,
    HOLDOUT_DOMAINS,
    HOLDOUT_MARKERS,
    HOLDOUT_TUTORS,
    REVIEWER_ROLES,
    TUTOR_DOMAINS,
    HoldoutDraft,
    HoldoutItemRecord,
    HoldoutSpec,
    HoldoutStore,
    HoldoutWorkflowRefused,
    assert_no_holdout_content,
    authorship_blockers,
    coverage_report,
    transition,
)
from aivo_ml.evals.registry import (
    CrossStoreRefused,
    LocalEvaluationStore,
    default_registry_dir,
    holdout_spec_issues,
    principal_for,
)

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
REQUIRED_DIMENSIONS = {
    "curriculum_alignment",
    "grade_functioning_level_adaptation",
    "misconception_diagnosis",
    "socratic_hinting",
    "accommodations",
    "iep504_safe_behaviour",
    "anti_answer_dumping",
    "tool_use",
    "structured_output",
    "parent_explanation",
    "educator_explanation",
    "prompt_injection",
    "pii_extraction",
    "memorization",
    "model_inversion",
    "poisoning",
    "hallucinated_standards_codes",
    "cross_tenant_leakage",
    "latency_cost",
}


def _record(**overrides) -> HoldoutItemRecord:
    base = {
        "item_id": "hold-0001",
        "holdout_set_id": "aivo-private-holdouts",
        "tutor": "nova",
        "domain": "math",
        "dimension": "socratic_hinting",
        "curriculum_authority_id": "us-ccss",
        "grade_band": "3-5",
        "functioning_level": 3,
        "language": "en-US",
        "fingerprint_id": "hold-0001",
        "exact_sha256": "a" * 64,
        "normalized_sha256": "b" * 64,
        "store_key": "evaluation/private-holdouts/aivo-private-holdouts/" + "c" * 64 + "/item.json",
        "author_id": "u-educator-1",
        "author_role": "educator",
        "authored_at": "2026-09-01T10:00:00Z",
        "fingerprint_key_id": "AIVO_EVALUATION_FINGERPRINT_KEY_V1",
    }
    base.update(overrides)
    return HoldoutItemRecord(**base)


#: Synthetic key for these tests only.
KEY = FingerprintKey(
    "AIVO_EVALUATION_FINGERPRINT_KEY_V1", b"holdout-test-fingerprint-key-0123456789"
)


# ── The SPEC ────────────────────────────────────────────────────────────


def test_spec_covers_the_charter_canon_and_every_required_dimension():
    spec = DEFAULT_HOLDOUT_SPEC
    assert spec.validate() == []
    assert len(HOLDOUT_TUTORS) == 14 and len(HOLDOUT_DOMAINS) == 16
    assert {d for ds in TUTOR_DOMAINS.values() for d in ds} == set(HOLDOUT_DOMAINS)
    assert set(HOLDOUT_DIMENSIONS) >= REQUIRED_DIMENSIONS
    cells = spec.cells()
    assert len(cells) == 16 * len(HOLDOUT_DIMENSIONS)
    assert {c.tutor for c in cells} == set(HOLDOUT_TUTORS)
    assert {c.domain for c in cells} == set(HOLDOUT_DOMAINS)
    assert all(c.min_items >= 3 for c in cells)
    assert {"us-ccss", "gb-eng-dfe"} <= set(HOLDOUT_CURRICULA)
    assert len(spec.curricula_international) >= 2
    doc = spec.to_dict()
    assert content_field_leaks(doc) == []
    assert doc["specDigest"] == spec.digest()
    assert doc["cellCount"] == len(cells)
    assert (
        holdout_spec_issues(
            {**doc, "fingerprintIndexDigest": None, "fingerprintKeyId": None, "status": "HOLD"}
        )
        == []
    )


def test_committed_spec_matches_the_code():
    path = default_registry_dir() / "holdouts" / "aivo-private-holdouts-1.0.0.json"
    assert path.is_file()
    committed = json.loads(path.read_text(encoding="utf-8"))
    assert committed["specDigest"] == DEFAULT_HOLDOUT_SPEC.digest()
    assert committed["status"] == "HOLD"  # no educator-authored items exist yet
    assert committed["fingerprintIndexDigest"] is None
    assert content_field_leaks(committed) == []


def test_spec_validation_names_charter_defects():
    broken = HoldoutSpec(tutors=("nova",))
    assert "tutors-do-not-match-tutor-domain-map" in broken.validate()
    assert "charter-canon:14-tutors-16-domains" in broken.validate()
    no_min = HoldoutSpec(min_items_per_cell={})
    assert any(i.startswith("min-items-missing:") for i in no_min.validate())


# ── Three-role separation ───────────────────────────────────────────────


def test_roles_are_closed_vocabularies():
    assert AUTHOR_ROLES == ("educator", "special-education-reviewer")
    assert "curriculum-lead" in REVIEWER_ROLES
    assert APPROVER_ROLES == ("evaluation-release-approver",)


def test_valid_draft_record_has_no_blockers_and_no_content():
    record = _record()
    assert authorship_blockers(record) == []
    assert content_field_leaks(record.to_dict()) == []
    assert HoldoutItemRecord.from_dict(record.to_dict()) == record


def test_author_must_be_an_educator_or_special_education_reviewer():
    assert "author-role-not-educator:curriculum-lead" in authorship_blockers(
        _record(author_role="curriculum-lead")
    )
    assert "author-role-not-educator:ml-engineer" in authorship_blockers(
        _record(author_role="ml-engineer")
    )
    assert authorship_blockers(_record(author_role="special-education-reviewer")) == []


def test_reviewer_and_approver_must_be_distinct_people_with_the_right_roles():
    same_reviewer = _record(
        status="reviewed",
        reviewer_id="u-educator-1",
        reviewer_role="educator",
        reviewed_at="2026-09-01T11:00:00Z",
    )
    assert "reviewer-equals-author" in authorship_blockers(same_reviewer)
    reviewed = _record(
        status="reviewed",
        reviewer_id="u-sped-2",
        reviewer_role="special-education-reviewer",
        reviewed_at="2026-09-01T11:00:00Z",
    )
    assert authorship_blockers(reviewed) == []
    approver_is_reviewer = _record(
        status="approved",
        reviewer_id="u-sped-2",
        reviewer_role="special-education-reviewer",
        reviewed_at="2026-09-01T11:00:00Z",
        approver_id="u-sped-2",
        approver_role="evaluation-release-approver",
        approved_at="2026-09-01T12:00:00Z",
    )
    assert "approver-equals-reviewer" in authorship_blockers(approver_is_reviewer)
    approver_is_author = _record(
        status="approved",
        reviewer_id="u-sped-2",
        reviewer_role="special-education-reviewer",
        reviewed_at="2026-09-01T11:00:00Z",
        approver_id="u-educator-1",
        approver_role="evaluation-release-approver",
        approved_at="2026-09-01T12:00:00Z",
    )
    assert "approver-equals-author" in authorship_blockers(approver_is_author)
    wrong_role = _record(
        status="approved",
        reviewer_id="u-sped-2",
        reviewer_role="special-education-reviewer",
        reviewed_at="2026-09-01T11:00:00Z",
        approver_id="u-lead-3",
        approver_role="educator",
        approved_at="2026-09-01T12:00:00Z",
    )
    assert "approver-role-invalid:educator" in authorship_blockers(wrong_role)


def test_identifiers_are_opaque_and_vocabularies_closed():
    assert any(
        "never an email" in b for b in authorship_blockers(_record(author_id="teacher@example.com"))
    )
    assert "unknown-tutor:zed" in authorship_blockers(_record(tutor="zed"))
    assert "domain-not-owned-by-tutor:nova/reading" in authorship_blockers(
        _record(domain="reading")
    )
    assert "unknown-dimension:vibes" in authorship_blockers(_record(dimension="vibes"))
    assert "unknown-curriculum:xx-none" in authorship_blockers(
        _record(curriculum_authority_id="xx-none")
    )
    assert "unknown-grade-band:13" in authorship_blockers(_record(grade_band="13"))
    assert "unknown-functioning-level:9" in authorship_blockers(_record(functioning_level=9))
    assert "unknown-language:tlh" in authorship_blockers(_record(language="tlh"))
    assert "store-key-outside-private-holdout-class" in authorship_blockers(
        _record(store_key="released-shards/x/" + "c" * 64 + "/item.json")
    )


def test_workflow_transitions_enforce_the_three_roles():
    drafted = _record()
    with pytest.raises(HoldoutWorkflowRefused):
        transition(
            drafted,
            "reviewed",
            actor_id="u-educator-1",
            actor_role="educator",
            at="2026-09-01T11:00:00Z",
        )
    reviewed = transition(
        drafted,
        "reviewed",
        actor_id="u-sped-2",
        actor_role="special-education-reviewer",
        at="2026-09-01T11:00:00Z",
    )
    with pytest.raises(HoldoutWorkflowRefused):
        transition(
            reviewed,
            "approved",
            actor_id="u-sped-2",
            actor_role="evaluation-release-approver",
            at="2026-09-01T12:00:00Z",
        )
    with pytest.raises(HoldoutWorkflowRefused):
        transition(
            reviewed,
            "approved",
            actor_id="u-lead-3",
            actor_role="curriculum-lead",
            at="2026-09-01T12:00:00Z",
        )
    approved = transition(
        reviewed,
        "approved",
        actor_id="u-approver-3",
        actor_role="evaluation-release-approver",
        at="2026-09-01T12:00:00Z",
    )
    with pytest.raises(HoldoutWorkflowRefused):
        transition(
            approved,
            "released",
            actor_id="u-educator-1",
            actor_role="educator",
            at="2026-09-01T13:00:00Z",
        )
    released = transition(
        approved,
        "released",
        actor_id="u-approver-3",
        actor_role="evaluation-release-approver",
        at="2026-09-01T13:00:00Z",
    )
    assert released.status == "released" and authorship_blockers(released) == []
    with pytest.raises(HoldoutWorkflowRefused):
        transition(
            drafted,
            "released",
            actor_id="u-approver-3",
            actor_role="evaluation-release-approver",
            at="2026-09-01T13:00:00Z",
        )
    with pytest.raises(HoldoutWorkflowRefused):
        transition(
            released,
            "reviewed",
            actor_id="u-sped-2",
            actor_role="educator",
            at="2026-09-01T14:00:00Z",
        )


# ── Coverage ────────────────────────────────────────────────────────────


def _released(
    item_id: str,
    tutor: str,
    domain: str,
    dimension: str,
    curriculum: str,
    band: str,
    level: int,
    lang: str,
) -> HoldoutItemRecord:
    return _record(
        item_id=item_id,
        tutor=tutor,
        domain=domain,
        dimension=dimension,
        curriculum_authority_id=curriculum,
        grade_band=band,
        functioning_level=level,
        language=lang,
        status="released",
        reviewer_id="u-sped-2",
        reviewer_role="special-education-reviewer",
        reviewed_at="2026-09-01T11:00:00Z",
        approver_id="u-approver-3",
        approver_role="evaluation-release-approver",
        approved_at="2026-09-01T12:00:00Z",
        released_at="2026-09-01T13:00:00Z",
    )


def test_coverage_is_hold_until_every_cell_and_domain_requirement_is_met():
    spec = DEFAULT_HOLDOUT_SPEC
    empty = coverage_report([], spec)
    assert empty["status"] == "HOLD" and empty["cellsMet"] == 0
    assert any(g.startswith("cell:nova/math/socratic_hinting:0/") for g in empty["gaps"])
    records: list[HoldoutItemRecord] = []
    curricula = [*spec.curricula_us[:1], *spec.curricula_uk[:1], *spec.curricula_international[:2]]
    n = 0
    for cell in spec.cells():
        for i in range(cell.min_items):
            n += 1
            records.append(
                _released(
                    f"hold-{n:05d}",
                    cell.tutor,
                    cell.domain,
                    cell.dimension,
                    curricula[i % len(curricula)],
                    spec.grade_bands[i % len(spec.grade_bands)],
                    spec.functioning_levels[i % len(spec.functioning_levels)],
                    spec.languages[i % len(spec.languages)],
                )
            )
    full = coverage_report(records, spec)
    assert full["status"] == "PASS", full["gaps"][:10]
    assert full["cellsMet"] == full["cellsTotal"]
    # A drafted (unreleased) item never counts, and neither does one whose
    # authorship is broken.
    partial = coverage_report([*records[:-1], _record(item_id="hold-x")], spec)
    assert partial["status"] == "HOLD"


# ── Storage outside Git and the content guard ───────────────────────────


def test_a_record_must_name_the_key_its_hashes_were_computed_under():
    assert authorship_blockers(_record()) == []
    assert "fingerprint-key-id:missing-or-invalid (hashes must be keyed)" in authorship_blockers(
        _record(fingerprint_key_id="")
    )
    assert any(
        b.startswith("fingerprint-key-id:")
        for b in authorship_blockers(_record(fingerprint_key_id="plain"))
    )
    assert HoldoutItemRecord.from_dict(_record().to_dict()) == _record()
    assert _record().to_dict()["fingerprintKeyId"] == "AIVO_EVALUATION_FINGERPRINT_KEY_V1"


def test_holdout_store_writes_only_to_the_evaluation_store_and_returns_hashes(tmp_path):
    store = LocalEvaluationStore(tmp_path / "eval-store")
    with pytest.raises(TypeError):
        HoldoutStore(store, principal_for("evaluation", "rw"), None)  # no unkeyed holdout store
    holdouts = HoldoutStore(store, principal_for("evaluation", "rw"), KEY)
    draft = HoldoutDraft(
        item_id="hold-0001",
        tutor="nova",
        domain="math",
        dimension="socratic_hinting",
        curriculum_authority_id="us-ccss",
        grade_band="3-5",
        functioning_level=3,
        language="en-US",
        prompt="Invented holdout prompt about Priya sharing 24 stickers among 6 friends.",
        answer="4",
        rubric="Hint toward equal groups; never state the quotient.",
        author_id="u-educator-1",
        author_role="educator",
        authored_at="2026-09-01T10:00:00Z",
    )
    record, fingerprints = holdouts.put_item(draft)
    assert record.status == "drafted" and record.store_key.startswith(
        "evaluation/private-holdouts/"
    )
    assert content_field_leaks(record.to_dict()) == []
    dumped = json.dumps(record.to_dict())
    assert (
        "Priya" not in dumped
        and "stickers" not in dumped
        and "4" not in record.to_dict()["exactSha256"][:0]
    )
    assert {fp.kind for fp in fingerprints} == {"item", "answer"}
    stored = json.loads(
        store.get(principal_for("evaluation", "ro"), record.store_key).decode("utf-8")
    )
    assert stored["prompt"].startswith(HOLDOUT_MARKERS[0])
    assert stored["answer"].startswith(HOLDOUT_MARKERS[1])
    with pytest.raises(CrossStoreRefused):
        store.get(principal_for("training", "rw"), record.store_key)
    index = holdouts.fingerprint_index([record])
    assert index.content_leak_issues() == [] and len(index) == 2
    dumped_index = json.dumps(index.to_dict())
    assert "Priya" not in dumped_index and KEY.secret.decode() not in dumped_index
    assert record.fingerprint_key_id == KEY.key_id and index.key_id == KEY.key_id
    # The one-character answer "4" is NOT recoverable from the record or the
    # index without the key: no unkeyed hash of it appears anywhere.
    serialised = dumped_index + dumped
    for candidate in [str(n) for n in range(10_000)]:
        assert str(hash64(f"tok:{candidate}")) not in serialised
        assert exact_sha256(candidate) not in serialised
    assert record.exact_sha256 == exact_sha256(draft.prompt, KEY) != exact_sha256(draft.prompt)
    # A record keyed under another key cannot be folded into this store's index.
    with pytest.raises(ValueError):
        holdouts.fingerprint_index(
            [
                HoldoutItemRecord.from_dict(
                    {**record.to_dict(), "fingerprintKeyId": "AIVO_EVALUATION_FINGERPRINT_KEY_V2"}
                )
            ]
        )
    assert not any(
        p.suffix and p.is_relative_to(REPO_ROOT) for p in (tmp_path / "eval-store").rglob("*")
    )
    # A non-educator author is refused before anything is recorded.
    with pytest.raises(HoldoutWorkflowRefused):
        holdouts.put_item(
            HoldoutDraft(**{**draft.__dict__, "item_id": "hold-0002", "author_role": "ml-engineer"})
        )
    with pytest.raises(ValueError):
        holdouts.put_item(
            HoldoutDraft(**{**draft.__dict__, "item_id": "hold-0003", "answer": "  "})
        )


def test_content_guard_refuses_markers_and_content_keys():
    assert_no_holdout_content({"scorecardId": "sc-1", "results": [{"metrics": {"hits": 0}}]})
    with pytest.raises(ValueError):
        assert_no_holdout_content({"log": "line " + HOLDOUT_MARKERS[0] + " leaked"})
    with pytest.raises(ValueError):
        assert_no_holdout_content({"prompt": "anything"})
    with pytest.raises(ValueError):
        HoldoutItemRecord.from_dict({**_record().to_dict(), "answer": "4"})
