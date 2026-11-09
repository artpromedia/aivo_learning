"""Policy-ranker promotion workflow (GL-A7-5 remainder — WS6).

The trainer (`ranker.py`) produces a content-addressed artifact with
off-policy metrics; the shadow harness (learning-svc shadow-ranker.ts)
records agreement without serving. This module is the missing middle: the
EXPLICIT promotion decision that stands between a trained artifact and any
serving authority.

``evaluate_promotion`` re-derives everything it asserts from the artifact
and the exact outcome dataset (never trusting a caller's summary), runs the
full check list, and emits a ``RankerPromotionScorecard`` whose verdict is
at most ``promote_to_canary``:

  * **Dataset pin** — the scorecard names the exact outcome dataset by
    content digest + event count; a different extract is a different
    promotion question.
  * **Temporal holdout** — the artifact's split report must match a
    re-computed split of the SAME dataset (train strictly precedes eval,
    learner-disjoint); an artifact whose split cannot be reproduced fails.
  * **Tenant safety** — training data must span a minimum number of tenant
    surrogates with no single tenant dominating; a single-tenant model
    never promotes (it would export one district's behavior to everyone).
  * **Uplift** — the SNIPS off-policy estimate must beat the logged
    behavior's own value by a margin, on the holdout only.
  * **Calibration** — expected calibration error under a ceiling; an
    over-confident ranker fails even with uplift.
  * **Agreement analysis** — trained top-1 vs the logged behavior choice on
    the holdout, reported and floor-checked: agreement too low means the
    model wants swings the shadow phase never observed.
  * **Reward guardrail** — rewards must lie in the documented mastery-gain
    range and be non-constant. Engagement proxies are structurally
    unrepresentable upstream (closed outcome vocabulary, GL-A7-3); this
    check catches a broken extract, not a policy exception.
  * **Fairness floor** — the feature space itself is the fairness
    mechanism (allowlist + sensitive-pattern refusal at dataset load, so a
    demographic feature cannot exist in the artifact); the scorecard
    re-verifies the artifact's feature names against the allowlist.

``promote_to_canary`` grants exactly what it says: eligibility for a
CANARY, where the deterministic floor keeps serving and the runtime that
hosts the canary must (a) pin this scorecard's digest, (b) cap exposure,
and (c) keep the one-step rollback of unsetting the artifact. There is
deliberately NO runtime loader for trained weights yet — it lands only
with the first real passing scorecard, so "promoted" can never quietly
mean "serving" (no invented readiness).
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field
from pathlib import Path

from aivo_ml.policy.dataset import (
    ALLOWED_FEATURES,
    PolicyEvent,
    temporal_split,
)
from aivo_ml.policy.ranker import TrainedPolicyRanker

SCORECARD_KIND = "aivo-policy-ranker-promotion/1.0.0"


@dataclass(frozen=True)
class PromotionThresholds:
    """The promotion bar. Every value is recorded on the scorecard so a
    verdict is auditable against the exact bar it cleared."""

    min_eval_events: int = 200
    min_train_events: int = 800
    #: SNIPS estimate must beat the behavior value by this absolute margin.
    min_snips_uplift: float = 0.02
    max_ece: float = 0.15
    #: Trained-vs-behavior top-1 agreement floor on the holdout.
    min_agreement: float = 0.30
    min_tenants: int = 3
    max_single_tenant_share: float = 0.60
    #: Documented mastery-gain reward range (adaptive_policy_outcomes).
    reward_lo: float = -1.0
    reward_hi: float = 1.0

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.min_eval_events < 1:
            issues.append("min_eval_events must be >= 1")
        if self.min_snips_uplift < 0:
            issues.append("min_snips_uplift must be >= 0")
        if not 0 < self.max_ece <= 1:
            issues.append("max_ece must be in (0, 1]")
        if not 0 <= self.min_agreement <= 1:
            issues.append("min_agreement must be in [0, 1]")
        if self.min_tenants < 1:
            issues.append("min_tenants must be >= 1")
        if not 0 < self.max_single_tenant_share <= 1:
            issues.append("max_single_tenant_share must be in (0, 1]")
        return issues


@dataclass(frozen=True)
class PromotionCheck:
    check_id: str
    passed: bool
    observed: str
    threshold: str


@dataclass
class RankerPromotionScorecard:
    kind: str
    artifact_version: str
    dataset_digest: str
    dataset_events: int
    thresholds: PromotionThresholds
    checks: list[PromotionCheck] = field(default_factory=list)
    #: "promote_to_canary" | "hold" — never "serve".
    verdict: str = "hold"
    #: Trained-vs-behavior agreement details, always reported.
    agreement: dict | None = None

    def to_dict(self) -> dict:
        return {
            "kind": self.kind,
            "artifactVersion": self.artifact_version,
            "datasetDigest": self.dataset_digest,
            "datasetEvents": self.dataset_events,
            "thresholds": asdict(self.thresholds),
            "checks": [asdict(c) for c in self.checks],
            "verdict": self.verdict,
            "agreement": self.agreement,
        }

    @property
    def digest(self) -> str:
        return hashlib.sha256(json.dumps(self.to_dict(), sort_keys=True).encode()).hexdigest()

    def save(self, path: str | Path) -> None:
        payload = self.to_dict()
        payload["scorecardDigest"] = self.digest
        Path(path).write_text(json.dumps(payload, indent=2, sort_keys=True), encoding="utf-8")


def dataset_digest(events: list[PolicyEvent]) -> str:
    """Content digest of the exact outcome dataset: every decision id,
    timestamp, chosen action and reward, order-independent."""
    lines = sorted(
        f"{e.decision_id}|{e.decided_at}|{e.chosen_skill_id}|{e.reward:.8f}|{e.propensity:.8f}"
        for e in events
    )
    return "sha256:" + hashlib.sha256("\n".join(lines).encode()).hexdigest()


def _check(
    checks: list[PromotionCheck], check_id: str, passed: bool, observed: str, threshold: str
) -> bool:
    checks.append(
        PromotionCheck(check_id=check_id, passed=passed, observed=observed, threshold=threshold)
    )
    return passed


def evaluate_promotion(
    artifact: TrainedPolicyRanker,
    events: list[PolicyEvent],
    thresholds: PromotionThresholds | None = None,
) -> RankerPromotionScorecard:
    """Run the full promotion check list over (artifact, exact dataset).

    Everything is re-derived here — split, agreement, tenant mix — so a
    scorecard can never pass on a caller's say-so. Deterministic: the same
    (artifact, events, thresholds) always produces the same scorecard.
    """
    thresholds = thresholds or PromotionThresholds()
    bar_issues = thresholds.validate()
    if bar_issues:
        raise ValueError("invalid thresholds: " + "; ".join(bar_issues))

    card = RankerPromotionScorecard(
        kind=SCORECARD_KIND,
        artifact_version=artifact.version,
        dataset_digest=dataset_digest(events),
        dataset_events=len(events),
        thresholds=thresholds,
    )
    checks = card.checks
    ok = True

    # Temporal holdout: the artifact's split must be reproducible from the
    # SAME dataset with the artifact's own config.
    try:
        _train, eval_events, split = temporal_split(events, artifact.config.eval_fraction)
        split_matches = split.to_dict() == artifact.split.to_dict()
    except ValueError:
        eval_events, split_matches = [], False
    ok &= _check(
        checks,
        "temporal_holdout_reproducible",
        split_matches,
        observed="match" if split_matches else "mismatch",
        threshold="artifact split == re-computed split of the pinned dataset",
    )

    ok &= _check(
        checks,
        "train_volume",
        artifact.split.train_events >= thresholds.min_train_events,
        observed=str(artifact.split.train_events),
        threshold=f">= {thresholds.min_train_events}",
    )
    ok &= _check(
        checks,
        "eval_volume",
        artifact.split.eval_events >= thresholds.min_eval_events,
        observed=str(artifact.split.eval_events),
        threshold=f">= {thresholds.min_eval_events}",
    )

    # Tenant safety — re-derived from the dataset, never from a summary.
    tenant_counts: dict[str, int] = {}
    for e in events:
        tenant_counts[e.tenant_key] = tenant_counts.get(e.tenant_key, 0) + 1
    max_share = (max(tenant_counts.values()) / len(events)) if events else 1.0
    ok &= _check(
        checks,
        "tenant_diversity",
        len(tenant_counts) >= thresholds.min_tenants,
        observed=str(len(tenant_counts)),
        threshold=f">= {thresholds.min_tenants} distinct tenant surrogates",
    )
    ok &= _check(
        checks,
        "tenant_concentration",
        max_share <= thresholds.max_single_tenant_share,
        observed=f"{max_share:.3f}",
        threshold=f"<= {thresholds.max_single_tenant_share}",
    )

    # Reward guardrail: documented mastery-gain range, non-constant.
    rewards = [e.reward for e in events]
    in_range = all(thresholds.reward_lo <= r <= thresholds.reward_hi for r in rewards)
    non_constant = len({round(r, 8) for r in rewards}) > 1 if rewards else False
    ok &= _check(
        checks,
        "reward_range",
        in_range,
        observed="in-range" if in_range else "out-of-range values present",
        threshold=f"[{thresholds.reward_lo}, {thresholds.reward_hi}] (mastery-gain vocabulary)",
    )
    ok &= _check(
        checks,
        "reward_signal_varies",
        non_constant,
        observed="varies" if non_constant else "constant",
        threshold="non-constant (a flat reward column indicates a broken extract)",
    )

    # Fairness floor: the artifact's feature space is exactly the allowlist.
    features_ok = set(artifact.feature_names) <= set(ALLOWED_FEATURES)
    ok &= _check(
        checks,
        "feature_allowlist",
        features_ok,
        observed=",".join(sorted(artifact.feature_names)),
        threshold="subset of " + ",".join(sorted(ALLOWED_FEATURES)),
    )

    # Off-policy uplift + calibration, from the artifact's holdout metrics.
    uplift = artifact.metrics.get("snipsValue", 0.0) - artifact.metrics.get("behaviorValue", 0.0)
    ok &= _check(
        checks,
        "snips_uplift",
        uplift >= thresholds.min_snips_uplift,
        observed=f"{uplift:.4f}",
        threshold=f">= {thresholds.min_snips_uplift} over behavior value",
    )
    ece = artifact.metrics.get("ece", 1.0)
    ok &= _check(
        checks,
        "calibration_ece",
        ece <= thresholds.max_ece,
        observed=f"{ece:.4f}",
        threshold=f"<= {thresholds.max_ece}",
    )

    # Agreement/disagreement analysis on the holdout: where would the
    # trained ranker have differed from what actually served?
    agree = 0
    disagreements: list[dict] = []
    for e in eval_events:
        order = artifact.rank([c.features for c in e.candidates])
        top_skill = e.candidates[order[0]].skill_id if order else None
        if top_skill == e.chosen_skill_id:
            agree += 1
        elif len(disagreements) < 20:
            disagreements.append(
                {"decisionId": e.decision_id, "behavior": e.chosen_skill_id, "trained": top_skill}
            )
    agreement_rate = agree / len(eval_events) if eval_events else 0.0
    card.agreement = {
        "holdoutEvents": len(eval_events),
        "agreementRate": round(agreement_rate, 4),
        "disagreementSample": disagreements,
    }
    ok &= _check(
        checks,
        "behavior_agreement",
        bool(eval_events) and agreement_rate >= thresholds.min_agreement,
        observed=f"{agreement_rate:.4f}",
        threshold=f">= {thresholds.min_agreement} top-1 agreement on the holdout",
    )

    card.verdict = "promote_to_canary" if ok else "hold"
    return card
