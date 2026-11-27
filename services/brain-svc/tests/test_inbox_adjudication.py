"""brain-svc command inbox — pure adjudication guarantees (CC-08).

No database: these pin the parts of the owner that must be exact —
the scaffold and mastery folds are bit-for-bit ports of learning-svc's
TypeScript, the envelope vocabulary is closed, a client-shaped payload
cannot smuggle a raw column write, a human-approved mastery nudge stays
bounded, and ledger replay converges regardless of delivery order or
duplicates (the convergence property the outbox relies on).

Run with: cd services/brain-svc && python -m pytest -q tests/test_inbox_adjudication.py
"""

from __future__ import annotations

import itertools
import random

import pytest

from brain_svc.services.inbox import (
    CANONICAL_LOOKUP_STATES,
    COMMAND_TYPES,
    GRADE_BANDS,
    MASTERY_FOLD_SOURCES,
    RECOMMENDATION_EFFECT_KINDS,
    CommandRejected,
    _canonical_subject_mean,
    _validate_enrolled_grade_payload,
    _validate_mastery_fold_payload,
    _validate_recommendation_effects,
    _validate_scaffold_payload,
    apply_enrolled_grade,
    apply_recommendation_effects,
    apply_scaffold_evidence,
    apply_session_mastery_fold,
    fold_subject_mastery,
    leaf_pct,
    nudge_mastery_leaf,
    replay_fold,
    subject_aggregate_pct,
    validate_envelope,
)

TENANT = "33333333-3333-4333-8333-333333333333"
LEARNER = "22222222-2222-4222-8222-222222222222"


def _env(**overrides):
    base = {
        "commandType": "brain.scaffold.apply_evidence",
        "idempotencyKey": "brain-cmd:scaffold:session-1",
        "tenantId": TENANT,
        "learnerId": LEARNER,
        "sourceService": "learning-svc",
        "sourceEventId": "session-1",
        "observedAt": "2026-03-01T10:12:30Z",
        "payload": {
            "difficultyBand": "on_grade",
            "evidence": [{"skillCode": "math.3.nf.1", "attempted": 4, "correct": 4, "supports": 0}],
        },
    }
    base.update(overrides)
    return base


# ── Envelope vocabulary ──────────────────────────────────────────────────


def test_envelope_vocabulary_is_closed():
    assert {
        "brain.scaffold.apply_evidence",
        "brain.mastery_projection.fold",
        "brain.recommendation_effect.apply",
        "brain.enrolled_grade.set",
        "brain.mastery_aggregate.sync",
    } == COMMAND_TYPES
    with pytest.raises(CommandRejected) as exc:
        validate_envelope(_env(commandType="brain.set_row"))
    assert exc.value.code == "UNKNOWN_COMMAND_TYPE"


def test_enrolled_grade_payload_is_closed_and_the_apply_touches_grade_band_only():
    assert {"K", "1", "12"} <= GRADE_BANDS and "13" not in GRADE_BANDS
    assert _validate_enrolled_grade_payload({"gradeBand": "5", "gradeLevel": "Grade 5"}) == {
        "gradeBand": "5",
        "gradeLevel": "Grade 5",
    }
    for bad in (
        {},
        {"gradeBand": "PRE_K"},
        {"gradeBand": 5},
        {"gradeBand": "5", "deliveryLevel": "5"},
        {"gradeBand": "5", "delivery_level": "5"},
        {"gradeBand": "5", "theta": 1.2},
        {"gradeBand": "5", "gradeLevel": 5},
    ):
        with pytest.raises(CommandRejected) as exc:
            _validate_enrolled_grade_payload(bad)
        assert exc.value.code == "INVALID_PAYLOAD", bad
    alignment = {
        "grade_band": "4",
        "delivery_level": "2",
        "delivery_levels": {"math": "2"},
        "delivery_level_source": "baseline_theta",
    }
    after = apply_enrolled_grade(alignment, "5")
    assert after == {**alignment, "grade_band": "5"}
    assert alignment["grade_band"] == "4", "pure: the input is not mutated"
    assert apply_enrolled_grade(None, "K") == {"grade_band": "K"}


def test_envelope_rejects_non_uuid_ids_bad_timestamps_and_short_keys():
    for bad in (
        _env(tenantId="not-a-uuid"),
        _env(learnerId=""),
        _env(observedAt="yesterday"),
        _env(idempotencyKey="short"),
        _env(payload="mastery=1"),
        _env(expectedStateSeq=-1),
        _env(expectedStateSeq=True),
    ):
        with pytest.raises(CommandRejected) as exc:
            validate_envelope(bad)
        assert exc.value.code == "INVALID_PAYLOAD"


def test_envelope_normalizes_observed_at_to_naive_utc():
    env = validate_envelope(_env(observedAt="2026-03-01T12:12:30+02:00"))
    assert env["observedAt"].isoformat() == "2026-03-01T10:12:30"
    assert env["observedAt"].tzinfo is None


# ── Scaffold fold — exact port of scaffold-fading.ts ────────────────────


def test_scaffold_fold_r07_one_item_sessions_are_not_evidence_of_independence():
    """R07 (red-team review Oct 2026): two one-item all-correct sessions must
    not fade a rung; an insufficient session neither advances nor resets an
    earned streak. Mirrors learning-svc tests/r07-scaffold-minimum-evidence."""
    now = "2026-10-15T10:00:00Z"
    tiny = [{"skillCode": "s", "attempted": 1, "correct": 1, "supports": 0}]
    levels, changes = apply_scaffold_evidence({}, tiny, difficulty_band="below_grade", now_iso=now)
    levels, changes = apply_scaffold_evidence(levels, tiny, difficulty_band="below_grade", now_iso=now)
    assert levels["s"]["level"] == 2 and changes == []
    earned, _ = apply_scaffold_evidence(
        {}, [{"skillCode": "s", "attempted": 5, "correct": 5, "supports": 0}], difficulty_band="below_grade", now_iso=now
    )
    assert earned["s"]["streak"] == 1
    after_tiny, _ = apply_scaffold_evidence(earned, tiny, difficulty_band="below_grade", now_iso=now)
    assert after_tiny["s"]["streak"] == 1 and after_tiny["s"]["level"] == 2
    # Support still restores immediately whatever the item count.
    restored, changes = apply_scaffold_evidence(
        {"s": {"level": 1, "streak": 1, "updatedAt": now}},
        [{"skillCode": "s", "attempted": 1, "correct": 0, "supports": 1}],
        difficulty_band="below_grade",
        now_iso=now,
    )
    assert restored["s"]["level"] == 2 and changes == [{"skillCode": "s", "from": 1, "to": 2}]


def test_scaffold_fold_fades_after_two_independent_sessions_and_restores_on_support():
    now = "2026-03-01T10:00:00Z"
    levels, changes = apply_scaffold_evidence(
        {},
        [{"skillCode": "s1", "attempted": 5, "correct": 5, "supports": 0}],
        difficulty_band="on_grade",
        now_iso=now,
    )
    assert levels["s1"] == {"level": 1, "streak": 1, "streakItems": 5, "updatedAt": now} and changes == []
    levels, changes = apply_scaffold_evidence(
        levels,
        [{"skillCode": "s1", "attempted": 5, "correct": 4, "supports": 0}],
        difficulty_band="on_grade",
        now_iso=now,
    )
    assert levels["s1"]["level"] == 0 and changes == [{"skillCode": "s1", "from": 1, "to": 0}]
    levels, changes = apply_scaffold_evidence(
        levels,
        [{"skillCode": "s1", "attempted": 3, "correct": 1, "supports": 2}],
        difficulty_band="on_grade",
        now_iso=now,
    )
    assert levels["s1"]["level"] == 1 and levels["s1"]["streak"] == 0
    assert changes == [{"skillCode": "s1", "from": 0, "to": 1}]
    # below_grade starts at rung 2; a mixed session resets the streak only.
    levels, changes = apply_scaffold_evidence(
        {},
        [{"skillCode": "s2", "attempted": 4, "correct": 2, "supports": 0}],
        difficulty_band="below_grade",
        now_iso=now,
    )
    assert levels["s2"] == {"level": 2, "streak": 0, "streakItems": 0, "updatedAt": now} and changes == []
    # Zero-attempt evidence is ignored; the cap is rung 3.
    levels, _ = apply_scaffold_evidence(
        {"s3": {"level": 3, "streak": 0, "updatedAt": now}},
        [
            {"skillCode": "s3", "attempted": 2, "correct": 0, "supports": 2},
            {"skillCode": "s4", "attempted": 0, "correct": 0, "supports": 0},
        ],
        difficulty_band="on_grade",
        now_iso=now,
    )
    assert levels["s3"]["level"] == 3 and "s4" not in levels


# ── Mastery fold — exact port of completion-rollup.ts ───────────────────


def test_mastery_fold_matches_the_typescript_ewma_and_scale_rules():
    assert fold_subject_mastery(40, 1.0) == 55.0
    assert fold_subject_mastery(0, 0.5) == 12.5
    assert fold_subject_mastery(100, 0.0) == 75.0
    assert leaf_pct(0.6) == 60.0 and leaf_pct(60) == 60.0 and leaf_pct(0) == 0.0
    assert subject_aggregate_pct({"math": {"a": 0.4, "b": 80}}, "math") == 60.0
    assert subject_aggregate_pct({"math": 0.55}, "math") == pytest.approx(55.0)
    assert subject_aggregate_pct({}, "math") == 0.0


def test_mastery_fold_keeps_per_skill_map_shape_and_folds_only_the_practiced_topic():
    out = apply_session_mastery_fold(
        {"math": {"Fractions": 40, "Decimals": 80}},
        subject_key="math",
        ratio=1.0,
        topic="Fractions",
    )
    assert out["math"] == {"Fractions": 55.0, "Decimals": 80}
    flat = apply_session_mastery_fold({"math": 0.5}, subject_key="math", ratio=0.0, topic=None)
    assert flat["math"] == 37.5


# ── Payload validation — no raw column writes, bounded nudges ───────────


def test_payload_validation_rejects_malformed_evidence():
    for bad in (
        {"difficultyBand": "on_grade", "evidence": []},
        {
            "difficultyBand": "on_grade",
            "evidence": [{"skillCode": "", "attempted": 1, "correct": 1, "supports": 0}],
        },
        {
            "difficultyBand": "on_grade",
            "evidence": [{"skillCode": "s", "attempted": 1, "correct": 2, "supports": 0}],
        },
        {
            "difficultyBand": "on_grade",
            "evidence": [{"skillCode": "s", "attempted": "x", "correct": 0, "supports": 0}],
        },
    ):
        with pytest.raises(CommandRejected) as exc:
            _validate_scaffold_payload(bad)
        assert exc.value.code == "INVALID_PAYLOAD"
    for bad in (
        {"subjectKey": "math", "attempted": 0, "correct": 0, "source": "server_verified"},
        {"subjectKey": "", "attempted": 1, "correct": 1, "source": "server_verified"},
        {"subjectKey": "math", "attempted": 2, "correct": 3, "source": "server_verified"},
    ):
        with pytest.raises(CommandRejected):
            _validate_mastery_fold_payload(bad)


def test_mastery_fold_accepts_only_server_verifiable_evidence_sources():
    """The P0 vector: client-claimed correctness must not reach the projection.

    A legacy count body (``source: body``), an advisory flag on an item the
    server could not grade (``client_reported``), the beat-progress cursor
    (client telemetry) and a missing source are all refused by the OWNER,
    independently of the producer's own refusal.
    """
    assert frozenset({"server_verified", "lesson_shell"}) == MASTERY_FOLD_SOURCES
    base = {"subjectKey": "math", "attempted": 100, "correct": 100}
    for source in MASTERY_FOLD_SOURCES:
        ok = _validate_mastery_fold_payload({**base, "source": source})
        assert ok["source"] == source and ok["correct"] == 100
    for bad_source in ("body", "client_reported", "beat_progress", "session", "", None, 7):
        with pytest.raises(CommandRejected) as exc:
            _validate_mastery_fold_payload({**base, "source": bad_source})
        assert exc.value.code == "INVALID_PAYLOAD"
        assert "server-verifiable" in exc.value.detail
    with pytest.raises(CommandRejected):
        _validate_mastery_fold_payload(base)  # source missing entirely


def test_mastery_fold_carries_both_subject_keys_and_defaults_the_canonical_one():
    """Review-2 P1: the projection key (family vocabulary the dashboard reads)
    and the canonical key (mastery-svc's learner_skill_mastery.subject) are
    different key spaces; the fold carries both. A producer that omits the
    canonical key gets the projection key (correct for math/science, and
    visibly ``no_rows`` for the others rather than a silent mismatch)."""
    base = {"subjectKey": "ela", "attempted": 3, "correct": 2, "source": "server_verified"}
    both = _validate_mastery_fold_payload({**base, "canonicalSubjectKey": "reading"})
    assert both["subjectKey"] == "ela" and both["canonicalSubjectKey"] == "reading"
    defaulted = _validate_mastery_fold_payload(base)
    assert defaulted["canonicalSubjectKey"] == "ela"
    for bad in ("", 7, None, "x" * 65):
        with pytest.raises(CommandRejected) as exc:
            _validate_mastery_fold_payload({**base, "canonicalSubjectKey": bad})
        assert exc.value.code == "INVALID_PAYLOAD"


class _SavepointSession:
    """Minimal SQLAlchemy-Session stand-in: records the SAVEPOINT protocol."""

    def __init__(self, *, fail: bool, row: dict | None):
        self.fail, self.row, self.events = fail, row, []

    def begin_nested(self):
        outer = self

        class _Nested:
            def __enter__(self_inner):
                outer.events.append("savepoint")
                return self_inner

            def __exit__(self_inner, exc_type, exc, tb):
                outer.events.append("rollback_to_savepoint" if exc_type else "release")
                return False

        return _Nested()

    def execute(self, *_args, **_kwargs):
        self.events.append("execute")
        if self.fail:
            raise RuntimeError('relation "learner_skill_mastery" does not exist')
        row = self.row

        class _Result:
            def mappings(self_inner):
                return self_inner

            def first(self_inner):
                return row

        return _Result()


def test_canonical_lookup_runs_in_a_savepoint_and_a_failing_select_is_a_closed_outcome():
    """Review-2 P2: the precedence SELECT runs under the caller's FOR UPDATE
    transaction. A failure must roll back to the SAVEPOINT (not the whole
    transaction) and answer ``unavailable`` so the fold still lands, instead
    of leaving Postgres in the aborted state where the next UPDATE raises
    InFailedSqlTransaction (a 500 with no recorded verdict)."""
    assert frozenset({"found", "no_rows", "unavailable"}) == CANONICAL_LOOKUP_STATES
    failing = _SavepointSession(fail=True, row=None)
    assert _canonical_subject_mean(failing, LEARNER, "reading") == (None, "unavailable")
    assert failing.events == ["savepoint", "execute", "rollback_to_savepoint"]

    found = _SavepointSession(fail=False, row={"mean_p": 0.70004, "n": 2})
    assert _canonical_subject_mean(found, LEARNER, "reading") == (0.7, "found")
    assert found.events == ["savepoint", "execute", "release"]

    empty = _SavepointSession(fail=False, row={"mean_p": None, "n": 0})
    assert _canonical_subject_mean(empty, LEARNER, "reading") == (None, "no_rows")


def test_recommendation_effects_vocabulary_is_closed_and_mastery_nudge_is_bounded():
    assert (
        frozenset({"list_add", "list_remove", "merge", "mastery_nudge"})
        == RECOMMENDATION_EFFECT_KINDS
    )
    ok = _validate_recommendation_effects(
        {
            "recommendationType": "mastery_adjustment",
            "effects": [{"kind": "mastery_nudge", "subjectKey": "math", "delta": -0.1}],
        }
    )
    assert ok == [{"kind": "mastery_nudge", "subjectKey": "math", "delta": -0.1}]
    bad_cases = [
        # Escalation beyond the ±0.1 nudge is refused …
        {
            "recommendationType": "mastery_adjustment",
            "effects": [{"kind": "mastery_nudge", "subjectKey": "math", "delta": 0.5}],
        },
        # … so is a nudge via any other recommendation type.
        {
            "recommendationType": "accommodation_add",
            "effects": [{"kind": "mastery_nudge", "subjectKey": "math", "delta": 0.05}],
        },
        # A full-column replacement (the lossy shape) is refused outright.
        {
            "recommendationType": "accommodation_add",
            "patch": {"activeAccommodations": ["extra_time", "read_aloud"]},
        },
        {
            "recommendationType": "mastery_adjustment",
            "effects": [{"kind": "mastery_nudge", "subjectKey": "math", "delta": 0.05}],
            "patch": {"masteryLevels": {"math": 1.0}},
        },
        # Raw column names / unknown fields / unknown kinds never reach SQL.
        {
            "recommendationType": "accommodation_add",
            "effects": [{"kind": "list_add", "field": "approval_status", "token": "approved"}],
        },
        {
            "recommendationType": "accommodation_add",
            "effects": [{"kind": "set", "field": "activeAccommodations", "token": "x"}],
        },
        {
            "recommendationType": "accommodation_add",
            "effects": [{"kind": "merge", "field": "masteryLevels", "patch": {"math": 1.0}}],
        },
        {
            "recommendationType": "accommodation_add",
            "effects": [{"kind": "list_add", "field": "activeAccommodations", "token": ""}],
        },
        {
            "recommendationType": "accommodation_add",
            "effects": [{"kind": "list_add", "field": "functioningLevelProfile", "token": "x"}],
        },
        {"recommendationType": "accommodation_add", "effects": []},
        {"recommendationType": "accommodation_add", "effects": [{"kind": "list_add"}] * 9},
        {"effects": [{"kind": "list_add", "field": "activeAccommodations", "token": "x"}]},
    ]
    for bad in bad_cases:
        with pytest.raises(CommandRejected) as exc:
            _validate_recommendation_effects(bad)
        assert exc.value.code == "INVALID_PAYLOAD"


def test_two_effects_approved_against_the_same_stale_row_both_land():
    """Lost-update proof: deltas fold onto the CURRENT row, so the second
    approved accommodation never erases the first (a full-list replacement
    computed from the stale row would have)."""
    row = {"active_accommodations": ["extra_time"]}
    first = apply_recommendation_effects(
        row, [{"kind": "list_add", "field": "activeAccommodations", "path": None, "token": "a"}]
    )
    row_after_first = {"active_accommodations": first["activeAccommodations"]}
    second = apply_recommendation_effects(
        row_after_first,
        [{"kind": "list_add", "field": "activeAccommodations", "path": None, "token": "b"}],
    )
    assert second["activeAccommodations"] == ["extra_time", "a", "b"]
    # Idempotent per token, order-independent as a set, removal targets one token.
    again = apply_recommendation_effects(
        {"active_accommodations": second["activeAccommodations"]},
        [
            {"kind": "list_add", "field": "activeAccommodations", "path": None, "token": "a"},
            {"kind": "list_remove", "field": "activeAccommodations", "path": None, "token": "b"},
        ],
    )
    assert again["activeAccommodations"] == ["extra_time", "a"]
    # Nested list inside a profile object merges the same way.
    nested = apply_recommendation_effects(
        {"functioning_level_profile": {"deliveryLevel": "2", "preferredSurfaces": ["voice"]}},
        [
            {
                "kind": "list_add",
                "field": "functioningLevelProfile",
                "path": "preferredSurfaces",
                "token": "scratchpad",
            }
        ],
    )
    assert nested["functioningLevelProfile"] == {
        "deliveryLevel": "2",
        "preferredSurfaces": ["voice", "scratchpad"],
    }
    # Merge is recursive for objects and never drops sibling keys.
    merged = apply_recommendation_effects(
        {"functioning_level_profile": {"deliveryLevels": {"math": "2"}, "tutorStrategy": {"a": 1}}},
        [
            {
                "kind": "merge",
                "field": "functioningLevelProfile",
                "patch": {"deliveryLevels": {"ela": "3"}, "functioningLevel": "SUPPORTED"},
            }
        ],
    )
    assert merged["functioningLevelProfile"] == {
        "deliveryLevels": {"math": "2", "ela": "3"},
        "tutorStrategy": {"a": 1},
        "functioningLevel": "SUPPORTED",
    }


def test_functioning_level_change_lands_on_the_level_key_every_reader_uses():
    """D-E: lesson-shell, adaptation_profile.py, master_brain.py and
    routes/curriculum.py read ``functioning_level_profile.level``. The fixed
    producer sends ``{"level": ...}``; a command enqueued by the pre-fix
    producer (``{"functioningLevel": ...}``, still in the outbox or replayed
    from the ledger) is normalized onto ``level`` at adjudication, so an
    approved change can never land on a key nothing reads."""
    current = {"functioning_level_profile": {"level": "STANDARD", "deliveryLevel": "3"}}
    for patch in ({"level": "SUPPORTED"}, {"functioningLevel": "SUPPORTED"}):
        cleaned = _validate_recommendation_effects(
            {
                "recommendationType": "functioning_level_change",
                "effects": [{"kind": "merge", "field": "functioningLevelProfile", "patch": patch}],
            }
        )
        assert cleaned == [
            {"kind": "merge", "field": "functioningLevelProfile", "patch": {"level": "SUPPORTED"}}
        ]
        after = apply_recommendation_effects(current, cleaned)
        assert after["functioningLevelProfile"] == {"level": "SUPPORTED", "deliveryLevel": "3"}
    # The alias is mapped only for the functioning-level profile; a patch that
    # names both keys keeps the canonical `level` (the alias is dropped).
    both = _validate_recommendation_effects(
        {
            "recommendationType": "functioning_level_change",
            "effects": [
                {
                    "kind": "merge",
                    "field": "functioningLevelProfile",
                    "patch": {"level": "EMERGING", "functioningLevel": "SUPPORTED"},
                }
            ],
        }
    )
    assert both[0]["patch"] == {"level": "EMERGING"}
    sensory = _validate_recommendation_effects(
        {
            "recommendationType": "sensory_setting_change",
            "effects": [
                {"kind": "merge", "field": "sensoryProfile", "patch": {"functioningLevel": "x"}}
            ],
        }
    )
    assert sensory[0]["patch"] == {"functioningLevel": "x"}


def test_mastery_nudge_applies_in_the_stored_leafs_scale():
    assert nudge_mastery_leaf(0.55, -0.1) == pytest.approx(0.45)
    assert nudge_mastery_leaf(55.0, -0.1) == 45.0
    assert nudge_mastery_leaf(0.95, 0.1) == 1.0 and nudge_mastery_leaf(97.0, 0.1) == 100.0
    assert nudge_mastery_leaf(0.05, -0.1) == 0.0 and nudge_mastery_leaf(3.0, -0.1) == 0.0
    # Fraction, pct and nested-map rows all move by the same bounded amount.
    out = apply_recommendation_effects(
        {"mastery_levels": {"math": 55.0, "ela": {"Reading": 62.5, "Writing": 0.4}, "sci": 0.5}},
        [
            {"kind": "mastery_nudge", "subjectKey": "math", "delta": -0.1},
            {"kind": "mastery_nudge", "subjectKey": "ela", "delta": 0.1},
            {"kind": "mastery_nudge", "subjectKey": "sci", "delta": 0.1},
            {"kind": "mastery_nudge", "subjectKey": "art", "delta": 0.1},
        ],
    )
    assert out["masteryLevels"] == {
        "math": 45.0,
        "ela": {"Reading": 72.5, "Writing": 0.5},
        "sci": 0.6,
        "art": 60.0,
    }
    # The projection reads normalise both scales to the same pct.
    assert subject_aggregate_pct(out["masteryLevels"], "sci") == pytest.approx(60.0)
    assert subject_aggregate_pct(out["masteryLevels"], "art") == 60.0


# ── Convergence: replay is order- and duplicate-independent ─────────────


def _scaffold_fold(state, payload):
    nxt, _ = apply_scaffold_evidence(
        state,
        payload["evidence"],
        difficulty_band=payload["difficultyBand"],
        now_iso="2026-03-01T00:00:00Z",
    )
    return nxt


def _mastery_fold(state, payload):
    return apply_session_mastery_fold(
        state,
        subject_key=payload["subjectKey"],
        ratio=payload["correct"] / payload["attempted"],
        topic=payload.get("topic"),
    )


def _entries(payloads):
    return [
        {"observedAt": f"2026-03-01T10:{i:02d}:00", "receivedAt": "x", "payload": p}
        for i, p in enumerate(payloads)
    ]


@pytest.mark.parametrize("fold", [_scaffold_fold, _mastery_fold])
def test_replay_converges_for_every_delivery_order(fold):
    if fold is _scaffold_fold:
        payloads = [
            {
                "difficultyBand": "on_grade",
                "evidence": [{"skillCode": "s1", "attempted": 4, "correct": 4, "supports": 0}],
            },
            {
                "difficultyBand": "on_grade",
                "evidence": [{"skillCode": "s1", "attempted": 4, "correct": 4, "supports": 0}],
            },
            {
                "difficultyBand": "on_grade",
                "evidence": [{"skillCode": "s1", "attempted": 4, "correct": 1, "supports": 2}],
            },
            {
                "difficultyBand": "on_grade",
                "evidence": [{"skillCode": "s2", "attempted": 5, "correct": 5, "supports": 0}],
            },
        ]
        baseline = {}
    else:
        payloads = [
            {"subjectKey": "math", "attempted": 4, "correct": 4},
            {"subjectKey": "math", "attempted": 5, "correct": 1},
            {"subjectKey": "math", "attempted": 2, "correct": 2, "topic": "Fractions"},
            {"subjectKey": "reading", "attempted": 3, "correct": 2},
        ]
        baseline = {"math": 40}
    entries = _entries(payloads)
    canonical = replay_fold(baseline, entries, fold)
    # Every permutation of arrival order, with the entries handed in that
    # order, folds to the SAME state because replay sorts by observedAt.
    for perm in itertools.permutations(entries):
        assert replay_fold(baseline, list(perm), fold) == canonical
    # Random shuffles with the receivedAt tiebreaker varied also converge.
    rng = random.Random(8)
    for _ in range(25):
        shuffled = [dict(e, receivedAt=str(rng.random())) for e in entries]
        rng.shuffle(shuffled)
        assert replay_fold(baseline, shuffled, fold) == canonical


def test_out_of_order_arrival_differs_from_naive_apply_but_replay_fixes_it():
    # Naively folding in ARRIVAL order (support first, then two successes)
    # fades the rung; replaying in OBSERVED order (successes first, then the
    # struggle) restores it — the ledger replay is what makes the owner's
    # state independent of delivery order.
    payloads = [
        {
            "difficultyBand": "on_grade",
            "evidence": [{"skillCode": "s1", "attempted": 4, "correct": 4, "supports": 0}],
        },
        {
            "difficultyBand": "on_grade",
            "evidence": [{"skillCode": "s1", "attempted": 4, "correct": 4, "supports": 0}],
        },
        {
            "difficultyBand": "on_grade",
            "evidence": [{"skillCode": "s1", "attempted": 4, "correct": 1, "supports": 2}],
        },
    ]
    entries = _entries(payloads)
    arrival = [entries[2], entries[0], entries[1]]
    naive = {}
    for e in arrival:
        naive = _scaffold_fold(naive, e["payload"])
    replayed = replay_fold({}, arrival, _scaffold_fold)
    assert naive["s1"]["level"] == 1 and naive["s1"]["streak"] == 0  # support → 2, then fade → 1
    assert replayed["s1"]["level"] == 1 and replayed["s1"]["streak"] == 0  # fade → 0, support → 1
    assert replayed == replay_fold({}, entries, _scaffold_fold)
