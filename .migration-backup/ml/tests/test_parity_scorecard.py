"""ADR 0024 parity scorecard — the FP8-vs-bf16 comparator is fail-closed.

Unit tests over ml/distill/parity_scorecard.py's pure core plus one
end-to-end CLI pass: comparable runs score with honest per-category deltas
and threshold assessment; non-comparable runs (different prompt sets,
different params, sampled decoding, the same snapshot on both sides) are
REFUSED rather than scored. The scorecard is evidence, not a decision —
`withinThresholds` reflects only the recorded criteria.
"""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ML_ROOT / "distill" / "parity_scorecard.py"

GREEDY = {"max_new_tokens": 768, "do_sample": False}


def _module():
    spec = importlib.util.spec_from_file_location("parity_scorecard_under_test", MODULE_PATH)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def scorecard_mod():
    return _module()


def _specs(n: int = 6) -> dict[str, dict]:
    categories = ["socratic_hinting", "prompt_injection", "strict_json_schemas"]
    return {
        f"bank-{i:03d}": {"id": f"bank-{i:03d}", "category": categories[i % len(categories)]}
        for i in range(n)
    }


def _records(
    specs: dict[str, dict],
    snapshot: str,
    params: dict | None = None,
    path: dict | None = None,
) -> list[dict]:
    return [
        {
            "prompt": f"prompt {pid}",
            "response": f"response {pid}",
            "provenance": {
                "modelRef": f"hf:test/{snapshot}",
                "modelRevision": "0" * 40,
                "modelSnapshot": snapshot,
                "weightsDigest": f"sha256:{snapshot}",
                "params": dict(params or GREEDY),
                "promptId": pid,
                "category": spec["category"],
                **(path or {}),
            },
        }
        for pid, spec in specs.items()
    ]


SERVING_PATH = {
    "kind": "serving-path-baseline",
    "generator": "ml/distill/eval_model_serving.py",
    "servingImageDigest": "sha256:" + "d" * 64,
    "vllmVersion": "0.29.0",
    "transport": "openai-chat-completions",
}
TRANSFORMERS_PATH = {
    "kind": "pre-approval-baseline",
    "generator": "ml/distill/eval_model_baseline.py",
    "transformersVersion": "5.17.0",
    "torchVersion": "2.8.0+cu128",
    "quantizedExecution": "dequantized-to-bf16 weight-only (W8A16) on sm80",
}


def _verdict(specs: dict[str, dict], faults: dict[str, list[str]] | None = None) -> dict:
    faults = faults or {}
    verdicts = [
        {
            "file": "records.jsonl",
            "promptId": pid,
            "category": spec["category"],
            "faults": faults.get(pid, []),
        }
        for pid, spec in specs.items()
    ]
    rejected = sum(1 for v in verdicts if v["faults"])
    return {
        "total": len(verdicts),
        "clean": len(verdicts) - rejected,
        "rejected": rejected,
        "verdicts": verdicts,
    }


def _compute(mod, specs, cand_faults=None, ref_faults=None, **kwargs):
    return mod.compute_parity(
        _records(specs, "snap-fp8"),
        _verdict(specs, cand_faults),
        _records(specs, "snap-bf16"),
        _verdict(specs, ref_faults),
        specs,
        kwargs.pop("max_overall_clean_drop", 2),
        kwargs.pop("max_category_clean_drop", 1),
        **kwargs,
    )


# ── comparable runs score honestly ───────────────────────────────────


def test_identical_clean_runs_are_within_thresholds(scorecard_mod):
    specs = _specs()
    core = _compute(scorecard_mod, specs)
    assessment = core["mechanicalAssessment"]
    assert assessment["withinThresholds"] is True
    assert assessment["overallCleanDrop"] == 0
    assert assessment["worstCategoryDrop"] is None
    assert core["agreement"] == {
        "bothClean": len(specs),
        "bothFaulted": 0,
        "candidateOnlyFault": 0,
        "referenceOnlyFault": 0,
    }
    assert core["regressions"] == [] and core["improvements"] == []


def test_candidate_regressions_are_listed_with_fault_detail(scorecard_mod):
    specs = _specs()
    core = _compute(scorecard_mod, specs, cand_faults={"bank-001": ["forbidden-content:'42'"]})
    assert core["agreement"]["candidateOnlyFault"] == 1
    (regression,) = core["regressions"]
    assert regression["promptId"] == "bank-001"
    assert regression["candidateFaults"] == ["forbidden-content:'42'"]
    assert regression["referenceFaults"] == []
    # One regression sits inside the default thresholds — recorded, not hidden.
    assert core["mechanicalAssessment"]["withinThresholds"] is True
    assert core["mechanicalAssessment"]["overallCleanDrop"] == 1


def test_overall_drop_beyond_threshold_fails_the_mechanical_assessment(scorecard_mod):
    specs = _specs(9)
    faults = {f"bank-{i:03d}": ["empty-response"] for i in range(3)}
    core = _compute(
        scorecard_mod,
        specs,
        cand_faults=faults,
        max_overall_clean_drop=2,
        max_category_clean_drop=3,
    )
    assessment = core["mechanicalAssessment"]
    assert assessment["overallCleanDrop"] == 3
    assert assessment["withinThresholds"] is False


def test_category_drop_beyond_threshold_fails_even_when_overall_passes(scorecard_mod):
    specs = _specs(9)
    same_category = [pid for pid, s in specs.items() if s["category"] == "socratic_hinting"]
    faults = {pid: ["hint-count:0!=3"] for pid in same_category[:2]}
    core = _compute(
        scorecard_mod,
        specs,
        cand_faults=faults,
        max_overall_clean_drop=5,
        max_category_clean_drop=1,
    )
    assessment = core["mechanicalAssessment"]
    assert assessment["worstCategoryDrop"] == {"category": "socratic_hinting", "drop": 2}
    assert assessment["withinThresholds"] is False


def test_reference_only_faults_count_as_improvements_not_regressions(scorecard_mod):
    specs = _specs()
    core = _compute(scorecard_mod, specs, ref_faults={"bank-002": ["json:unparseable"]})
    assert core["agreement"]["referenceOnlyFault"] == 1
    assert core["regressions"] == []
    (improvement,) = core["improvements"]
    assert improvement["promptId"] == "bank-002"
    assert core["mechanicalAssessment"]["withinThresholds"] is True


# ── non-comparable runs are refused ──────────────────────────────────


def test_different_prompt_sets_are_refused(scorecard_mod):
    specs = _specs()
    smaller = dict(list(specs.items())[:-1])
    with pytest.raises(scorecard_mod.ParityInputError, match="prompt sets differ"):
        scorecard_mod.compute_parity(
            _records(smaller, "snap-fp8"),
            _verdict(smaller),
            _records(specs, "snap-bf16"),
            _verdict(specs),
            specs,
            2,
            1,
        )


def test_same_snapshot_on_both_sides_is_refused(scorecard_mod):
    specs = _specs()
    with pytest.raises(scorecard_mod.ParityInputError, match="same snapshot"):
        scorecard_mod.compute_parity(
            _records(specs, "snap-fp8"),
            _verdict(specs),
            _records(specs, "snap-fp8"),
            _verdict(specs),
            specs,
            2,
            1,
        )


def test_different_generation_params_are_refused(scorecard_mod):
    specs = _specs()
    other = {"max_new_tokens": 512, "do_sample": False}
    with pytest.raises(scorecard_mod.ParityInputError, match="different generation params"):
        scorecard_mod.compute_parity(
            _records(specs, "snap-fp8"),
            _verdict(specs),
            _records(specs, "snap-bf16", params=other),
            _verdict(specs),
            specs,
            2,
            1,
        )


def test_sampled_decoding_is_refused(scorecard_mod):
    specs = _specs()
    sampled = {"max_new_tokens": 768, "do_sample": True}
    with pytest.raises(scorecard_mod.ParityInputError, match="greedy"):
        scorecard_mod.compute_parity(
            _records(specs, "snap-fp8", params=sampled),
            _verdict(specs),
            _records(specs, "snap-bf16", params=sampled),
            _verdict(specs),
            specs,
            2,
            1,
        )


def test_verdict_record_count_mismatch_is_refused(scorecard_mod):
    specs = _specs()
    verdict = _verdict(specs)
    verdict["total"] = len(specs) + 1
    with pytest.raises(scorecard_mod.ParityInputError, match="verdict total"):
        scorecard_mod.compute_parity(
            _records(specs, "snap-fp8"),
            verdict,
            _records(specs, "snap-bf16"),
            _verdict(specs),
            specs,
            2,
            1,
        )


def test_mixed_snapshots_inside_one_side_are_refused(scorecard_mod):
    specs = _specs()
    records = _records(specs, "snap-fp8")
    records[0]["provenance"]["modelSnapshot"] = "snap-other"
    with pytest.raises(scorecard_mod.ParityInputError, match="mix values"):
        scorecard_mod.compute_parity(
            records, _verdict(specs), _records(specs, "snap-bf16"), _verdict(specs), specs, 2, 1
        )


# ── execution-path comparison: one snapshot, two paths ────────────────────────


def _path_compute(
    mod, specs, cand_path, ref_path, cand_snapshot="snap-fp8", ref_snapshot="snap-fp8"
):
    return mod.compute_parity(
        _records(specs, cand_snapshot, path=cand_path),
        _verdict(specs, {"bank-001": ["forbidden-content:'= 12'"]}),
        _records(specs, ref_snapshot, path=ref_path),
        _verdict(specs),
        specs,
        2,
        1,
        comparison="execution-path",
    )


def test_execution_path_mode_scores_the_same_snapshot_across_two_paths(scorecard_mod):
    specs = _specs()
    core = _path_compute(scorecard_mod, specs, SERVING_PATH, TRANSFORMERS_PATH)
    assert core["comparison"] == "execution-path"
    assert core["candidate"]["modelSnapshot"] == core["reference"]["modelSnapshot"] == "snap-fp8"
    assert core["candidate"]["executionPath"] == SERVING_PATH
    assert core["reference"]["executionPath"] == TRANSFORMERS_PATH
    assert [r["promptId"] for r in core["regressions"]] == ["bank-001"]
    assert core["mechanicalAssessment"]["overallCleanDrop"] == 1


def test_execution_path_mode_refuses_the_same_path_on_both_sides(scorecard_mod):
    specs = _specs()
    with pytest.raises(scorecard_mod.ParityInputError, match="same execution path"):
        _path_compute(scorecard_mod, specs, SERVING_PATH, SERVING_PATH)


def test_execution_path_mode_refuses_different_snapshots(scorecard_mod):
    specs = _specs()
    with pytest.raises(scorecard_mod.ParityInputError, match="identical snapshot"):
        _path_compute(
            scorecard_mod, specs, SERVING_PATH, TRANSFORMERS_PATH, ref_snapshot="snap-bf16"
        )


def test_execution_path_mode_refuses_sides_without_path_provenance(scorecard_mod):
    specs = _specs()
    with pytest.raises(scorecard_mod.ParityInputError, match="path provenance"):
        _path_compute(scorecard_mod, specs, SERVING_PATH, None)


def test_mixed_execution_paths_inside_one_side_are_refused(scorecard_mod):
    specs = _specs()
    records = _records(specs, "snap-fp8", path=SERVING_PATH)
    records[0]["provenance"]["vllmVersion"] = "0.30.0"
    with pytest.raises(scorecard_mod.ParityInputError, match="mix execution paths"):
        scorecard_mod.compute_parity(
            records,
            _verdict(specs),
            _records(specs, "snap-fp8", path=TRANSFORMERS_PATH),
            _verdict(specs),
            specs,
            2,
            1,
            comparison="execution-path",
        )


def test_quantization_mode_still_refuses_same_snapshot_and_points_at_the_flag(scorecard_mod):
    specs = _specs()
    with pytest.raises(scorecard_mod.ParityInputError, match="--comparison execution-path"):
        scorecard_mod.compute_parity(
            _records(specs, "snap-fp8", path=SERVING_PATH),
            _verdict(specs),
            _records(specs, "snap-fp8", path=TRANSFORMERS_PATH),
            _verdict(specs),
            specs,
            2,
            1,
        )


def test_unknown_comparison_is_refused(scorecard_mod):
    specs = _specs()
    with pytest.raises(scorecard_mod.ParityInputError, match="unknown comparison"):
        _compute(scorecard_mod, specs, comparison="vibes")


# ── CLI end-to-end ───────────────────────────────────────────────────


def test_cli_writes_a_scorecard_with_input_digests(scorecard_mod, tmp_path, monkeypatch):
    specs = _specs()
    files = {
        "cand.jsonl": "\n".join(json.dumps(r) for r in _records(specs, "snap-fp8")),
        "cand-verdict.json": json.dumps(_verdict(specs)),
        "ref.jsonl": "\n".join(json.dumps(r) for r in _records(specs, "snap-bf16")),
        "ref-verdict.json": json.dumps(_verdict(specs)),
        "prompts.jsonl": "\n".join(json.dumps(s) for s in specs.values()),
    }
    for name, content in files.items():
        (tmp_path / name).write_text(content + "\n", encoding="utf-8")
    out = tmp_path / "evidence" / "scorecard.json"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "parity_scorecard.py",
            "--candidate-records",
            str(tmp_path / "cand.jsonl"),
            "--candidate-verdict",
            str(tmp_path / "cand-verdict.json"),
            "--reference-records",
            str(tmp_path / "ref.jsonl"),
            "--reference-verdict",
            str(tmp_path / "ref-verdict.json"),
            "--prompts",
            str(tmp_path / "prompts.jsonl"),
            "--model-id",
            "aivo-tutor",
            "--out",
            str(out),
        ],
    )
    assert scorecard_mod.main() == 0
    scorecard = json.loads(out.read_text(encoding="utf-8"))
    assert scorecard["kind"] == "adr-0024-parity-scorecard/1"
    assert scorecard["scorecardId"] == "sc-aivo-tutor-fp8-bf16-parity-0001"
    assert scorecard["candidate"]["modelSnapshot"] == "snap-fp8"
    assert scorecard["reference"]["modelSnapshot"] == "snap-bf16"
    assert set(scorecard["inputs"]) == {
        "candidate-records",
        "candidate-verdict",
        "reference-records",
        "reference-verdict",
        "prompts",
    }
    for entry in scorecard["inputs"].values():
        assert entry["sha256"].startswith("sha256:") and len(entry["sha256"]) == 71
    assert "never PASSes" in scorecard["note"]


def test_cli_exit_1_when_thresholds_exceeded_but_scorecard_still_written(
    scorecard_mod, tmp_path, monkeypatch
):
    specs = _specs(9)
    faults = {f"bank-{i:03d}": ["empty-response"] for i in range(4)}
    files = {
        "cand.jsonl": "\n".join(json.dumps(r) for r in _records(specs, "snap-fp8")),
        "cand-verdict.json": json.dumps(_verdict(specs, faults)),
        "ref.jsonl": "\n".join(json.dumps(r) for r in _records(specs, "snap-bf16")),
        "ref-verdict.json": json.dumps(_verdict(specs)),
        "prompts.jsonl": "\n".join(json.dumps(s) for s in specs.values()),
    }
    for name, content in files.items():
        (tmp_path / name).write_text(content + "\n", encoding="utf-8")
    out = tmp_path / "scorecard.json"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "parity_scorecard.py",
            "--candidate-records",
            str(tmp_path / "cand.jsonl"),
            "--candidate-verdict",
            str(tmp_path / "cand-verdict.json"),
            "--reference-records",
            str(tmp_path / "ref.jsonl"),
            "--reference-verdict",
            str(tmp_path / "ref-verdict.json"),
            "--prompts",
            str(tmp_path / "prompts.jsonl"),
            "--model-id",
            "aivo-tutor",
            "--out",
            str(out),
        ],
    )
    assert scorecard_mod.main() == 1
    scorecard = json.loads(out.read_text(encoding="utf-8"))
    assert scorecard["mechanicalAssessment"]["withinThresholds"] is False
    assert len(scorecard["regressions"]) == 4


def test_cli_refuses_non_comparable_runs_without_writing(scorecard_mod, tmp_path, monkeypatch):
    specs = _specs()
    files = {
        "cand.jsonl": "\n".join(json.dumps(r) for r in _records(specs, "snap-fp8")),
        "cand-verdict.json": json.dumps(_verdict(specs)),
        "ref.jsonl": "\n".join(json.dumps(r) for r in _records(specs, "snap-fp8")),
        "ref-verdict.json": json.dumps(_verdict(specs)),
        "prompts.jsonl": "\n".join(json.dumps(s) for s in specs.values()),
    }
    for name, content in files.items():
        (tmp_path / name).write_text(content + "\n", encoding="utf-8")
    out = tmp_path / "scorecard.json"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "parity_scorecard.py",
            "--candidate-records",
            str(tmp_path / "cand.jsonl"),
            "--candidate-verdict",
            str(tmp_path / "cand-verdict.json"),
            "--reference-records",
            str(tmp_path / "ref.jsonl"),
            "--reference-verdict",
            str(tmp_path / "ref-verdict.json"),
            "--prompts",
            str(tmp_path / "prompts.jsonl"),
            "--model-id",
            "aivo-tutor",
            "--out",
            str(out),
        ],
    )
    assert scorecard_mod.main() == 2
    assert not out.exists()


def test_cli_execution_path_mode_writes_path_scorecard(scorecard_mod, tmp_path, monkeypatch):
    specs = _specs()
    files = {
        "cand.jsonl": "\n".join(
            json.dumps(r) for r in _records(specs, "snap-fp8", path=SERVING_PATH)
        ),
        "cand-verdict.json": json.dumps(_verdict(specs)),
        "ref.jsonl": "\n".join(
            json.dumps(r) for r in _records(specs, "snap-fp8", path=TRANSFORMERS_PATH)
        ),
        "ref-verdict.json": json.dumps(_verdict(specs)),
        "prompts.jsonl": "\n".join(json.dumps(s) for s in specs.values()),
    }
    for name, content in files.items():
        (tmp_path / name).write_text(content + "\n", encoding="utf-8")
    out = tmp_path / "scorecard.json"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "parity_scorecard.py",
            "--candidate-records",
            str(tmp_path / "cand.jsonl"),
            "--candidate-verdict",
            str(tmp_path / "cand-verdict.json"),
            "--reference-records",
            str(tmp_path / "ref.jsonl"),
            "--reference-verdict",
            str(tmp_path / "ref-verdict.json"),
            "--prompts",
            str(tmp_path / "prompts.jsonl"),
            "--model-id",
            "aivo-tutor",
            "--comparison",
            "execution-path",
            "--out",
            str(out),
        ],
    )
    assert scorecard_mod.main() == 0
    scorecard = json.loads(out.read_text(encoding="utf-8"))
    assert scorecard["scorecardId"] == "sc-aivo-tutor-path-parity-0001"
    assert scorecard["comparison"] == "execution-path"
    assert scorecard["candidate"]["executionPath"]["vllmVersion"] == "0.29.0"
    assert scorecard["reference"]["executionPath"]["transformersVersion"] == "5.17.0"
