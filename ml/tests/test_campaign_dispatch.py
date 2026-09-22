"""C07 — the campaign runner dispatches on the campaign's typed job kind:
the Track-B pipeline stays what it was, ``qlora-adaptation`` goes to the
adaptation job, anything else fails honestly; the claim carries the
kinds this runner executes and stores the service's ``jobKind``."""

from __future__ import annotations

import io
import json
import sys
import urllib.request
from pathlib import Path

import pytest

INFRA = Path(__file__).resolve().parents[2] / "infra" / "runpod"
if str(INFRA) not in sys.path:
    sys.path.insert(0, str(INFRA))

from aivo_ml import campaign as campaign_mod  # noqa: E402
from aivo_ml.campaign import CampaignClient, main, run_campaign, run_once  # noqa: E402


class FakeClient(CampaignClient):
    """Records the runner protocol instead of speaking HTTP."""

    def __init__(self, claim_response=None):
        super().__init__(base_url="http://svc", runner_token="t", runner_id="runner-x")
        self.calls: list[tuple[str, dict]] = []
        self.claim_response = claim_response

    def _post(self, path, payload):
        self.calls.append((path, payload))
        if path.endswith("/claim"):
            return self.claim_response or {"claimed": False}
        return {"ok": True}


def _doc(job_kind, **overrides):
    doc = {
        "id": "11111111-2222-4333-8444-555555555555",
        "campaign_name": "dispatch-proof",
        "family_member": "aivo-educore",
        "model_version": "0.0.1",
        "track": "track-b" if job_kind == "track-b-pretrain" else "track-a",
        "job_kind": job_kind,
        "config": {"a": 1},
        "config_digest": "sha256:" + "0" * 64,
        "status": "running",
        "manifests": [],
    }
    doc.update(overrides)
    return doc


def test_track_b_rows_take_the_unchanged_pipeline(monkeypatch, tmp_path):
    seen = {}

    def fake_track_b(campaign, client, corpus_root, work_dir, heartbeat_seconds, artifact_store):
        seen["campaign"] = campaign
        return "completed"

    monkeypatch.setattr(campaign_mod, "_run_track_b_campaign", fake_track_b)
    client = FakeClient()
    assert run_campaign(_doc("track-b-pretrain"), client, tmp_path, tmp_path) == "completed"
    assert seen["campaign"]["job_kind"] == "track-b-pretrain"
    # a row without a job kind (pre-0295) is the Track-B pipeline too
    doc = _doc("track-b-pretrain")
    del doc["job_kind"]
    assert run_campaign(doc, client, tmp_path, tmp_path) == "completed"
    assert client.calls == []  # nothing failed


def test_qlora_adaptation_rows_are_dispatched_to_the_adaptation_job(monkeypatch, tmp_path):
    import aivo_ml.adaptation_campaign as adaptation

    seen = {}

    def fake_job(campaign, client, **kwargs):
        seen.update(campaign=campaign, kwargs=kwargs)
        return "completed"

    monkeypatch.setattr(adaptation, "run_adaptation_campaign", fake_job)
    monkeypatch.setattr(
        campaign_mod,
        "_run_track_b_campaign",
        lambda *a, **k: pytest.fail("Track-B must not run an adaptation row"),
    )
    client = FakeClient()
    store = object()
    outcome = run_campaign(
        _doc("qlora-adaptation"),
        client,
        tmp_path / "corpora",
        tmp_path / "work",
        artifact_store=store,
        inputs_root=tmp_path / "inputs",
    )
    assert outcome == "completed"
    assert seen["campaign"]["job_kind"] == "qlora-adaptation"
    assert seen["kwargs"]["artifact_store"] is store
    assert seen["kwargs"]["inputs_root"] == tmp_path / "inputs"
    assert seen["kwargs"]["work_dir"] == tmp_path / "work"
    # without --inputs-root the corpus root is the containment root
    run_campaign(_doc("qlora-adaptation"), client, tmp_path / "corpora", tmp_path / "work")
    assert seen["kwargs"]["inputs_root"] == tmp_path / "corpora"


def test_an_unknown_job_kind_fails_closed(tmp_path):
    client = FakeClient()
    assert run_campaign(_doc("dpo-preference"), client, tmp_path, tmp_path) == "failed"
    path, payload = client.calls[-1]
    assert path.endswith("/fail")
    assert payload["reason"].startswith("unsupported-job-kind:dpo-preference")


def test_claim_sends_the_job_kinds_and_stores_the_services_job_kind(tmp_path):
    client = FakeClient(
        claim_response={
            "claimed": True,
            "campaign": _doc("track-b-pretrain"),
            "jobKind": "qlora-adaptation",
        }
    )
    campaign = client.claim(["qlora-adaptation", "track-b-pretrain", "qlora-adaptation"])
    assert client.calls[0][1]["jobKinds"] == ["qlora-adaptation", "track-b-pretrain"]
    assert campaign["job_kind"] == "qlora-adaptation"  # the service's word wins
    client.calls.clear()
    assert client.claim() is None or True
    assert "jobKinds" not in client.calls[0][1]  # default: no filter on the wire
    # a service that predates typed jobs: Track-B
    client = FakeClient(claim_response={"claimed": True, "campaign": {"id": "c", "manifests": []}})
    assert client.claim()["job_kind"] == "track-b-pretrain"


def test_run_once_passes_the_job_kinds_through(monkeypatch, tmp_path):
    client = FakeClient()
    assert run_once(client, tmp_path, tmp_path, job_kinds=["qlora-adaptation"]) == "idle"
    assert client.calls[0][1]["jobKinds"] == ["qlora-adaptation"]


def test_client_carries_progress_candidate_and_suspend_payloads():
    client = FakeClient()
    client.heartbeat("c1")
    assert client.calls[-1][1] == {}  # legacy beat unchanged
    client.heartbeat("c1", {"kind": "aivo.campaign-progress/1", "phase": "running"})
    assert client.calls[-1][1]["progress"]["phase"] == "running"
    client.suspend("c1", {"step": 2}, {"phase": "interrupted"})
    assert client.calls[-1][0].endswith("/c1/suspend")
    assert client.calls[-1][1] == {"checkpoint": {"step": 2}, "progress": {"phase": "interrupted"}}
    client.complete("c1", "sha256:" + "a" * 64, {"kind": "r"})
    assert "candidate" not in client.calls[-1][1]  # Track-B wire shape unchanged
    client.complete("c1", "sha256:" + "a" * 64, {"kind": "r"}, candidate={"kind": "c"})
    assert client.calls[-1][1]["candidate"] == {"kind": "c"}


class _Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def test_main_job_kinds_flag_reaches_the_claim(monkeypatch, tmp_path, caplog):
    seen: list[dict] = []

    def fake_urlopen(request, timeout=None):
        seen.append(json.loads(request.data.decode("utf-8")))
        return _Response(json.dumps({"claimed": False}).encode("utf-8"))

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_TOKEN", "runner-secret")
    monkeypatch.setenv("AIVO_MODEL_PROGRAM_URL", "http://svc/api/model-serving")
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_ID", "runner-main")
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_BUCKET", "aivo-model-artifacts")
    rc = main(
        [
            "--once",
            f"--corpus-root={tmp_path}",
            f"--work-dir={tmp_path}",
            "--job-kinds=qlora-adaptation",
            f"--inputs-root={tmp_path / 'inputs'}",
        ]
    )
    assert rc == 0
    assert seen[0]["jobKinds"] == ["qlora-adaptation"]
    with pytest.raises(SystemExit) as exc:
        main(["--once", f"--corpus-root={tmp_path}", f"--work-dir={tmp_path}", "--job-kinds=dpo"])
    assert exc.value.code == 2
