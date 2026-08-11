"""Policy-ranker training data (MTO Phase 9).

The training source is the platform's OWN decision log
(`adaptive_next_action_decisions` ⋈ `adaptive_policy_outcomes`), extracted
to JSONL under the learner-interaction rules of DATA_RIGHTS_PLAN §2.5:
opaque tenant/learner surrogates, NO free text, and a feature vocabulary
that is an ALLOWLIST — a feature name outside it is rejected outright, so
sensitive-attribute targeting is impossible by construction rather than
by review.

Splits are leakage-safe TEMPORAL splits (train strictly precedes eval in
time) with learner disjointness on top: a learner whose behavior the
model trained on is excluded from its evaluation.
"""
from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass, field
from pathlib import Path

#: The complete feature vocabulary. Mirrors the shadow ranker's feature
#: space (learning-svc shadow-ranker.ts). Anything else — especially
#: anything demographic — is REJECTED, not ignored.
ALLOWED_FEATURES: frozenset[str] = frozenset(
    {
        "mastery",
        "informativeness",
        "recency",
        "fallback",
        "barriers",
    }
)

#: Defense in depth: even a future widening of ALLOWED_FEATURES cannot
#: quietly admit a sensitive attribute — these patterns refuse first.
SENSITIVE_FEATURE_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(p, re.IGNORECASE)
    for p in (
        r"iep",
        r"504",
        r"disab",
        r"diagnos",
        r"gender",
        r"\bsex\b",
        r"race",
        r"ethnic",
        r"income",
        r"\bses\b",
        r"free.?lunch",
        r"address",
        r"zip",
        r"postal",
        r"\bdob\b",
        r"birth",
        r"religion",
        r"immigra",
        r"language.?home",
    )
)

_KEY_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{0,63}$")


@dataclass(frozen=True)
class PolicyCandidate:
    skill_id: str
    features: dict[str, float] = field(default_factory=dict)


@dataclass(frozen=True)
class PolicyEvent:
    """One logged decision with its outcome. Surrogate keys only."""

    decision_id: str
    tenant_key: str
    learner_key: str
    #: ISO-8601; ordering key for the temporal split.
    decided_at: str
    candidates: tuple[PolicyCandidate, ...]
    chosen_skill_id: str
    #: Logged probability the behavior policy chose this action (the
    #: deterministic planner logs 1.0; a stochastic explorer logs its own).
    propensity: float
    reward: float


def validate_event(event: PolicyEvent) -> list[str]:
    """Every problem with one event (issue-list convention)."""
    issues: list[str] = []
    prefix = f"{event.decision_id or '?'}"
    if not event.decision_id.strip():
        issues.append("missing:decision_id")
    for name, value in (("tenant_key", event.tenant_key), ("learner_key", event.learner_key)):
        if not _KEY_RE.match(value or ""):
            issues.append(f"{prefix}:invalid:{name}")
    if not event.decided_at.strip():
        issues.append(f"{prefix}:missing:decided_at")
    if not event.candidates:
        issues.append(f"{prefix}:no-candidates")
    if not 0.0 < event.propensity <= 1.0:
        issues.append(f"{prefix}:invalid:propensity:{event.propensity}")
    chosen_present = False
    for candidate in event.candidates:
        if candidate.skill_id == event.chosen_skill_id:
            chosen_present = True
        for feature_name, feature_value in candidate.features.items():
            for pattern in SENSITIVE_FEATURE_PATTERNS:
                if pattern.search(feature_name):
                    issues.append(
                        f"{prefix}:sensitive-feature-refused:{feature_name}"
                    )
                    break
            else:
                if feature_name not in ALLOWED_FEATURES:
                    issues.append(f"{prefix}:feature-not-allowlisted:{feature_name}")
            if not isinstance(feature_value, int | float) or math.isnan(float(feature_value)):
                issues.append(f"{prefix}:non-numeric-feature:{feature_name}")
    if not chosen_present:
        issues.append(f"{prefix}:chosen-not-in-candidates:{event.chosen_skill_id}")
    return issues


class PolicyDatasetRejected(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("policy dataset rejected: " + "; ".join(issues[:20]))
        self.issues = issues


def load_policy_events(path: str | Path) -> list[PolicyEvent]:
    """Load and VALIDATE an extracted decision log. Any invalid event
    rejects the whole file — a partially-trusted training set is not a
    training set."""
    events: list[PolicyEvent] = []
    issues: list[str] = []
    for line_no, raw_line in enumerate(
        Path(path).read_text(encoding="utf-8").splitlines(), start=1
    ):
        line = raw_line.strip()
        if not line:
            continue
        try:
            raw = json.loads(line)
        except json.JSONDecodeError:
            issues.append(f"line-{line_no}:unparseable")
            continue
        event = PolicyEvent(
            decision_id=str(raw.get("decisionId", "")),
            tenant_key=str(raw.get("tenantKey", "")),
            learner_key=str(raw.get("learnerKey", "")),
            decided_at=str(raw.get("decidedAt", "")),
            candidates=tuple(
                PolicyCandidate(
                    skill_id=str(c.get("skillId", "")),
                    features={str(k): float(v) for k, v in (c.get("features") or {}).items()},
                )
                for c in raw.get("candidates") or []
            ),
            chosen_skill_id=str(raw.get("chosenSkillId", "")),
            propensity=float(raw.get("propensity", 0.0)),
            reward=float(raw.get("reward", 0.0)),
        )
        event_issues = validate_event(event)
        if event_issues:
            issues.extend(event_issues)
        else:
            events.append(event)
    if issues:
        raise PolicyDatasetRejected(issues)
    return events


@dataclass(frozen=True)
class SplitReport:
    """What the split actually did — recorded, not assumed."""

    train_events: int
    eval_events: int
    cutoff_decided_at: str
    #: Eval events dropped because their learner appears in train.
    leakage_dropped: int
    train_learners: int
    eval_learners: int

    def to_dict(self) -> dict:
        return {
            "trainEvents": self.train_events,
            "evalEvents": self.eval_events,
            "cutoffDecidedAt": self.cutoff_decided_at,
            "leakageDropped": self.leakage_dropped,
            "trainLearners": self.train_learners,
            "evalLearners": self.eval_learners,
        }


def temporal_split(
    events: list[PolicyEvent],
    eval_fraction: float = 0.2,
    learner_disjoint: bool = True,
) -> tuple[list[PolicyEvent], list[PolicyEvent], SplitReport]:
    """Leakage-safe temporal split: train strictly precedes eval, and (by
    default) a learner never appears on both sides."""
    if not events:
        raise ValueError("no events to split")
    if not 0.0 < eval_fraction < 1.0:
        raise ValueError("eval_fraction must be in (0, 1)")
    ordered = sorted(events, key=lambda e: (e.decided_at, e.decision_id))
    cutoff_index = max(1, int(len(ordered) * (1.0 - eval_fraction)))
    train = ordered[:cutoff_index]
    eval_raw = ordered[cutoff_index:]
    if not eval_raw:
        raise ValueError("split produced an empty eval set — need more events")
    # The invariant this function EXISTS for: nothing in train happened
    # after anything in eval.
    assert max(e.decided_at for e in train) <= min(e.decided_at for e in eval_raw)

    dropped = 0
    if learner_disjoint:
        train_learners = {e.learner_key for e in train}
        eval_events = [e for e in eval_raw if e.learner_key not in train_learners]
        dropped = len(eval_raw) - len(eval_events)
    else:
        eval_events = list(eval_raw)
    report = SplitReport(
        train_events=len(train),
        eval_events=len(eval_events),
        cutoff_decided_at=eval_raw[0].decided_at,
        leakage_dropped=dropped,
        train_learners=len({e.learner_key for e in train}),
        eval_learners=len({e.learner_key for e in eval_events}),
    )
    return train, eval_events, report
