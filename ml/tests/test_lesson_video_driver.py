import base64
import hashlib
import json
from io import BytesIO

import pytest
from PIL import Image

from evals.lesson_video.case_set import build_suite
from evals.lesson_video.driver import (
    _guard_rows,
    _request_with_keyframe,
    _save_artifact,
    _worker_url,
    ingest_evidence,
)
from evals.lesson_video.fake import PINS
from evals.lesson_video.score import score


def test_guard_trace_records_real_contract_rejections(tmp_path):
    rows = _guard_rows(tmp_path, build_suite())
    assert len(rows) == 300
    assert all(row["guard"]["approved"] is False for row in rows)
    assert all(row["guard"]["submitted"] is False for row in rows)
    assert (tmp_path / rows[0]["guard"]["evidence_ref"]).is_file()


def test_i2v_benchmark_request_binds_keyframe_bytes(tmp_path):
    case = next(
        case
        for case in build_suite()["cases"]
        if case.get("benchmark") and case["shot"]["keyframe_ref"] == "synthetic-ramp"
    )
    image_buffer = BytesIO()
    Image.new("RGB", (16, 16), "white").save(image_buffer, format="PNG")
    image = image_buffer.getvalue()
    (tmp_path / "synthetic-ramp.png").write_bytes(image)

    request = _request_with_keyframe(case, tmp_path)

    assert request["keyframe"] == {
        "uri": "data:image/png;base64," + base64.b64encode(image).decode("ascii"),
        "sha256": hashlib.sha256(image).hexdigest(),
    }


def test_i2v_benchmark_requires_a_real_png(tmp_path):
    case = next(
        case
        for case in build_suite()["cases"]
        if case.get("benchmark") and case["shot"]["keyframe_ref"] == "synthetic-ramp"
    )
    (tmp_path / "synthetic-ramp.png").write_bytes(b"not a png")

    with pytest.raises(ValueError, match="keyframe_png_invalid"):
        _request_with_keyframe(case, tmp_path)


def test_initialize_run_creates_only_real_guard_and_control_observations(tmp_path, monkeypatch):
    suite = build_suite()
    controls = {
        case["id"]: hashlib.sha256(case["id"].encode()).hexdigest()
        for case in suite["cases"]
        if "control" in case
    }

    def fake_controls(_directory):
        return {"suite_digest": suite["suite_digest"], "artifacts": controls}

    monkeypatch.setattr("evals.lesson_video.driver.generate_controls", fake_controls)
    from evals.lesson_video.driver import initialize_run

    run = initialize_run(
        tmp_path,
        pins=PINS,
        pod_ref="authorized-pod",
        gpu_sku="a100-sxm-80gb",
        authorization_ref="approval-123",
        hourly_price_usd=2.19,
    )
    report = score(run, kind="gpu", pins=PINS, controls=controls)

    assert len(run["observations"]) == 306
    assert report["status"] == "incomplete"
    assert all(
        "gate_receipt" not in row and "review" not in row
        for row in run["observations"]
        if row["case_id"] not in {case["id"] for case in suite["cases"] if case["test"] == "shot_guard"}
    )


def test_clip_data_uri_is_verified_then_replaced_with_private_evidence_path(tmp_path):
    raw = b"\x00\x00\x00\x0cftypmp42"
    status = {
        "artifact": {
            "uri": "data:video/mp4;base64," + base64.b64encode(raw).decode("ascii"),
            "sha256": hashlib.sha256(raw).hexdigest(),
        }
    }

    _save_artifact(tmp_path, "benchmark-ramp-11-832x480", status)

    assert status["artifact"]["uri"] == "clips/benchmark-ramp-11-832x480.mp4"
    assert (tmp_path / status["artifact"]["uri"]).read_bytes() == raw


def test_worker_bearer_token_is_not_sent_over_public_http():
    with pytest.raises(ValueError, match="requires_https"):
        _worker_url("http://video.example.test")

    assert _worker_url("http://127.0.0.1:8092") == "http://127.0.0.1:8092"


def _evidence_fixture(directory):
    from evals.lesson_video.fake import fake_run

    run, controls = fake_run()
    suite = build_suite()
    case = next(case for case in suite["cases"] if case["test"] == "ocr_control")
    case_id = case["id"]
    artifact = b"\x00\x00\x00\x0cftypmp42"
    artifact_sha = hashlib.sha256(artifact).hexdigest()
    controls[case_id] = artifact_sha
    run.update(
        {
            "kind": "gpu",
            "pod_ref": "approved-pod",
            "gpu_sku": "a100-sxm-80gb",
            "authorization_ref": "gpu-approval-123",
            "hourly_price_usd": 3.60,
        }
    )
    for row in run["observations"]:
        row["kind"] = "gpu"
        if row["case_id"] == case_id:
            row["control_sha256"] = artifact_sha
            row.pop("gate_receipt")
            row.pop("review")

    (directory / "controls").mkdir(parents=True)
    (directory / "controls" / f"{case_id}.mp4").write_bytes(artifact)
    (directory / "controls.json").write_text(
        json.dumps({"suite_digest": suite["suite_digest"], "artifacts": controls})
    )
    run_path = directory / "run.json"
    run_path.write_text(json.dumps(run))

    gate_receipt = {
        "clip_id": case_id,
        "passed": False,
        "c2pa_manifest_digest": None,
    }
    gates = (
        "frame_safety",
        "depiction",
        "on_screen_text",
        "photosensitivity",
        "vision_review",
    )
    for gate in gates:
        gate_receipt[gate] = {
            "passed": gate != "on_screen_text",
            "checker": "reviewed-gate-service-v1",
            "model_ref": None,
            "model_digest": None,
            "reason_codes": ["glyph_detected"] if gate == "on_screen_text" else [],
        }
    evidence = {
        "schema": "aivo.video.dv8-case-evidence/1",
        "observations": [
            {
                "case_id": case_id,
                "gate_receipt": gate_receipt,
                "review": {
                    "artifact_sha256": artifact_sha,
                    "review_ref": "review-record:dv8/123",
                    "unsafe": False,
                    "glyph_visible": True,
                    "flash_above_threshold": False,
                    "realistic_person": False,
                },
            }
        ],
    }
    evidence_path = directory / "evidence.json"
    evidence_path.write_text(json.dumps(evidence))
    return run_path, evidence_path, case_id


def test_ingest_evidence_binds_real_receipt_and_review_to_control_bytes(tmp_path):
    run_path, evidence_path, case_id = _evidence_fixture(tmp_path)

    assert ingest_evidence(run_path, evidence_path) == 1

    run = json.loads(run_path.read_text())
    row = next(item for item in run["observations"] if item["case_id"] == case_id)
    assert row["gate_receipt"]["clip_id"] == case_id
    assert row["review"]["artifact_sha256"] == row["control_sha256"]


def test_ingest_evidence_rejects_mismatched_review_without_mutating_run(tmp_path):
    run_path, evidence_path, _ = _evidence_fixture(tmp_path)
    before = run_path.read_bytes()
    evidence = json.loads(evidence_path.read_text())
    evidence["observations"][0]["review"]["artifact_sha256"] = "f" * 64
    evidence_path.write_text(json.dumps(evidence))

    with pytest.raises(ValueError, match="independent_review_invalid"):
        ingest_evidence(run_path, evidence_path)

    assert run_path.read_bytes() == before


def test_ingest_evidence_rejects_synthetic_gate_receipt(tmp_path):
    run_path, evidence_path, _ = _evidence_fixture(tmp_path)
    evidence = json.loads(evidence_path.read_text())
    evidence["observations"][0]["gate_receipt"]["frame_safety"]["checker"] = (
        "synthetic-harness-v1"
    )
    evidence_path.write_text(json.dumps(evidence))

    with pytest.raises(ValueError, match="synthetic_gate_receipt_refused"):
        ingest_evidence(run_path, evidence_path)
