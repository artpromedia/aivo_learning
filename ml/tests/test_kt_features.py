"""CC-32 — the ``aivo-kt`` feature / event vocabulary AS CODE.

Allowlist, denylist, future-leaking and sensitive names refused by name;
closed encodings and explicit ``unknown`` categories; strict ordering;
windows that never reach the prediction index (property-style with
planted leakage: mutating any event AFTER a prediction changes no
window, no label and no train-only statistic before it); a
content-addressed window hash the owner can recompute; a skill
vocabulary pinned to a skill-graph version; cold-start semantics.
"""

from __future__ import annotations

import random

import pytest

from aivo_ml.kt import features
from aivo_ml.kt.features import (
    CONTENT_KEY_ALLOWLIST,
    DIFFICULTY_UNKNOWN,
    EVENT_KEY_ALLOWLIST,
    FEATURE_SCHEMA_VERSION,
    HINTS_UNKNOWN,
    LATENCY_UNKNOWN,
    MAX_SEQUENCE_LEN,
    TIME_UNKNOWN,
    FeatureVocabularyRefused,
    FeatureWindow,
    KtEvent,
    KtSequence,
    SkillVocabulary,
    TrainStats,
    build_windows,
    difficulty_enum,
    event_from_raw,
    events_from_content,
    feature_vocabulary_digest,
    hints_capped,
    key_issues,
    latency_bucket,
    time_bucket,
    uncertainty_width,
    window_for_next,
)

VERSION = "sha256:" + "ab" * 32


def _raw_event(i: int, **over):
    base = {
        "skillId": f"math.skill-{i % 3}",
        "correct": i % 2 == 0,
        "supported": i % 4 == 0,
        "latencyMs": 3_000 + 1_000 * i,
        "hintsUsed": i % 5,
        "difficulty": ["easy", "medium", "hard", None][i % 4],
        "tRelDay": i // 2,
        "seqIndex": i,
    }
    base.update(over)
    return base


def _sequence(n: int = 12, *, learner: str = "ls-1", tenant: str = "tn-1", anchor: int = 100):
    return KtSequence(
        record_id=f"rec-{learner}",
        learner_surrogate=learner,
        tenant_surrogate=tenant,
        subject="math",
        grade_band="3-5",
        skill_graph_version=VERSION,
        events=tuple(event_from_raw(_raw_event(i), where="t") for i in range(n)),
        anchor_day=anchor,
    )


# ── Vocabulary ───────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("key", "code"),
    [
        ("support_level", "denylisted-field"),
        ("supportLevel", "denylisted-field"),
        ("promptLevel", "denylisted-field"),
        ("modality", "denylisted-field"),
        ("inputMode", "denylisted-field"),
        ("source", "denylisted-field"),
        ("eventId", "denylisted-field"),
        ("tenantId", "denylisted-field"),
        ("learnerId", "denylisted-field"),
        ("createdAt", "denylisted-field"),
        ("timestamp", "denylisted-field"),
        ("accessBarrier", "denylisted-field"),
        ("accommodations", "denylisted-field"),
        ("iepStatus", "denylisted-field"),
        ("readingDemand", "denylisted-field"),
        ("answerText", "denylisted-field"),
        ("nextCorrect", "future-leaking-field"),
        ("label", "future-leaking-field"),
        ("totalCorrect", "future-leaking-field"),
        ("cumulativeScore", "future-leaking-field"),
        ("masteredAt", "future-leaking-field"),
        ("pMastery", "future-leaking-field"),
        ("theta", "future-leaking-field"),
        ("outcome", "future-leaking-field"),
        ("finalScore", "future-leaking-field"),
        ("scoreAfter", "future-leaking-field"),
        ("gender", "sensitive-field"),
        ("freeLunch", "sensitive-field"),
        ("ethnicity", "sensitive-field"),
        ("zipCode", "sensitive-field"),
        ("dateOfBirth", "sensitive-field"),
        ("householdIncome", "sensitive-field"),
        ("plan504", "sensitive-field"),
        ("disabilityCode", "sensitive-field"),
        ("mood", "unknown-field"),
        ("attempts", "unknown-field"),
    ],
)
def test_every_non_allowlisted_key_is_refused_by_name(key, code):
    issues = key_issues(key, EVENT_KEY_ALLOWLIST, "e")
    assert issues == [f"e:{code}:{key}"]
    with pytest.raises(FeatureVocabularyRefused) as exc:
        event_from_raw(_raw_event(0, **{key: 1}), where="e")
    assert f"e:{code}:{key}" in exc.value.issues


def test_the_allowlist_is_closed_and_every_member_is_admitted():
    expected = {
        "skillId",
        "correct",
        "supported",
        "latencyMs",
        "latencyBucket",
        "hintsUsed",
        "hintsCapped",
        "difficulty",
        "difficultyEnum",
        "tRelDay",
        "seqIndex",
    }
    assert set(EVENT_KEY_ALLOWLIST) == expected
    for key in EVENT_KEY_ALLOWLIST:
        assert key_issues(key, EVENT_KEY_ALLOWLIST, "e") == []
    assert set(CONTENT_KEY_ALLOWLIST) == {"events", "subject", "skillGraphVersion"}
    with pytest.raises(FeatureVocabularyRefused) as exc:
        events_from_content({"events": [_raw_event(0)], "notes": "x"}, where="c")
    assert "c:denylisted-field:notes" in exc.value.issues


def test_mandatory_fields_are_never_defaulted():
    for missing in ("skillId", "correct", "supported"):
        raw = _raw_event(1)
        del raw[missing]
        with pytest.raises(FeatureVocabularyRefused) as exc:
            event_from_raw(raw, where="e")
        assert any(missing in i or "skill-id" in i for i in exc.value.issues)
    with pytest.raises(FeatureVocabularyRefused):
        event_from_raw(_raw_event(1, supported="yes"), where="e")
    with pytest.raises(FeatureVocabularyRefused):
        event_from_raw(_raw_event(1, skillId="bad skill id!"), where="e")


def test_closed_encodings_and_explicit_unknowns():
    assert [latency_bucket(v) for v in (0, 4_999, 5_000, 14_999, 15_000, 60_000, 300_000)] == [
        0,
        0,
        1,
        1,
        2,
        3,
        4,
    ]
    assert latency_bucket(None) == latency_bucket(-1) == latency_bucket("x") == LATENCY_UNKNOWN
    assert [hints_capped(v) for v in (0, 1, 3, 9)] == [0, 1, 3, 3]
    assert hints_capped(None) == hints_capped(-2) == HINTS_UNKNOWN
    assert [difficulty_enum(v) for v in ("easy", "Medium", " hard ")] == [0, 1, 2]
    assert difficulty_enum(None) == difficulty_enum("brutal") == DIFFICULTY_UNKNOWN
    assert [time_bucket(v) for v in (0, 1, 2, 3, 7, 14, 30, 90, 400)] == [0, 1, 1, 2, 3, 4, 5, 6, 6]
    assert time_bucket(None) == TIME_UNKNOWN
    ev = event_from_raw(
        {"skillId": "s", "correct": True, "supported": False, "seqIndex": 0}, where="e"
    )
    assert (ev.latency_bucket, ev.hints_capped, ev.difficulty_enum, ev.t_rel_day) == (
        LATENCY_UNKNOWN,
        HINTS_UNKNOWN,
        DIFFICULTY_UNKNOWN,
        None,
    )
    assert ev.time_bucket == TIME_UNKNOWN
    # Pre-bucketed forms are validated against their closed ranges.
    with pytest.raises(FeatureVocabularyRefused):
        event_from_raw(_raw_event(0, latencyBucket=9), where="e")
    with pytest.raises(FeatureVocabularyRefused):
        event_from_raw(_raw_event(0, hintsCapped=True), where="e")
    with pytest.raises(FeatureVocabularyRefused):
        event_from_raw(_raw_event(0, tRelDay=-1), where="e")


def test_ordering_is_enforced_on_the_sequence():
    good = _sequence(6)
    assert good.issues() == []
    events = list(good.events)
    swapped = KtSequence(**{**good.__dict__, "events": (events[1], events[0], *events[2:])})
    assert any("seq-index-not-strictly-increasing" in i for i in swapped.issues())
    later = KtEvent(**{**events[3].__dict__, "t_rel_day": 0})
    back_in_time = KtSequence(**{**good.__dict__, "events": (*events[:3], later, *events[4:])})
    assert any("t-rel-day-decreasing" in i for i in back_in_time.issues())
    assert any("no-events" in i for i in KtSequence(**{**good.__dict__, "events": ()}).issues())
    assert any(
        "invalid-skill-graph-version" in i
        for i in KtSequence(**{**good.__dict__, "skill_graph_version": ""}).issues()
    )
    too_long = KtSequence(
        **{
            **good.__dict__,
            "events": tuple(
                event_from_raw(_raw_event(i), where="t") for i in range(MAX_SEQUENCE_LEN + 1)
            ),
        }
    )
    assert any(f"longer-than-{MAX_SEQUENCE_LEN}" in i for i in too_long.issues())
    assert len(too_long.capped().events) == MAX_SEQUENCE_LEN
    assert too_long.capped().events[-1].seq_index == MAX_SEQUENCE_LEN  # most recent kept


# ── Windows: nothing after the prediction index, ever ────────────────


def _random_sequence(rng: random.Random, n: int, learner: str) -> KtSequence:
    events = []
    day = 0
    for i in range(n):
        day += rng.choice((0, 0, 1, 2))
        events.append(
            KtEvent(
                skill_id=f"s{rng.randint(0, 3)}",
                correct=rng.random() < 0.5,
                supported=rng.random() < 0.3,
                hints_capped=rng.randint(0, HINTS_UNKNOWN),
                latency_bucket=rng.randint(0, LATENCY_UNKNOWN),
                difficulty_enum=rng.randint(0, DIFFICULTY_UNKNOWN),
                t_rel_day=day,
                seq_index=i,
            )
        )
    return KtSequence(
        record_id=learner,
        learner_surrogate=learner,
        tenant_surrogate="tn",
        subject="math",
        grade_band="3-5",
        skill_graph_version=VERSION,
        events=tuple(events),
        anchor_day=1000,
    )


def _mutate_after(seq: KtSequence, index: int, rng: random.Random) -> KtSequence:
    """Plant leakage: rewrite EVERY event after ``index`` (outcome, support,
    skill, hints, latency, difficulty)."""
    events = list(seq.events)
    for j in range(index + 1, len(events)):
        e = events[j]
        events[j] = KtEvent(
            skill_id=f"s{(int(e.skill_id[1:]) + 1) % 4}",
            correct=not e.correct,
            supported=not e.supported,
            hints_capped=(e.hints_capped + 1) % (HINTS_UNKNOWN + 1),
            latency_bucket=(e.latency_bucket + 1) % (LATENCY_UNKNOWN + 1),
            difficulty_enum=(e.difficulty_enum + 1) % (DIFFICULTY_UNKNOWN + 1),
            t_rel_day=e.t_rel_day,
            seq_index=e.seq_index,
        )
    return KtSequence(**{**seq.__dict__, "events": tuple(events)})


@pytest.mark.parametrize("seed", range(6))
def test_property_no_event_after_the_prediction_reaches_a_window_label_or_statistic(seed):
    rng = random.Random(seed)
    seq = _random_sequence(rng, rng.randint(8, 40), f"ls-{seed}")
    windows = build_windows(seq, max_len=16)
    assert len(windows) == len(seq.events)
    for i, lw in enumerate(windows):
        ev = seq.events[i]
        assert lw.label is ev.correct
        assert lw.window.query_skill_id == ev.skill_id
        assert lw.window.query_supported is ev.supported
        assert lw.window.prediction_index == ev.seq_index
        assert all(h.seq_index < lw.window.prediction_index for h in lw.window.history)
        assert lw.window.history == seq.events[max(0, i - 16) : i]
        assert lw.window.issues() == []
    # Planted leakage after index k changes nothing at or before k.
    k = rng.randint(0, len(seq.events) - 1)
    leaked = _mutate_after(seq, k, rng)
    leaked_windows = build_windows(leaked, max_len=16)
    for i in range(k + 1):
        assert leaked_windows[i].window.window_hash() == windows[i].window.window_hash()
        assert leaked_windows[i].label == windows[i].label
    # ... and the temporal truncation drops exactly the future observations,
    # so train-only statistics cannot see them either.
    day = seq.event_day(seq.events[k])
    assert day is not None
    before = seq.truncated_before_day(day)
    assert all(seq.event_day(e) < day for e in before.events)  # type: ignore[operator]
    assert (
        TrainStats.fit([before]).digest()
        == TrainStats.fit([leaked.truncated_before_day(day)]).digest()
    )
    # The next-observation window (the shadow query) is the whole capped history.
    nxt = window_for_next(seq, "s1")
    assert nxt.prediction_index == seq.events[-1].seq_index + 1
    assert nxt.query_supported is False
    assert len(nxt.history) == len(seq.events)


def test_a_window_carrying_a_future_event_is_refused_and_hash_covers_every_field():
    seq = _sequence(8)
    w = build_windows(seq)[5].window
    leaked = FeatureWindow(
        skill_graph_version=w.skill_graph_version,
        history=(*w.history, seq.events[6]),
        query_skill_id=w.query_skill_id,
        query_supported=w.query_supported,
        prediction_index=w.prediction_index,
    )
    assert any("history-event-not-before-prediction:6" in i for i in leaked.issues())
    same_index = FeatureWindow(**{**w.__dict__, "history": (*w.history, seq.events[5])})
    assert any("history-event-not-before-prediction:5" in i for i in same_index.issues())
    # Hash: canonical, identifier-free, round-trips, and moves with any event field.
    canonical = w.to_canonical()
    assert set(canonical) == {
        "featureSchemaVersion",
        "skillGraphVersion",
        "predictionIndex",
        "query",
        "history",
    }
    assert canonical["featureSchemaVersion"] == FEATURE_SCHEMA_VERSION
    assert FeatureWindow.from_canonical(canonical).window_hash() == w.window_hash()
    for field, value in (
        ("correct", False),
        ("supported", True),
        ("hints_capped", 3),
        ("latency_bucket", 4),
        ("difficulty_enum", 2),
        ("t_rel_day", 40),
        ("skill_id", "math.skill-2"),
    ):
        head = KtEvent(**{**w.history[0].__dict__, field: value})
        if head == w.history[0]:
            continue
        changed = FeatureWindow(**{**w.__dict__, "history": (head, *w.history[1:])})
        assert changed.window_hash() != w.window_hash(), field
    assert FeatureWindow(**{**w.__dict__, "query_supported": True}).window_hash() != w.window_hash()
    assert (
        FeatureWindow(**{**w.__dict__, "skill_graph_version": "v2"}).window_hash()
        != w.window_hash()
    )
    assert any(
        "feature-schema-version-mismatch" in i
        for i in FeatureWindow(**{**w.__dict__, "feature_schema_version": "kt-features/0"}).issues()
    )


def test_history_is_capped_at_the_most_recent_observations_and_empty_history_is_legal():
    seq = _sequence(30)
    lw = build_windows(seq, max_len=5)[20]
    assert [e.seq_index for e in lw.window.history] == [15, 16, 17, 18, 19]
    first = build_windows(seq)[0]
    assert first.window.history == ()
    assert first.window.issues() == []
    assert first.history_len == 0 and first.skill_history_len == 0
    assert build_windows(seq)[9].skill_history_len == sum(
        1 for e in seq.events[:9] if e.skill_id == seq.events[9].skill_id
    )


def test_label_day_filters_split_the_labels_without_touching_history():
    seq = _sequence(12, anchor=100)  # tRelDay = i // 2 → days 100..105
    after = build_windows(seq, label_from_day=103)
    assert [lw.window.prediction_index for lw in after] == list(range(6, 12))
    assert after[0].window.history == seq.events[:6]  # pre-cutoff history is legitimate context
    before = build_windows(seq, label_before_day=103)
    assert [lw.window.prediction_index for lw in before] == list(range(6))
    no_anchor = KtSequence(**{**seq.__dict__, "anchor_day": None})
    assert build_windows(no_anchor, label_from_day=103) == []
    assert no_anchor.truncated_before_day(103).events == ()  # fail closed without a day


# ── Skill vocabulary and versions ────────────────────────────────────


def test_skill_vocabulary_is_pinned_to_one_skill_graph_version():
    seq = _sequence(6)
    vocab = SkillVocabulary.from_sequences([seq])
    assert vocab.skill_graph_version == VERSION
    assert vocab.skills == ("math.skill-0", "math.skill-1", "math.skill-2")
    assert vocab.size == 4 and vocab.index("math.skill-0") == 1
    with pytest.raises(FeatureVocabularyRefused):
        vocab.index("math.skill-9")
    with pytest.raises(FeatureVocabularyRefused):
        SkillVocabulary(VERSION, ("a", "a"))
    other = KtSequence(**{**seq.__dict__, "skill_graph_version": "sha256:" + "cd" * 32})
    with pytest.raises(FeatureVocabularyRefused) as exc:
        SkillVocabulary.from_sequences([seq, other])
    assert "skill-graph-version-not-unique" in exc.value.issues[0]
    w = build_windows(seq)[3].window
    assert w.issues(vocab) == []
    stale = FeatureWindow(**{**w.__dict__, "skill_graph_version": "sha256:" + "cd" * 32})
    assert any(i.startswith("stale-skill-graph-version") for i in stale.issues(vocab))
    unknown = FeatureWindow(**{**w.__dict__, "query_skill_id": "math.skill-9"})
    assert "skill-not-in-vocabulary:math.skill-9" in unknown.issues(vocab)
    assert SkillVocabulary.from_dict(vocab.to_dict()).digest() == vocab.digest()


def test_train_stats_come_from_the_given_sequences_only_and_cold_start_widens():
    train = [_sequence(10, learner="a"), _sequence(10, learner="b")]
    stats = TrainStats.fit(train, fitted_on="sha256:train")
    assert stats.fitted_on == "sha256:train"
    assert set(stats.skill_rate) == {"math.skill-0", "math.skill-1", "math.skill-2"}
    assert stats.prior("never-seen") == stats.global_rate
    assert 0.0 < stats.independent_prior("math.skill-0") < 1.0
    assert TrainStats.from_dict(stats.to_dict()).digest() == stats.digest()
    widths = [uncertainty_width(0.5, n) for n in (0, 1, 2, 5, 50)]
    assert widths == sorted(widths, reverse=True)
    assert uncertainty_width(0.5, 0) == 1.0


def test_feature_vocabulary_digest_moves_with_any_pinned_constant(monkeypatch):
    before = feature_vocabulary_digest()
    monkeypatch.setattr(features, "HINTS_CAP", 4)
    assert feature_vocabulary_digest() != before
    monkeypatch.setattr(features, "HINTS_CAP", 3)
    monkeypatch.setattr(
        features, "DENYLISTED_NAMES", frozenset(features.DENYLISTED_NAMES - {"source"})
    )
    assert feature_vocabulary_digest() != before
