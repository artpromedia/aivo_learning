"""Shared SYNTHETIC fixture for the CC-32 ``aivo-kt`` tests.

Everything here is invented: learner and tenant surrogates, skills,
latent abilities, event timings. The sequences go through CC-28's REAL
release machinery (``release_family`` with the fixture keyring and the
CC-28 fixture cards narrowed to ``KT_POLICY_RESEARCH_CANDIDATE``), so the
loader under test reads exactly what a production release would look
like. No real learner data, no private holdout, no weights.

The generator has a latent per (learner, skill) that rises with practice
(so history is informative), a support flag that raises the chance of a
correct answer WITHOUT moving the latent (so scaffolded success must not
count as independent mastery), and noise-only latency / hints /
difficulty. An optional planted proxy attribute per learner is either
independent of every feature (the audit must report ≤ 0.60) or leaked
through the latency bucket (the audit must catch it).
"""

from __future__ import annotations

import json
import random
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

FIX = Path(__file__).resolve().parent
sys.path.insert(0, str(FIX.parent / "release"))

from release_testkit import (  # noqa: E402
    ACQUISITION_DIGEST,
    EXTRACTION_DIGEST,
    KEY_ENV,
    KEYRING,
    NOW,
    RELEASER,
    decided_fixture_ledger,
    manifest_for,
    rights_for,
)

from aivo_ml.corpus.release_families import (  # noqa: E402
    RELEASE_FAMILIES,
    FamilyReleaseRequest,
    LocalReleaseObjectStore,
    ReleaseApproval,
    digest_of,
    release_family,
)
from aivo_ml.corpus.rights import RightsLedger  # noqa: E402
from aivo_ml.corpus.source_cards import SourceCardLedger, card_digest  # noqa: E402
from aivo_ml.kt.dataset import day_number  # noqa: E402

__all__ = [
    "KEYRING",
    "KEY_ENV",
    "NOW",
    "SKILL_GRAPH_VERSION",
    "approve_release",
    "cutoff_day",
    "fixture_ledger",
    "kt_records",
    "kt_release_request",
    "package_fixture_artifact",
    "proxy_attributes",
    "release_kt_sequences",
    "synthetic_sequences",
    "train_fixture_kt",
]

LEGAL, EDU = "u-legal-approver", "u-education-approver"
SKILL_GRAPH_VERSION = "sha256:" + "ab" * 32
SOURCES = (("fx-rel-kt-logs-a", "fx.kt.a"), ("fx-rel-kt-logs-b", "fx.kt.b"))
SUBJECTS = ("math", "science")
GRADE_BANDS = ("3-5", "6-8")
BASE_DAY_ISO = "2026-05-01T00:00:00Z"
BASE_DAY = day_number(BASE_DAY_ISO)


def cutoff_day() -> int:
    return BASE_DAY + 45


def fixture_ledger() -> SourceCardLedger:
    return decided_fixture_ledger()


def _iso(day: int) -> str:
    return (datetime(1970, 1, 1, tzinfo=UTC) + timedelta(days=day)).strftime("%Y-%m-%dT%H:%M:%SZ")


def synthetic_sequences(
    *,
    seed: int = 11,
    tenants: int = 4,
    learners_per_tenant: int = 6,
    skills_per_subject: int = 4,
    min_events: int = 28,
    max_events: int = 60,
    long_learners: int = 2,
    new_learners: int = 3,
    leak_attribute_via_latency: bool = False,
) -> list[dict[str, Any]]:
    """Synthetic (learner, subject) sequences as plain dicts: partition
    keys, anchor day, events and the auditor-only ``attribute``."""
    rng = random.Random(seed)  # deterministic fixture data, not security material
    out: list[dict[str, Any]] = []
    for t in range(tenants):
        tenant = f"tn-{t:02d}"
        # The LAST tenant is the late one (its sequences run past the cutoff)
        # so CC-28's temporal_tenant assignment puts it in validation.
        late = t == tenants - 1
        for l_idx in range(learners_per_tenant):
            learner = f"ls-{t:02d}-{l_idx:03d}"
            attribute = rng.random() < 0.5
            grade_band = GRADE_BANDS[(t + l_idx) % 2]
            for subject in SUBJECTS:
                skills = [f"{subject}.skill-{k}" for k in range(skills_per_subject)]
                latent = {s: rng.uniform(0.05, 0.35) for s in skills}
                learn = {s: rng.uniform(0.08, 0.2) for s in skills}
                n = rng.randint(min_events, max_events)
                if l_idx < long_learners and t < tenants - 1:
                    n = max(n, 70)
                anchor = BASE_DAY + rng.randint(0, 10) + (20 if late else 0)
                span = 40 if not late else 62
                if late and l_idx >= learners_per_tenant - new_learners:
                    # NEW learners whose very first observations fall after
                    # the cutoff: the cold-start cohort.
                    anchor = cutoff_day() + 1 + rng.randint(0, 4)
                    span = 30
                events: list[dict[str, Any]] = []
                day = 0
                for i in range(n):
                    day = min(span, day + (1 if rng.random() < 0.7 else 0))
                    skill = rng.choice(skills)
                    supported = rng.random() < 0.25
                    p_correct = 0.15 + 0.75 * latent[skill]
                    if supported:
                        p_correct = min(0.95, p_correct + 0.35)
                    correct = rng.random() < p_correct
                    if correct and not supported:
                        latent[skill] = min(1.0, latent[skill] + learn[skill] * (1 - latent[skill]))
                    if leak_attribute_via_latency:
                        latency_ms = 400_000 if attribute else 1_000
                    else:
                        latency_ms = int(rng.lognormvariate(8.5, 0.8))
                    events.append(
                        {
                            "skillId": skill,
                            "correct": correct,
                            "supported": supported,
                            "latencyMs": latency_ms,
                            "hintsUsed": rng.choice([0, 0, 0, 1, 2, 5]),
                            "difficulty": rng.choice(["easy", "medium", "hard", None]),
                            "tRelDay": day,
                            "seqIndex": i,
                        }
                    )
                out.append(
                    {
                        "learnerSurrogate": learner,
                        "tenantSurrogate": tenant,
                        "subject": subject,
                        "gradeBand": grade_band,
                        "anchorDay": anchor,
                        "attribute": 1 if attribute else 0,
                        "events": events,
                    }
                )
    return out


def proxy_attributes(sequences: list[dict[str, Any]]) -> dict[str, dict[str, int]]:
    """Auditor-only attribute labels keyed by learner surrogate."""
    return {"planted_attribute": {s["learnerSurrogate"]: int(s["attribute"]) for s in sequences}}


def kt_records(
    sequences: list[dict[str, Any]], ledger: SourceCardLedger, **content_over: Any
) -> list[dict[str, Any]]:
    """The released-record shape (CC-28 envelope + KT content)."""
    family = RELEASE_FAMILIES["aivo_kt_event_sequences"]
    out: list[dict[str, Any]] = []
    for i, seq in enumerate(sequences):
        card_id, source_id = SOURCES[i % 2]
        stored = ledger.current(card_id, "2026-01")
        assert stored is not None, card_id
        content: dict[str, Any] = {
            "events": [dict(e) for e in seq["events"]],
            "subject": seq["subject"],
            "skillGraphVersion": SKILL_GRAPH_VERSION,
        }
        content.update(content_over)
        out.append(
            {
                "recordKind": family.record_kind,
                "recordId": f"kt-{i:04d}",
                "releasePurpose": family.release_purpose,
                "sourceCardId": card_id,
                "sourceCardVersion": "2026-01",
                "sourceCardDigest": card_digest(stored["card"]),
                "rightsSourceId": source_id,
                "acquisitionReceiptDigest": ACQUISITION_DIGEST,
                "extractionReceiptDigest": EXTRACTION_DIGEST,
                "sourceDocumentId": f"doc-{seq['tenantSurrogate']}",
                "templateFamily": None,
                "skillFamily": seq["subject"],
                "learnerSurrogate": seq["learnerSurrogate"],
                "tenantSurrogate": seq["tenantSurrogate"],
                "eventTime": _iso(int(seq["anchorDay"])),
                "language": "en",
                "gradeBand": seq["gradeBand"],
                "subject": seq["subject"],
                "jurisdiction": "US",
                "authorityId": f"auth-{card_id}",
                "dataOrigin": "real",
                "content": content,
            }
        )
    return out


def kt_release_request(
    records: list[dict[str, Any]], ledger: SourceCardLedger, version: str = "1.0.0", **over: Any
) -> FamilyReleaseRequest:
    family = RELEASE_FAMILIES["aivo_kt_event_sequences"]
    rights = RightsLedger()
    for card_id, source_id in SOURCES:
        rights.add(rights_for(family, source_id, card_id))
    fields: dict[str, Any] = {
        "family_id": "aivo_kt_event_sequences",
        "dataset_name": "fx-kt-event-sequences",
        "dataset_version": version,
        "records": records,
        "manifest": manifest_for(family, SOURCES),
        "rights": rights,
        "source_cards": ledger,
        "known_receipt_digests": (ACQUISITION_DIGEST, EXTRACTION_DIGEST),
        "eval_items": [],
        "releaser": RELEASER,
        "now": NOW,
        "clock_source": "override",
    }
    fields.update(over)
    return FamilyReleaseRequest(**fields)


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


def release_kt_sequences(
    root: Path,
    *,
    approve: bool = True,
    version: str = "1.0.0",
    sequences: list[dict[str, Any]] | None = None,
    **gen: Any,
) -> dict[str, Any]:
    """A REAL CC-28 release of the fixture sequences into a local store
    under ``root``. Returns the pieces the tests need."""
    ledger = fixture_ledger()
    seqs = sequences if sequences is not None else synthetic_sequences(**gen)
    records = kt_records(seqs, ledger)
    request = kt_release_request(records, ledger, version=version)
    store = LocalReleaseObjectStore(root / "store")
    release = release_family(request, store, root / "releases", keyring=KEYRING)
    if approve:
        approve_release(release.out_dir, release.release_manifest)
    return {
        "ledger": ledger,
        "sequences": seqs,
        "records": records,
        "request": request,
        "store": store,
        "release": release,
        "release_dir": release.out_dir,
        "store_dir": root / "store",
        "attributes": proxy_attributes(seqs),
    }


# ── Train / evaluate / package on the fixture (shared by the tests) ──

#: Thresholds the FIXTURE is evaluated under. Every relaxation is recorded
#: in the scorecard's rubric digest and ``kt_qualification_blockers``
#: still names ``k-floor-below-contract`` — a fixture run never qualifies.
FIXTURE_THRESHOLDS: dict[str, Any] = {
    "k_floor": 3,
    "long_sequence_min_len": 24,
    "max_ece": 0.10,
    "max_stratum_auc_drop": 0.5,
    "max_temporal_auc_drop": 0.5,
}
CODE_SHA = "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"
RUNTIME = {
    "kind": "local-process",
    "device": "cpu",
    "note": "no container image in this environment (BLOCKED_REAL_ENV)",
}


def train_fixture_kt(
    root: Path,
    *,
    kinds: tuple[str, ...] = ("baseline_logistic",),
    epochs: int = 3,
    seed: int = 20260901,
    model_version: str = "0.1.0-fixture",
    fx: dict[str, Any] | None = None,
    attributes: bool = True,
    **gen: Any,
) -> dict[str, Any]:
    """Release (or reuse ``fx``) → verified load → split → train every kind
    → evaluate against the fixture thresholds → scorecard. Returns every
    intermediate so a test can plant ONE defect and prove ONE refusal."""
    from aivo_ml.kt.artifact import receipt_digest
    from aivo_ml.kt.dataset import load_released_kt_sequences
    from aivo_ml.kt.evaluate import (
        KtThresholds,
        build_scorecard,
        category_results,
        evaluate_model,
        select_model,
    )
    from aivo_ml.kt.models import BktComparator, KtModelConfig
    from aivo_ml.kt.splits import SplitConfig, split_sequences
    from aivo_ml.kt.train import TrainConfig, train_kt

    fx = fx if fx is not None else release_kt_sequences(root / "release", **gen)
    dataset = load_released_kt_sequences(fx["release_dir"], fx["store"], KEYRING)
    split = split_sequences(
        dataset.sequences, SplitConfig(cutoff_day=cutoff_day(), min_learners_per_tenant=2)
    )
    thresholds = KtThresholds(**FIXTURE_THRESHOLDS)
    comparator = BktComparator.load()
    window_len = 64
    train_windows = split.train_windows(window_len)
    eval_windows = split.eval_windows(window_len)
    world: dict[str, Any] = {
        "fx": fx,
        "dataset": dataset,
        "split": split,
        "thresholds": thresholds,
        "train_windows": train_windows,
        "eval_windows": eval_windows,
        "comparator": comparator,
        "runs": {},
    }
    reports = {}
    for kind in kinds:
        run_dir = root / "run" / kind
        result = train_kt(
            dataset,
            split,
            KtModelConfig(kind=kind, max_len=window_len, seed=seed),
            TrainConfig(epochs=epochs, seed=seed, window_len=window_len),
            run_dir,
            keyring=KEYRING,
            model_version=model_version,
        )
        assert result.status == "completed", result.telemetry["failureReason"]
        assert result.model is not None
        report = evaluate_model(
            result.model,
            train_windows,
            eval_windows,
            thresholds=thresholds,
            bkt=comparator,
            proxy_attributes=fx["attributes"] if attributes else None,
            split_facts={"cutoffDay": split.config.cutoff_day, "gapDays": split.config.gap_days},
        )
        reports[kind] = report
        receipt = json.loads((run_dir / "receipt.json").read_text(encoding="utf-8"))
        scorecard = build_scorecard(
            category_results(report, thresholds),
            model_version=model_version,
            artifact_digest=str(receipt["artifactDigest"]),
            receipt_digest=receipt_digest(receipt),
            dataset_manifest_digests=[
                dataset.dataset_manifest_digest,
                dataset.release_manifest_digest,
            ],
            code_sha=CODE_SHA,
            evaluated_at=NOW,
            data_origin=dataset.data_origin,
            runtime_descriptor=RUNTIME,
            thresholds=thresholds,
            notes=f"aivo-kt {kind}; environment {result.telemetry['environment']}",
        )
        world["runs"][kind] = {
            "run_dir": run_dir,
            "result": result,
            "model": result.model,
            "report": report,
            "receipt": receipt,
            "scorecard": scorecard,
        }
    world["selection"] = select_model(reports, thresholds)
    return world


def package_fixture_artifact(
    world: dict[str, Any],
    kind: str,
    out_dir: Path,
    *,
    selection: dict[str, Any] | None = None,
    supersedes: str | None = None,
    keyring: Any = KEYRING,
) -> Any:
    """Write the signed bundle for ``kind`` from a :func:`train_fixture_kt`
    world (the selection defaults to naming ``kind``)."""
    from aivo_ml.kt.artifact import lineage_record, write_kt_artifact
    from aivo_ml.kt.evaluate import ModelSelection

    run = world["runs"][kind]
    dataset = world["dataset"]
    split = world["split"]
    chosen = selection or ModelSelection(kind, "PASS", ["fixture-package"], {}).to_dict()
    lineage = lineage_record(
        training_release_id=dataset.release_id,
        training_release_manifest_digest=dataset.release_manifest_digest,
        training_release_receipt_digest=dataset.dataset_receipt_digest,
        dataset_digest=dataset.digest(),
        data_origin=dataset.data_origin,
        split_digest=split.report.digest(),
        contains_deleted_records=dataset.contains_deleted_records,
        contains_revoked_source=dataset.contains_revoked_source,
        supersedes_artifact_digest=supersedes,
    )
    return write_kt_artifact(
        run["run_dir"],
        run["receipt"],
        run["scorecard"].to_dict(),
        run["report"].to_dict(),
        chosen,
        lineage,
        out_dir,
        keyring,
        written_at=NOW,
    )
