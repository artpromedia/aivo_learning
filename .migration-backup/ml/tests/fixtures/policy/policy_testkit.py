"""Shared SYNTHETIC decision-log fixture for the CC-33 ``aivo-policy`` tests.

Everything here is invented: four tenant surrogates, sixty learner
surrogates with four consecutive decisions each, three skills per
candidate set with decision-time features drawn from a seeded generator,
an ε-greedy BEHAVIOUR policy around a deliberately sub-optimal
deterministic planner (it picks the LOWEST-mastery skill — "prerequisite
first" — while the reward is driven by informativeness, so a learned
ranker has something honest to find) and multi-signal outcomes with a
harm path (an open access barrier interrupts the session and drives the
regulation signal down).

The log is released through CC-28's REAL release machinery
(``release_family`` with the fixture keyring and the CC-28 fixture cards
of the ``aivo_policy_logged_decisions`` family), so the loader under test
reads exactly what a production release would look like. No real learner
data, no free text, no private holdout, no weights.
"""

from __future__ import annotations

import json
import random
import sys
from pathlib import Path
from typing import Any

FIX = Path(__file__).resolve().parent
sys.path.insert(0, str(FIX.parent / "release"))

from release_testkit import (  # noqa: E402
    FAMILY_SOURCES,
    KEY_ENV,
    KEYRING,
    NOW,
    _envelope,
    decided_fixture_ledger,
    fixture_request,
)

from aivo_ml.corpus.release_families import (  # noqa: E402
    RELEASE_FAMILIES,
    LocalReleaseObjectStore,
    ReleaseApproval,
    digest_of,
    release_family,
)
from aivo_ml.corpus.source_cards import SourceCardLedger  # noqa: E402
from aivo_ml.policy.dataset import (  # noqa: E402
    POLICY_RELEASE_FAMILY,
    PolicyLog,
    load_released_policy_log,
)
from aivo_ml.policy.evaluate import (  # noqa: E402
    PolicyEvaluation,
    PolicyThresholds,
    build_scorecard,
    category_results,
    evaluate_models,
)
from aivo_ml.policy.features import FEATURE_SCHEMA_VERSION  # noqa: E402
from aivo_ml.policy.ope import OPEConfig  # noqa: E402
from aivo_ml.policy.trainer import (  # noqa: E402
    PolicyTrainingConfig,
    PolicyTrainingResult,
    RewardApproval,
    RewardConfig,
    compose_events,
    train_policy,
)

__all__ = [
    "BASE_SHA",
    "KEYRING",
    "KEY_ENV",
    "NOW",
    "PLANNER_VERSION",
    "SYNTHETIC_ITEM_PROVENANCE",
    "approve_release",
    "approved_reward_config",
    "evaluate_fixture",
    "fast_config",
    "fixture_ope_config",
    "fixture_thresholds",
    "load_fixture_log",
    "policy_records",
    "release_policy_log",
    "synthetic_policy_rows",
    "synthetic_reward_config",
    "train_fixture",
]

BASE_SHA = "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"
PLANNER_VERSION = "adaptive-lesson-planner/1.4.0"
SEQUENCER_VERSION = "skill-sequencer/2.1.0"
POLICY_VERSION = "deterministic-scorer/2.1.0"
SKILLS: tuple[str, ...] = ("skill-a", "skill-b", "skill-c")
SUBJECTS: tuple[str, ...] = ("math", "science")
BANDS: tuple[str, ...] = ("3-5", "6-8")
TENANTS: tuple[str, ...] = ("tn-01", "tn-02", "tn-03", "tn-04")
LEGAL, EDU = "u-legal-approver", "u-education-approver"
OUTCOME_WINDOW_SECONDS = 600.0


def _iso(minute: int) -> str:
    day, rem = divmod(minute, 1440)
    hour, mins = divmod(rem, 60)
    return f"2026-07-{day + 1:02d}T{hour:02d}:{mins:02d}:00Z"


def synthetic_policy_rows(
    n: int = 240,
    *,
    seed: int = 7,
    epsilon: float = 0.3,
    deterministic: bool = False,
    events_per_learner: int = 4,
    tenants: tuple[str, ...] = TENANTS,
) -> list[dict[str, Any]]:
    """Contract-shaped JSON rows (``KT_POLICY_DATA_CONTRACT`` §4.2)."""
    rng = random.Random(seed)
    rows: list[dict[str, Any]] = []
    k = len(SKILLS)
    learners = max(1, -(-n // events_per_learner))
    # Tenants are TIME-CONTIGUOUS blocks of learners (a tenant's rows never
    # straddle the release's temporal split — contract §6.1).
    per_tenant = max(1, -(-learners // len(tenants)))
    for i in range(n):
        learner = i // events_per_learner
        tenant = tenants[min(len(tenants) - 1, learner // per_tenant)]
        subject = SUBJECTS[learner % 2]
        band = BANDS[(learner // 2) % 2]
        candidates: list[dict[str, Any]] = []
        for skill in SKILLS:
            mastery = round(rng.uniform(0.05, 0.95), 4)
            recency = 1.0 if rng.random() < 0.25 else 0.0
            fallback = 1.0 if rng.random() < 0.15 else 0.0
            barrier = 1.0 if rng.random() < 0.10 else 0.0
            candidates.append(
                {
                    "skillId": skill,
                    "features": {
                        "mastery": mastery,
                        "informativeness": round(4 * mastery * (1 - mastery), 6),
                        "recency": recency,
                        "fallback": fallback,
                        "barriers": barrier,
                    },
                    "eligible": True,
                    "viaFallback": bool(fallback),
                    "gradeBand": band,
                    "reasonCodes": ["nearest-band-fallback" if fallback else "in-window"],
                }
            )
        # The deterministic planner of this fixture: lowest mastery first.
        planner_index = min(range(k), key=lambda j: candidates[j]["features"]["mastery"])
        if deterministic:
            chosen, propensity, source = planner_index, 1.0, "deterministic-planner"
        else:
            explore = rng.random() < epsilon
            chosen = rng.randrange(k) if explore else planner_index
            propensity = (1 - epsilon) + epsilon / k if chosen == planner_index else epsilon / k
            source = "epsilon-greedy-explorer"
        features = candidates[chosen]["features"]
        gain = max(-1.0, min(1.0, features["informativeness"] - 0.45 + rng.uniform(-0.15, 0.15)))
        harmed = features["barriers"] == 1.0 and rng.random() < 0.8
        if harmed:
            outcome_kind = "barrier-interrupted"
        else:
            outcome_kind = "completed" if rng.random() < 0.9 else "partially-completed"
        signals = [
            {"kind": "mastery-gain", "value": round(gain, 6)},
            {"kind": "goal-progress", "value": round(gain * 0.5, 6)},
            {"kind": "retention", "value": round(gain * 0.3, 6)},
            {"kind": "productive-engagement", "value": round(0.2 + rng.uniform(-0.1, 0.1), 6)},
            {"kind": "learner-agency", "value": 0.0},
            {"kind": "regulation-recovery", "value": -0.9 if harmed else 0.1},
        ]
        rows.append(
            {
                "decisionId": f"dec-{i:05d}",
                "tenantKey": tenant,
                "learnerKey": f"ls-{learner:04d}",
                "decidedAt": _iso(i),
                "candidates": candidates,
                "chosenSkillId": SKILLS[chosen],
                "propensity": round(propensity, 6),
                "propensitySource": source,
                "selectionMethod": "deterministic-scorer",
                "plannerVersion": PLANNER_VERSION,
                "sequencerVersion": SEQUENCER_VERSION,
                "policyVersion": POLICY_VERSION,
                "featureVersion": FEATURE_SCHEMA_VERSION,
                "outcomeKind": outcome_kind,
                "outcomeDefinition": "mastery-gain-within-600s",
                "outcomeWindowSeconds": OUTCOME_WINDOW_SECONDS,
                "rewardSignals": signals,
                "reward": round(gain, 6),
                "subject": subject,
                "gradeBand": band,
                "candidateDetailTruncated": False,
            }
        )
    return rows


#: CC-28 item-level provenance every SYNTHETIC record must carry
#: (``aivo_ml.corpus.provenance.REQUIRED_ITEM_FIELDS``). Nothing here was
#: generated by a model or reviewed by anyone: the rows come from the seeded
#: generator above, so the review / safety posture is recorded as UNREVIEWED
#: rather than invented.
SYNTHETIC_ITEM_PROVENANCE: dict[str, Any] = {
    "generating_model": "policy_testkit.synthetic_policy_rows (seeded pseudo-random generator)",
    "generation_prompt_version": "cc-33-policy-fixture/1",
    "source_curriculum_version": None,
    "reviewer_state": "unreviewed",
    "license_basis": "synthetic-fixture:no-rights-required",
    "safety_verdict": "unreviewed",
}


def policy_records(
    rows: list[dict[str, Any]],
    ledger: SourceCardLedger,
    *,
    data_origin: str = "synthetic",
) -> list[dict[str, Any]]:
    """The released-record shape (CC-28 envelope + content) for each row.

    Records are stamped ``dataOrigin: synthetic`` (with CC-28's synthetic
    item-provenance fields) — the fixture must look synthetic EVERYWHERE,
    not only where an operator remembers ``--data-origin synthetic``
    (review round 3, P1). ``data_origin="real"`` exists ONLY for planted
    negative controls that prove the real-posture refusals fire; a release
    built that way is a planted posture, never evidence of real data.
    """
    if data_origin not in ("real", "synthetic"):
        raise ValueError(f"fixture data origin must be real|synthetic, got {data_origin!r}")
    family = RELEASE_FAMILIES[POLICY_RELEASE_FAMILY]
    sources = FAMILY_SOURCES[POLICY_RELEASE_FAMILY]
    out: list[dict[str, Any]] = []
    for i, row in enumerate(rows):
        card_id, source_id = sources[i % 2]
        content = {
            k: v for k, v in row.items() if k not in ("tenantKey", "learnerKey", "decidedAt")
        }
        provenance = dict(SYNTHETIC_ITEM_PROVENANCE) if data_origin == "synthetic" else {}
        out.append(
            _envelope(
                family,
                ledger,
                i,
                card_id,
                source_id,
                recordId=row["decisionId"],
                templateFamily=None,
                skillFamily=row["chosenSkillId"],
                learnerSurrogate=row["learnerKey"],
                tenantSurrogate=row["tenantKey"],
                eventTime=row["decidedAt"],
                subject=row["subject"],
                gradeBand=row["gradeBand"],
                dataOrigin=data_origin,
                content=content,
                **provenance,
            )
        )
    return out


def approve_release(release_dir: Path, manifest: dict[str, Any]) -> None:
    (release_dir / "approvals").mkdir(parents=True, exist_ok=True)
    for kind, approver in (("legal_rights", LEGAL), ("educational_data", EDU)):
        approval = ReleaseApproval(
            release_id=manifest["releaseId"],
            kind=kind,
            approver=approver,
            decided_at=NOW,
            rationale="Reviewed the release manifest, gate report and bill of data.",
            release_manifest_digest_seen=digest_of(manifest),
            reports_digest_seen=manifest["reportsDigest"],
        )
        approval.sign(KEYRING)
        (release_dir / "approvals" / f"{kind}.json").write_text(
            json.dumps(approval.to_dict(), indent=2, sort_keys=True), encoding="utf-8"
        )


def release_policy_log(
    root: Path,
    *,
    approve: bool = True,
    version: str = "1.0.0",
    rows: list[dict[str, Any]] | None = None,
    data_origin: str = "synthetic",
    dataset_name: str | None = None,
    **row_kwargs: Any,
) -> dict[str, Any]:
    """A REAL CC-28 release of the synthetic log into a local store under
    ``root``. Returns the pieces the tests need. ``data_origin="real"`` builds
    a PLANTED real-posture control (named so in the dataset name) for the
    negative tests only."""
    ledger = decided_fixture_ledger()
    rows = rows if rows is not None else synthetic_policy_rows(**row_kwargs)
    if dataset_name is None:
        dataset_name = (
            "fx-policy-logged-decisions"
            if data_origin == "synthetic"
            else "fx-planted-real-posture-control"
        )
    request = fixture_request(
        POLICY_RELEASE_FAMILY,
        ledger,
        version=version,
        dataset_name=dataset_name,
        records=policy_records(rows, ledger, data_origin=data_origin),
    )
    store = LocalReleaseObjectStore(root / "store")
    release = release_family(request, store, root / "releases", keyring=KEYRING)
    if approve:
        approve_release(release.out_dir, release.release_manifest)
    return {
        "rows": rows,
        "request": request,
        "store": store,
        "release": release,
        "release_dir": release.out_dir,
        "store_dir": root / "store",
    }


def load_fixture_log(fx: dict[str, Any], **over: Any) -> PolicyLog:
    """Loaded through the verified reader. The records are stamped
    ``synthetic`` at the source, so the loader reports ``synthetic`` on its
    own; the explicit narrowing is kept so a planted real-posture control
    passed here is still never evaluated as real data."""
    kwargs: dict[str, Any] = {"data_origin_override": "synthetic"}
    kwargs.update(over)
    return load_released_policy_log(fx["release_dir"], fx["store"], KEYRING, **kwargs)


def synthetic_reward_config() -> RewardConfig:
    """Balanced multi-objective weights under the SYNTHETIC_TEST approval
    posture — never a claim that learning science approved anything."""
    return RewardConfig(
        version="aivo-policy-reward/fixture-1",
        weights={
            "mastery-gain": 0.40,
            "goal-progress": 0.15,
            "retention": 0.15,
            "productive-engagement": 0.10,
            "learner-agency": 0.10,
            "regulation-recovery": 0.10,
        },
        approval=RewardApproval(
            status="SYNTHETIC_TEST",
            approver="fixture",
            approved_at=NOW,
            reference="fixture://reward-config/synthetic",
        ),
    )


def approved_reward_config() -> RewardConfig:
    """The APPROVED shape, with an obviously fictional approver — used only
    to exercise the approved code path in unit tests."""
    base = synthetic_reward_config()
    return RewardConfig(
        version="aivo-policy-reward/fixture-approved-1",
        weights=dict(base.weights),
        no_harm=base.no_harm,
        approval=RewardApproval(
            status="APPROVED",
            approver="fx-learning-science-approver",
            approved_at=NOW,
            reference="fixture://approval/not-a-real-approval",
        ),
    )


def fast_config(**over: Any) -> PolicyTrainingConfig:
    fields: dict[str, Any] = {
        "epochs": 30,
        "hidden": 6,
        "learning_rate": 0.1,
        "gap_seconds": 0.0,
        "outcome_closure": True,
    }
    fields.update(over)
    return PolicyTrainingConfig(**fields)


def fixture_ope_config(**over: Any) -> OPEConfig:
    fields: dict[str, Any] = {"min_ess": 10.0, "bootstrap_samples": 60}
    fields.update(over)
    return OPEConfig(**fields)


def fixture_thresholds(**over: Any) -> PolicyThresholds:
    fields: dict[str, Any] = {"k_floor": 5}
    fields.update(over)
    return PolicyThresholds(**fields)


def train_fixture(
    root: Path,
    fx: dict[str, Any] | None = None,
    *,
    reward_config: RewardConfig | None = None,
    config: PolicyTrainingConfig | None = None,
    keyring: Any = KEYRING,
    **train_kwargs: Any,
) -> tuple[PolicyLog, PolicyTrainingResult]:
    fx = fx if fx is not None else release_policy_log(root / "release")
    log = load_fixture_log(fx)
    result = train_policy(
        log,
        reward_config or synthetic_reward_config(),
        config or fast_config(),
        root / "run",
        keyring=keyring,
        code_sha=BASE_SHA,
        **train_kwargs,
    )
    return log, result


def evaluate_fixture(
    log: PolicyLog,
    result: PolicyTrainingResult,
    out_dir: Path,
    *,
    reward_config: RewardConfig | None = None,
    thresholds: PolicyThresholds | None = None,
    ope_config: OPEConfig | None = None,
    code_sha: str = BASE_SHA,
    evaluated_at: str = NOW,
) -> tuple[PolicyEvaluation, dict[str, Any]]:
    """Evaluate a completed run and write ``evaluation.json`` +
    ``scorecard.json`` the way the CLI does. Returns (evaluation, scorecard doc)."""
    from aivo_ml.policy.artifact import receipt_digest

    assert result.model_set is not None, "evaluate_fixture needs a completed run"
    reward_config = reward_config or synthetic_reward_config()
    thresholds = thresholds or fixture_thresholds()
    ope_config = ope_config or fixture_ope_config()
    split_doc = json.loads((result.run_dir / "split.json").read_text(encoding="utf-8"))
    evaluation = evaluate_models(
        result.model_set,
        compose_events(result.eval_events, reward_config),
        split=result.split,
        leakage_probe=split_doc["futureFeatureProbe"],
        reward_config_approval=reward_config.approval.status,
        thresholds=thresholds,
        ope_config=ope_config,
    )
    scorecard = build_scorecard(
        category_results(evaluation, thresholds),
        model_version=result.model_set.model_version,
        artifact_digest=result.model_set.digest(),
        receipt_digest=receipt_digest(result.receipt.to_dict()),
        dataset_manifest_digests=[log.dataset_manifest_digest],
        code_sha=code_sha,
        evaluated_at=evaluated_at,
        data_origin=log.data_origin,
        runtime_descriptor={"kind": "local-process", "device": "cpu", "torchThreads": 1},
        thresholds=thresholds,
        notes=f"cpu-fixture evaluation; release={log.release_id}",
    )
    out_dir.mkdir(parents=True, exist_ok=True)
    evaluation_doc = {**evaluation.to_dict(), "datasetReleaseId": log.release_id}
    (out_dir / "evaluation.json").write_text(
        json.dumps(evaluation_doc, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    scorecard_doc = scorecard.to_dict()
    (out_dir / "scorecard.json").write_text(
        json.dumps(scorecard_doc, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return evaluation, scorecard_doc


# ── Cross-language parity fixture (TS seam ⇄ Python replay) ──────────

PARITY_FIXTURE = (
    Path(__file__).resolve().parents[4]
    / "services"
    / "learning-svc"
    / "tests"
    / "fixtures"
    / "policy-shadow-export.json"
)
#: Hand-specified parameters (hidden 2, 5 inputs) — small enough to check by hand.
PARITY_MLP = {
    "type": "mlp",
    "modelName": "mlp",
    "featureOrder": ["barriers", "fallback", "informativeness", "mastery", "recency"],
    "activation": "tanh",
    "hiddenWeights": [[-0.5, -0.25, 1.5, 0.1, -0.75], [0.2, 0.3, -0.4, 0.5, 0.6]],
    "hiddenBias": [0.05, -0.1],
    "outputWeights": [1.25, -0.5],
    "outputBias": 0.02,
}
#: Named feature vectors the TS seam derives from its inputs (see the TS test).
PARITY_VECTORS: dict[str, dict[str, float]] = {
    "mid": {
        "mastery": 0.5,
        "informativeness": 1.0,
        "recency": 0.0,
        "fallback": 0.0,
        "barriers": 0.0,
    },
    "known": {
        "mastery": 0.9,
        "informativeness": 0.36,
        "recency": 1.0,
        "fallback": 0.0,
        "barriers": 0.0,
    },
    "blocked": {
        "mastery": 0.4,
        "informativeness": 0.96,
        "recency": 0.0,
        "fallback": 1.0,
        "barriers": 1.0,
    },
}
PARITY_PLANNER_VERSIONS = ["adaptive-lesson-planner/1.4.0"]
PARITY_TRAINED_AT = "2026-08-01T00:00:00Z"
PARITY_MAX_AGE_DAYS = 90


def _js_round4(value: float) -> float:
    """JavaScript ``Math.round(x * 10000) / 10000`` (half towards +inf)."""
    import math

    return math.floor(value * 10000 + 0.5) / 10000


def parity_fixture() -> dict[str, Any]:
    """The shadow-export document + the scores the seam must reproduce."""
    from aivo_ml.policy.artifact import build_shadow_export
    from aivo_ml.policy.features import feature_schema_digest, feature_vector
    from aivo_ml.policy.trainer import (
        FEATURE_SCHEMA_VERSION as _FSV,
        MLPPolicy,
        PolicyModelSet,
        RidgeRewardModel,
    )

    model = MLPPolicy.from_dict(PARITY_MLP)
    model_set = PolicyModelSet(
        models={"mlp": model},
        reward_model=RidgeRewardModel(weights=(0.0,) * 5, bias=0.0, l2=0.0),
        feature_schema_version=_FSV,
        feature_schema_digest=feature_schema_digest(),
    )
    export = build_shadow_export(
        model_set,
        model_version="aivo-policy-ranker/2.0.0+parityfixture",
        planner_versions=PARITY_PLANNER_VERSIONS,
        trained_at=PARITY_TRAINED_AT,
        max_age_days=PARITY_MAX_AGE_DAYS,
        dataset_release_id="fx-parity",
        scorecard_id="sc-parity",
        qualification="HOLD",
    )
    expected = {
        name: _js_round4(model.score(feature_vector(vec))) for name, vec in PARITY_VECTORS.items()
    }
    return {
        "note": "SYNTHETIC hand-specified parameters; generated by ml/tests/fixtures/policy/"
        "policy_testkit.py::parity_fixture — both the TS seam test and the Python parity test "
        "bind to this file; never a trained model",
        "export": export,
        "vectors": PARITY_VECTORS,
        "expectedScores": expected,
        "expectedOrder": sorted(expected, key=lambda k: (-expected[k], k)),
        "plannerVersions": PARITY_PLANNER_VERSIONS,
        "trainedAt": PARITY_TRAINED_AT,
        "maxAgeDays": PARITY_MAX_AGE_DAYS,
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
    }
