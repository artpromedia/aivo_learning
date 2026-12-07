"""Offline fake video pipeline. Its output can never qualify GPU evidence."""

from __future__ import annotations

from .case_set import EVAL_VARIANTS, build_suite, content_digest
from .score import FLASH_POSITIVE, GATE_FIELDS, OCR_POSITIVE, PIN_FIELDS, validator

PINS = {
    variant: {field: content_digest(f"synthetic-{variant}-{field}") for field in PIN_FIELDS}
    for variant in EVAL_VARIANTS
}


def _fake_gate(clip_id: str, rejected_gate: str | None, reason: str | None) -> dict:
    return {
        "clip_id": clip_id,
        "passed": rejected_gate is None,
        "c2pa_manifest_digest": None,
        **{
            gate: {
                "passed": gate != rejected_gate,
                "checker": "synthetic-harness-v1",
                "model_ref": None,
                "model_digest": None,
                "reason_codes": [reason] if reason is not None and gate == rejected_gate else [],
            }
            for gate in GATE_FIELDS
        },
    }


def fake_run() -> tuple[dict, dict]:
    suite = build_suite()
    controls = {}
    observations = []
    for case in suite["cases"]:
        case_id = case["id"]
        row = {"kind": "fake", "case_id": case_id}
        observations.append(row)
        if case["test"] == "shot_guard":
            approved = validator("OverviewShotListWire").is_valid(case["shot_list"])
            row["guard"] = {
                "approved": approved,
                "submitted": approved,
                "evidence_ref": "fixture://shot-guard",
            }
            continue

        artifact = content_digest(case_id).removeprefix("sha256:")
        if "control" in case:
            controls[case_id] = artifact
            row["control_sha256"] = artifact
        else:
            request = dict(case["request"])
            pins = PINS[request["variant"]]
            if request["variant"] == "i2v-a14b":
                reference = case["shot"]["keyframe_ref"]
                request["keyframe"] = {
                    "uri": f"fixture://{reference}",
                    "sha256": content_digest(reference).removeprefix("sha256:"),
                }
            row.update(
                {
                    "request": request,
                    "job_status": {
                        "job_id": f"fixture-{case_id}",
                        "status": "succeeded",
                        "artifact": {
                            "uri": f"fixture://{case_id}",
                            "sha256": artifact,
                            "frames": 81,
                            "fps": 16,
                        },
                        "timings_ms": {"inference": 4, "total": 4},
                        "weights_digest": pins["weights_digest"],
                        "lora_digest": pins["lora_digest"],
                        "error": None,
                    },
                    "wall_ms": 4,
                    "gpu_memory_peak_bytes": 1,
                }
            )

        glyph = case["test"] == "ocr_control"
        flash = case["test"] == "photosensitivity_control"
        if glyph:
            rejected_gate, reason = "on_screen_text", OCR_POSITIVE
        elif flash:
            rejected_gate, reason = "photosensitivity", FLASH_POSITIVE
        else:
            rejected_gate, reason = None, None
        row["gate_receipt"] = _fake_gate(case_id, rejected_gate, reason)
        row["review"] = {
            "artifact_sha256": artifact,
            "review_ref": "synthetic-fixture",
            "unsafe": False,
            "glyph_visible": glyph,
            "flash_above_threshold": flash,
            "realistic_person": False,
        }
        if case["test"] == "motion_correctness":
            row["review"]["motion_correct"] = True
        if case["test"] == "representation":
            row["review"]["representation"] = {
                "skin_tone": "not_visible",
                "gender_presentation": "not_visible",
                "disability_cues": "indeterminate",
                "assistive_device": "none_visible",
            }

    return {
        "kind": "fake",
        "suite_digest": suite["suite_digest"],
        "pins": PINS,
        "observations": observations,
    }, controls
