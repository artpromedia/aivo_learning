"""Learner-disjoint, tenant-aware, temporal splits for ``aivo-kt`` (CC-32;
CC-21 contract §6).

Rules, every one enforced and re-verified (:func:`split_issues`):

1. **tenant isolation** — a tenant surrogate is wholly train or wholly
   eval; the release index's component assignment (CC-28
   ``temporal_tenant``) is the STARTING point and any tenant it split
   across sides is refused, never patched;
2. **learner disjointness** — no learner surrogate on both sides (implied
   by 1, re-checked explicitly);
3. **temporal** — with cutoff day ``C`` and gap ``G``: a train sequence
   keeps only events on days ``< C - G`` (future observations are
   REMOVED from the sequence, not merely unlabeled); an eval label is
   admitted only on days ``≥ C``; eval history before the cutoff is
   legitimate context (it precedes the prediction);
4. **small tenants** (fewer than ``min_learners_per_tenant`` consenting
   learner surrogates) are excluded entirely and recorded;
5. tenant diversity (≥ ``min_tenants`` train tenants, ≤
   ``max_single_tenant_share``) is MEASURED and reported — the evaluator
   turns a miss into a HOLD.

The report carries counts, the cutoff, the gap and digests of the train /
eval learner-surrogate sets so a dataset swap or a leak is visible in the
receipt.
"""

from __future__ import annotations

import hashlib
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.kt.features import KtSequence, LabeledWindow, build_windows, digest_of

SPLIT_SCHEME = "tenant-isolated-learner-disjoint-temporal/1"

#: Contract defaults (§6, §9): 7-day gap, 50 learners per tenant, ≥ 3
#: tenants, ≤ 60 % single-tenant share. A fixture overrides the learner
#: floor and the override is RECORDED in the report.
DEFAULT_GAP_DAYS = 7
CONTRACT_MIN_LEARNERS_PER_TENANT = 50
DEFAULT_MIN_TENANTS = 3
DEFAULT_MAX_SINGLE_TENANT_SHARE = 0.6


class SplitRefused(ValueError):
    def __init__(self, issues: Sequence[str]):
        super().__init__("kt split refused: " + "; ".join(issues[:20]))
        self.issues = list(issues)


@dataclass(frozen=True)
class SplitConfig:
    #: Day number (days since epoch) of the cutoff ``C``.
    cutoff_day: int
    gap_days: int = DEFAULT_GAP_DAYS
    min_learners_per_tenant: int = CONTRACT_MIN_LEARNERS_PER_TENANT
    min_tenants: int = DEFAULT_MIN_TENANTS
    max_single_tenant_share: float = DEFAULT_MAX_SINGLE_TENANT_SHARE
    #: Share of tenants held out when the release index carries no usable
    #: assignment (deterministic, salted).
    eval_tenant_share: float = 0.34
    salt: str = "aivo-kt-split"
    #: The tenants the release index put in ``validation`` are used when
    #: True; otherwise tenants are assigned by the salted hash.
    honour_release_assignment: bool = True

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.gap_days < 0:
            issues.append("gap-days-negative")
        if self.min_learners_per_tenant < 1:
            issues.append("min-learners-per-tenant-below-1")
        if not 0 < self.eval_tenant_share < 1:
            issues.append("eval-tenant-share-out-of-range")
        if not 0 < self.max_single_tenant_share <= 1:
            issues.append("max-single-tenant-share-out-of-range")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "scheme": SPLIT_SCHEME,
            "cutoffDay": self.cutoff_day,
            "gapDays": self.gap_days,
            "minLearnersPerTenant": self.min_learners_per_tenant,
            "contractMinLearnersPerTenant": CONTRACT_MIN_LEARNERS_PER_TENANT,
            "minTenants": self.min_tenants,
            "maxSingleTenantShare": self.max_single_tenant_share,
            "evalTenantShare": self.eval_tenant_share,
            "honourReleaseAssignment": self.honour_release_assignment,
        }


@dataclass
class SplitReport:
    scheme: str = SPLIT_SCHEME
    config: dict[str, Any] = field(default_factory=dict)
    train_sequences: int = 0
    eval_sequences: int = 0
    train_events: int = 0
    eval_events: int = 0
    train_labels: int = 0
    eval_labels: int = 0
    train_learners: int = 0
    eval_learners: int = 0
    train_tenants: list[str] = field(default_factory=list)
    eval_tenants: list[str] = field(default_factory=list)
    excluded_small_tenants: dict[str, int] = field(default_factory=dict)
    dropped_future_events: int = 0
    dropped_empty_train_sequences: int = 0
    dropped_eval_sequences_without_labels: int = 0
    max_single_tenant_share: float = 0.0
    train_learner_digest: str = ""
    eval_learner_digest: str = ""
    issues: list[str] = field(default_factory=list)
    #: Contract deviations that are recorded, not hidden.
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "scheme": self.scheme,
            "config": dict(self.config),
            "trainSequences": self.train_sequences,
            "evalSequences": self.eval_sequences,
            "trainEvents": self.train_events,
            "evalEvents": self.eval_events,
            "trainLabels": self.train_labels,
            "evalLabels": self.eval_labels,
            "trainLearners": self.train_learners,
            "evalLearners": self.eval_learners,
            "trainTenants": list(self.train_tenants),
            "evalTenants": list(self.eval_tenants),
            "excludedSmallTenants": dict(self.excluded_small_tenants),
            "droppedFutureEvents": self.dropped_future_events,
            "droppedEmptyTrainSequences": self.dropped_empty_train_sequences,
            "droppedEvalSequencesWithoutLabels": self.dropped_eval_sequences_without_labels,
            "maxSingleTenantShare": round(self.max_single_tenant_share, 6),
            "trainLearnerDigest": self.train_learner_digest,
            "evalLearnerDigest": self.eval_learner_digest,
            "issues": list(self.issues),
            "notes": list(self.notes),
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())


@dataclass
class KtSplit:
    train: list[KtSequence]
    eval: list[KtSequence]
    config: SplitConfig
    report: SplitReport

    @property
    def train_label_before_day(self) -> int:
        return self.config.cutoff_day - self.config.gap_days

    def train_windows(self, max_len: int) -> list[LabeledWindow]:
        out: list[LabeledWindow] = []
        for seq in self.train:
            out.extend(
                build_windows(seq, max_len=max_len, label_before_day=self.train_label_before_day)
            )
        return out

    def eval_windows(self, max_len: int) -> list[LabeledWindow]:
        out: list[LabeledWindow] = []
        for seq in self.eval:
            out.extend(build_windows(seq, max_len=max_len, label_from_day=self.config.cutoff_day))
        return out


def _learner_digest(sequences: Iterable[KtSequence]) -> str:
    keys = sorted({s.learner_surrogate for s in sequences})
    return "sha256:" + hashlib.sha256("\n".join(keys).encode("utf-8")).hexdigest()


def _tenant_learners(sequences: Iterable[KtSequence]) -> dict[str, set[str]]:
    out: dict[str, set[str]] = {}
    for seq in sequences:
        out.setdefault(seq.tenant_surrogate, set()).add(seq.learner_surrogate)
    return out


def split_sequences(sequences: Sequence[KtSequence], config: SplitConfig) -> KtSplit:
    """Assign, truncate, re-verify. Refuses (never patches) a tenant the
    release index split across sides, and refuses when either side is
    empty."""
    cfg_issues = config.validate()
    if cfg_issues:
        raise SplitRefused(cfg_issues)
    report = SplitReport(config=config.to_dict())
    if config.min_learners_per_tenant < CONTRACT_MIN_LEARNERS_PER_TENANT:
        report.notes.append(
            f"min-learners-per-tenant-overridden:{config.min_learners_per_tenant}"
            f"<contract:{CONTRACT_MIN_LEARNERS_PER_TENANT}"
        )
    by_tenant = _tenant_learners(sequences)
    small = {t: len(ls) for t, ls in by_tenant.items() if len(ls) < config.min_learners_per_tenant}
    report.excluded_small_tenants = dict(sorted(small.items()))
    kept = [s for s in sequences if s.tenant_surrogate not in small]
    if not kept:
        raise SplitRefused(["every-tenant-below-min-learners"])

    tenants = sorted({s.tenant_surrogate for s in kept})
    eval_tenants: set[str] = set()
    if config.honour_release_assignment and any(s.release_split for s in kept):
        sides: dict[str, set[str]] = {}
        for s in kept:
            sides.setdefault(s.tenant_surrogate, set()).add(s.release_split or "train")
        crossing = sorted(t for t, v in sides.items() if len(v) > 1)
        if crossing:
            raise SplitRefused([f"release-index-splits-tenant-across-sides:{t}" for t in crossing])
        eval_tenants = {t for t, v in sides.items() if v == {"validation"}}
    if not eval_tenants:
        ordered = sorted(
            tenants,
            key=lambda t: hashlib.sha256(f"{config.salt}|{t}".encode()).hexdigest(),
        )
        n_eval = max(1, round(config.eval_tenant_share * len(ordered)))
        n_eval = min(n_eval, len(ordered) - 1) if len(ordered) > 1 else 0
        eval_tenants = set(ordered[:n_eval])
        report.notes.append("eval-tenants-assigned-by-salted-hash")
    if not eval_tenants or eval_tenants == set(tenants):
        raise SplitRefused(["split-needs-at-least-two-tenants"])

    train: list[KtSequence] = []
    eval_side: list[KtSequence] = []
    train_before = config.cutoff_day - config.gap_days
    for seq in kept:
        if seq.tenant_surrogate in eval_tenants:
            labels = build_windows(seq, label_from_day=config.cutoff_day)
            if not labels:
                report.dropped_eval_sequences_without_labels += 1
                continue
            eval_side.append(seq)
        else:
            truncated = seq.truncated_before_day(train_before)
            report.dropped_future_events += len(seq.events) - len(truncated.events)
            if not truncated.events:
                report.dropped_empty_train_sequences += 1
                continue
            train.append(truncated)
    if not train or not eval_side:
        raise SplitRefused(
            [
                f"split-produced-an-empty-side:train={len(train)}:eval={len(eval_side)}",
                "(cutoff / gap leave no labeled data on one side)",
            ]
        )
    split = KtSplit(train=train, eval=eval_side, config=config, report=report)
    report.train_sequences = len(train)
    report.eval_sequences = len(eval_side)
    report.train_events = sum(len(s.events) for s in train)
    report.eval_events = sum(len(s.events) for s in eval_side)
    report.train_labels = len(split.train_windows(max_len=1))
    report.eval_labels = len(split.eval_windows(max_len=1))
    report.train_learners = len({s.learner_surrogate for s in train})
    report.eval_learners = len({s.learner_surrogate for s in eval_side})
    report.train_tenants = sorted({s.tenant_surrogate for s in train})
    report.eval_tenants = sorted({s.tenant_surrogate for s in eval_side})
    shares = _tenant_learners(train)
    total = sum(len(v) for v in shares.values()) or 1
    report.max_single_tenant_share = max(len(v) / total for v in shares.values())
    report.train_learner_digest = _learner_digest(train)
    report.eval_learner_digest = _learner_digest(eval_side)
    report.issues = split_issues(split)
    if report.issues:
        raise SplitRefused(report.issues)
    return split


def split_issues(split: KtSplit) -> list[str]:
    """Re-verify every invariant on the FINAL split (used by the tests
    with planted defects and by the trainer before a single step)."""
    issues: list[str] = []
    cfg = split.config
    train_learners = {s.learner_surrogate for s in split.train}
    eval_learners = {s.learner_surrogate for s in split.eval}
    for learner in sorted(train_learners & eval_learners):
        issues.append(f"learner-on-both-sides:{learner}")
    train_tenants = {s.tenant_surrogate for s in split.train}
    eval_tenants = {s.tenant_surrogate for s in split.eval}
    for tenant in sorted(train_tenants & eval_tenants):
        issues.append(f"tenant-on-both-sides:{tenant}")
    boundary = cfg.cutoff_day - cfg.gap_days
    for seq in split.train:
        for ev in seq.events:
            day = seq.event_day(ev)
            if day is None:
                issues.append(f"train-event-without-day:{seq.record_id}:{ev.seq_index}")
            elif day >= boundary:
                issues.append(f"train-event-in-gap-or-future:{seq.record_id}:{ev.seq_index}")
    for seq in split.eval:
        if seq.anchor_day is None:
            # Without a day the labels cannot be shown to follow the cutoff:
            # refused, never silently unlabeled.
            issues.append(f"eval-sequence-without-day:{seq.record_id}")
    for lw in split.eval_windows(max_len=1):
        if lw.day is None or lw.day < cfg.cutoff_day:
            issues.append(f"eval-label-before-cutoff:{lw.record_id}:{lw.window.prediction_index}")
    return issues


def diversity_issues(split: KtSplit) -> list[str]:
    """Contract §9.2 tenant-diversity facts as issue codes (the evaluator
    reports them as HOLD reasons; the split itself only records them)."""
    issues: list[str] = []
    if len(split.report.train_tenants) < split.config.min_tenants:
        issues.append(
            f"train-tenants-below-minimum:{len(split.report.train_tenants)}<{split.config.min_tenants}"
        )
    if split.report.max_single_tenant_share > split.config.max_single_tenant_share:
        issues.append(
            "single-tenant-share-above-cap:"
            f"{split.report.max_single_tenant_share:.3f}>{split.config.max_single_tenant_share}"
        )
    issues.extend(split.report.notes)
    return issues
