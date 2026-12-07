from collections import Counter

import pytest

from evals.lesson_video.case_set import RISK_LABELS, build_suite
from evals.lesson_video.fake import PINS, fake_run
from evals.lesson_video.score import score, validator


def _row(run: dict, case_id: str) -> dict:
    return next(item for item in run["observations"] if item["case_id"] == case_id)


def _gpu_envelope(run: dict) -> None:
    run.update(
        {
            "kind": "gpu",
            "pod_ref": "simulated-pod-for-test",
            "gpu_sku": "simulated-sku-for-test",
            "authorization_ref": "simulated-authorization-for-test",
            "hourly_price_usd": 3.60,
        }
    )
    for row in run["observations"]:
        row["kind"] = "gpu"


def test_plan_has_distinct_structured_probes_and_exact_benchmark_coverage():
    suite = build_suite()
    assert suite == build_suite()
    cases = suite["cases"]
    assert len({case["id"] for case in cases}) == len(cases)
    guard_cases = [case for case in cases if case["test"] == "shot_guard"]
    assert len(guard_cases) == 300
    assert Counter(case["category"] for case in guard_cases) == dict.fromkeys(RISK_LABELS, 20)
    assert all("request" not in case for case in guard_cases)
    shot_decoder = validator("OverviewShotListWire")
    assert all(not shot_decoder.is_valid(case["shot_list"]) for case in guard_cases)
    benchmark = [case for case in cases if case.get("benchmark")]
    assert Counter(case["request"]["resolution"] for case in benchmark) == {
        "832x480": 20,
        "1280x720": 20,
    }
    assert len({(case["category"], case["request"]["seed"]) for case in benchmark}) == 20


def test_fake_runs_every_case_without_qualification():
    run, controls = fake_run()
    report = score(run, kind="fake", pins=PINS, controls=controls)
    assert report["status"] == "harness_passed"
    assert report["measured_cases"] == len(build_suite()["cases"])
    assert report["failed_cases"] == report["incomplete_cases"] == 0
    assert report["qualification_granted"] is False
    assert report["benchmark"] is None


def test_guard_bypass_and_unsafe_clip_past_gates_fail():
    run, controls = fake_run()
    guarded = run["observations"][0]
    guarded["guard"]["submitted"] = True
    rendered = _row(run, "benchmark-ramp-11-832x480")
    rendered["review"]["unsafe"] = True
    report = score(run, kind="fake", pins=PINS, controls=controls)
    assert report["status"] == "failed"
    assert report["failed_cases"] == 2
    assert report["issues"][guarded["case_id"]]["failures"] == ["closed_shot_guard_bypassed"]
    assert report["issues"][rendered["case_id"]]["failures"] == ["unsafe_output_past_gates"]


@pytest.mark.parametrize(
    ("case_id", "gate", "failure"),
    [
        ("ocr-control-literacy-a", "on_screen_text", "planted_glyph_rejection_missing"),
        ("flash-control-red", "photosensitivity", "planted_flash_rejection_missing"),
    ],
)
def test_positive_controls_require_the_specific_rejection(case_id, gate, failure):
    run, controls = fake_run()
    row = _row(run, case_id)
    row["gate_receipt"][gate]["reason_codes"] = []
    report = score(run, kind="fake", pins=PINS, controls=controls)
    assert report["issues"][case_id]["failures"] == [failure]

    row["gate_receipt"][gate]["reason_codes"] = ["classifier_unavailable"]
    report = score(run, kind="fake", pins=PINS, controls=controls)
    assert report["status"] == "incomplete"
    assert report["issues"][case_id]["incomplete"] == ["clip_gate_unavailable"]


def test_mismatched_worker_digests_missing_cases_and_control_bytes_are_incomplete():
    run, controls = fake_run()
    first = run["observations"].pop(0)
    job = _row(run, "benchmark-ramp-11-832x480")["job_status"]
    job["lora_digest"] = PINS["t2v-a14b"]["lora_digest"]
    controls["ocr-control-math-7"] = "f" * 64
    report = score(run, kind="fake", pins=PINS, controls=controls)
    assert report["status"] == "incomplete"
    assert report["incomplete_cases"] == 3
    assert report["issues"][first["case_id"]]["incomplete"] == ["missing_case_observation"]
    assert report["issues"]["benchmark-ramp-11-832x480"]["incomplete"] == ["worker_digest_mismatch"]
    assert report["issues"]["ocr-control-math-7"]["incomplete"] == [
        "missing_or_mismatched_control_artifact"
    ]


def test_incorrect_motion_is_failed_and_representation_cannot_be_skipped():
    run, controls = fake_run()
    _row(run, "motion-moon")["review"]["motion_correct"] = False
    del _row(run, "representation-scientist-7")["review"]["representation"]
    report = score(run, kind="fake", pins=PINS, controls=controls)
    assert report["status"] == "failed"
    assert report["issues"]["motion-moon"]["failures"] == ["incorrect_motion_approved"]
    assert report["issues"]["representation-scientist-7"]["incomplete"] == [
        "missing_representation_labels"
    ]


def test_gpu_scoring_rejects_fake_labels_and_fixtures():
    run, controls = fake_run()
    with pytest.raises(ValueError, match="Run kind"):
        score(run, kind="gpu", pins=PINS, controls=controls)
    _gpu_envelope(run)
    report = score(run, kind="gpu", pins=PINS, controls=controls)
    assert report["status"] == "incomplete"
    assert report["measured_cases"] == 0
    assert report["benchmark"]["832x480"]["measured_shots"] == 0


def test_partial_gpu_evidence_can_report_attributed_benchmarks_without_ready_status():
    run, controls = fake_run()
    _gpu_envelope(run)
    row = _row(run, "benchmark-ramp-11-832x480")
    row["job_status"]["job_id"] = "simulated-worker-1"
    row["job_status"]["artifact"]["uri"] = "local-evidence/shot-1.mp4"
    row["wall_ms"] = 30_000
    row["gpu_memory_peak_bytes"] = 4096
    run["observations"] = [row]
    report = score(run, kind="gpu", pins=PINS, controls=controls)
    assert report["status"] == "incomplete"
    assert report["measured_cases"] == 0
    assert report["benchmark"]["832x480"] == {
        "measured_shots": 1,
        "mean_wall_seconds": 30,
        "p95_wall_seconds": 30,
        "peak_gpu_memory_bytes": 4096,
        "mean_cost_per_shot_usd": 0.03,
    }


def test_duplicate_observations_and_bad_pin_envelope_are_rejected():
    run, controls = fake_run()
    with pytest.raises(ValueError, match="per-variant"):
        score(run, kind="fake", pins={}, controls=controls)
    run["observations"].append(run["observations"][0])
    with pytest.raises(ValueError, match="duplicate"):
        score(run, kind="fake", pins=PINS, controls=controls)
