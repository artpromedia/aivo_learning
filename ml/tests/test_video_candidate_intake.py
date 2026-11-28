"""Tests for aivo-video clip model candidate intake (ml/model-stack-candidates/video/)."""

from __future__ import annotations

import copy
import json
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
ML_SRC = REPO_ROOT / "ml" / "src"
if str(ML_SRC) not in sys.path:
    sys.path.insert(0, str(ML_SRC))

from aivo_ml.acquisition.hardware_profiles import MODEL_STACK_HARDWARE_PROFILES  # noqa: E402
from aivo_ml.acquisition.video_candidate_intake import (  # noqa: E402
    VIDEO_HARDWARE_PROFILES,
    validate_video_candidate_directory,
    validate_video_candidate_record,
)

VIDEO_DIR = REPO_ROOT / "ml" / "model-stack-candidates" / "video"
DIGEST = "sha256:" + "a" * 64
SHA40 = "b" * 40


def _load(slug: str) -> dict:
    return json.loads((VIDEO_DIR / f"{slug}.json").read_text(encoding="utf-8"))


def test_committed_video_candidates_validate_with_one_primary_and_one_fallback():
    report = validate_video_candidate_directory(VIDEO_DIR)
    assert report["valid"] is True, report["issues"]
    ranks = {
        r["candidateSlug"]: (r["selectionRank"], r["licenseScreen"]) for r in report["records"]
    }
    assert ranks["wan-video"] == ("primary", "eligible")
    assert ranks["longcat-video"] == ("fallback", "eligible")
    assert ranks["hunyuan-video"] == ("not_selected", "excluded")
    assert ranks["ltx-video"] == ("watch", "restricted")


def test_primary_is_wan22_a14b_with_the_4_step_lora_and_no_mislabelled_artifact():
    wan = _load("wan-video")
    assert wan["modelRef"] == "hf:Wan-AI/Wan2.2-I2V-A14B"
    ids = {a["artifactId"] for a in wan["artifacts"]}
    assert {"wan2.2-i2v-a14b-bf16", "wan2.2-t2v-a14b-bf16", "wan2.2-ti2v-5b-bf16"} <= ids
    assert "wan2.2-ti2v-14b-bf16-safetensors" not in ids  # TI2V is 5B; the old label was wrong
    lora = next(a for a in wan["artifacts"] if a["artifactKind"] == "distillation_lora")
    assert lora["baseArtifactId"] in ids
    assert wan["weightLicenseRecord"]["licenseId"] == "Apache-2.0"


def test_nothing_is_pinned_or_serving_yet():
    for path in VIDEO_DIR.glob("*.json"):
        doc = json.loads(path.read_text(encoding="utf-8"))
        assert doc["sourceRevision"] is None, path.name
        assert doc["learnerServingAliases"] == [], path.name
        assert doc["weightLicenseRecord"]["reviewed"] is False, path.name
        assert doc["licenseScreen"]["isLegalReview"] is False, path.name
        # Pinned execution must still be refused today.
        assert "unpinned-sourceRevision" in validate_video_candidate_record(
            doc, require_pinned_for_execution=True
        )


def test_video_profiles_never_overlap_the_vllm_profiles():
    assert not set(VIDEO_HARDWARE_PROFILES) & set(MODEL_STACK_HARDWARE_PROFILES)
    assert all(p.runtime == "diffusers" for p in VIDEO_HARDWARE_PROFILES.values())


def test_license_screen_fails_closed():
    hunyuan = _load("hunyuan-video")
    revived = copy.deepcopy(hunyuan)
    revived["admissionClass"] = "challenger_pending_acquisition"
    revived["selectionRank"] = "primary"
    issues = validate_video_candidate_record(revived)
    assert "license-excluded-candidate-must-be-rejected" in issues
    assert "license-excluded-candidate-cannot-be-selected" in issues

    wan = _load("wan-video")
    lying = copy.deepcopy(wan)
    lying["licenseScreen"]["territoriesExcluded"] = ["UK"]
    assert (
        "licenseScreen-eligible-but-excludes-a-served-territory"
        in validate_video_candidate_record(lying)
    )

    screen_as_review = copy.deepcopy(wan)
    screen_as_review["licenseScreen"]["isLegalReview"] = True
    assert "licenseScreen-must-declare-isLegalReview-false" in validate_video_candidate_record(
        screen_as_review
    )


def test_serving_alias_requires_legal_review_pin_and_eligible_screen():
    wan = _load("wan-video")
    bound = copy.deepcopy(wan)
    bound["learnerServingAliases"] = ["aivo-video"]
    issues = validate_video_candidate_record(bound)
    assert "serving-alias-requires-completed-legal-review" in issues
    assert "serving-alias-requires-pinned-sourceRevision" in issues

    ready = copy.deepcopy(bound)
    ready["sourceRevision"] = SHA40
    ready["weightLicenseRecord"].update({"reviewed": True, "licenseTextDigest": DIGEST})
    for art in ready["artifacts"]:
        art.update({"weightsDigest": DIGEST, "runtimeImageDigest": DIGEST})
    assert validate_video_candidate_record(ready, require_pinned_for_execution=True) == []


def test_clip_policy_and_profile_compatibility_are_enforced():
    wan = _load("wan-video")
    bad = copy.deepcopy(wan)
    bad["clipPolicyBounds"]["generationTrigger"] = "on_demand_per_learner"
    bad["clipPolicyBounds"]["promptSource"] = "free_text"
    bad["artifacts"][0]["hardwareProfileIds"] = ["runpod-h100-sxm-80gb-vllm-cuda"]
    issues = validate_video_candidate_record(bad)
    assert "clips-must-be-generated-ahead-of-time-for-the-reserve" in issues
    assert "clip-prompts-must-be-lesson-script-derived" in issues
    assert any("unknown-video-hardwareProfileId" in i for i in issues)


def test_directory_requires_exactly_one_primary(tmp_path):
    for slug in ("wan-video", "longcat-video"):
        doc = _load(slug)
        doc["selectionRank"] = "primary"
        (tmp_path / f"{slug}.json").write_text(json.dumps(doc), encoding="utf-8")
    report = validate_video_candidate_directory(tmp_path)
    assert report["valid"] is False
    assert any("exactly-one-primary-required" in i for i in report["issues"]["<directory>"])


def test_cli_validate_video_exits_zero_on_committed_records():
    proc = subprocess.run(
        [
            sys.executable,
            str(REPO_ROOT / "ml" / "scripts" / "model_stack_intake.py"),
            "validate-video",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert json.loads(proc.stdout)["valid"] is True
