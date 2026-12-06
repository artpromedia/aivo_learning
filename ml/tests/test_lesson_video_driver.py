import base64
import hashlib
from io import BytesIO

import pytest
from PIL import Image

from evals.lesson_video.case_set import build_suite
from evals.lesson_video.driver import (
    _guard_rows,
    _request_with_keyframe,
    _save_artifact,
    _worker_url,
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
