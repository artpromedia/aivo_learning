"""CC-32 — learner-disjoint, tenant-aware, temporal splits.

No learner surrogate and no tenant surrogate crosses sides; every train
event is strictly before ``cutoff - gap``; every eval label is on or
after the cutoff; small tenants are excluded and recorded; the release
index's assignment is honoured and a tenant it split is refused; every
planted defect is caught by the re-verification the trainer runs.
"""

from __future__ import annotations

import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "kt"))

from kt_testkit import KEYRING, cutoff_day, release_kt_sequences

from aivo_ml.kt.dataset import load_released_kt_sequences
from aivo_ml.kt.evaluate import temporal_leakage_control
from aivo_ml.kt.features import KtSequence
from aivo_ml.kt.splits import (
    CONTRACT_MIN_LEARNERS_PER_TENANT,
    KtSplit,
    SplitConfig,
    SplitRefused,
    diversity_issues,
    split_issues,
    split_sequences,
)


@pytest.fixture(scope="module")
def dataset(tmp_path_factory):
    fx = release_kt_sequences(tmp_path_factory.mktemp("kt-splits"))
    return load_released_kt_sequences(fx["release_dir"], fx["store"], KEYRING)


@pytest.fixture(scope="module")
def split(dataset):
    return split_sequences(
        dataset.sequences, SplitConfig(cutoff_day=cutoff_day(), min_learners_per_tenant=2)
    )


def test_no_learner_or_tenant_crosses_sides_and_time_ordering_holds(split):
    cfg = split.config
    train_learners = {s.learner_surrogate for s in split.train}
    eval_learners = {s.learner_surrogate for s in split.eval}
    assert train_learners and eval_learners and not train_learners & eval_learners
    train_tenants = {s.tenant_surrogate for s in split.train}
    eval_tenants = {s.tenant_surrogate for s in split.eval}
    assert train_tenants and eval_tenants and not train_tenants & eval_tenants
    boundary = cfg.cutoff_day - cfg.gap_days
    for seq in split.train:
        for ev in seq.events:
            day = seq.event_day(ev)
            assert day is not None and day < boundary
    eval_labels = split.eval_windows(64)
    assert eval_labels
    for lw in eval_labels:
        assert lw.day is not None and lw.day >= cfg.cutoff_day
        assert all(e.seq_index < lw.window.prediction_index for e in lw.window.history)
    assert split_issues(split) == []
    report = split.report.to_dict()
    assert report["trainTenants"] and report["evalTenants"]
    assert set(report["trainTenants"]).isdisjoint(report["evalTenants"])
    assert report["droppedFutureEvents"] > 0  # the truncation really removed observations
    assert report["trainLearnerDigest"] != report["evalLearnerDigest"]
    assert report["config"]["gapDays"] == 7
    assert report["config"]["contractMinLearnersPerTenant"] == CONTRACT_MIN_LEARNERS_PER_TENANT
    assert "min-learners-per-tenant-overridden:2<contract:50" in report["notes"]


def test_the_release_index_assignment_is_honoured_and_the_split_is_deterministic(dataset, split):
    by_release = {s.tenant_surrogate: s.release_split for s in dataset.sequences}
    assert all(by_release[t] == "validation" for t in split.report.eval_tenants)
    assert all(by_release[t] == "train" for t in split.report.train_tenants)
    again = split_sequences(
        dataset.sequences, SplitConfig(cutoff_day=cutoff_day(), min_learners_per_tenant=2)
    )
    assert again.report.digest() == split.report.digest()
    hashed = split_sequences(
        dataset.sequences,
        SplitConfig(
            cutoff_day=cutoff_day(), min_learners_per_tenant=2, honour_release_assignment=False
        ),
    )
    assert "eval-tenants-assigned-by-salted-hash" in hashed.report.notes
    assert split_issues(hashed) == []


def test_small_tenants_are_excluded_and_recorded_and_diversity_is_measured(dataset):
    # Every fixture tenant has 6 learners: a floor of 7 excludes them ALL and refuses.
    with pytest.raises(SplitRefused) as exc:
        split_sequences(
            dataset.sequences, SplitConfig(cutoff_day=cutoff_day(), min_learners_per_tenant=7)
        )
    assert "every-tenant-below-min-learners" in exc.value.issues
    partial = split_sequences(
        dataset.sequences, SplitConfig(cutoff_day=cutoff_day(), min_learners_per_tenant=6)
    )
    assert partial.report.excluded_small_tenants == {}
    with pytest.raises(SplitRefused) as exc:
        split_sequences(
            dataset.sequences, SplitConfig(cutoff_day=cutoff_day(), min_learners_per_tenant=60)
        )
    assert "every-tenant-below-min-learners" in exc.value.issues
    issues = diversity_issues(partial)
    assert "min-learners-per-tenant-overridden:6<contract:50" in issues
    assert not any(i.startswith("train-tenants-below-minimum") for i in issues)


def test_invalid_config_a_tenant_split_by_the_index_and_an_empty_side_are_refused(dataset):
    with pytest.raises(SplitRefused):
        split_sequences(dataset.sequences, SplitConfig(cutoff_day=cutoff_day(), gap_days=-1))
    crossing = [
        replace(s, release_split="validation") if i == 0 else s
        for i, s in enumerate(dataset.sequences)
    ]
    with pytest.raises(SplitRefused) as exc:
        split_sequences(crossing, SplitConfig(cutoff_day=cutoff_day(), min_learners_per_tenant=2))
    assert any(i.startswith("release-index-splits-tenant-across-sides") for i in exc.value.issues)
    with pytest.raises(SplitRefused) as exc:
        split_sequences(
            dataset.sequences, SplitConfig(cutoff_day=cutoff_day() + 400, min_learners_per_tenant=2)
        )
    assert any(i.startswith("split-produced-an-empty-side") for i in exc.value.issues)


@pytest.mark.parametrize(
    "defect", ["learner-on-both-sides", "tenant-on-both-sides", "future-in-train", "no-day"]
)
def test_planted_defects_are_caught_by_the_re_verification(split, defect):
    cfg = split.config
    train, ev = list(split.train), list(split.eval)
    if defect == "learner-on-both-sides":
        stray = replace(split.eval[0], tenant_surrogate=split.train[0].tenant_surrogate)
        planted = KtSplit(train=[*train, stray], eval=ev, config=cfg, report=split.report)
        needle = f"learner-on-both-sides:{stray.learner_surrogate}"
    elif defect == "tenant-on-both-sides":
        stray = replace(split.eval[0], learner_surrogate="ls-planted")
        planted = KtSplit(train=[*train, stray], eval=ev, config=cfg, report=split.report)
        needle = f"tenant-on-both-sides:{stray.tenant_surrogate}"
    elif defect == "future-in-train":
        seq = split.train[0]
        boundary = cfg.cutoff_day - cfg.gap_days
        last = seq.events[-1]
        future = replace(
            last,
            t_rel_day=boundary - (seq.anchor_day or 0) + 3,
            seq_index=last.seq_index + 1,
        )
        leaked = KtSequence(**{**seq.__dict__, "events": (*seq.events, future)})
        planted = KtSplit(train=[leaked, *train[1:]], eval=ev, config=cfg, report=split.report)
        needle = f"train-event-in-gap-or-future:{seq.record_id}:{future.seq_index}"
    else:
        seq = replace(split.eval[0], anchor_day=None)
        planted = KtSplit(train=train, eval=[seq, *ev[1:]], config=cfg, report=split.report)
        needle = f"eval-sequence-without-day:{seq.record_id}"
    issues = split_issues(planted)
    assert any(i.startswith(needle) for i in issues), (needle, issues[:3])


def test_temporal_leakage_control_reports_and_never_passes_by_silence():
    assert temporal_leakage_control(None, 0.7)["status"] == "not_run"
    assert temporal_leakage_control(0.70, 0.71)["status"] == "passed"
    failed = temporal_leakage_control(0.70, 0.80)
    assert failed["status"] == "failed" and failed["improvement"] == pytest.approx(0.1)
