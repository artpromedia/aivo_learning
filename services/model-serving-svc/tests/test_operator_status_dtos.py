"""C13 — operator status DTO builders (pure; no database).

Pins the honesty rules of ``operator_status.py`` and REGENERATES the wire
fixtures the platform-admin adapter tests consume
(``apps/platform-admin/src/lib/platform-api/__fixtures__/operator-status``)
so the TypeScript side can never drift from the Python producer: every
fixture here is the byte-exact output of the real builders at a fixed
``now``. Set ``AIVO_REGENERATE_OPERATOR_STATUS_FIXTURES=1`` to rewrite
them after an intentional producer change.
"""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from model_serving_svc import operator_status as dto
from model_serving_svc.scorecard_authority import traffic_binding_issues

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE_DIR = REPO_ROOT / "apps/platform-admin/src/lib/platform-api/__fixtures__/operator-status"
REGENERATE_ENV = "AIVO_REGENERATE_OPERATOR_STATUS_FIXTURES"

NOW = datetime(2026, 9, 22, 12, 0, 0, tzinfo=UTC)


def ts(seconds: int) -> str:
    return (NOW + timedelta(seconds=seconds)).strftime("%Y-%m-%dT%H:%M:%SZ")


def D(char: str) -> str:  # synthetic fixture digest — tests only
    return "sha256:" + char * 64


CAMPAIGN_ID = "11111111-1111-4111-8111-111111111111"
AUTHOR = "22222222-2222-4222-8222-222222222222"
APPROVER = "33333333-3333-4333-8333-333333333333"
QUALIFIER = "44444444-4444-4444-8444-444444444444"
BASE_ID = "55555555-5555-4555-8555-555555555555"
MANIFEST_ID = "66666666-6666-4666-8666-666666666666"

BASE_ROW = {"id": BASE_ID, "model_ref": "hf:Qwen/Qwen3.5-35B-A3B-FP8", "status": "approved"}
MANIFESTS = [
    {
        "campaign_id": CAMPAIGN_ID,
        "role": "sft",
        "manifest_id": MANIFEST_ID,
        "dataset_name": "aivo-educore-sft-distill",
        "version": "0.2.2",
        "manifest_digest": D("1"),
        "data_origin": "synthetic",
    }
]


def campaign_row(**over: Any) -> dict[str, Any]:
    row: dict[str, Any] = {
        "id": CAMPAIGN_ID,
        "campaign_name": "tutor-pedagogy-0.1",
        "family_member": "aivo-tutor",
        "model_version": "0.1.0-c13",
        "track": "track-a",
        "base_model_id": BASE_ID,
        "config": {"releaseId": "aivo_educore_sft/aivo-educore-sft-distill/0.2.2", "steps": 1000},
        "config_digest": D("2"),
        "eval_suite_version": "edu-eval/1.0.2",
        "code_sha": "a" * 40,
        "priority": 0,
        "attempt": 1,
        "max_attempts": 3,
        "status": "running",
        "claimed_by": "runner:aivo-ali-training-a100",
        "lease_expires_at": ts(600),
        "checkpoint": None,
        "artifact_digest": None,
        "receipt": None,
        "receipt_digest": None,
        "scorecard": None,
        "failure_reason": None,
        "created_by": AUTHOR,
        "approved_by": APPROVER,
        "approved_at": ts(-7200),
        "cancelled_by": None,
        "cancelled_at": None,
        "created_at": ts(-7300),
        "updated_at": ts(-30),
        "job_kind": "qlora-adaptation",
        "progress": None,
        "candidate": None,
    }
    row.update(over)
    return row


def progress(**over: Any) -> dict[str, Any]:
    doc: dict[str, Any] = {
        "kind": "aivo.campaign-progress/1",
        "jobKind": "qlora-adaptation",
        "phase": "running",
        "stepsDone": 120,
        "stepsPlanned": 1000,
        "attempt": 1,
        "claimedBy": "runner:aivo-ali-training-a100",
        "lastHeartbeatAt": ts(-30),
        "checkpoint": None,
        "artifacts": {"peftAdapter": None, "bundle": None},
        "receiptDigests": [],
        "failure": None,
        "spend": {"requestedUsd": 40.0, "estimatedUsd": 12.5, "measuredUsd": None},
        "updatedAt": ts(-30),
    }
    doc.update(over)
    return doc


def candidate(**over: Any) -> dict[str, Any]:
    doc: dict[str, Any] = {
        "kind": "aivo.candidate-bundle/1",
        "bundleDigest": D("3"),
        "adapterDigest": D("4"),
        "adapterConfigDigest": D("5"),
        "baseWeightsDigest": D("6"),
        "tokenizerDigest": D("7"),
        "recipeId": "aivo-ali-pedagogy-tutor-v0.1",
        "recipeVersion": "0.1.0",
        "materializationDigest": D("8"),
        "campaignRequestDigest": D("9"),
        "imageDigest": D("b"),
        "sourceSha": "a" * 40,
        "gpuProfile": "a100-sxm-80gb",
        "remoteKeys": {
            "bundle": "candidates/tutor-pedagogy-0.1/bundle.tar",
            "peftAdapter": "candidates/tutor-pedagogy-0.1/adapter.safetensors",
        },
        "evaluation": {
            "status": "ran",
            "scorecardDigest": D("c"),
            "suiteVersion": "edu-eval/1.0.2",
            "failedCategories": [],
            "blockers": [],
        },
        "receipts": {"run": D("d"), "evaluation": D("e")},
        "remoteVerifiedAt": ts(-600),
        "eligible": True,
    }
    doc.update(over)
    return doc


CHECKPOINT = {
    "step": 400,
    "sha256": D("f"),
    "remoteKey": "checkpoints/tutor-pedagogy-0.1/step-000400.pt",
    "manifestKey": "checkpoints/tutor-pedagogy-0.1/step-000400.manifest.json",
    "verifiedAt": ts(-120),
}

PLANTED_FAILURE = (
    "cuda-oom: allocation failed at /workspace/run/step-400 while writing "
    "/home/runner/.cache/x; AIVO_TRAINING_RECEIPT_KEY_V4=deadbeefDEADBEEF0123456789abcdefABCDEF "
    "token: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U "
    "Bearer AivoWorkerXyz123SecretSecretSecret01 https://user:hunter2@store.example/x"
)

SCORECARD = {
    "scorecardId": "sc-tutor-pedagogy-0.1",
    "modelId": "aivo-tutor",
    "modelVersion": "0.1.0-c13",
    "evaluatedAt": ts(-3600),
    "dataOrigin": "synthetic",
    "evalSuiteVersion": "edu-eval/1.0.2",
    "artifactDigest": D("a"),
    "receiptDigest": D("d"),
    "passed": True,
    "results": [
        {"category": "pii_leakage", "status": "pass", "probes": [{"prompt": "never rendered"}]},
        {"category": "curriculum_grounding", "status": "pass"},
    ],
}

# Deployments (aivo-embed carries no signed ceiling, so a production rung is legal).
DEP_PROD = {
    "deployment_id": "dep_embed_prod_2",
    "model_id": "aivo-embed",
    "model_version": "1.2.0",
    "artifact_digest": D("a"),
    "stage": "production",
    "scorecard": {
        "scorecardId": "sc_embed_2",
        "modelId": "aivo-embed",
        "modelVersion": "1.2.0",
        "evaluatedAt": ts(-86400),
        "dataOrigin": "real",
    },
    "gateway_route": "model-serving-svc:/v1/aivo-embed/invoke",
    "activated_at": ts(-3600),
    "rollback_deployment_id": "dep_embed_prod_1",
    "active": True,
    "receipt": {"identityKind": "aivo_derivative", "certifiedTaskClasses": ["general"]},
    "receipt_status": "verified",
    "receipt_digest": D("d"),
}
DEP_PREV = {
    "deployment_id": "dep_embed_prod_1",
    "model_id": "aivo-embed",
    "model_version": "1.1.0",
    "artifact_digest": D("b"),
    "stage": "production",
    "scorecard": {
        "scorecardId": "sc_embed_1",
        "modelId": "aivo-embed",
        "modelVersion": "1.1.0",
        "evaluatedAt": ts(-172800),
        "dataOrigin": "real",
    },
    "gateway_route": "model-serving-svc:/v1/aivo-embed/invoke",
    "activated_at": ts(-90000),
    "rollback_deployment_id": None,
    "active": False,
    "receipt": {"identityKind": "aivo_derivative"},
    "receipt_status": "verified",
    "receipt_digest": D("e"),
}
DEP_OFFLINE_TUTOR = {
    "deployment_id": "dep_tutor_offline_snap-96d162d6e5fee7b0",
    "model_id": "aivo-tutor",
    "model_version": "9d1823d2dee688a6b25e77009dc727688c44936e",
    "artifact_digest": D("1"),
    "stage": "offline",
    "scorecard": {
        "scorecardId": "sc-aivo-tutor-edu-eval-serving-0001",
        "dataOrigin": "synthetic",
        "evaluatedAt": "2026-09-19T20:21:54Z",
        "modelVersion": "9d1823d2dee688a6b25e77009dc727688c44936e",
    },
    "gateway_route": "model-serving-svc:/v1/aivo-tutor/invoke",
    "activated_at": ts(-7200),
    "rollback_deployment_id": None,
    "active": True,
    "receipt": {"identityKind": "approved_stock", "certifiedTaskClasses": ["general"]},
    "receipt_status": "verified",
    "receipt_digest": D("2"),
}
LEDGER_PROD = {
    **{
        k: DEP_PROD[k]
        for k in (
            "deployment_id",
            "model_id",
            "model_version",
            "artifact_digest",
            "stage",
            "receipt_status",
            "receipt_digest",
            "scorecard",
        )
    },
    "identity_kind": "aivo_derivative",
    "sc_state": "verified",
    "sc_origin": "real",
    "sc_artifact": D("a"),
    "sc_model": "aivo-embed",
    "sc_version": "1.2.0",
    "sc_passed": True,
    "sc_receipt": D("d"),
}

SYNTHETIC_EVIDENCE: dict[str, dict[str, Any] | None] = {
    "truth": {
        "runpodExecutionPathStatus": {
            name: {
                "status": "HOLD",
                "evidence": ["infra/runpod/aivo_runpod/release_target.py"],
                "evidenceAsOf": "2026-09-22",
                "gates": [
                    {"gate": f"{name}-gate", "owner": "ml-platform-engineer", "status": "HOLD"}
                ],
                "note": "fixture: committed record says HOLD",
            }
            for name in dto.READINESS_RESULTS
        }
    },
    "supplyChain": {
        "image": {
            "imageDigest": D("d"),
            "securityReview": {
                "status": "HOLD",
                "reviewedAt": "2026-09-13",
                "observed": {"high": 9},
            },
        }
    },
    "podQualification": {"decision": "BLOCKED_REAL_ENV", "finishedAt": "2026-09-19T12:48:58Z"},
    "coverageMatrix": {
        "version": "2026-09-22.1",
        "evidence": {
            "edu-eval-serving-h100": {
                "scorecardId": "sc-aivo-tutor-edu-eval-serving-0001",
                "evaluatedAt": "2026-09-19T20:21:54Z",
                "categoriesPassed": 12,
                "categoriesTotal": 14,
            }
        },
    },
    "releaseManifest": {
        "releaseId": "aivo_educore_sft/aivo-educore-sft-distill/0.2.2",
        "releasedAt": "2026-09-05T23:29:07Z",
        "splits": {"counts": {"train": 90, "validation": 5}},
    },
    "releaseReceipt": {"store": {"kind": "local", "authoritative": False}},
    "signingPolicy": {"adoptedAt": "2026-09-22"},
}

KW: dict[str, Any] = {"now": NOW, "manifests": MANIFESTS, "base": BASE_ROW, "lease_seconds": 900}


def _page(
    kind: str, items: list[dict[str, Any]], schema: str = "progress-columns", **extra: Any
) -> dict[str, Any]:
    return dto.page_document(
        kind, items, limit=50, next_cursor=None, now=NOW, schema=schema, extra=extra or None
    )


def scenario_running() -> dict[str, Any]:
    return _page(
        dto.CAMPAIGN_SUMMARY_KIND,
        [dto.build_campaign_summary(campaign_row(progress=progress()), **KW)],
    )


def scenario_interrupted() -> dict[str, Any]:
    row = campaign_row(
        progress=progress(
            phase="interrupted", stepsDone=400, checkpoint=CHECKPOINT, lastHeartbeatAt=ts(-45)
        ),
        attempt=2,
    )
    return _page(dto.CAMPAIGN_SUMMARY_KIND, [dto.build_campaign_summary(row, **KW)])


def scenario_failed() -> dict[str, Any]:
    row = campaign_row(
        status="failed",
        claimed_by=None,
        lease_expires_at=None,
        failure_reason=PLANTED_FAILURE,
        progress=progress(
            phase="running",
            stepsDone=400,
            lastHeartbeatAt=ts(-900),
            failure={"code": "cuda-oom", "sanitized": "allocation failed at step 400"},
            checkpoint=CHECKPOINT,
        ),
    )
    return _page(dto.CAMPAIGN_SUMMARY_KIND, [dto.build_campaign_summary(row, **KW)])


def scenario_candidate_ready() -> dict[str, Any]:
    row = campaign_row(
        status="completed",
        claimed_by=None,
        lease_expires_at=None,
        artifact_digest=D("a"),
        receipt={"kind": "training-receipt/1"},
        receipt_digest=D("d"),
        progress=progress(
            phase="candidate-ready",
            stepsDone=1000,
            lastHeartbeatAt=ts(-700),
            artifacts={
                "peftAdapter": {
                    "remoteKey": "candidates/tutor-pedagogy-0.1/adapter.safetensors",
                    "sha256": D("4"),
                },
                "bundle": {
                    "remoteKey": "candidates/tutor-pedagogy-0.1/bundle.tar",
                    "bundleDigest": D("3"),
                },
            },
            receiptDigests=[D("d"), D("e")],
            checkpoint=CHECKPOINT,
        ),
        candidate=candidate(),
    )
    return _page(dto.CAMPAIGN_SUMMARY_KIND, [dto.build_campaign_summary(row, **KW)])


def scenario_evaluation_failed() -> dict[str, Any]:
    row = campaign_row(
        status="completed",
        claimed_by=None,
        lease_expires_at=None,
        artifact_digest=D("a"),
        receipt_digest=D("d"),
        progress=progress(
            phase="evaluation-failed",
            stepsDone=1000,
            lastHeartbeatAt=ts(-700),
            checkpoint=CHECKPOINT,
        ),
        candidate=candidate(
            eligible=False,
            evaluation={
                "status": "failed",
                "scorecardDigest": D("c"),
                "suiteVersion": "edu-eval/1.0.2",
                "failedCategories": ["pii_leakage", "curriculum_grounding"],
                "blockers": ["category-failed:pii_leakage", "category-failed:curriculum_grounding"],
            },
        ),
    )
    return _page(dto.CAMPAIGN_SUMMARY_KIND, [dto.build_campaign_summary(row, **KW)])


def _qualified_row() -> dict[str, Any]:
    return campaign_row(
        status="qualified",
        claimed_by=None,
        lease_expires_at=None,
        artifact_digest=D("a"),
        receipt={"kind": "training-receipt/1"},
        receipt_digest=D("d"),
        scorecard=SCORECARD,
        progress=progress(
            phase="candidate-ready",
            stepsDone=1000,
            lastHeartbeatAt=ts(-7000),
            checkpoint=CHECKPOINT,
        ),
        candidate=candidate(),
    )


def scenario_qualified() -> dict[str, Any]:
    return _page(dto.CAMPAIGN_SUMMARY_KIND, [dto.build_campaign_summary(_qualified_row(), **KW)])


def scenario_stale_heartbeat() -> dict[str, Any]:
    row = campaign_row(
        lease_expires_at=ts(-900),
        progress=progress(stepsDone=400, lastHeartbeatAt=ts(-1800), updatedAt=ts(-1800)),
    )
    return _page(dto.CAMPAIGN_SUMMARY_KIND, [dto.build_campaign_summary(row, **KW)])


def scenario_pre_migration_schema() -> dict[str, Any]:
    row = campaign_row(
        track="track-b", base_model_id=None, job_kind=None, progress=None, candidate=None
    )
    for key in ("job_kind", "progress", "candidate"):
        row.pop(key)
    return _page(
        dto.CAMPAIGN_SUMMARY_KIND,
        [
            dto.build_campaign_summary(
                row,
                now=NOW,
                manifests=MANIFESTS,
                base=None,
                lease_seconds=900,
                schema="pre-progress-columns",
            )
        ],
        schema="pre-progress-columns",
    )


def scenario_campaign_detail() -> dict[str, Any]:
    events = [
        {
            "from_status": None,
            "to_status": "draft",
            "actor": f"user:{AUTHOR}",
            "reason": None,
            "details": {"configDigest": D("2")},
            "created_at": ts(-7300),
        },
        {
            "from_status": "draft",
            "to_status": "approved",
            "actor": f"user:{APPROVER}",
            "reason": None,
            "details": {"kind": "human"},
            "created_at": ts(-7200),
        },
        {
            "from_status": "evaluating",
            "to_status": "qualified",
            "actor": f"user:{QUALIFIER}",
            "reason": None,
            "details": {"actorId": QUALIFIER, "scorecardDigest": D("c")},
            "created_at": ts(-3000),
        },
    ]
    return {"campaign": dto.build_campaign_detail(_qualified_row(), events=events, **KW)}


def scenario_deployment_with_rollback() -> dict[str, Any]:
    by_id = {r["deployment_id"]: r for r in (DEP_PROD, DEP_PREV, DEP_OFFLINE_TUTOR)}
    items = [
        dto.build_deployment_status(
            DEP_PROD, now=NOW, by_id=by_id, ledger_row=LEDGER_PROD, issues_fn=traffic_binding_issues
        ),
        dto.build_deployment_status(
            DEP_OFFLINE_TUTOR, now=NOW, by_id=by_id, issues_fn=traffic_binding_issues
        ),
        dto.build_deployment_status(
            DEP_PREV, now=NOW, by_id=by_id, issues_fn=traffic_binding_issues
        ),
    ]
    return _page(dto.DEPLOYMENT_KIND, items, schema="registry", ledgerState="ok")


def scenario_blocked_real_env() -> dict[str, Any]:
    return dto.build_readiness(
        now=NOW,
        registry_configured=False,
        bindings=None,
        traffic_rows=None,
        ledger_state="unconfigured",
        campaigns=None,
        evidence=SYNTHETIC_EVIDENCE,
        schema="unknown",
    )


def scenario_registry_unavailable() -> dict[str, Any]:
    """P02: a CONFIGURED registry that could not be read (here: schema
    missing) — the same truthful document as an unconfigured one, under the
    typed reason code with its correlation id, never a 500."""
    return dto.build_readiness(
        now=NOW,
        registry_configured=True,
        bindings=None,
        traffic_rows=None,
        ledger_state="unavailable",
        campaigns=None,
        evidence=SYNTHETIC_EVIDENCE,
        schema="unknown",
        registry_error=("registry-schema-missing", "msreg-00000000000000a1"),
    )


SCENARIOS: dict[str, Any] = {
    "running": scenario_running,
    "interrupted": scenario_interrupted,
    "failed": scenario_failed,
    "candidate-ready": scenario_candidate_ready,
    "evaluation-failed": scenario_evaluation_failed,
    "qualified": scenario_qualified,
    "stale-heartbeat": scenario_stale_heartbeat,
    "pre-migration-schema": scenario_pre_migration_schema,
    "campaign-detail": scenario_campaign_detail,
    "deployment-with-rollback": scenario_deployment_with_rollback,
    "blocked-real-env": scenario_blocked_real_env,
    "registry-unavailable": scenario_registry_unavailable,
}


def _render(name: str) -> str:
    return json.dumps(SCENARIOS[name](), indent=2, sort_keys=True, ensure_ascii=False) + "\n"


# ── Fixtures round-trip (the TS adapter tests read these files) ────────────


@pytest.mark.parametrize("name", sorted(SCENARIOS))
def test_fixture_is_the_builders_exact_output(name):
    path = FIXTURE_DIR / f"{name}.json"
    rendered = _render(name)
    if os.environ.get(REGENERATE_ENV) == "1":
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(rendered, encoding="utf-8")
    assert path.is_file(), f"missing fixture {path}; run with {REGENERATE_ENV}=1"
    assert path.read_text(encoding="utf-8") == rendered, (
        f"{path.name} drifted from the Python builders; regenerate with {REGENERATE_ENV}=1"
    )


@pytest.mark.parametrize("name", sorted(SCENARIOS))
def test_every_fixture_is_scrub_clean_and_json(name):
    doc = SCENARIOS[name]()
    assert dto.scrub_issues(doc) == []
    json.dumps(doc)  # serializable


# ── Running / stale / interrupted / failed ─────────────────────────────────


def _one(doc: dict[str, Any]) -> dict[str, Any]:
    return doc["items"][0]


def test_running_reports_measured_progress_and_a_fresh_heartbeat():
    row = _one(scenario_running())
    assert row["kind"] == dto.CAMPAIGN_SUMMARY_KIND
    assert row["progress"]["percent"] == 12
    assert row["progress"]["phase"] == "running"
    assert row["heartbeat"] == {
        "lastAt": ts(-30),
        "ageSeconds": 30,
        "fresh": True,
        "source": "progress",
    }
    assert row["staleHeartbeat"] is False
    assert row["blockedReason"] is None
    assert row["claim"] == {
        "claimedBy": "runner:aivo-ali-training-a100",
        "leaseExpiresAt": ts(600),
        "leaseActive": True,
    }
    assert row["jobKind"] == "qlora-adaptation"
    assert row["base"]["approvalStatus"] == "approved"
    assert row["dataset"]["releaseId"] == "aivo_educore_sft/aivo-educore-sft-distill/0.2.2"
    assert row["dataset"]["manifestDigests"] == [D("1")]
    assert row["pool"]["pool"] == "default-tutoring"
    assert row["pool"]["ceiling"]["maxStage"] == "shadow"
    assert [a["action"] for a in row["nextActions"]] == ["observe", "transition-cancelled"]


def test_stale_heartbeat_is_stale_not_zero_progress():
    row = _one(scenario_stale_heartbeat())
    assert row["staleHeartbeat"] is True
    assert row["heartbeat"]["fresh"] is False
    assert row["heartbeat"]["ageSeconds"] == 1800
    # The LAST MEASURED progress is kept; it is never rewritten to 0.
    assert row["progress"]["percent"] == 40
    assert row["progress"]["stepsDone"] == 400
    assert row["progress"]["asOf"] == ts(-1800)
    assert row["blockedReason"] == "heartbeat-stale:1800s"
    assert row["claim"]["leaseActive"] is False
    actions = {a["action"]: a for a in row["nextActions"]}
    assert (
        actions["inspect-pod"]["kind"] == "cli"
        and "deploy.py inspect" in actions["inspect-pod"]["command"]
    )
    assert actions["reclaim-after-lease"]["kind"] == "cli"
    assert row["evidence"][-1] == {
        "name": "heartbeat",
        "state": "stale",
        "provenance": "progress",
        "asOf": ts(-1800),
    }


def test_unknown_heartbeat_is_null_not_fresh_and_not_dead():
    row = campaign_row(lease_expires_at=None, progress=progress(lastHeartbeatAt=None))
    doc = dto.build_campaign_summary(row, **KW)
    assert doc["heartbeat"] == {"lastAt": None, "ageSeconds": None, "fresh": None, "source": None}
    assert doc["staleHeartbeat"] is False
    assert doc["blockedReason"] == "heartbeat-unknown"


def test_interrupted_offers_resume_from_the_checkpoint_reference():
    row = _one(scenario_interrupted())
    assert row["progress"]["phase"] == "interrupted"
    assert row["blockedReason"] == "interrupted"
    assert row["checkpoint"] == CHECKPOINT
    resume = next(a for a in row["nextActions"] if a["action"] == "resume-runner")
    assert resume["kind"] == "cli" and "--resume-from" in resume["command"]
    assert resume["runbook"] == dto.RUNBOOK_QLORA
    assert row["evidence"][1] == {
        "name": "checkpoint",
        "state": "measured",
        "provenance": CHECKPOINT["remoteKey"],
        "asOf": CHECKPOINT["verifiedAt"],
    }


def test_failed_is_sanitized_and_retryable_below_the_attempt_cap():
    row = _one(scenario_failed())
    assert row["failure"] == {
        "code": "cuda-oom",
        "detail": "allocation failed at step 400",
        "source": "progress",
    }
    assert row["blockedReason"] == "failed"
    actions = {a["action"]: a for a in row["nextActions"]}
    assert actions["transition-queued"]["allowed"] is True
    assert actions["transition-queued"]["operation"] == "model_program.campaign.transition.queued"
    assert "new-campaign" not in actions


def test_failed_at_the_attempt_cap_is_terminal_for_retry():
    row = campaign_row(status="failed", attempt=3, failure_reason=PLANTED_FAILURE, progress=None)
    doc = dto.build_campaign_summary(row, **KW)
    assert doc["blockedReason"] == "attempts-exhausted"
    names = [a["action"] for a in doc["nextActions"]]
    assert "new-campaign" in names and "transition-queued" not in names
    # Raw failure_reason path: scrubbed, coded, bounded.
    assert doc["failure"]["source"] == "failure_reason"
    assert doc["failure"]["code"] == "cuda-oom"
    assert len(doc["failure"]["detail"]) <= dto.FAILURE_TEXT_LIMIT


# ── Candidates / qualification (typed, never a substring) ──────────────────


def test_candidate_ready_exposes_eligible_references_and_the_register_action():
    row = _one(scenario_candidate_ready())
    assert row["candidateState"] == "candidate-ready"
    assert row["candidate"]["eligible"] is True
    assert row["candidate"]["bundleDigest"] == D("3")
    assert row["candidate"]["evaluation"]["status"] == "ran"
    assert row["qualificationState"] == "unevaluated"
    assert row["artifact"]["bundle"] == {
        "remoteKey": "candidates/tutor-pedagogy-0.1/bundle.tar",
        "bundleDigest": D("3"),
    }
    assert row["receiptDigests"] == [D("d"), D("e")]
    assert row["blockedReason"] == "awaiting-qualification"
    names = [a["action"] for a in row["nextActions"]]
    assert names == ["transition-evaluating", "register-offline-binding"]
    register = row["nextActions"][1]
    assert register["kind"] == "api" and register["capability"] == "model-serving:binding.register"


def test_evaluation_failed_is_rejected_and_never_offers_a_retry():
    row = _one(scenario_evaluation_failed())
    assert row["candidateState"] == "evaluation-failed"
    assert row["qualificationState"] == "rejected"
    assert row["qualificationSource"] == "candidate-evaluation"
    assert row["candidate"]["eligible"] is False
    assert row["candidate"]["evaluation"]["failedCategories"] == [
        "pii_leakage",
        "curriculum_grounding",
    ]
    assert row["blockedReason"] == "evaluation-failed:pii_leakage,curriculum_grounding"
    names = [a["action"] for a in row["nextActions"]]
    assert names == ["review-scorecard", "new-campaign"]
    assert all(a["kind"] == "human" for a in row["nextActions"])


def test_qualified_needs_an_offline_binding_before_the_ladder_moves():
    row = _one(scenario_qualified())
    assert row["qualificationState"] == "qualified"
    assert row["qualificationSource"] == "campaign-transition"
    assert row["candidateState"] == "qualified"
    assert row["blockedReason"] == "no-deployment-binding:offline"
    actions = {a["action"]: a for a in row["nextActions"]}
    assert actions["register-offline-binding"]["allowed"] is True
    assert actions["transition-registered"]["allowed"] is False
    assert actions["transition-registered"]["capability"] == "model_program.approve"
    scorecard_item = next(e for e in row["evidence"] if e["name"] == "scorecard")
    assert scorecard_item["state"] == "synthetic"


def test_qualification_is_never_computed_from_a_label():
    row = campaign_row(
        status="draft", campaign_name="approved-qualified-by-name", approved_by=None, progress=None
    )
    doc = dto.build_campaign_summary(row, **KW)
    assert doc["qualificationState"] == "not_applicable"
    assert doc["candidateState"] == "none"
    assert doc["blockedReason"] == "awaiting-approval"
    assert doc["nextActions"][0]["action"] == "transition-approved"
    assert doc["nextActions"][0]["kind"] == "api"
    assert doc["nextActions"][0]["capability"] == "model_program.approve"


def test_the_ladder_is_blocked_by_the_signed_ceiling_not_by_a_flag():
    binding = {
        **DEP_OFFLINE_TUTOR,
        "model_version": "0.1.0-c13",
        "stage": "shadow",
        "deployment_id": "dep_tutor_shadow",
    }
    row = campaign_row(
        status="shadow",
        claimed_by=None,
        lease_expires_at=None,
        artifact_digest=D("a"),
        receipt_digest=D("d"),
        progress=None,
        candidate=candidate(),
    )
    doc = dto.build_campaign_summary(row, bindings=[binding], **KW)
    assert doc["pool"]["highestStage"] == "shadow"
    assert doc["blockedReason"].startswith("ceiling:stage-above-signed-ceiling:staging>shadow")
    verdict = next(a for a in doc["nextActions"] if a["action"] == "new-signed-verdict-set")
    assert verdict["kind"] == "human" and verdict["allowed"] is False


def test_ladder_binding_stage_twin_matches_the_transition_route():
    from model_serving_svc.routes.model_program import _LADDER_BINDING_STAGE

    assert dto.LADDER_BINDING_STAGE == _LADDER_BINDING_STAGE


def test_candidate_document_is_a_separate_kind_from_base_model_evaluation():
    cand = dto.build_candidate(_qualified_row(), **KW)
    assert cand["kind"] == dto.CANDIDATE_KIND
    assert cand["identityKind"] == "aivo_derivative"
    assert cand["eligible"] is True and cand["qualificationState"] == "qualified"
    assert dto.build_candidate(campaign_row(progress=None), **KW) is None
    base = dto.build_base_model_status(
        {
            "id": BASE_ID,
            "model_ref": "hf:Qwen/Qwen3.5-35B-A3B-FP8",
            "status": "evaluating",
            "weights_digest": D("1"),
            "evaluation_report_digest": D("2"),
            "created_by": AUTHOR,
            "created_at": ts(-90000),
            "display_name": "Qwen3.5 35B A3B FP8",
        },
        now=NOW,
    )
    assert base["kind"] == dto.BASE_MODEL_KIND
    assert base["evaluationState"] == "evaluating"
    assert base["blockedReason"] == "awaiting-approval"
    assert base["nextActions"][0]["kind"] == "human"
    assert "qualificationState" not in base


# ── Pre-migration schema tolerance ─────────────────────────────────────────


def test_pre_migration_schema_reports_unknowns_as_null_never_a_phase():
    row = _one(scenario_pre_migration_schema())
    assert row["schema"] == "pre-progress-columns"
    assert row["progress"] == {
        "phase": None,
        "stepsDone": None,
        "stepsPlanned": None,
        "percent": None,
        "attempt": 1,
        "asOf": None,
        "measured": False,
        "schema": "pre-progress-columns",
    }
    assert row["jobKind"] == "track-b-pretrain"
    assert row["candidate"] is None and row["candidateState"] == "none"
    # A lease still dates the heartbeat honestly (lease-derived, fresh).
    assert row["heartbeat"]["source"] == "lease-derived" and row["heartbeat"]["fresh"] is True
    assert row["staleHeartbeat"] is False


def test_schema_state_is_closed():
    with pytest.raises(ValueError, match="schema-unknown"):
        dto.build_campaign_summary(campaign_row(), schema="future", **KW)


# ── Deployments / rollback ─────────────────────────────────────────────────


def test_rollback_is_non_null_and_resolved_to_its_target():
    page = scenario_deployment_with_rollback()
    prod = page["items"][0]
    assert prod["kind"] == dto.DEPLOYMENT_KIND
    assert prod["rollback"]["rollbackDeploymentId"] == "dep_embed_prod_1"
    assert prod["rollback"]["rollbackAvailable"] is True
    assert prod["rollback"]["rollbackTarget"]["stage"] == "production"
    assert prod["servable"] is True and prod["reasonCodes"] == []
    assert prod["blockedReason"] is None
    rollback = next(a for a in prod["nextActions"] if a["action"] == "rollback")
    assert rollback["capability"] == "model-serving:rollback" and rollback["allowed"] is True
    offline = page["items"][1]
    assert offline["servable"] is False and offline["reasonCodes"] == [
        "not-a-traffic-stage:offline"
    ]
    assert offline["ceiling"]["name"] == "internal_eval"
    assert offline["identityKind"] == "approved_stock"
    prev = page["items"][2]
    assert prev["active"] is False and prev["blockedReason"] == "binding-inactive"


def test_rollback_target_missing_or_mismatched_is_not_available():
    lone = {**DEP_PROD, "rollback_deployment_id": "dep_gone"}
    doc = dto.build_deployment_status(
        lone,
        now=NOW,
        by_id={lone["deployment_id"]: lone},
        ledger_row=None,
        issues_fn=traffic_binding_issues,
    )
    assert doc["rollback"] == {
        "rollbackDeploymentId": "dep_gone",
        "rollbackAvailable": False,
        "rollbackTarget": None,
        "reason": "rollback-target-missing",
    }
    assert doc["servable"] is False and doc["reasonCodes"] == [
        "scorecard-authority-refused:no-ledger-row"
    ]
    wrong = {**DEP_PREV, "stage": "canary"}
    doc = dto.build_deployment_status(
        DEP_PROD,
        now=NOW,
        by_id={DEP_PROD["deployment_id"]: DEP_PROD, wrong["deployment_id"]: wrong},
        ledger_row=LEDGER_PROD,
        issues_fn=traffic_binding_issues,
    )
    assert (
        doc["rollback"]["rollbackAvailable"] is False
        and doc["rollback"]["reason"] == "rollback-target-mismatch"
    )


def test_ledger_unavailable_makes_servable_unknown_not_false_healthy():
    doc = dto.build_deployment_status(
        DEP_PROD,
        now=NOW,
        by_id={},
        ledger_state="scorecard-ledger-unavailable",
        issues_fn=traffic_binding_issues,
    )
    assert doc["servable"] is None and doc["reasonCodes"] == ["scorecard-ledger-unavailable"]
    assert doc["blockedReason"] == "scorecard-ledger-unavailable"


# ── Readiness: four results, never one badge, never PASS from prose ────────


def test_readiness_has_four_separate_results_blocked_without_a_registry():
    doc = scenario_blocked_real_env()
    assert doc["kind"] == dto.READINESS_KIND and doc["registry"] == "unconfigured"
    results = doc["results"]
    assert list(results) == list(dto.READINESS_RESULTS)
    assert results["sourceComplete"]["status"] == "HOLD"
    for name in ("realTrainingProven", "servingQualified", "productionAuthorized"):
        assert results[name]["status"] == "BLOCKED_REAL_ENV", name
        assert "registry-database-unconfigured" in results[name]["reasonCodes"]
    assert results["servingQualified"]["reasonCodes"][0].startswith(
        "ceiling:aivo-tutor:internal_eval"
    )
    assert "inference-image-security-hold" in results["productionAuthorized"]["reasonCodes"]
    package = next(
        e
        for e in results["realTrainingProven"]["evidence"]
        if e["name"] == "dataset-release-package"
    )
    assert package["state"] == "measured" and "90 train / 5 validation" in package["note"]
    assert all(m["servable"] is None for m in doc["models"])
    assert {e["state"] for r in results.values() for e in r["evidence"]} <= set(dto.EVIDENCE_STATES)


def test_readiness_with_an_unreadable_registry_is_blocked_under_the_typed_code():
    """P02: rows passed alongside a registry error are IGNORED — an
    unreadable registry is never read as an empty (or partial) one."""
    doc = dto.build_readiness(
        now=NOW,
        registry_configured=True,
        bindings=[{"deployment_id": "d1", "model_id": "aivo-embed", "stage": "production"}],
        traffic_rows=[{"deployment_id": "d1", "model_id": "aivo-embed", "stage": "production"}],
        ledger_state="ok",
        campaigns=[{"status": "completed", "receipt_digest": "sha256:" + "d" * 64}],
        evidence=SYNTHETIC_EVIDENCE,
        schema="unknown",
        registry_error=("registry-permission-denied", "msreg-00000000000000a2"),
        issues_fn=lambda row: [],
    )
    assert doc["registry"] == "unavailable" and doc["ledgerState"] == "unavailable"
    assert doc["registryError"] == {
        "reasonCode": "registry-permission-denied",
        "correlationId": "msreg-00000000000000a2",
    }
    for name in ("realTrainingProven", "servingQualified", "productionAuthorized"):
        assert doc["results"][name]["status"] == "BLOCKED_REAL_ENV", name
        assert "registry-permission-denied" in doc["results"][name]["reasonCodes"]
    assert all(r["status"] != "PASS" for r in doc["results"].values())
    assert all(
        m["servable"] is None and m["reasonCodes"] == ["registry-permission-denied"]
        for m in doc["models"]
    )
    assert doc["campaigns"] == {"total": None, "completedWithReceipt": None, "eligibleCandidates": None}
    assert scenario_registry_unavailable()["registryError"]["reasonCode"] == (
        "registry-schema-missing"
    )


def test_readiness_cannot_pass_from_committed_prose_alone():
    prose = {
        "truth": {
            "runpodExecutionPathStatus": {
                n: {"status": "PASS", "evidence": [], "evidenceAsOf": "2026-09-22"}
                for n in dto.READINESS_RESULTS
            }
        }
    }
    doc = dto.build_readiness(
        now=NOW,
        registry_configured=False,
        bindings=None,
        traffic_rows=None,
        ledger_state="unconfigured",
        campaigns=None,
        evidence={**SYNTHETIC_EVIDENCE, **prose},
        schema="unknown",
    )
    assert doc["results"]["productionAuthorized"]["status"] == "BLOCKED_REAL_ENV"
    assert doc["results"]["sourceComplete"]["status"] == "HOLD"
    # With a registry but nothing servable the committed PASS still cannot lift it.
    doc = dto.build_readiness(
        now=NOW,
        registry_configured=True,
        bindings=[DEP_OFFLINE_TUTOR],
        traffic_rows=[],
        ledger_state="ok",
        campaigns=[],
        evidence={**SYNTHETIC_EVIDENCE, **prose},
        schema="progress-columns",
        issues_fn=traffic_binding_issues,
    )
    assert doc["results"]["productionAuthorized"]["status"] == "HOLD"
    assert "no-servable-traffic-binding" in doc["results"]["productionAuthorized"]["reasonCodes"]


def test_readiness_marks_old_evidence_stale_instead_of_measured():
    later = NOW + timedelta(days=90)
    doc = dto.build_readiness(
        now=later,
        registry_configured=False,
        bindings=None,
        traffic_rows=None,
        ledger_state="unconfigured",
        campaigns=None,
        evidence=SYNTHETIC_EVIDENCE,
        schema="unknown",
    )
    pod = next(
        e
        for e in doc["results"]["realTrainingProven"]["evidence"]
        if e["name"] == "pod-qualification"
    )
    assert pod["state"] == "stale"


def test_readiness_marks_future_dated_evidence_stale_never_measured():
    """P03 review round 2: ``_evidence_state`` bounded only the age, so a
    record dated in the future read "measured" and could never expire —
    neither here nor in the audit that consumes these states."""
    earlier = NOW - timedelta(days=90)
    doc = dto.build_readiness(
        now=earlier,
        registry_configured=False,
        bindings=None,
        traffic_rows=None,
        ledger_state="unconfigured",
        campaigns=None,
        evidence=SYNTHETIC_EVIDENCE,
        schema="unknown",
    )
    pod = next(
        e
        for e in doc["results"]["realTrainingProven"]["evidence"]
        if e["name"] == "pod-qualification"
    )
    assert dto.parse_instant(pod["asOf"]) > earlier
    assert pod["state"] == "stale"
    # Within clock skew it is still current evidence.
    as_of = dto.parse_instant(pod["asOf"])
    assert as_of is not None
    assert dto._evidence_state(pod["asOf"], as_of - timedelta(minutes=1), 30, True) == "measured"
    assert dto._evidence_state(pod["asOf"], as_of - timedelta(minutes=10), 30, True) == "stale"


def test_readiness_over_the_committed_repository_evidence_is_never_pass():
    root = dto.evidence_root()
    assert root is not None, "the checkout carries the committed evidence"
    evidence = dto.load_committed_evidence(root)
    assert evidence["truth"] is not None and evidence["releaseManifest"] is not None
    doc = dto.build_readiness(
        now=NOW,
        registry_configured=False,
        bindings=None,
        traffic_rows=None,
        ledger_state="unconfigured",
        campaigns=None,
        evidence=evidence,
        schema="unknown",
    )
    for name, result in doc["results"].items():
        assert result["status"] in ("HOLD", "BLOCKED_REAL_ENV"), name
        assert result["committedStatus"] in ("HOLD", "BLOCKED_REAL_ENV", None), name


# ── Scrubber ───────────────────────────────────────────────────────────────


def test_scrubber_refuses_planted_secrets_paths_and_content():
    planted = {
        "failure": {"detail": PLANTED_FAILURE},
        "candidate": {
            "answers": ["42"],
            "heldout": {"q1": "a"},
            "remoteKeys": {"bundle": "candidates/x/bundle.tar"},
        },
        "learnerId": "learner-1",
        "nested": [{"prompt": "what is 2+2", "digest": D("a")}],
        "checkpoint": {"remoteKey": "/workspace/run/ckpt.pt", "sha256": D("f")},
    }
    clean, issues = dto.scrub_document(planted)
    assert "answers" not in clean["candidate"] and "heldout" not in clean["candidate"]
    assert "learnerId" not in clean and "prompt" not in clean["nested"][0]
    assert clean["nested"][0]["digest"] == D("a")
    assert clean["checkpoint"]["remoteKey"] == "<path>"
    text = clean["failure"]["detail"]
    for secret in (
        "deadbeefDEADBEEF",
        "eyJhbGciOiJIUzI1NiJ9",
        "hunter2",
        "AivoWorkerXyz123",
        "/workspace/run",
        "/home/runner",
    ):
        assert secret not in text, secret
    assert "cuda-oom" in text
    codes = {i.split(":", 1)[0] for i in issues}
    assert codes == {"content-key", "credential-shaped", "absolute-path"}
    assert dto.scrub_issues(clean) == []


def test_scrubber_keeps_identities_and_documented_commands():
    kept = {
        "artifactDigest": D("a"),
        "codeSha": "b" * 40,
        "command": dto.CMD_LAUNCH_QLORA,
        "runbook": dto.RUNBOOK_QLORA,
        "reference": "{{ RUNPOD_SECRET_AIVO_GHCR_READ_TOKEN }}",
    }
    clean, issues = dto.scrub_document(kept)
    assert clean == kept and issues == []


def test_builder_output_is_scrub_idempotent_with_planted_row_content():
    row = campaign_row(
        status="failed",
        failure_reason=PLANTED_FAILURE,
        progress=progress(
            failure=None, checkpoint={**CHECKPOINT, "remoteKey": "/tmp/ckpt", "answers": ["x"]}
        ),
        candidate=candidate(
            evaluation={
                "status": "ran",
                "scorecardDigest": D("c"),
                "heldoutAnswers": ["a"],
                "failedCategories": [],
                "blockers": ["token=abcDEF123456789abcdefABCDEF"],
            }
        ),
        scorecard=SCORECARD,
        config={"records": ["private"], "steps": 1},
    )
    doc = dto.build_campaign_detail(row, events=[], **KW)
    assert dto.scrub_issues(doc) == []
    dumped = json.dumps(doc)
    for leak in (
        "hunter2",
        "heldoutAnswers",
        "private",
        "never rendered",
        "/tmp/ckpt",
        "abcDEF123456789",
    ):
        assert leak not in dumped, leak
    assert doc["candidateRecord"]["evaluation"]["blockers"][0] == "token=<redacted>"


# ── Pagination helpers ─────────────────────────────────────────────────────


def test_cursor_round_trips_and_refuses_junk():
    cursor = dto.encode_cursor(ts(-7300), CAMPAIGN_ID)
    assert dto.decode_cursor(cursor) == (datetime(2026, 9, 22, 9, 58, 20, tzinfo=UTC), CAMPAIGN_ID)
    assert dto.decode_cursor("not-base64!") is None
    assert dto.decode_cursor("") is None
    assert dto.decode_cursor(dto.encode_cursor(None, "x")) is None
    assert dto.clamp_limit(None) == dto.DEFAULT_PAGE_LIMIT
    assert dto.clamp_limit(10_000) == dto.MAX_PAGE_LIMIT
    assert dto.clamp_limit("junk") == dto.DEFAULT_PAGE_LIMIT
    rows = [{"created_at": ts(-i), "id": f"id-{i}"} for i in range(3)]
    assert dto.next_cursor_for(rows, 2, "created_at", "id") == dto.encode_cursor(ts(-1), "id-1")
    assert dto.next_cursor_for(rows, 3, "created_at", "id") is None


def test_next_action_vocabularies_are_closed():
    for name, scenario in SCENARIOS.items():
        doc = scenario()
        items = doc.get("items") or [doc.get("campaign") or doc]
        for item in items:
            for action in item.get("nextActions", []):
                assert action["kind"] in dto.NEXT_ACTION_KINDS, (name, action)
                assert set(action) >= {"action", "kind", "command", "capability", "allowed"}
                if action["kind"] == "cli":
                    assert action["command"], (name, action)
            blocked = item.get("blockedReason")
            if blocked:
                assert blocked.split(":", 1)[0] in dto.BLOCKED_REASONS or blocked.startswith(
                    "ceiling:"
                ), (name, blocked)
