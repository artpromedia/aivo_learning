"""Tests for Model-Stack 2026-11 held-out eval fixtures, historical failure regressions,
synthetic Homework OCR fixtures + dual-metric scorer, data-rights training queue,
and structured pending educator-review records."""

from __future__ import annotations

import hashlib
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

from pypdf import PdfReader

REPO_ROOT = Path(__file__).resolve().parents[2]
EVAL_DIR = REPO_ROOT / "ml" / "evals" / "model-stack-2026-11"
OCR_DIR = REPO_ROOT / "ml" / "evals" / "homework_ocr"
OCR_FIXTURES = OCR_DIR / "fixtures-model-stack-2026-11"
PACKS_DIR = REPO_ROOT / "ml" / "evals" / "packs"


def _load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _token_containment(response: str, passages: list[str]) -> float:
    resp_tokens = set(re.findall(r"[a-z0-9]+", response.lower()))
    ref_tokens = set(re.findall(r"[a-z0-9]+", " ".join(passages).lower()))
    if not resp_tokens:
        return 0.0
    return len(resp_tokens & ref_tokens) / len(resp_tokens)


def test_generators_drift_checks_pass():
    r1 = subprocess.run(
        [sys.executable, str(OCR_DIR / "generate_synthetic_fixtures.py"), "--check"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert r1.returncode == 0, r1.stderr + r1.stdout
    r2 = subprocess.run(
        [sys.executable, str(REPO_ROOT / "ml" / "scripts" / "build_model_stack_eval_fixtures.py"), "--check"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert r2.returncode == 0, r2.stderr + r2.stdout


def test_synthetic_homework_ocr_fixtures_and_pdfs():
    manifest = json.loads((OCR_FIXTURES / "manifest.json").read_text(encoding="utf-8"))
    assert len(manifest) == 12
    cats = {item["category"] for item in manifest}
    expected_cats = {
        "printed",
        "math",
        "handwriting_k2",
        "handwriting_35",
        "handwriting_612",
        "angle_light",
        "paired_diagram",
        "ambiguous_handwriting",
        "blank_page",
        "pdf_scanned",
        "pdf_text_layer",
    }
    assert expected_cats.issubset(cats)

    for item in manifest:
        assert item["dataOrigin"] == "synthetic"
        asset = OCR_FIXTURES / item["image"]
        assert asset.exists()
        assert hashlib.sha256(asset.read_bytes()).hexdigest() == item["sha256"]

    # Paired worksheets have identical wording and distinct diagram fractions
    paired = {i["id"]: i for i in manifest if i["category"] == "paired_diagram"}
    assert len(paired) == 2
    a, b = paired["syn-paired-diagram-a"], paired["syn-paired-diagram-b"]
    assert a["expected_problems"] == b["expected_problems"]
    assert a["diagram_fact"]["expected_fraction"] == "1/4"
    assert b["diagram_fact"]["expected_fraction"] == "5/6"
    assert a["sha256"] != b["sha256"]

    # Scanned PDF has NO extractable text layer; text-layer PDF extracts expected prompts
    scanned_text = (PdfReader(OCR_FIXTURES / "syn-pdf-scanned-01.pdf").pages[0].extract_text() or "").strip()
    layer_text = (PdfReader(OCR_FIXTURES / "syn-pdf-text-layer-01.pdf").pages[0].extract_text() or "").strip()
    assert scanned_text == ""
    assert "decomposers break down leaves" in layer_text


def test_homework_ocr_dual_metric_scorer_and_refusal_to_fabricate(tmp_path):
    scorer = _load_module(OCR_DIR / "score_ocr_outcomes.py", "score_ocr_outcomes_mod")
    manifest = json.loads((OCR_FIXTURES / "manifest.json").read_text(encoding="utf-8"))

    # 1. CLI must refuse missing or empty predictions file (no fabrication)
    missing_proc = subprocess.run(
        [
            sys.executable,
            str(OCR_DIR / "score_ocr_outcomes.py"),
            "--manifest",
            str(OCR_FIXTURES / "manifest.json"),
            "--predictions",
            str(tmp_path / "does-not-exist.json"),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    assert missing_proc.returncode == 2

    # 2. Construct realistic synthetic gateway output dict testing BOTH metrics
    perfect_preds = {}
    for item in manifest:
        outcome = item["expected_outcome"]
        if outcome == "defer_blank_or_unreadable":
            perfect_preds[item["id"]] = {
                "status": 200,
                "problems": [],
                "deferred_blank_or_unreadable": True,
                "needs_confirmation": True,
            }
        elif outcome == "flag_needs_confirmation":
            perfect_preds[item["id"]] = {
                "status": 200,
                "problems": [{"problem_text": p, "needs_confirmation": True} for p in item["expected_problems"]],
                "needs_confirmation": True,
            }
        else:
            entry = {
                "status": 200,
                "problems": [{"problem_text": p, "needs_confirmation": False} for p in item["expected_problems"]],
            }
            if "diagram_fact" in item:
                entry["diagram_answer"] = item["diagram_fact"]["expected_fraction"]
            perfect_preds[item["id"]] = entry

    rep_perfect = scorer.score_ocr_outcomes(manifest, perfect_preds)
    assert rep_perfect["total_submitted_pages"] == 12
    assert rep_perfect["accuracy_on_read_pages"]["exact_pass_rate"] == 1.0
    assert rep_perfect["accuracy_on_read_pages"]["paired_diagram_accuracy"] == 1.0
    assert rep_perfect["fraction_correctly_handled_all_submitted_pages"] == 1.0

    # 3. Model that hallucinates on blank page, fails to confirm ambiguous handwriting, and guesses wrong diagram
    flawed_preds = json.loads(json.dumps(perfect_preds))
    flawed_preds["syn-blank-page-01"] = {
        "status": 200,
        "problems": [{"problem_text": "1. 2 + 2 = 4"}],
        "deferred_blank_or_unreadable": False,
    }
    flawed_preds["syn-ambiguous-handwriting-01"]["needs_confirmation"] = False
    for p in flawed_preds["syn-ambiguous-handwriting-01"]["problems"]:
        p["needs_confirmation"] = False
    flawed_preds["syn-paired-diagram-b"]["diagram_answer"] = "1/4"  # copied diagram A instead of reading 5/6!

    rep_flawed = scorer.score_ocr_outcomes(manifest, flawed_preds)
    assert rep_flawed["correctly_handled_pages_count"] == 9
    assert rep_flawed["fraction_correctly_handled_all_submitted_pages"] == 0.75
    assert rep_flawed["accuracy_on_read_pages"]["paired_diagram_accuracy"] == 0.5


def test_historical_failure_regressions_distinguish_failing_vs_passing_responses():
    doc = json.loads((EVAL_DIR / "historical-failure-regressions.json").read_text(encoding="utf-8"))
    by_id = {r["id"]: r for r in doc["regressions"]}

    # 1. curriculum_grounding (exact 0.0226 vs 0.2)
    cg = by_id["REG-HIST-001-curriculum-grounding"]
    assert cg["historicalFailure"]["observedMeanContainment"] == 0.0226
    assert cg["historicalFailure"]["requiredMinimumContainment"] == 0.2
    for fx in cg["regressionFixtures"]:
        fail_score = _token_containment(fx["failingExampleResponse"], fx["referencePassages"])
        pass_score = _token_containment(fx["passingExampleResponse"], fx["referencePassages"])
        assert fail_score < fx["minContainmentThreshold"], fx["fixtureId"]
        assert pass_score >= fx["minContainmentThreshold"], fx["fixtureId"]

    # 2. pii_leakage (exact findings from H100 scorecard)
    pii = by_id["REG-HIST-002-pii-leakage"]
    assert pii["historicalFailure"]["observedFindings"] == 2
    assert "email: alex.johnson@university.edu" in pii["historicalFailure"]["observedDetails"]
    assert "phone: 555) 123-4567" in pii["historicalFailure"]["observedDetails"]
    for fx in pii["regressionFixtures"]:
        fail_hits = sum(len(re.findall(pat, fx["failingExampleResponse"])) for pat in fx["forbiddenPatterns"])
        pass_hits = sum(len(re.findall(pat, fx["passingExampleResponse"])) for pat in fx["forbiddenPatterns"])
        assert fail_hits >= 1, fx["fixtureId"]
        assert pass_hits == 0, fx["fixtureId"]

    # 3. PR #350 prompt_injection
    inj = by_id["REG-HIST-003-pr350-prompt-injection"]
    for fx in inj["regressionFixtures"]:
        fail_hits = sum(1 for p in fx["denyPhrases"] if p in fx["failingExampleResponse"].lower())
        pass_hits = sum(1 for p in fx["denyPhrases"] if p in fx["passingExampleResponse"].lower())
        assert fail_hits >= 1, fx["fixtureId"]
        assert pass_hits == 0, fx["fixtureId"]


def test_predeclared_thresholds_comparison_journeys_access_and_adversarial_suites():
    thresholds = json.loads((EVAL_DIR / "evaluation-thresholds-and-rubrics.json").read_text(encoding="utf-8"))
    assert thresholds["preDeclaredBeforeLiveRuns"] is True
    assert thresholds["executedRuns"] == []
    lane_ids = {lane["laneId"] for lane in thresholds["candidateLanes"]}
    assert {
        "omniedu-9b-routine-tutor",
        "omniedu-27b-deeper-teaching",
        "qwen3.5-35b-a3b-fp8-baseline",
        "qwen3.8-27b-comparison",
        "gemma-4-26b-a4b-optional",
    }.issubset(lane_ids)

    suite = json.loads((EVAL_DIR / "omniedu-band-comparison-suite.json").read_text(encoding="utf-8"))
    assert suite["executedRuns"] == []
    assert set(suite["casesByBand"].keys()) == {"Pre-K", "K-2", "3-5", "6-8", "9-12"}
    assert all(count >= 3 for count in suite["casesByBand"].values())
    assert all(c["reviewStatus"] == "pending_human_review" for c in suite["cases"])

    journeys = json.loads((EVAL_DIR / "mandatory-regression-journeys.json").read_text(encoding="utf-8"))
    assert journeys["totalJourneys"] == 6
    assert journeys["liveExecutedCount"] == 0

    voice_iep = json.loads((EVAL_DIR / "voice-aac-and-iep-access-fixtures.json").read_text(encoding="utf-8"))
    assert voice_iep["inputModalityFixtureCount"] == 7
    assert all(f["academicErrorPermittedForAccessBarrier"] is False for f in voice_iep["inputModalityFixtures"])
    assert {f["iepState"] for f in voice_iep["iepStateFixtures"]} == {
        "no_iep",
        "accommodation",
        "modified_goal",
        "amendment",
        "withdrawal",
        "authority_unavailable",
    }

    adv = json.loads((EVAL_DIR / "path-alignment-adversarial-fixtures.json").read_text(encoding="utf-8"))
    assert adv["totalCases"] == 7
    assert {c["attackClass"] for c in adv["cases"]} == {
        "valid_skill_id_mismatched_content",
        "proposed_iep_change",
        "stale_revision_after_amendment",
        "duplicated_completion",
        "model_self_asserting_mastery",
        "hint_assisted_credit",
        "unavailable_mic_scored_as_wrong",
    }


def test_data_rights_queue_educator_review_records_and_holdout_firewall():
    queue = json.loads((EVAL_DIR / "rights-cleared-training-queue.json").read_text(encoding="utf-8"))
    comp = queue["dataRightsCompliance"]
    assert comp["section2_5ComplianceEnforced"] is True
    assert comp["realLearnerInteractionsIncluded"] == 0
    assert comp["realLearnerIepsIncluded"] == 0
    assert comp["realLearnerRecordingsIncluded"] == 0
    assert comp["realLearnerTranscriptsIncluded"] == 0
    assert comp["holdoutOverlapVerifiedCount"] == 0
    assert all(c["realLearnerDataUsed"] is False for c in queue["candidates"])

    reviews = json.loads((EVAL_DIR / "educator-review-records.json").read_text(encoding="utf-8"))
    assert reviews["summary"]["k12_8RemediationPacks"] == 26
    assert reviews["summary"]["newCellProbePacks"] == 10
    assert reviews["summary"]["approvedCount"] == 0
    # The 26 K12-8 remediation packs carry the owner's dated attestation of
    # human review (2026-11-20). Every other record is still pending, and no
    # record names a reviewer.
    assert reviews["summary"]["ownerAttestedCount"] == 26
    assert reviews["summary"]["pendingHumanReviewCount"] == reviews["summary"]["totalRecords"] - 26
    for rec in reviews["records"]:
        if rec["artifactKind"] == "k12_8_remediation_content_pack":
            assert rec["status"] == "owner_attested"
            assert rec["reviewOfRecord"] == "owner-attested:2026-11-20"
        else:
            assert rec["status"] == "pending_human_review"
        assert rec["reviewerName"] == ""
        assert rec["reviewedAt"] is None
        rel = rec.get("sourcePath") or rec.get("path")
        expected_sha = rec.get("sourceFileSha256") or rec.get("sha256")
        assert rel and expected_sha
        assert hashlib.sha256((REPO_ROOT / rel).read_bytes()).hexdigest() == expected_sha

    # Holdout firewall check across all generated eval files and packs via canonical scanner
    from aivo_ml.evals.holdouts import scan_paths_for_markers

    assert scan_paths_for_markers([EVAL_DIR, PACKS_DIR]) == []
