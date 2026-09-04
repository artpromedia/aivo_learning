"""CC-33 — the decision-log contract (KT_POLICY_DATA_CONTRACT §4): every
refusal rule is a planted-defect target; the release loader reads ONLY
through CC-28's verification; splits are temporal, gapped, outcome-closed,
learner- (and optionally tenant-) disjoint, and independently re-checked."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "policy"))

from policy_testkit import (
    KEYRING,
    load_fixture_log,
    release_policy_log,
    synthetic_policy_rows,
)

from aivo_ml.policy.dataset import (
    EXCLUDED_REWARD_PROXIES,
    OPE_SELECTION_METHODS,
    REWARD_SIGNAL_KINDS,
    PolicyDatasetRejected,
    PolicyEvent,
    PolicyLogContract,
    PolicyReleaseRefused,
    dataset_digest,
    event_from_dict,
    event_to_dict,
    leakage_issues,
    load_policy_events,
    load_released_policy_log,
    narrow_data_origin,
    parse_iso,
    temporal_split,
    validate_event,
)
from aivo_ml.receipts import SigningKeyring

CONTRACT = PolicyLogContract()


@pytest.fixture(scope="module")
def released(tmp_path_factory):
    root = tmp_path_factory.mktemp("policy-dataset")
    return release_policy_log(root / "release")


def row(**over):
    base = synthetic_policy_rows(n=1, seed=3)[0]
    base.update(over)
    return base


def issues_for(**over) -> list[str]:
    return validate_event(event_from_dict(row(**over)), CONTRACT)


def test_a_complete_contract_row_is_accepted_and_round_trips():
    event = event_from_dict(row())
    assert validate_event(event) == []
    assert validate_event(event, CONTRACT) == []
    assert event.ope_admissible
    assert event_from_dict(event_to_dict(event)) == event
    assert event.outcome_at is not None and event.outcome_at > parse_iso(event.decided_at)
    assert set(REWARD_SIGNAL_KINDS).isdisjoint(EXCLUDED_REWARD_PROXIES)


@pytest.mark.parametrize(
    ("over", "code"),
    [
        ({"propensitySource": ""}, "missing-propensity-source"),
        (
            {"propensitySource": "deterministic-planner", "propensity": 0.5},
            "deterministic-planner-propensity-not-one",
        ),
        ({"propensity": 0.0}, "invalid:propensity"),
        ({"propensity": 1.5}, "invalid:propensity"),
        ({"plannerVersion": "adaptive-lesson-planner/unpinned"}, "unpinned:planner_version"),
        ({"sequencerVersion": ""}, "unpinned:sequencer_version"),
        ({"policyVersion": "deterministic-scorer/unpinned"}, "unpinned:policy_version"),
        ({"featureVersion": "aivo-policy-features/1.0.0"}, "feature-version-mismatch"),
        ({"outcomeKind": "engaged"}, "outcome-kind-unknown"),
        ({"outcomeDefinition": ""}, "missing:outcome_definition"),
        ({"outcomeWindowSeconds": None}, "missing:outcome_window"),
        ({"outcomeWindowSeconds": 0}, "outcome-window-out-of-range"),
        ({"outcomeWindowSeconds": 8 * 86400}, "outcome-window-out-of-range"),
        ({"rewardSignals": []}, "missing:reward_signals"),
        ({"rewardSignals": [{"kind": "seat-time", "value": 0.5}]}, "banned-reward-proxy:seat-time"),
        ({"rewardSignals": [{"kind": "clicks", "value": 0.5}]}, "reward-kind-unknown:clicks"),
        ({"rewardSignals": [{"kind": "mastery-gain", "value": 2.0}]}, "reward-signal-out-of-range"),
        ({"candidateDetailTruncated": True}, "candidate-set-truncated"),
        ({"selectionMethod": "magic"}, "selection-method-unknown"),
        ({"subject": ""}, "missing:subject"),
        ({"gradeBand": ""}, "missing:grade_band"),
        ({"chosenSkillId": "skill-z"}, "chosen-not-in-candidates"),
        ({"decidedAt": "yesterday"}, "invalid:decided_at"),
    ],
)
def test_each_contract_refusal_rule_fires_on_a_planted_defect(over, code):
    issues = issues_for(**over)
    assert any(code in i for i in issues), issues


def test_incomplete_candidate_sets_and_sensitive_candidate_features_are_refused():
    r = row()
    r["candidates"] = r["candidates"][:1]
    assert any("too-few-candidates" in i for i in validate_event(event_from_dict(r), CONTRACT))
    r = row()
    r["candidates"][0]["features"]["iep_status"] = 1.0
    issues = validate_event(event_from_dict(r))
    assert issues == [f"{r['decisionId']}:sensitive-feature-refused:iep_status:iep_504"]
    r = row()
    r["candidates"][0]["features"]["barriers"] = 0.5
    assert validate_event(event_from_dict(r)) == [
        f"{r['decisionId']}:feature-not-binary:barriers:0.5"
    ]
    r = row()
    r["candidates"].append(dict(r["candidates"][0]))
    assert any("duplicate-candidate" in i for i in validate_event(event_from_dict(r)))


def test_rows_without_a_behaviour_policy_are_descriptive_only_never_trained_on():
    assert {"deterministic-scorer", "learned-ranker-shadow"} == OPE_SELECTION_METHODS
    for method in ("learner-choice", "adult-override"):
        event = event_from_dict(row(selectionMethod=method))
        assert validate_event(event, CONTRACT) == []
        assert not event.ope_admissible
    assert not event_from_dict(row(candidateDetailTruncated=True)).ope_admissible


def test_a_jsonl_file_with_one_bad_row_or_a_free_text_candidate_key_is_refused(tmp_path):
    rows = synthetic_policy_rows(n=6, seed=9)
    path = tmp_path / "log.jsonl"
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")
    events = load_policy_events(path, CONTRACT)
    assert len(events) == 6
    rows[2]["candidates"][0]["title"] = "Add fractions with unlike denominators"
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")
    with pytest.raises(PolicyDatasetRejected) as refused:
        load_policy_events(path, CONTRACT)
    assert any("candidate-key-refused:title:free_text" in i for i in refused.value.issues)
    rows[2]["candidates"][0].pop("title")
    rows[4]["propensity"] = 0.0
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")
    with pytest.raises(PolicyDatasetRejected, match="invalid:propensity"):
        load_policy_events(path, CONTRACT)


def test_the_released_log_loads_only_through_cc28_verification(released):
    log = load_fixture_log(released)
    assert len(log.events) == 240
    assert len(log.ope_admissible_events) == 240
    assert log.data_origin == "synthetic"  # narrowed from the envelope's posture
    assert log.release_id == released["release"].release_manifest["releaseId"]
    assert log.dataset_manifest_digest.startswith("sha256:")
    assert log.release_manifest_digest.startswith("sha256:")
    assert set(log.release_splits.values()) <= {"train", "validation"}
    assert len(log.release_splits) == 240
    assert log.to_dict()["opeAdmissibleEvents"] == 240
    assert log.contract == CONTRACT
    # Un-narrowed, the loader reports what the RECORDS say — and the fixture
    # records are stamped synthetic at the source (review round 3 P1): the
    # fixture can never look like real data anywhere.
    plain = load_released_policy_log(released["release_dir"], released["store"], KEYRING)
    assert plain.data_origin == "synthetic"
    with pytest.raises(PolicyReleaseRefused, match="data-origin-cannot-widen"):
        load_released_policy_log(
            released["release_dir"], released["store"], KEYRING, data_origin_override="real"
        )


def test_a_corrupted_shard_a_missing_approval_or_a_wrong_key_loads_nothing(released, tmp_path):
    store_root = released["store_dir"]
    shard = next(p for p in sorted(store_root.rglob("*.jsonl")))
    original = shard.read_bytes()
    shard.write_bytes(original[:-3] + bytes([original[-3] ^ 0x01]) + original[-2:])
    try:
        with pytest.raises(PolicyReleaseRefused, match="release-not-verified"):
            load_fixture_log(released)
    finally:
        shard.write_bytes(original)
    load_fixture_log(released)
    unapproved = release_policy_log(tmp_path / "unapproved", approve=False)
    with pytest.raises(PolicyReleaseRefused, match="release-not-approved"):
        load_fixture_log(unapproved)
    wrong = SigningKeyring(keys={1: "another-key"}, active_version=1)
    with pytest.raises(PolicyReleaseRefused, match="release-not-verified"):
        load_released_policy_log(released["release_dir"], released["store"], wrong)
    with pytest.raises(PolicyReleaseRefused, match="release-not-verified"):
        load_released_policy_log(released["release_dir"], released["store"], None)


def test_a_release_whose_rows_break_the_contract_is_refused_as_a_whole(tmp_path):
    rows = synthetic_policy_rows(n=24, seed=4)
    rows[7]["propensitySource"] = ""
    fx = release_policy_log(tmp_path / "bad", rows=rows)
    with pytest.raises(PolicyDatasetRejected) as refused:
        load_fixture_log(fx)
    assert any("missing-propensity-source" in i for i in refused.value.issues)
    assert len(refused.value.issues) == 1


def test_data_origin_can_only_narrow():
    assert narrow_data_origin("real", None) == "real"
    assert narrow_data_origin("real", "synthetic") == "synthetic"
    assert narrow_data_origin("synthetic", "mixed") == "mixed"
    with pytest.raises(PolicyReleaseRefused, match="cannot-widen"):
        narrow_data_origin("synthetic", "real")
    with pytest.raises(PolicyReleaseRefused, match="data-origin-invalid"):
        narrow_data_origin("real", "genuine")


def test_temporal_split_is_gapped_outcome_closed_and_learner_disjoint(released):
    events = load_fixture_log(released).events
    train, eval_events, report = temporal_split(events, 0.2, True)
    assert max(e.decided_at for e in train) < min(e.decided_at for e in eval_events)
    assert {e.learner_key for e in train}.isdisjoint({e.learner_key for e in eval_events})
    assert report.leakage_dropped == 0 and report.gap_seconds == 0.0
    assert leakage_issues(train, eval_events) == []
    gapped_train, gapped_eval, gapped = temporal_split(
        events, 0.2, True, gap_seconds=3600.0, outcome_closure=True
    )
    assert gapped.gap_dropped + gapped.outcome_closure_dropped > 0
    assert len(gapped_train) < len(train)
    assert leakage_issues(gapped_train, gapped_eval, gap_seconds=3600.0, outcome_closure=True) == []
    # A train event inside the gap is a leak the independent check sees.
    assert leakage_issues(train, gapped_eval, gap_seconds=3600.0)[0].startswith(
        "train-event-inside-gap-or-after-cutoff"
    )
    # The fixture's tenants are time-contiguous blocks, so the last tenant
    # straddles the cutoff: tenant disjointness empties eval → REFUSED, never
    # silently emptied.
    with pytest.raises(ValueError, match="empty eval set after learner/tenant disjointness"):
        temporal_split(events, 0.2, True, tenant_disjoint=True)
    ordered = sorted(events, key=lambda e: (e.decided_at, e.decision_id))
    cut = int(len(ordered) * 0.8)
    relabelled = [
        PolicyEvent(**{**e.__dict__, "tenant_key": "tn-train" if i < cut else "tn-eval"})
        for i, e in enumerate(ordered)
    ]
    tenant_train, tenant_eval, tenant_report = temporal_split(
        relabelled, 0.2, True, tenant_disjoint=True
    )
    assert tenant_report.tenant_disjoint and tenant_report.tenant_leakage_dropped == 0
    assert {e.tenant_key for e in tenant_train}.isdisjoint({e.tenant_key for e in tenant_eval})
    assert leakage_issues(tenant_train, tenant_eval, tenant_disjoint=True) == []
    assert leakage_issues(train, tenant_eval, tenant_disjoint=True) == []
    assert leakage_issues(relabelled[:cut], relabelled[cut - 1 :], tenant_disjoint=True)
    assert report.train_digest == dataset_digest(train)
    assert dataset_digest(list(reversed(train))) == report.train_digest


def test_temporal_split_orders_by_instant_not_by_timestamp_string(released):
    """Review F11: a log with mixed UTC offsets must be split by instant.
    "2026-07-01T14:00:00+02:00" IS 12:00Z; sorted as a string it lands after
    13:30Z and a lexical split would put two later decisions into train."""
    stamps = [
        "2026-07-01T10:00:00Z",
        "2026-07-01T11:00:00Z",
        "2026-07-01T13:00:00Z",
        "2026-07-01T13:30:00Z",
        "2026-07-01T14:00:00+02:00",  # == 12:00Z
    ]
    base = load_fixture_log(released).events[: len(stamps)]
    events = [
        PolicyEvent(
            **{
                **e.__dict__,
                "decided_at": stamp,
                "learner_key": f"ln-offset-{i}",
                "decision_id": f"dec-offset-{i}",
            }
        )
        for i, (e, stamp) in enumerate(zip(base, stamps, strict=True))
    ]
    train, eval_events, report = temporal_split(events, 0.2, True)
    assert [e.decided_at for e in eval_events] == ["2026-07-01T13:30:00Z"]
    assert {e.decision_id for e in train} == {
        "dec-offset-0",
        "dec-offset-1",
        "dec-offset-2",
        "dec-offset-4",
    }
    assert report.cutoff_decided_at == "2026-07-01T13:30:00Z"
    cutoff = parse_iso(eval_events[0].decided_at)
    assert all(parse_iso(e.decided_at) < cutoff for e in train)
    assert leakage_issues(train, eval_events) == []
    # The lexical split this replaces IS leaky — the independent check says so.
    lexical = sorted(events, key=lambda e: (e.decided_at, e.decision_id))
    assert leakage_issues(lexical[:4], lexical[4:])[0].startswith(
        "train-event-inside-gap-or-after-cutoff"
    )
    # Gap and closure are measured on instants too.
    _gapped_train, _gapped_eval, gapped = temporal_split(events, 0.2, True, gap_seconds=1800.0)
    assert gapped.gap_dropped == 1  # only the 13:00Z row sits inside the 30-minute gap


def test_temporal_split_puts_a_tie_at_the_cutoff_instant_on_the_eval_side(released):
    """Review round 3: with second-resolution timestamps two decisions can
    share the cutoff instant. Train must STRICTLY precede eval, so the tie
    goes to eval as a whole (never one row on each side), with or without
    a gap, and through the legacy ``ranker.py`` call signature too."""
    stamps = [
        "2026-07-01T10:00:00Z",
        "2026-07-01T11:00:00Z",
        "2026-07-01T12:00:00Z",
        "2026-07-01T13:00:00Z",
        "2026-07-01T13:00:00Z",  # tie with the row before it
    ]
    base = load_fixture_log(released).events[: len(stamps)]
    events = [
        PolicyEvent(
            **{
                **e.__dict__,
                "decided_at": stamp,
                "learner_key": f"ln-tie-{i}",
                "decision_id": f"dec-tie-{i}",
            }
        )
        for i, (e, stamp) in enumerate(zip(base, stamps, strict=True))
    ]
    # eval_fraction 0.2 → cutoff index 4 → the eval side starts INSIDE the tie.
    train, eval_events, report = temporal_split(events, 0.2, True)
    assert {e.decision_id for e in train} == {"dec-tie-0", "dec-tie-1", "dec-tie-2"}
    assert {e.decision_id for e in eval_events} == {"dec-tie-3", "dec-tie-4"}
    assert report.cutoff_decided_at == "2026-07-01T13:00:00Z"
    assert report.train_events == 3 and report.eval_events == 2
    assert leakage_issues(train, eval_events) == []
    assert leakage_issues(train, eval_events, gap_seconds=0.0, outcome_closure=False) == []
    # The legacy callers (ranker.py / promotion.py) pass only the fraction.
    legacy_train, legacy_eval, _legacy = temporal_split(events, 0.2)
    assert leakage_issues(legacy_train, legacy_eval) == []
    assert max(parse_iso(e.decided_at) for e in legacy_train) < min(
        parse_iso(e.decided_at) for e in legacy_eval
    )
    # A gap still counts from the (tie) cutoff instant.
    _g_train, _g_eval, gapped = temporal_split(events, 0.2, True, gap_seconds=3600.0)
    assert gapped.gap_dropped == 1  # 12:00Z sits inside the one-hour gap before 13:00Z
    # Every event at one instant: no strictly-earlier train side exists → refused.
    same = [PolicyEvent(**{**e.__dict__, "decided_at": "2026-07-01T13:00:00Z"}) for e in events]
    with pytest.raises(ValueError, match="empty train set"):
        temporal_split(same, 0.2, True)


def test_planted_leaks_are_detected_by_the_independent_check(released):
    events = load_fixture_log(released).events
    train, eval_events, _report = temporal_split(events, 0.2, True)
    leaked = [*train, eval_events[-1]]  # a future event in train
    issues = leakage_issues(leaked, eval_events)
    assert any(i.startswith("train-event-inside-gap-or-after-cutoff") for i in issues)
    assert any(i.startswith("learner-on-both-sides") for i in issues)
    assert any(i.startswith("decision-on-both-sides") for i in issues)
    assert leakage_issues([], eval_events) == ["split-empty"]
    with pytest.raises(ValueError):
        temporal_split(events, 1.5)
    with pytest.raises(ValueError):
        temporal_split([], 0.2)
