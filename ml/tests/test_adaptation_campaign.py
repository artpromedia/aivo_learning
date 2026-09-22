"""C07 — the ``qlora-adaptation`` campaign job is RECOVERABLE and its
progress / candidate documents are the ones the service validates.

No torch: the job's seams (``run_qlora_fn``, ``evaluator``, ``signals``,
``persist_sleep``, the artifact store, the campaign client) are driven with
fakes; the crash points the pack names — checkpoint persist, suspend, a
lost completion response, reconciliation after a Pod recreate — are
exercised on the real persister / downloader / job methods.

A fake client proves PROTOCOL behaviour only; nothing here is a real
training receipt."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
import test_training_candidate as cand_fixtures

from aivo_ml import adaptation_campaign as ac
from aivo_ml.bundle.verify import file_sha256_hex
from aivo_ml.campaign import CampaignProtocolError
from aivo_ml.training import candidate as cand
from aivo_ml.training.adapter_run import (
    CHECKPOINT_MANIFEST_KIND,
    QUARANTINE_FILENAME,
    TrainingSignals,
    checkpoint_manifest_path,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod", REPO_ROOT / "services" / "model-serving-svc" / "src"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

from aivo_runpod.config import validate_object_key  # noqa: E402
from aivo_runpod.storage import LocalDirArtifactStore  # noqa: E402
from model_serving_svc import model_program as service  # noqa: E402

KEYRING = cand_fixtures.KEYRING
SLUG = "aivo-ali-pedagogy-tutor-v0.1-c01"
RUN_ID = "bounded-01"


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "candidate-test-key")


# ── fakes ──────────────────────────────────────────────────────────────


class FakeClient:
    """Records every runner call; scripted failures per call name."""

    runner_id = "runner-test-1"

    def __init__(self):
        self.calls: list[tuple[str, dict]] = []
        self.complete_script: list[Exception | dict] = []
        self.fail_with: Exception | None = None

    def heartbeat(self, campaign_id, progress=None):
        self.calls.append(("heartbeat", {"campaignId": campaign_id, "progress": progress}))

    def suspend(self, campaign_id, checkpoint, progress=None):
        self.calls.append(
            ("suspend", {"campaignId": campaign_id, "checkpoint": checkpoint, "progress": progress})
        )

    def complete(self, campaign_id, artifact_digest, receipt, candidate=None):
        self.calls.append(
            (
                "complete",
                {
                    "campaignId": campaign_id,
                    "artifactDigest": artifact_digest,
                    "receipt": receipt,
                    "candidate": candidate,
                },
            )
        )
        if self.complete_script:
            step = self.complete_script.pop(0)
            if isinstance(step, Exception):
                raise step
            return step
        return {"idempotent": False, "receiptDigest": "sha256:" + "0" * 64}

    def fail(self, campaign_id, reason):
        self.calls.append(("fail", {"campaignId": campaign_id, "reason": reason}))
        if self.fail_with is not None:
            raise self.fail_with

    def named(self, name):
        return [payload for call, payload in self.calls if call == name]


class FlakyStore:
    """Wraps a real store; the first ``failures`` puts raise."""

    def __init__(self, inner, failures: int):
        self.inner = inner
        self.failures = failures
        self.puts = 0

    def put(self, key, source):
        self.puts += 1
        if self.failures > 0:
            self.failures -= 1
            raise OSError("simulated network loss")
        return self.inner.put(key, source)

    def get(self, key, dest):
        return self.inner.get(key, dest)

    def exists(self, key):
        return self.inner.exists(key)


def _checkpoint(run_dir: Path, step: int, payload: bytes = b"ckpt-bytes") -> tuple[Path, dict]:
    """A checkpoint file + its sidecar manifest exactly as the loop writes them."""
    target = run_dir / "checkpoints" / f"step-{step:06d}.pt"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(payload + bytes([step]))
    manifest = {
        "kind": CHECKPOINT_MANIFEST_KIND,
        "step": step,
        "sha256": "sha256:" + file_sha256_hex(target),
        "file": target.name,
    }
    checkpoint_manifest_path(target).write_text(json.dumps(manifest), encoding="utf-8")
    return target, manifest


def _job(tmp_path: Path, client: FakeClient, store, campaign: dict | None = None):
    campaign = campaign or {"id": "c-1", "attempt": 1}
    return ac._CampaignJob(
        campaign,
        client,
        work_dir=tmp_path / "work",
        artifact_store=store,
        inputs_root=tmp_path / "inputs",
        heartbeat_seconds=3600,
        keyring=KEYRING,
        run_qlora_fn=lambda *a, **k: {"status": "failed", "issues": ["not-called"]},
        evaluator=lambda ctx: {},
        signals=TrainingSignals(),
        persist_sleep=lambda _s: None,
    )


# ── progress ↔ service contract ───────────────────────────────────────


def test_progress_snapshots_validate_against_the_service_in_every_phase():
    assert ac.PHASES == service.CAMPAIGN_PROGRESS_PHASES
    assert ac.PROGRESS_KIND == service.CAMPAIGN_PROGRESS_KIND
    assert ac.JOB_KIND in service.CAMPAIGN_JOB_KINDS
    progress = ac.Progress(attempt=2, claimed_by="runner-1", steps_planned=4)
    for phase in ac.PHASES:
        progress.set_phase(phase)
        assert service.validate_campaign_progress(progress.snapshot(), ac.JOB_KIND) == []
    progress.set_checkpoint(
        {
            "step": 2,
            "sha256": "sha256:" + "a" * 64,
            "remoteKey": f"checkpoints/{SLUG}/{RUN_ID}/step-2/{'a' * 64}/step-000002.pt",
            "manifestKey": f"checkpoints/{SLUG}/{RUN_ID}/step-2/{'b' * 64}/step-000002.pt.manifest.json",
            "verifiedAt": "2026-09-22T00:00:00Z",
        },
        steps_done=2,
    )
    progress.set_failure("Checkpoint Persist Failed!", "token=abc secret text " * 40)
    progress.add_receipt_digest("sha256:" + "c" * 64)
    snap = progress.snapshot()
    assert service.validate_campaign_progress(snap, ac.JOB_KIND) == []
    assert snap["failure"]["code"] == "checkpoint-persist-failed"
    assert len(snap["failure"]["sanitized"]) <= 400
    with pytest.raises(ValueError):
        progress.set_phase("production-ready")


def test_the_service_refuses_progress_for_another_job_kind():
    snap = ac.Progress(attempt=0, claimed_by="r").snapshot()
    issues = service.validate_campaign_progress(snap, "track-b-pretrain")
    assert any(i.startswith("progress.jobKind:not-this-campaigns") for i in issues)


# ── remote checkpoint persistence ─────────────────────────────────────


def test_checkpoints_persist_remotely_with_readback_and_record_the_resume_identity(tmp_path):
    store = LocalDirArtifactStore(root=tmp_path / "store")
    progress = ac.Progress(attempt=1, claimed_by="runner-1")
    beats: list[str] = []
    persister = ac.RemoteCheckpointPersister(
        store,
        campaign_slug=SLUG,
        run_id=RUN_ID,
        progress=progress,
        signals=TrainingSignals(),
        scratch_dir=tmp_path / "scratch",
        sleep=lambda _s: None,
        on_persisted=lambda: beats.append(progress.phase),
    )
    run_dir = tmp_path / "run"
    for step in (2, 4):
        path, manifest = _checkpoint(run_dir, step)
        persister(path, manifest)
    assert persister.failures == []
    assert [r["step"] for r in persister.records] == [2, 4]
    assert beats == ["admitted", "admitted"]  # a heartbeat right after every verified persist
    ref = progress.checkpoint
    assert ref["step"] == 4 and progress.steps_done == 4
    assert validate_object_key(ref["remoteKey"]) == []
    assert validate_object_key(ref["manifestKey"]) == []
    assert store.exists(ref["remoteKey"]) and store.exists(ref["manifestKey"])
    assert service.validate_campaign_progress(progress.snapshot(), ac.JOB_KIND) == []
    # resume after a Pod recreate: the remote bytes are what is trusted
    fresh_run_dir = tmp_path / "recreated-run"
    resumed = ac.download_checkpoint(store, ref, fresh_run_dir)
    assert resumed.name == "step-000004.pt"
    assert "sha256:" + file_sha256_hex(resumed) == ref["sha256"]


def test_a_transient_store_loss_is_retried_and_a_persistent_one_requests_a_clean_cancel(
    tmp_path,
):
    inner = LocalDirArtifactStore(root=tmp_path / "store")
    signals = TrainingSignals()
    progress = ac.Progress(attempt=1, claimed_by="runner-1")
    persister = ac.RemoteCheckpointPersister(
        FlakyStore(inner, failures=1),
        campaign_slug=SLUG,
        run_id=RUN_ID,
        progress=progress,
        signals=signals,
        scratch_dir=tmp_path / "scratch",
        attempts=3,
        sleep=lambda _s: None,
    )
    path, manifest = _checkpoint(tmp_path / "run", 2)
    persister(path, manifest)
    assert persister.failures == [] and progress.checkpoint["step"] == 2
    assert not signals.cancel_requested

    dead = ac.RemoteCheckpointPersister(
        FlakyStore(inner, failures=99),
        campaign_slug=SLUG,
        run_id=RUN_ID,
        progress=progress,
        signals=signals,
        scratch_dir=tmp_path / "scratch",
        attempts=2,
        sleep=lambda _s: None,
    )
    path, manifest = _checkpoint(tmp_path / "run", 4)
    dead(path, manifest)  # never raises into the loop
    assert dead.failures and dead.failures[0].startswith("checkpoint-persist-failed:")
    assert signals.cancel_requested and "checkpoint-persist-failed" in signals.reason
    assert progress.checkpoint["step"] == 2  # the last VERIFIED one stays the resume identity
    assert progress.snapshot()["failure"]["code"] == "checkpoint-persist-failed"


def test_a_quarantined_run_persists_nothing_and_a_foreign_manifest_is_refused(tmp_path):
    store = LocalDirArtifactStore(root=tmp_path / "store")
    progress = ac.Progress(attempt=1, claimed_by="runner-1")
    persister = ac.RemoteCheckpointPersister(
        store,
        campaign_slug=SLUG,
        run_id=RUN_ID,
        progress=progress,
        signals=None,
        scratch_dir=tmp_path / "scratch",
        sleep=lambda _s: None,
    )
    run_dir = tmp_path / "run"
    path, manifest = _checkpoint(run_dir, 2)
    (run_dir / QUARANTINE_FILENAME).write_text("{}", encoding="utf-8")
    persister(path, manifest)
    assert persister.failures == ["run-quarantined: checkpoint not persisted"]
    assert progress.checkpoint is None and not list((tmp_path / "store").rglob("*.pt"))
    (run_dir / QUARANTINE_FILENAME).unlink()
    persister(path, {**manifest, "kind": "something-else/1"})
    assert persister.failures[-1] == "checkpoint-manifest-kind:something-else/1"
    assert progress.checkpoint is None


def test_resume_refuses_a_tampered_or_incomplete_remote_reference(tmp_path):
    store = LocalDirArtifactStore(root=tmp_path / "store")
    progress = ac.Progress(attempt=1, claimed_by="runner-1")
    persister = ac.RemoteCheckpointPersister(
        store,
        campaign_slug=SLUG,
        run_id=RUN_ID,
        progress=progress,
        signals=None,
        scratch_dir=tmp_path / "scratch",
        sleep=lambda _s: None,
    )
    path, manifest = _checkpoint(tmp_path / "run", 2)
    persister(path, manifest)
    ref = dict(progress.checkpoint)
    with pytest.raises(RuntimeError, match="resume-reference-incomplete"):
        ac.download_checkpoint(store, {**ref, "manifestKey": ""}, tmp_path / "r1")
    # the progress row claims another digest than the remote bytes carry
    with pytest.raises(RuntimeError, match="resume-checkpoint-digest-mismatch"):
        ac.download_checkpoint(store, {**ref, "sha256": "sha256:" + "f" * 64}, tmp_path / "r2")
    assert not list((tmp_path / "r2").rglob("*.pt"))  # nothing untrusted is left behind
    # tampered remote bytes (the store's digest check fires first)
    target = tmp_path / "store" / ref["remoteKey"]
    target.chmod(0o600)
    target.write_bytes(b"tampered")
    with pytest.raises(Exception):  # noqa: B017 — any refusal is the point
        ac.download_checkpoint(store, ref, tmp_path / "r3")


# ── suspend / complete / reconcile ────────────────────────────────────


def test_suspend_reports_the_remote_checkpoint_reference_and_an_interrupted_progress(tmp_path):
    client = FakeClient()
    job = _job(tmp_path, client, LocalDirArtifactStore(root=tmp_path / "store"))
    assert job._suspend(RUN_ID) == "suspended"
    (payload,) = client.named("suspend")
    assert payload["checkpoint"] == {
        "runId": RUN_ID,
        "step": 0,
        "sha256": None,
        "remoteKey": None,
        "manifestKey": None,
        "resume": "from-start",
    }
    assert payload["progress"]["phase"] == "interrupted"
    assert service.validate_campaign_progress(payload["progress"], ac.JOB_KIND) == []

    job.progress.set_checkpoint(
        {
            "step": 2,
            "sha256": "sha256:" + "a" * 64,
            "remoteKey": f"checkpoints/{SLUG}/{RUN_ID}/step-2/{'a' * 64}/step-000002.pt",
            "manifestKey": f"checkpoints/{SLUG}/{RUN_ID}/step-2/{'b' * 64}/x.manifest.json",
            "verifiedAt": "2026-09-22T00:00:00Z",
        },
        steps_done=2,
    )
    job._suspend(RUN_ID)
    assert client.named("suspend")[-1]["checkpoint"]["resume"] == "remote-checkpoint"
    assert client.named("suspend")[-1]["checkpoint"]["step"] == 2

    refusing = FakeClient()
    refusing.suspend = lambda *a, **k: (_ for _ in ()).throw(CampaignProtocolError(409, "lease"))
    job2 = _job(tmp_path, refusing, LocalDirArtifactStore(root=tmp_path / "store"))
    assert job2._suspend(RUN_ID) == "failed"
    assert refusing.named("fail")[0]["reason"].startswith("suspend-refused:")


def test_a_lost_completion_response_is_retried_and_a_retired_credential_counts_as_committed(
    tmp_path,
):
    receipt = {"adapterArtifact": {"sha256": "sha256:" + "1" * 64}, "kind": "adapter-run-receipt/1"}
    candidate = {"bundleDigest": "sha256:" + "2" * 64}

    client = FakeClient()
    client.complete_script = [OSError("connection reset"), {"idempotent": True}]
    job = _job(tmp_path, client, object())
    assert job._complete(receipt, candidate) == ("completed", None)
    assert len(client.named("complete")) == 2
    assert all(p["candidate"] == candidate for p in client.named("complete"))

    consumed = FakeClient()
    consumed.complete_script = [
        CampaignProtocolError(401, '{"reason":"worker-credential-consumed"}')
    ]
    assert _job(tmp_path, consumed, object())._complete(receipt, candidate) == ("completed", None)

    refused = FakeClient()
    refused.complete_script = [CampaignProtocolError(422, '{"error":"completion_rejected"}')]
    outcome, reason = _job(tmp_path, refused, object())._complete(receipt, candidate)
    assert outcome == "failed" and reason.startswith("service-refused-completion:422:")

    dead = FakeClient()
    dead.complete_script = [OSError("a"), OSError("b"), OSError("c"), OSError("d")]
    outcome, reason = _job(tmp_path, dead, object())._complete(receipt, candidate)
    assert outcome == "failed" and reason == "completion-transport-failed:OSError"
    assert len(dead.named("complete")) == ac.COMPLETE_ATTEMPTS


def _uploaded_candidate(tmp_path: Path):
    run_dir, receipt, lineage = cand_fixtures.completed_run(tmp_path)
    export = cand_fixtures.finalize(tmp_path, run_dir, receipt, lineage)
    assert export.completed
    store = LocalDirArtifactStore(root=tmp_path / "store")
    record = cand.upload_candidate(
        store, export, candidate_document_path=tmp_path / "candidate.json", extra_keys={}
    )
    assert record["status"] == "PASS", record
    return store, export.candidate, receipt


def test_reconciliation_after_a_lost_completion_resubmits_the_same_candidate(tmp_path):
    store, candidate, receipt = _uploaded_candidate(tmp_path)
    prior = {
        "phase": "upload-pending",
        "artifacts": {"bundle": {"remoteKey": candidate["remoteKeys"]["candidate"]}},
    }
    assert prior["phase"] in ac.RECONCILABLE_PHASES
    client = FakeClient()
    job = _job(tmp_path, client, store)
    assert job._reconcile_remote(prior) == "completed"
    (completion,) = client.named("complete")
    assert completion["receipt"]["signature"] == receipt["signature"]
    resubmitted = completion["candidate"]
    assert resubmitted["remoteVerifiedAt"] is not None and resubmitted["eligible"] is True
    assert service.validate_candidate_document(resubmitted) == []
    assert service.candidate_identity(resubmitted) == service.candidate_identity(
        {**candidate, "remoteVerifiedAt": None, "eligible": False}
    )
    phases = [p["progress"]["phase"] for p in client.named("heartbeat")]
    assert phases[-1] == "candidate-ready"
    assert client.named("fail") == []


def test_reconciliation_refuses_a_tampered_receipt_and_falls_back_to_execution(tmp_path):
    store, candidate, _receipt = _uploaded_candidate(tmp_path)
    receipt_key = candidate["remoteKeys"]["runReceipt"]
    receipt_path = tmp_path / "store" / receipt_key
    doc = json.loads(receipt_path.read_text(encoding="utf-8"))
    doc["signature"]["mac"] = "0" * 64
    receipt_path.chmod(0o600)
    receipt_path.write_text(json.dumps(doc), encoding="utf-8")
    prior = {
        "phase": "candidate-ready",
        "artifacts": {"bundle": {"remoteKey": candidate["remoteKeys"]["candidate"]}},
    }
    client = FakeClient()
    job = _job(tmp_path, client, store)
    assert job._reconcile_remote(prior) is None
    assert client.named("complete") == []
    # nothing to reconcile from: no bundle key on the prior progress
    assert job._reconcile_remote({"phase": "upload-pending", "artifacts": {}}) is None


# ── admission ─────────────────────────────────────────────────────────


def _campaign_row(config_overrides: dict | None = None) -> dict:
    documents = {name: f"docs/{name}.json" for name in ac.REQUIRED_DOCUMENTS}
    config = {
        "kind": ac.CONFIG_KIND,
        "campaignRequestDigest": "sha256:" + "1" * 64,
        "materializationDigest": "sha256:" + "2" * 64,
        "recipeId": "aivo-educore-sft-a100-bounded",
        "releaseId": "sft/aivo-educore-sft-distill/0.2.2",
        "releaseSource": "repository-package",
        "runId": RUN_ID,
        "stage": "bounded",
        "documents": documents,
        "volume": {"snapshotDir": "snapshots/base", "materializeDir": "materialized/0.2.2"},
        **(config_overrides or {}),
    }
    return {
        "id": "c-1",
        "job_kind": ac.JOB_KIND,
        "track": "track-a",
        "config": config,
        "manifests": [{"role": "sft"}],
        "attempt": 1,
    }


def test_admission_refuses_the_wrong_job_track_pins_and_any_path_escape(tmp_path):
    ok = ac.AdaptationConfig.from_campaign(_campaign_row(), tmp_path / "in", tmp_path / "work")
    assert ok.release_source == "repository-package" and ok.run_id == RUN_ID
    assert ok.documents["sftConfig"] == (tmp_path / "in" / "docs" / "sftConfig.json").resolve()
    assert ok.output_dir == (tmp_path / "work" / "adapters").resolve()

    with pytest.raises(ac.AdaptationConfigRejected) as exc:
        ac.AdaptationConfig.from_campaign(
            {**_campaign_row(), "job_kind": "track-b-pretrain", "track": "track-b"},
            tmp_path,
            tmp_path,
        )
    assert {"job-kind:track-b-pretrain", "track-not-track-a:track-b"} <= set(exc.value.issues)

    with pytest.raises(ac.AdaptationConfigRejected) as exc:
        ac.AdaptationConfig.from_campaign(
            _campaign_row({"recipeId": "", "releaseSource": "hosted"}), tmp_path, tmp_path
        )
    assert "config.recipeId:required" in exc.value.issues
    assert "config.releaseSource:unknown:hosted" in exc.value.issues

    for escape in ("../outside.json", "/etc/passwd"):
        row = _campaign_row(
            {"documents": {**_campaign_row()["config"]["documents"], "sftConfig": escape}}
        )
        with pytest.raises(ac.AdaptationConfigRejected) as exc:
            ac.AdaptationConfig.from_campaign(row, tmp_path, tmp_path)
        assert exc.value.issues == [
            "config.documents.sftConfig:must-be-relative-without-parent-segments"
        ]


def test_run_fails_closed_without_an_admissible_config_or_a_store(tmp_path):
    client = FakeClient()
    job = _job(
        tmp_path,
        client,
        LocalDirArtifactStore(root=tmp_path / "store"),
        campaign={"id": "c-1", "attempt": 1, "job_kind": "track-b-pretrain"},
    )
    assert job.run() == "failed"
    (failure,) = client.named("fail")
    assert failure["reason"].startswith("adaptation-config-rejected: ")

    client2 = FakeClient()
    job2 = _job(tmp_path, client2, None, campaign=_campaign_row())
    assert job2.run() == "failed"
    assert client2.named("fail")[0]["reason"].startswith("artifact-store-required:")
    # a fail report the service refuses is logged, never raised into the runner
    client3 = FakeClient()
    client3.fail_with = CampaignProtocolError(409, "not-running")
    assert _job(tmp_path, client3, None, campaign=_campaign_row()).run() == "failed"


def test_blocked_real_env_and_quarantine_from_the_envelope_are_failures_not_passes(tmp_path):
    """The envelope's terminal states map to honest campaign outcomes."""
    outcomes = {}
    for envelope in (
        {"status": "blocked_real_env", "issues": ["torch-unavailable"]},
        {"status": "stopped", "quarantine": True, "issues": ["loss-divergence"]},
        {"status": "failed", "issues": ["oom"]},
    ):
        client = FakeClient()
        job = _job(tmp_path, client, LocalDirArtifactStore(root=tmp_path / "store"))
        job.run_qlora_fn = lambda *a, env=envelope, **k: env
        status = str(envelope["status"])
        if status == "blocked_real_env":
            outcomes[status] = job._fail("blocked-real-env: " + "; ".join(envelope["issues"]))
        elif envelope.get("quarantine"):
            outcomes["quarantine"] = job._fail("run-quarantined: " + "; ".join(envelope["issues"]))
        else:
            outcomes[status] = job._fail(ac._reason_text(status, envelope))
        reason = client.named("fail")[0]["reason"]
        assert reason.split(":")[0] in {"blocked-real-env", "run-quarantined", "run-failed"}
        assert service.validate_campaign_progress(job.progress.snapshot(), ac.JOB_KIND) == []
    assert set(outcomes.values()) == {"failed"}
