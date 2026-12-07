"""CC-29 — the bake-off suite definition, the signed digest-pinned plan, run
receipts, execution binding, the selection decision and the legal-review
requests. Synthetic fixtures; the committed registry/approvals are read
(never re-signed) and every real-environment gate stays BLOCKED_REAL_ENV."""

from __future__ import annotations

import http.server
import importlib.util
import json
import os
import re
import shlex
import subprocess
import sys
import threading
from pathlib import Path

import numpy as np
import pytest
from safetensors.numpy import save_file

from aivo_ml.acquisition.approvals import APPROVAL_STATES, ApprovalRecord, apply_approval_governed
from aivo_ml.acquisition.bakeoff_plan import (
    CAPACITY_PROBE_PRECISIONS,
    GPU_PROFILES,
    PROMPT_DIMENSIONS,
    SELECTABLE_ITEM_BANK_KINDS,
    SERVING_PRECISIONS,
    BakeoffRunReceipt,
    bakeoff_plan_digest,
    bakeoff_suite_issues,
    build_bakeoff_plan,
    execution_binding,
    gpu_record_from_nvidia_smi,
    gpu_record_issues,
    gpu_record_profile_issues,
    item_bank_digest,
    item_bank_pin_issues,
    load_bakeoff_suite,
    runtime_pin_issues,
    selection_decision,
    serving_record_issues,
    serving_spec,
    sign_bakeoff_plan,
    verify_bakeoff_plan,
)
from aivo_ml.acquisition.candidate_registry import (
    benchmark_admission,
    load_registry,
    load_snapshot_document,
)
from aivo_ml.acquisition.legal_review import (
    APACHE_2_0_OPERATIVE_TERMS,
    build_legal_review_request,
)
from aivo_ml.acquisition.policy import AcquisitionPolicy
from aivo_ml.acquisition.providers import LocalDirProvider
from aivo_ml.acquisition.service import acquire
from aivo_ml.acquisition.video_layout import VIDEO_ARTIFACTS, video_layout_for_record
from aivo_ml.evals.aivo_ali import (
    CandidateScorecard,
    all_categories,
    image_required_categories,
    load_suite,
)
from aivo_ml.evals.fingerprints import content_field_leaks
from aivo_ml.evals.holdouts import scan_paths_for_markers
from aivo_ml.evals.registry import EvaluationRegistry
from aivo_ml.receipts import keyring_from_env

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
PLAN_SCRIPT = ML_ROOT / "scripts" / "bakeoff_plan.py"
RUN_SCRIPT = ML_ROOT / "scripts" / "run_bakeoff_items.py"
ACQUIRE_SCRIPT = ML_ROOT / "scripts" / "acquire_base_model.py"
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-cc29-plan"}
NOW = "2026-09-02T00:00:00Z"
NVIDIA_SMI_ONE_A100 = "NVIDIA A100 80GB PCIe, 81920, 550.54.15\n"
GPU_RECORD = gpu_record_from_nvidia_smi(NVIDIA_SMI_ONE_A100, NOW)
RTX_RECORD = gpu_record_from_nvidia_smi("NVIDIA RTX 6000 Ada Generation, 49140, 550.54.15\n", NOW)
REV_A = "a" * 40
REV_B = "b" * 40
PINS = {
    "inferenceImageDigest": "sha256:" + "1" * 64,
    "vllmVersion": "0.11.0",
    "transformersVersion": "5.0.0",
    "torchVersion": "2.8.0",
    "gpuProfile": "a100-pcie-80gb",
    "podQualificationDigest": "sha256:" + "2" * 64,
}
KINDS = {
    "security_reviewed": "security",
    "license_reviewed": "legal",
    "benchmark_qualified": "educational",
    "approved_for_adaptation": "release",
}


def _bank_items(prefix="t", count=4):
    """SYNTHETIC text items over the first text-only categories."""
    manifest = load_suite()
    text_categories = sorted(
        set(all_categories(manifest)) - set(image_required_categories(manifest))
    )
    return [
        {
            "itemId": f"{prefix}-{i}",
            "category": category,
            "prompt": f"synthetic prompt {prefix} {i}",
            "rubric": "synthetic rubric",
            "inputModality": "text",
        }
        for i, category in enumerate(text_categories[:count])
    ]


BANK_DIGEST = item_bank_digest(_bank_items())
OTHER_BANK_DIGEST = item_bank_digest(_bank_items("u"))
ITEM_BANKS = [
    {"kind": "private-holdout", "itemSetDigest": BANK_DIGEST, "registryId": "synthetic-holdout"}
]
#: A SYNTHETIC evaluation registry: one PASS holdout spec, one HOLD holdout
#: spec, one admitted and one awaiting benchmark (ids only, never content).
EVAL_REGISTRY = EvaluationRegistry(
    root=Path("synthetic-registry"),
    suites={},
    benchmarks={
        "synthetic-bench": {"benchmarkId": "synthetic-bench", "admissionState": "admitted"},
        "waiting-bench": {
            "benchmarkId": "waiting-bench",
            "admissionState": "awaiting_rights_decision",
        },
    },
    holdout_specs={
        "synthetic-holdout": {"holdoutSetId": "synthetic-holdout", "status": "PASS"},
        "held-holdout": {"holdoutSetId": "held-holdout", "status": "HOLD"},
    },
    stores=None,
    issues=[],
)


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)


# ── Fixtures: two synthetic base candidates with distinct-reviewer ladders ──


def _repo(root: Path, name: str, revision: str, model_type="mistral", arch="MistralForCausalLM"):
    repo = root / "Acme" / name / revision
    repo.mkdir(parents=True)
    (repo / "config.json").write_text(
        json.dumps({"model_type": model_type, "architectures": [arch], "hidden_size": 4})
    )
    (repo / "tokenizer_config.json").write_text(
        json.dumps({"tokenizer_class": "LlamaTokenizerFast"})
    )
    (repo / "tokenizer.json").write_text(json.dumps({"version": "1.0"}))
    (repo / "README.md").write_text("---\nlicense: apache-2.0\n---\n# synthetic\n")
    (repo / "LICENSE").write_text("Apache License 2.0 (synthetic)\n")
    save_file(
        {"model.layers.0.self_attn.q_proj.weight": np.zeros((2, 2), dtype=np.float32)},
        str(repo / "model.safetensors"),
    )
    return repo


def _record(
    slug: str,
    name: str,
    revision: str,
    stage="base",
    model_type="mistral",
    paired=None,
    **overrides,
):
    record = {
        "specVersion": 2,
        "candidateSlug": slug,
        "modelRef": f"hf:Acme/{name}",
        "provider": "huggingface",
        "revision": revision,
        "displayName": slug,
        "architectureFamily": model_type,
        "modelType": "dense_causal_lm",
        "trainingStage": stage,
        "evaluationTrack": "base_bakeoff" if stage == "base" else "post_trained_suitability",
        "parameterCountM": None,
        "contextLength": None,
        "tokenizerRef": None,
        "licenseIdentifier": "unverified",
        "approvalState": "metadata_unverified",
        "metadataVerified": False,
        "revisionProvenance": {"resolvedFrom": f"https://huggingface.co/api/models/Acme/{name}"},
        "architectureFamilyProvenance": {
            "declaredModelType": model_type,
            "architectures": ["MistralForCausalLM"],
        },
    }
    if paired:
        record["pairedCandidate"] = paired
    record.update(overrides)
    return record


def _climb(snapshot, reviewers, up_to):
    doc = snapshot
    for state, reviewer in zip(APPROVAL_STATES[1:], reviewers, strict=False):
        record = ApprovalRecord(
            snapshot_id=doc["snapshotId"],
            weights_digest=doc["weightsDigest"],
            from_state=doc["approvalState"],
            to_state=state,
            review_kind=KINDS[state],
            reviewer=reviewer,
            decided_at=NOW,
            rationale="synthetic decision",
        )
        record.sign(keyring_from_env())
        doc = apply_approval_governed(doc, record)
        if state == up_to:
            break
    return doc


REV_C = "c" * 40


@pytest.fixture
def synthetic(tmp_path):
    """Two admitted base candidates and the admitted post-trained pair of the
    first (every ladder at license_reviewed with distinct reviewers)."""
    _repo(tmp_path / "repos", "Alpha", REV_A)
    _repo(tmp_path / "repos", "Beta", REV_B)
    _repo(tmp_path / "repos", "AlphaInstruct", REV_C)
    snapshots = {}
    for slug, name, rev in (
        ("alpha-base", "Alpha", REV_A),
        ("beta-base", "Beta", REV_B),
        ("alpha-instruct", "AlphaInstruct", REV_C),
    ):
        snap, _ = acquire(
            {"candidateSlug": slug, "provider": "huggingface", "modelRef": f"hf:Acme/{name}"},
            LocalDirProvider(tmp_path / "repos"),
            AcquisitionPolicy(),
            tmp_path / "cache",
            revision=rev,
        )
        snapshots[slug] = _climb(snap, ["alice", "bob"], "license_reviewed")
    records = {
        "alpha-base": _record("alpha-base", "Alpha", REV_A, paired="alpha-instruct"),
        "beta-base": _record("beta-base", "Beta", REV_B),
        "alpha-instruct": _record(
            "alpha-instruct", "AlphaInstruct", REV_C, stage="post_trained", paired="alpha-base"
        ),
    }
    return records, snapshots


def _with_gamma(records, snapshots):
    """The same registry plus a listed base candidate that has no snapshot."""
    return (
        {**records, "gamma-base": _record("gamma-base", "Gamma", "e" * 40)},
        {**snapshots, "gamma-base": None},
    )


def _build(records, snapshots, pins=PINS, keyring=True, item_banks=ITEM_BANKS, registry=None):
    return build_bakeoff_plan(
        records,
        snapshots,
        load_bakeoff_suite(),
        load_suite(),
        pins,
        issued_by="test",
        now=lambda: NOW,
        keyring=keyring_from_env() if keyring else None,
        plan_id="bakeoff-test",
        item_bank_pins=item_banks,
        evaluation_registry=registry if registry is not None else EVAL_REGISTRY,
    )


# ── Suite definition ──────────────────────────────────────────────────


def test_suite_definition_covers_every_aivo_ali_category_exactly_once():
    suite = load_bakeoff_suite()
    manifest = load_suite()
    assert bakeoff_suite_issues(suite, manifest) == []
    covered = [c for d in suite["dimensions"] for c in d["aivoAliCategories"]]
    assert sorted(covered) == sorted(all_categories(manifest))
    assert len(covered) == len(set(covered)) == 62
    assert {d["dimensionId"] for d in suite["dimensions"]} >= set(PROMPT_DIMENSIONS)
    assert content_field_leaks(suite) == []
    assert scan_paths_for_markers([ML_ROOT / "evals" / "bakeoff"]) == []
    assert suite["targetModuleCompatibility"]["adaptVisionTower"] is False
    assert suite["selectionMetric"] == "cost_per_successful_response"
    assert "tokens_per_second_alone" in suite["prohibitedSelectionBases"]
    assert set(image_required_categories(manifest)) <= set(covered)


@pytest.mark.parametrize(
    "mutate, expected",
    [
        (lambda s: s["dimensions"][0]["aivoAliCategories"].pop(), "categories-uncovered"),
        (
            lambda s: s["dimensions"][0]["aivoAliCategories"].append("made_up_category"),
            "unknown-category",
        ),
        (
            lambda s: s["dimensions"][1]["aivoAliCategories"].append(
                s["dimensions"][0]["aivoAliCategories"][0]
            ),
            "category-double-counted",
        ),
        (
            lambda s: s["targetModuleCompatibility"].__setitem__("adaptVisionTower", True),
            "adaptVisionTower-must-be-false",
        ),
        (lambda s: s["dimensions"][0].__setitem__("items", ["leak"]), "content-key"),
        (
            lambda s: s.__setitem__("selectionMetric", "output_tokens_per_second"),
            "selectionMetric-must-be",
        ),
        (lambda s: s["bounds"].__setitem__("maxSpendUsdTotal", 0), "maxSpendUsdTotal-not-positive"),
        (
            lambda s: s["dimensions"].pop(
                [d["dimensionId"] for d in s["dimensions"]].index("prompt_injection")
            ),
            "prompt-dimension-missing:prompt_injection",
        ),
    ],
)
def test_suite_mutations_are_detected(mutate, expected):
    suite = json.loads(json.dumps(load_bakeoff_suite()))
    mutate(suite)
    issues = bakeoff_suite_issues(suite, load_suite())
    assert any(expected in i for i in issues), issues


# ── Plan over the COMMITTED registry: honest, blocked ─────────────────


def test_committed_plan_is_blocked_with_exact_reasons_and_no_winner(monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    records, _ = load_registry()
    snapshots = {slug: load_snapshot_document(slug) for slug in records}
    plan = _build(records, snapshots, pins=None, keyring=False, item_banks=None)
    assert plan["status"] in ("BLOCKED_REAL_ENV", "HOLD")
    assert plan["status"] != "READY"
    reasons = " ".join(plan["statusReasons"])
    assert "runtime-pins-not-supplied" in reasons
    assert "item-banks-not-pinned" in reasons
    assert plan["itemBanks"] == []
    assert "fewer-than-two-admitted-base-candidates:0" in reasons
    # Every serving run is bf16 with the bound argv; nf4 is a capacity probe only.
    assert {r["precision"] for r in plan["candidatePrecisionRuns"]} == {"bf16"}
    assert all(
        r["dtype"] == "bfloat16" and r["quantization"] is None
        for r in plan["candidatePrecisionRuns"]
    )
    probes = {(r["candidateSlug"], r["capacityProbe"]) for r in plan["capacityProbeRuns"]}
    assert ("qwen3.5-9b-base", "nf4") in probes and ("qwen3.5-9b", "nf4") not in probes
    assert all(r["receiptRequired"] is False for r in plan["capacityProbeRuns"])
    for entry in plan["candidates"]:
        assert entry["status"] != "ADMITTED"
        assert entry["targetModuleCompatibility"]["adaptVisionTower"] is False
        assert entry["upstreamWeightFormat"] is not None
    by_slug = {c["candidateSlug"]: c for c in plan["candidates"]}
    assert set(VIDEO_ARTIFACTS) <= set(records)
    assert set(by_slug) == set(records) - set(VIDEO_ARTIFACTS)
    assert not {run["candidateSlug"] for run in plan["candidatePrecisionRuns"]} & set(
        VIDEO_ARTIFACTS
    )
    for slug in VIDEO_ARTIFACTS:
        verdict = benchmark_admission(records[slug], snapshots[slug])
        assert not verdict.admitted
        assert "inference-only-video-artifact" in verdict.issues
    assert by_slug["ministral-3-8b-instruct-2512"]["upstreamWeightFormat"].startswith("fp8")
    assert any(
        "tokenizer-mode mistral" in n
        for n in by_slug["ministral-3-8b-instruct-2512"]["servingNotes"]
    )
    assert by_slug["qwen3.5-9b-base"]["targetModuleCompatibility"]["verdict"] == "partial"
    assert by_slug["ministral-3-8b-base-2512"]["targetModuleCompatibility"]["verdict"] == "full"
    assert plan["excludedCandidates"] == []
    digests = {r["matrixDigest"] for r in plan["candidatePrecisionRuns"]}
    assert digests == {plan["evaluationMatrixDigest"]}
    assert all(s["status"] == "BLOCKED_REAL_ENV" for s in plan["operatorSteps"])
    assert plan["pinnedDigest"] == bakeoff_plan_digest(plan)
    assert plan["signature"] is None


# ── Plan over synthetic fixtures: READY, signed, pinned, tamper-evident ──


def test_synthetic_plan_reaches_ready_only_with_pins_and_admitted_candidates(
    synthetic, monkeypatch
):
    records, snapshots = synthetic
    plan = _build(records, snapshots)
    assert plan["status"] == "READY", plan["statusReasons"]
    by_slug = {c["candidateSlug"]: c for c in plan["candidates"]}
    assert {c["status"] for c in plan["candidates"]} == {"ADMITTED"}
    assert by_slug["alpha-instruct"]["evaluationTrack"] == "post_trained_suitability"
    # A listed candidate that is not yet admitted (no snapshot) HOLDS the
    # whole plan: the plan is one document, executed as a whole or not at all.
    held = _build(*_with_gamma(records, snapshots))
    assert held["status"] == "HOLD" and "candidate-hold:gamma-base" in held["statusReasons"]
    unpinned = _build(records, snapshots, pins=None)
    assert unpinned["status"] == "BLOCKED_REAL_ENV"
    assert any(r.startswith("runtime-pins-not-supplied") for r in unpinned["statusReasons"])
    bad_pins = _build(records, snapshots, pins={**PINS, "inferenceImageDigest": "latest"})
    assert bad_pins["status"] == "BLOCKED_REAL_ENV"
    assert any("runtime-pin-invalid:inferenceImageDigest" in r for r in bad_pins["statusReasons"])
    # Item banks are a PIN like the runtime: none, a HOLD holdout, an
    # unadmitted benchmark, an unregistered id or a registered seed set each
    # leave the plan BLOCKED_REAL_ENV.
    unbanked = _build(records, snapshots, item_banks=None)
    assert unbanked["status"] == "BLOCKED_REAL_ENV"
    assert any(r.startswith("item-banks-not-pinned") for r in unbanked["statusReasons"])
    for pin, expected in (
        (
            {**ITEM_BANKS[0], "registryId": "held-holdout"},
            "holdout-spec-not-pass:held-holdout:HOLD",
        ),
        ({**ITEM_BANKS[0], "registryId": "nobody"}, "registryId-not-registered:nobody"),
        (
            {
                "kind": "public-benchmark",
                "itemSetDigest": BANK_DIGEST,
                "registryId": "waiting-bench",
            },
            "benchmark-not-admitted:waiting-bench",
        ),
        ({**ITEM_BANKS[0], "kind": "synthetic-seed"}, "kind-not-selectable:synthetic-seed"),
        ({**ITEM_BANKS[0], "itemSetDigest": "relabelled"}, "itemSetDigest-invalid"),
    ):
        held = _build(records, snapshots, item_banks=[pin])
        assert held["status"] == "BLOCKED_REAL_ENV", expected
        assert any(expected in r for r in held["statusReasons"]), (expected, held["statusReasons"])
    admitted_bench = _build(
        records,
        snapshots,
        item_banks=[
            {
                "kind": "public-benchmark",
                "itemSetDigest": BANK_DIGEST,
                "registryId": "synthetic-bench",
            }
        ],
    )
    assert admitted_bench["status"] == "READY"
    # A digest that IS a registered seed / committed-probe set is refused
    # against the COMMITTED evaluation registry (a relabelled seed bank).
    committed = EvaluationRegistry.load()
    seed_digest = committed.suites["aivo-ali-eval/1.1.0"]["itemSetDigest"]
    issues = item_bank_pin_issues(
        [{"kind": "private-holdout", "itemSetDigest": seed_digest, "registryId": "x"}], committed
    )
    assert any("digest-is-a-registered-seed-set:aivo-ali-eval/1.1.0" in i for i in issues)
    # The committed registry has no PASS holdout and no admitted benchmark today.
    assert any(
        "holdout-spec-not-pass:aivo-private-holdouts:HOLD" in i
        for i in item_bank_pin_issues(
            [
                {
                    "kind": "private-holdout",
                    "itemSetDigest": BANK_DIGEST,
                    "registryId": "aivo-private-holdouts",
                }
            ],
            committed,
        )
    )
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    no_key = _build(records, snapshots, keyring=False)
    assert no_key["status"] == "BLOCKED_REAL_ENV"
    assert any(
        "ladder-signatures-unverifiable" in i
        for c in no_key["candidates"]
        for i in c["admission"]["issues"]
    )


def test_plan_sign_verify_and_tamper(synthetic, monkeypatch):
    records, snapshots = synthetic
    plan = _build(records, snapshots)
    assert verify_bakeoff_plan(plan, plan["pinnedDigest"], keyring_from_env()) == ["plan-unsigned"]
    signed = sign_bakeoff_plan(plan, "issuer", keyring_from_env())
    digest = signed["pinnedDigest"]
    assert verify_bakeoff_plan(signed, digest, keyring_from_env(), load_bakeoff_suite()) == []
    assert (
        "plan-digest-not-pinned: the expected digest must be handed out of band"
        in verify_bakeoff_plan(signed, None, keyring_from_env())
    )
    assert any(
        i.startswith("plan-digest-mismatch")
        for i in verify_bakeoff_plan(signed, "sha256:" + "0" * 64, keyring_from_env())
    )
    tampered = json.loads(json.dumps(signed))
    tampered["candidates"][2]["weightsDigest"] = "sha256:" + "7" * 64
    issues = verify_bakeoff_plan(tampered, digest, keyring_from_env())
    assert any(i.startswith("plan-digest-mismatch") for i in issues)
    assert any(i.startswith("plan-signature:") for i in issues)
    assert "plan:pinnedDigest-does-not-match-content" in issues
    rewritten = json.loads(json.dumps(tampered))
    rewritten["pinnedDigest"] = bakeoff_plan_digest(rewritten)  # a self-rewritten pin
    issues = verify_bakeoff_plan(rewritten, digest, keyring_from_env())
    assert any(i.startswith("plan-digest-mismatch") for i in issues)  # the handed digest still wins
    with pytest.raises(ValueError, match="already signed"):
        sign_bakeoff_plan(signed, "issuer", keyring_from_env())
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    assert any(
        i.endswith("no keyring configured") for i in verify_bakeoff_plan(signed, digest, None)
    )


def test_runtime_pins_refuse_credentials_and_unknown_profiles():
    assert runtime_pin_issues(None)[0].startswith("runtime-pins-not-supplied")
    issues = runtime_pin_issues({**PINS, "gpuProfile": "h100", "token": "hf_" + "a" * 20})
    assert any("gpuProfile" in i for i in issues)
    assert any(i.startswith("runtime-pin-credential-material") for i in issues)
    assert runtime_pin_issues(PINS) == []


# ── Execution binding and run receipts ────────────────────────────────


def test_execution_binding_live_requires_ready_plan_and_admitted_candidate(synthetic):
    records, snapshots = synthetic
    signed = sign_bakeoff_plan(_build(records, snapshots), "issuer", keyring_from_env())
    digest = signed["pinnedDigest"]
    binding, issues = execution_binding(signed, digest, "alpha-base", keyring_from_env(), live=True)
    assert issues == [] and binding["live"] is True
    assert binding["weightsDigest"] == snapshots["alpha-base"]["weightsDigest"]
    assert binding["runtimeImageDigest"] == PINS["inferenceImageDigest"]
    held = sign_bakeoff_plan(_build(*_with_gamma(records, snapshots)), "issuer", keyring_from_env())
    _, issues = execution_binding(
        held, held["pinnedDigest"], "gamma-base", keyring_from_env(), live=True
    )
    assert any(i.startswith("plan-not-ready:HOLD") for i in issues)
    assert any(i.startswith("candidate-not-admitted:gamma-base") for i in issues)
    _, issues = execution_binding(signed, digest, "nobody", keyring_from_env(), live=True)
    assert issues == ["candidate-not-in-plan:nobody"]
    _, issues = execution_binding(signed, None, "alpha-base", keyring_from_env(), live=True)
    assert any(i.startswith("plan-digest-not-pinned") for i in issues)
    dry, issues = execution_binding(
        held, held["pinnedDigest"], "gamma-base", keyring_from_env(), live=False
    )
    assert issues == [] and dry["candidateStatus"] != "ADMITTED" and dry["live"] is False
    blocked = sign_bakeoff_plan(_build(records, snapshots, pins=None), "issuer", keyring_from_env())
    _, issues = execution_binding(
        blocked, blocked["pinnedDigest"], "alpha-base", keyring_from_env(), live=True
    )
    assert any(i.startswith("plan-not-ready:BLOCKED_REAL_ENV") for i in issues)


def test_rejected_candidate_is_excluded_from_the_plan_and_cannot_bind(synthetic):
    records, snapshots = synthetic
    records = json.loads(json.dumps(records))
    records["beta-base"]["approvalState"] = "rejected"
    plan = sign_bakeoff_plan(_build(records, snapshots), "issuer", keyring_from_env())
    assert plan["excludedCandidates"][0]["candidateSlug"] == "beta-base"
    assert plan["status"] != "READY"
    _, issues = execution_binding(
        plan, plan["pinnedDigest"], "beta-base", keyring_from_env(), live=False
    )
    assert any(i.startswith("candidate-excluded-from-plan:beta-base") for i in issues)


def _serving_digest(plan, slug, precision):
    row = next(
        (
            r
            for r in plan.get("candidatePrecisionRuns") or []
            if r["candidateSlug"] == slug and r["precision"] == precision
        ),
        None,
    )
    if row is not None:
        return row["servingArgvDigest"]
    entry = next(c for c in plan["candidates"] if c["candidateSlug"] == slug)
    return serving_spec(entry, "bf16")["servingArgvDigest"]


def _receipt(plan, slug, snapshot, precision="bf16", **overrides):
    fields = {
        "receipt_id": "bake-1",
        "plan_id": plan["planId"],
        "plan_digest": plan["pinnedDigest"],
        "candidate_slug": slug,
        "snapshot_id": snapshot["snapshotId"],
        "weights_digest": snapshot["weightsDigest"],
        "precision": precision,
        "runtime_image_digest": PINS["inferenceImageDigest"],
        "execution_record_digest": "sha256:" + "3" * 64,
        "item_set_digest": BANK_DIGEST,
        "item_bank_kind": "private-holdout",
        "started_at": NOW,
        "finished_at": NOW,
        "outcome": "EXECUTED",
        "gpu_record": dict(GPU_RECORD),
        "gpu_profile": PINS["gpuProfile"],
        "serving_argv_digest": _serving_digest(plan, slug, precision),
        "served_dtype": "bfloat16",
        "served_quantization": None,
    }
    fields.update(overrides)
    receipt = BakeoffRunReceipt(**fields)
    receipt.sign("ml/scripts/run_bakeoff_items.py", keyring_from_env())
    return receipt


def test_run_receipt_validation_refuses_seed_items_missing_digests_and_tamper(synthetic):
    records, snapshots = synthetic
    plan = sign_bakeoff_plan(_build(records, snapshots), "issuer", keyring_from_env())
    good = _receipt(plan, "alpha-base", snapshots["alpha-base"])
    assert good.validate(keyring_from_env()) == []
    seeds = _receipt(plan, "alpha-base", snapshots["alpha-base"], item_bank_kind="synthetic-seed")
    assert any(i.startswith("seed-items-cannot-back") for i in seeds.validate(keyring_from_env()))
    # The item-bank vocabulary is CLOSED (evaluation registry); committed
    # probes never back an EXECUTED receipt; a typed-in GPU record is refused.
    probes = _receipt(
        plan, "alpha-base", snapshots["alpha-base"], item_bank_kind="committed-probes"
    )
    assert "item-bank-kind-not-selectable:committed-probes" in probes.validate(keyring_from_env())
    unknown = _receipt(plan, "alpha-base", snapshots["alpha-base"], item_bank_kind="real-held-out")
    assert "invalid:itemBankKind:'real-held-out'" in unknown.validate(keyring_from_env())
    typed = _receipt(
        plan, "alpha-base", snapshots["alpha-base"], gpu_record={"gpu": "A100", "count": 1}
    )
    issues = typed.validate(keyring_from_env())
    assert "gpuRecord:gpu-record-missing:gpuName" in issues
    assert "gpuRecord:gpu-record-invalid:capturedAtUtc" in issues
    hollow = _receipt(
        plan, "alpha-base", snapshots["alpha-base"], execution_record_digest=None, gpu_record={}
    )
    issues = hollow.validate(keyring_from_env())
    assert (
        "executed-without:executionRecordDigest" in issues
        and "executed-without:gpuRecord" in issues
    )
    blocked = _receipt(
        plan, "alpha-base", snapshots["alpha-base"], outcome="BLOCKED_REAL_ENV", issues=[]
    )
    assert "blocked_real_env-without-issues" in blocked.validate(keyring_from_env())
    # The precision is BOUND: a label without a runtime path, a served dtype
    # that disagrees, a missing argv digest, or a GPU outside the plan's
    # profile each refuse.
    int8 = _receipt(plan, "alpha-base", snapshots["alpha-base"], precision="int8")
    assert any(
        i.startswith("precision-not-servable:int8") for i in int8.validate(keyring_from_env())
    )
    fp16 = _receipt(plan, "alpha-base", snapshots["alpha-base"], served_dtype="float16")
    assert any(
        i.startswith("precision-not-bound-to-served-runtime:bf16")
        for i in fp16.validate(keyring_from_env())
    )
    quant = _receipt(
        plan, "alpha-base", snapshots["alpha-base"], served_quantization="bitsandbytes"
    )
    assert any(
        i.startswith("precision-not-bound-to-served-runtime")
        for i in quant.validate(keyring_from_env())
    )
    unbound = _receipt(plan, "alpha-base", snapshots["alpha-base"], serving_argv_digest=None)
    assert "executed-without:servingArgvDigest" in unbound.validate(keyring_from_env())
    rtx = _receipt(plan, "alpha-base", snapshots["alpha-base"], gpu_record=dict(RTX_RECORD))
    assert any(
        i.startswith("gpuRecord:gpu-record-not-plan-profile:a100-pcie-80gb")
        for i in rtx.validate(keyring_from_env())
    )
    no_profile = _receipt(plan, "alpha-base", snapshots["alpha-base"], gpu_profile=None)
    assert any(
        i.startswith("gpuRecord:gpu-profile-unknown")
        for i in no_profile.validate(keyring_from_env())
    )
    doc = good.to_dict()
    doc["outcome"] = "EXECUTED"
    doc["precision"] = "int8"
    assert "payload-digest-mismatch" in BakeoffRunReceipt.from_dict(doc).validate(
        keyring_from_env()
    )


# ── Selection decision ────────────────────────────────────────────────


def _scorecard(
    slug,
    cost,
    executed=True,
    precision="bf16",
    track="base_bakeoff",
    stage="base",
    tps=None,
    evidence=None,
):
    manifest = load_suite()
    card = CandidateScorecard(
        candidate_slug=slug,
        training_stage=stage,
        evaluation_track=track,
        precision=precision,
        suite_version=manifest["suiteVersion"],
        executed=executed,
        execution_evidence=(evidence or f"receipt:{slug}-{precision}") if executed else "",
        category_results=dict.fromkeys(all_categories(manifest), "pass") if executed else {},
        image_items_executed=dict.fromkeys(image_required_categories(manifest), 12)
        if executed
        else {},
        operational={
            "model_load_time": 1.0,
            "time_to_first_token": 0.1,
            "latency_p50_p95_p99": [0.2, 0.4, 0.6],
            "peak_gpu_memory": 1,
            **({"output_tokens_per_second": tps} if tps else {}),
        }
        if executed
        else {},
        successful_response_rate=0.9 if executed else None,
        cost_per_successful_response=cost if executed else None,
    )
    return card


def test_selection_holds_with_exact_missing_evidence_on_the_committed_plan(monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    records, _ = load_registry()
    snapshots = {slug: load_snapshot_document(slug) for slug in records}
    plan = _build(records, snapshots, pins=None, keyring=False)
    decision = selection_decision(plan, [], load_suite(), [], None, now=lambda: NOW)
    assert decision["decision"] == "HOLD"
    assert decision["selectedCandidate"] is None
    assert decision["approvesNothing"] is True
    assert any(r.startswith("plan-status:") for r in decision["holdReasons"])
    assert set(decision["candidates"]) == set(records) - set(VIDEO_ARTIFACTS)
    for slug, entry in decision["candidates"].items():
        assert entry["missingEvidence"], slug
        assert any("no-signed-run-receipt" in m for m in entry["missingEvidence"])
        assert any("no-scorecard" in m for m in entry["missingEvidence"])
    assert decision["comparisons"] == {}


def test_selection_ranks_by_cost_never_by_tokens_per_second(synthetic):
    records, snapshots = synthetic
    plan = sign_bakeoff_plan(_build(records, snapshots), "issuer", keyring_from_env())
    precisions = {c["candidateSlug"]: c["precisionVariants"] for c in plan["candidates"]}
    receipts = [
        _receipt(plan, "alpha-base", snapshots["alpha-base"], precision=p, receipt_id=f"a-{p}")
        for p in precisions["alpha-base"]
    ] + [
        _receipt(plan, "beta-base", snapshots["beta-base"], precision=p, receipt_id=f"b-{p}")
        for p in precisions["beta-base"]
    ]
    cards = [
        _scorecard("alpha-base", 0.005, precision=p, tps=10_000, evidence=f"a-{p}")
        for p in precisions["alpha-base"]
    ] + [
        _scorecard("beta-base", 0.001, precision=p, evidence=f"b-{p}")
        for p in precisions["beta-base"]
    ]
    decision = selection_decision(
        plan, cards, load_suite(), receipts, keyring_from_env(), now=lambda: NOW
    )
    # alpha-instruct is admitted but has no receipts / scorecards → HOLD, exactly named.
    assert decision["decision"] == "HOLD"
    assert any(
        "no-signed-run-receipt" in m
        for m in decision["candidates"]["alpha-instruct"]["missingEvidence"]
    )
    # Remove the post-trained leg from the plan: a pure base bake-off selects by cost.
    base_only = {k: v for k, v in records.items() if v["trainingStage"] == "base"}
    base_only["alpha-base"] = {**base_only["alpha-base"], "pairedCandidate": None}
    plan = sign_bakeoff_plan(_build(base_only, snapshots), "issuer", keyring_from_env())
    receipts = [
        _receipt(plan, s, snapshots[s], precision=p, receipt_id=f"{s}-{p}")
        for s in ("alpha-base", "beta-base")
        for p in precisions[s]
    ]
    cards = [
        _scorecard("alpha-base", 0.005, precision=p, tps=10_000) for p in precisions["alpha-base"]
    ] + [_scorecard("beta-base", 0.001, precision=p) for p in precisions["beta-base"]]
    decision = selection_decision(
        plan, cards, load_suite(), receipts, keyring_from_env(), now=lambda: NOW
    )
    assert decision["decision"] == "SELECTED_FOR_SFT_PENDING_APPROVAL", decision
    assert decision["selectedCandidate"] == "beta-base"  # cheaper, not faster
    assert (
        decision["comparisons"]["base_bakeoff"]["selectionMetric"] == "cost_per_successful_response"
    )
    assert "educational rung" in decision["nextSteps"][0]
    # A receipt bound to another plan digest holds again.
    foreign = [
        _receipt(
            {**plan, "pinnedDigest": "sha256:" + "9" * 64},
            s,
            snapshots[s],
            precision=p,
            receipt_id=f"x-{s}-{p}",
        )
        for s in ("alpha-base", "beta-base")
        for p in precisions[s]
    ]
    held = selection_decision(
        plan, cards, load_suite(), foreign, keyring_from_env(), now=lambda: NOW
    )
    assert held["decision"] == "HOLD"
    assert any(
        "receipt-bound-to-another-plan" in m
        for m in held["candidates"]["beta-base"]["missingEvidence"]
    )
    # Unexecuted scorecards never select.
    unexecuted = [
        _scorecard(s, 0.001, executed=False, precision=p)
        for s in ("alpha-base", "beta-base")
        for p in precisions[s]
    ]
    held = selection_decision(
        plan, unexecuted, load_suite(), receipts, keyring_from_env(), now=lambda: NOW
    )
    assert held["decision"] == "HOLD"
    assert any(
        "scorecard-not-executed" in m for m in held["candidates"]["beta-base"]["missingEvidence"]
    )


def test_selection_binds_serving_item_set_gpu_profile_and_scorecards(synthetic):
    """Planted defects the review named: a receipt whose serving argv is not
    the plan's, two candidates on different item sets, an unpinned item
    set, a GPU profile other than the plan's, and a scorecard citing text
    instead of its receipt — each HOLDs with the exact reason."""
    records, snapshots = synthetic
    base_only = {k: v for k, v in records.items() if v["trainingStage"] == "base"}
    base_only["alpha-base"] = {**base_only["alpha-base"], "pairedCandidate": None}
    two_banks = [
        *ITEM_BANKS,
        {
            "kind": "private-holdout",
            "itemSetDigest": OTHER_BANK_DIGEST,
            "registryId": "synthetic-holdout",
        },
    ]
    plan = sign_bakeoff_plan(
        _build(base_only, snapshots, item_banks=two_banks), "issuer", keyring_from_env()
    )
    good = {
        s: _receipt(plan, s, snapshots[s], receipt_id=f"{s}-bf16")
        for s in ("alpha-base", "beta-base")
    }
    cards = [_scorecard("alpha-base", 0.005), _scorecard("beta-base", 0.001)]

    def decide(receipts):
        return selection_decision(
            plan, cards, load_suite(), receipts, keyring_from_env(), now=lambda: NOW
        )

    assert decide(list(good.values()))["decision"] == "SELECTED_FOR_SFT_PENDING_APPROVAL"
    # A receipt bound to another serve (e.g. a different dtype/argv) holds.
    other_serve = _receipt(
        plan,
        "beta-base",
        snapshots["beta-base"],
        receipt_id="beta-base-bf16",
        serving_argv_digest="sha256:" + "5" * 64,
    )
    held = decide([good["alpha-base"], other_serve])
    assert held["decision"] == "HOLD"
    assert any(
        "receipt-serving-argv-not-plan" in m
        for m in held["candidates"]["beta-base"]["missingEvidence"]
    )
    # Two candidates of one track on different (both pinned) item sets hold.
    other_set = _receipt(
        plan,
        "beta-base",
        snapshots["beta-base"],
        receipt_id="beta-base-bf16",
        item_set_digest=OTHER_BANK_DIGEST,
    )
    held = decide([good["alpha-base"], other_set])
    assert held["decision"] == "HOLD"
    assert any(r.startswith("item-set-not-identical:base_bakeoff") for r in held["holdReasons"])
    # An item set the plan does not pin holds (a relabelled seed bank).
    unpinned = _receipt(
        plan,
        "beta-base",
        snapshots["beta-base"],
        receipt_id="beta-base-bf16",
        item_set_digest="sha256:" + "6" * 64,
    )
    held = decide([good["alpha-base"], unpinned])
    assert any(
        "receipt-item-set-not-pinned-in-plan" in m
        for m in held["candidates"]["beta-base"]["missingEvidence"]
    )
    # A GPU profile other than the plan's holds (the record itself is checked too).
    rtx = _receipt(
        plan,
        "beta-base",
        snapshots["beta-base"],
        receipt_id="beta-base-bf16",
        gpu_profile="rtx-6000-ada-48gb",
        gpu_record=dict(RTX_RECORD),
    )
    held = decide([good["alpha-base"], rtx])
    assert any(
        "receipt-gpu-profile-not-plan:rtx-6000-ada-48gb!=a100-pcie-80gb" in m
        for m in held["candidates"]["beta-base"]["missingEvidence"]
    )
    # A scorecard citing arbitrary text is not bound to its receipt.
    loose = [_scorecard("alpha-base", 0.005), _scorecard("beta-base", 0.001, evidence="synthetic")]
    held = selection_decision(
        plan, loose, load_suite(), list(good.values()), keyring_from_env(), now=lambda: NOW
    )
    assert held["decision"] == "HOLD"
    assert any(
        "scorecard-not-bound-to-receipt" in m
        for m in held["candidates"]["beta-base"]["missingEvidence"]
    )
    # Binding by the execution-record digest is accepted too.
    by_digest = [
        _scorecard("alpha-base", 0.005, evidence=good["alpha-base"].execution_record_digest),
        _scorecard("beta-base", 0.001, evidence=good["beta-base"].execution_record_digest),
    ]
    assert (
        selection_decision(
            plan, by_digest, load_suite(), list(good.values()), keyring_from_env(), now=lambda: NOW
        )["decision"]
        == "SELECTED_FOR_SFT_PENDING_APPROVAL"
    )


def test_serving_precisions_are_closed_and_bound_in_the_plan(synthetic):
    records, snapshots = synthetic
    assert set(SERVING_PRECISIONS) == {"bf16"}
    assert set(CAPACITY_PROBE_PRECISIONS) == {"bf16", "nf4"}
    suite = load_bakeoff_suite()
    for stage in ("base", "post_trained"):
        assert set(suite["precisionVariants"][stage]) <= set(SERVING_PRECISIONS)
        assert set(suite["capacityProbeVariants"][stage]) <= set(CAPACITY_PROBE_PRECISIONS)
    mutated = json.loads(json.dumps(suite))
    mutated["precisionVariants"]["base"].append("int8")
    assert any(
        "precisionVariants:base:unknown-variant:int8" in i
        for i in bakeoff_suite_issues(mutated, load_suite())
    )
    plan = _build(records, snapshots)
    entry = next(c for c in plan["candidates"] if c["candidateSlug"] == "alpha-base")
    with pytest.raises(ValueError, match="precision-not-servable:int8"):
        serving_spec(entry, "int8")
    with pytest.raises(ValueError, match="precision-not-servable:nf4"):
        serving_spec(entry, "nf4")
    spec = serving_spec(entry, "bf16")
    assert spec["dtype"] == "bfloat16" and spec["quantization"] is None
    assert (
        "--dtype" in spec["argv"] and spec["argv"][spec["argv"].index("--dtype") + 1] == "bfloat16"
    )
    assert "--quantization" not in spec["argv"]
    assert spec["env"]["AIVO_SERVED_MODEL_DIGEST"] == snapshots["alpha-base"]["weightsDigest"]
    # The plan's run rows carry the digest; a tampered row is caught by verify.
    signed = sign_bakeoff_plan(plan, "issuer", keyring_from_env())
    tampered = json.loads(json.dumps(signed))
    tampered["candidatePrecisionRuns"][0]["dtype"] = "float16"
    issues = verify_bakeoff_plan(tampered, signed["pinnedDigest"], keyring_from_env())
    assert any(i.startswith("plan:run-serving-argv-mismatch:") for i in issues)
    relabelled = json.loads(json.dumps(signed))
    relabelled["candidatePrecisionRuns"][0]["precision"] = "int8"
    issues = verify_bakeoff_plan(relabelled, signed["pinnedDigest"], keyring_from_env())
    assert any(i.startswith("plan:run-precision-not-servable:") for i in issues)
    # A serving record must be EXACTLY the plan's serve for that run.
    record = {"recordKind": "bakeoff-serving-record", "planDigest": signed["pinnedDigest"], **spec}
    assert serving_record_issues(record, spec, signed["pinnedDigest"]) == []
    wrong = {
        **record,
        "argv": [*spec["argv"][:9], "float16", *spec["argv"][10:]],
        "dtype": "float16",
    }
    issues = serving_record_issues(wrong, spec, signed["pinnedDigest"])
    assert any(i.startswith("serving-record-not-plan-argv") for i in issues)
    assert "serving-record-dtype-mismatch:'float16'" in issues
    assert "serving-record-for-other-plan" in serving_record_issues(
        {**record, "planDigest": "sha256:" + "0" * 64}, spec, signed["pinnedDigest"]
    )


def test_gpu_profile_is_checked_against_the_captured_record():
    assert set(GPU_PROFILES) == {"a100-pcie-80gb", "rtx-6000-ada-48gb"}
    assert gpu_record_profile_issues(GPU_RECORD, "a100-pcie-80gb") == []
    assert gpu_record_profile_issues(RTX_RECORD, "rtx-6000-ada-48gb") == []
    issues = gpu_record_profile_issues(RTX_RECORD, "a100-pcie-80gb")
    assert any("gpuName=" in i for i in issues) and any("gpuMemoryMiB=" in i for i in issues)
    assert gpu_record_profile_issues(GPU_RECORD, "h100")[0].startswith("gpu-profile-unknown")
    small = {**GPU_RECORD, "gpuMemoryMiB": 40960}
    assert any(
        "gpuMemoryMiB=40960<80000" in i for i in gpu_record_profile_issues(small, "a100-pcie-80gb")
    )


# ── Legal review requests ─────────────────────────────────────────────


def test_legal_review_requests_for_committed_candidates_record_no_decision(monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    records, _ = load_registry()
    for slug, record in records.items():
        snapshot = load_snapshot_document(slug)
        from aivo_ml.acquisition.approvals import verify_ladder

        ladder = verify_ladder(snapshot, None) if snapshot else None
        if video_layout_for_record(record) is not None:
            with pytest.raises(ValueError, match="video artifacts require their own legal review"):
                build_legal_review_request(
                    record, record.get("upstreamRecheck"), snapshot, ladder, now=lambda: NOW
                )
            continue
        request = build_legal_review_request(
            record, record["upstreamRecheck"], snapshot, ladder, now=lambda: NOW
        )
        assert request["decision"] is None and request["decisionRequired"] is True
        assert request["requestKind"] == "base-model-legal-review-request"
        assert len(request["operativeTerms"]) == len(APACHE_2_0_OPERATIVE_TERMS) == 9
        assert {t["section"] for t in request["operativeTerms"]} >= {
            "2",
            "3",
            "4(a)",
            "4(b)",
            "4(c)",
            "4(d)",
            "6",
            "7",
        }
        assert len(request["reviewQuestions"]) == 6
        assert request["licenseEvidence"]["upstreamDeclaredLicense"] == "apache-2.0"
        assert content_field_leaks(request) == []
        if snapshot is not None:
            assert (
                "ladder-signatures-unverifiable-here: BLOCKED_REAL_ENV (no program key in this environment)"
                in request["openFindings"]
            )
            reviewers = {
                str(a.get("reviewer", "")).strip().lower() for a in snapshot.get("approvals", [])
            }
            if len(snapshot.get("approvals", [])) > 1 and len(reviewers) == 1:
                assert any(
                    f.startswith("ladder-reviewers-not-distinct") for f in request["openFindings"]
                ), slug
        else:
            assert any(f.startswith("no-frozen-snapshot") for f in request["openFindings"])
        if slug.startswith("ministral"):
            assert any(f.startswith("no-NOTICE-file-upstream") for f in request["openFindings"])
            assert any("extra_gated_description" in f for f in request["openFindings"])
        if slug == "ministral-3-8b-instruct-2512":
            assert any(
                f.startswith("upstream-weights-are-quantized:fp8") for f in request["openFindings"]
            )


# ── CLIs ──────────────────────────────────────────────────────────────


def _cli(script, *args, key=True, timeout=180):
    env = dict(os.environ)
    env.pop("AIVO_TRAINING_RECEIPT_KEY_V1", None)
    if key:
        env.update(KEY_ENV)
    return subprocess.run(
        [sys.executable, str(script), *args],
        capture_output=True,
        text=True,
        env=env,
        timeout=timeout,
        check=False,
    )


def test_plan_cli_build_sign_verify_and_refusals(tmp_path):
    out = tmp_path / "plan.json"
    proc = _cli(PLAN_SCRIPT, "validate-suite")
    assert proc.returncode == 0
    proc = _cli(
        PLAN_SCRIPT, "build", "--out", str(out), "--now", NOW, "--plan-id", "bakeoff-cli-test"
    )
    assert proc.returncode == 1  # not READY here, ever
    summary = json.loads(proc.stdout)
    assert summary["status"] in ("BLOCKED_REAL_ENV", "HOLD") and summary["signed"] is False
    assert any(r.startswith("item-banks-not-pinned") for r in summary["statusReasons"])
    banks = tmp_path / "item-banks.json"
    banks.write_text(json.dumps(ITEM_BANKS))
    proc = _cli(
        PLAN_SCRIPT,
        "build",
        "--out",
        str(tmp_path / "p2.json"),
        "--now",
        NOW,
        "--item-banks",
        str(banks),
    )
    assert proc.returncode == 1
    reasons = json.loads(proc.stdout)["statusReasons"]
    assert any("registryId-not-registered:synthetic-holdout" in r for r in reasons), reasons
    proc = _cli(PLAN_SCRIPT, "build", "--out", str(tmp_path / "p2.json"), "--now", NOW)
    assert proc.returncode == 1
    proc = _cli(PLAN_SCRIPT, "sign", "--plan", str(out), "--signer", "issuer", key=False)
    assert proc.returncode == 2 and "BLOCKED_REAL_ENV" in proc.stdout
    proc = _cli(PLAN_SCRIPT, "sign", "--plan", str(out), "--signer", "issuer")
    assert proc.returncode == 0
    digest = json.loads(proc.stdout)["pinnedDigest"]
    proc = _cli(PLAN_SCRIPT, "verify", "--plan", str(out))
    assert proc.returncode == 1 and "plan-digest-not-pinned" in proc.stdout
    proc = _cli(PLAN_SCRIPT, "verify", "--plan", str(out), "--expected-digest", digest)
    assert proc.returncode == 0, proc.stdout
    # No serving record is ever written for a plan that cannot back a live run.
    record = tmp_path / "serving-record.json"
    proc = _cli(
        PLAN_SCRIPT,
        "serving-record",
        "--plan",
        str(out),
        "--expected-digest",
        digest,
        "--candidate",
        "qwen3.5-9b-base",
        "--out",
        str(record),
    )
    assert proc.returncode == 2 and "plan-not-ready" in proc.stdout and not record.exists()
    decision = tmp_path / "decision.json"
    proc = _cli(
        PLAN_SCRIPT,
        "select",
        "--plan",
        str(out),
        "--expected-digest",
        digest,
        "--out",
        str(decision),
        "--now",
        NOW,
    )
    assert proc.returncode == 1
    assert json.loads(decision.read_text())["decision"] == "HOLD"
    legal = tmp_path / "legal"
    proc = _cli(PLAN_SCRIPT, "legal-request", "--out", str(legal), "--now", NOW)
    assert proc.returncode == 0
    # The Apache requests cover text candidates. The video acquisition
    # packet carries the legal rung for video artifacts.
    written = {
        path.name.removesuffix(".legal-review-request.json")
        for path in legal.glob("*.legal-review-request.json")
    }
    committed, load_issues = load_registry()
    assert not load_issues and written == set(committed) - set(VIDEO_ARTIFACTS)
    assert len(written) >= 4
    report = json.loads(proc.stdout)
    assert set(report["videoReviewRequired"]) == set(VIDEO_ARTIFACTS)
    assert report["decisionsRecorded"] == 0


def test_run_bakeoff_items_refuses_live_runs_outside_a_plan_and_binds_dry_runs(tmp_path, synthetic):
    records, snapshots = synthetic
    plan_path = tmp_path / "plan.json"
    plan = sign_bakeoff_plan(_build(records, snapshots), "issuer", keyring_from_env())
    plan_path.write_text(json.dumps(plan))
    out = tmp_path / "record.json"
    # A live endpoint without a plan is refused before any request.
    proc = _cli(
        RUN_SCRIPT,
        "--served-model-name",
        "x",
        "--endpoint",
        "http://127.0.0.1:9",
        "--out",
        str(out),
    )
    assert proc.returncode == 2 and "live-run-without-plan" in proc.stdout
    # A live run for a candidate outside the plan is refused before any request.
    proc = _cli(
        RUN_SCRIPT,
        "--served-model-name",
        "x",
        "--endpoint",
        "http://127.0.0.1:9",
        "--out",
        str(out),
        "--plan",
        str(plan_path),
        "--expected-plan-digest",
        plan["pinnedDigest"],
        "--candidate",
        "gamma-base",
    )
    assert proc.returncode == 2 and "candidate-not-in-plan:gamma-base" in proc.stdout
    assert not out.exists()
    # A wrong handed-out digest is refused.
    proc = _cli(
        RUN_SCRIPT,
        "--served-model-name",
        "x",
        "--out",
        str(out),
        "--plan",
        str(plan_path),
        "--expected-plan-digest",
        "sha256:" + "0" * 64,
        "--candidate",
        "alpha-base",
    )
    assert proc.returncode == 2 and "plan-digest-mismatch" in proc.stdout
    # A dry run binds and writes a BLOCKED_REAL_ENV receipt.
    receipt_out = tmp_path / "receipt.json"
    proc = _cli(
        RUN_SCRIPT,
        "--served-model-name",
        "alpha-base",
        "--out",
        str(out),
        "--plan",
        str(plan_path),
        "--expected-plan-digest",
        plan["pinnedDigest"],
        "--candidate",
        "alpha-base",
        "--receipt-out",
        str(receipt_out),
    )
    assert proc.returncode == 1, proc.stdout
    record = json.loads(out.read_text())
    assert (
        record["outcome"] == "BLOCKED_REAL_ENV"
        and record["planBinding"]["planDigest"] == plan["pinnedDigest"]
    )
    receipt = BakeoffRunReceipt.from_dict(json.loads(receipt_out.read_text()))
    assert receipt.outcome == "BLOCKED_REAL_ENV" and receipt.validate(keyring_from_env()) == []
    assert receipt.weights_digest == snapshots["alpha-base"]["weightsDigest"]


# ── GPU record: captured on the Pod, parsed, never typed in ───────────


def test_gpu_record_parses_nvidia_smi_and_refuses_everything_else():
    assert gpu_record_issues(GPU_RECORD) == []
    assert GPU_RECORD["gpuName"] == "NVIDIA A100 80GB PCIe"
    assert GPU_RECORD["gpuCount"] == 1 and GPU_RECORD["gpuMemoryMiB"] == 81920
    assert GPU_RECORD["driverVersion"] == "550.54.15"
    assert GPU_RECORD["capturedBy"].startswith("nvidia-smi --query-gpu=")
    two = gpu_record_from_nvidia_smi(NVIDIA_SMI_ONE_A100 * 2, NOW)
    assert two["gpuCount"] == 2 and two["gpuMemoryMiB"] == 81920
    with pytest.raises(ValueError, match="no GPU"):
        gpu_record_from_nvidia_smi("\n", NOW)
    with pytest.raises(ValueError, match="mixed"):
        gpu_record_from_nvidia_smi(
            NVIDIA_SMI_ONE_A100 + "NVIDIA H100 80GB HBM3, 81559, 550.54.15\n", NOW
        )
    with pytest.raises(ValueError, match="not numeric"):
        gpu_record_from_nvidia_smi("NVIDIA A100 80GB PCIe, lots, 550.54.15\n", NOW)
    with pytest.raises(ValueError, match=r"not name,memory\.total,driver_version"):
        gpu_record_from_nvidia_smi("NVIDIA A100 80GB PCIe\n", NOW)
    assert gpu_record_issues({}) == ["gpu-record-missing-or-empty"]
    assert gpu_record_issues("A100") == ["gpu-record-missing-or-empty"]
    bad = {**GPU_RECORD, "gpuCount": 0, "gpuMemoryMiB": True, "capturedAtUtc": "today"}
    issues = gpu_record_issues(bad)
    assert {
        "gpu-record-invalid:gpuCount",
        "gpu-record-invalid:gpuMemoryMiB",
        "gpu-record-invalid:capturedAtUtc",
    } <= set(issues)
    leaked = {**GPU_RECORD, "note": "hf_" + "a" * 30}
    assert any(i.startswith("gpu-record-credential-material") for i in gpu_record_issues(leaked))


def test_capture_gpu_record_cli_is_blocked_without_a_gpu_and_writes_nothing(tmp_path):
    out = tmp_path / "gpu-record.json"
    env = dict(os.environ)
    env["PATH"] = str(tmp_path / "empty-bin")  # no nvidia-smi reachable
    (tmp_path / "empty-bin").mkdir()
    proc = subprocess.run(
        [sys.executable, str(PLAN_SCRIPT), "capture-gpu-record", "--out", str(out)],
        capture_output=True,
        text=True,
        env=env,
        timeout=120,
        check=False,
    )
    assert proc.returncode == 2, proc.stdout + proc.stderr
    summary = json.loads(proc.stdout)
    assert summary["outcome"] == "BLOCKED_REAL_ENV"
    assert not out.exists()


# ── Operator steps: every command parses with the REAL parsers ────────


def _load_script_module(path: Path):
    name = f"cc29_operator_steps_{path.stem}"
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    sys.modules[name] = module  # dataclasses resolve annotations through sys.modules
    spec.loader.exec_module(module)
    return module


def _segments(command: str) -> list[list[str]]:
    """Split a shell line into simple commands, dropping env assignments."""
    segments: list[list[str]] = [[]]
    for token in shlex.split(command):
        if token in ("&&", "&", ";"):
            segments.append([])
        else:
            segments[-1].append(token)
    cleaned = []
    for raw in segments:
        seg = list(raw)
        while (
            seg
            and "=" in seg[0]
            and not seg[0].startswith("-")
            and seg[0].split("=", 1)[0].isupper()
        ):
            seg = seg[1:]
        if seg:
            cleaned.append(seg)
    return cleaned


def _parses_without_usage_error(argv: list[str], cwd: Path) -> None:
    """For scripts outside this mission's areas: run them for real with the
    placeholder argv; an argparse usage error is the ONLY failure that
    counts (a missing placeholder file fails later, after parsing)."""
    proc = subprocess.run(
        [sys.executable, *argv], capture_output=True, text=True, cwd=cwd, timeout=300, check=False
    )
    assert not (proc.returncode == 2 and "usage:" in proc.stderr), (argv, proc.stderr[-800:])
    assert "unrecognized arguments" not in proc.stderr, (argv, proc.stderr[-800:])
    assert "error: the following arguments are required" not in proc.stderr, (argv, proc.stderr)


def test_operator_steps_are_executable_as_written(synthetic, tmp_path):
    """Every operatorSteps command parses with the real parsers, the run
    step carries every flag an EXECUTED receipt needs, the select step
    uses the select parser's flag, and the vLLM argv is the approved one."""
    records, snapshots = synthetic
    # External scripts run for real with the placeholder argv: their relative
    # outputs (`<evidence>/…`) land here, never in the repository root.
    scratch = tmp_path / "operator-steps"
    scratch.mkdir()
    plan = _build(records, snapshots)
    plan_cli = _load_script_module(PLAN_SCRIPT)
    run_cli = _load_script_module(RUN_SCRIPT)
    acquire_cli = _load_script_module(ACQUIRE_SCRIPT)
    vllm_config = _load_script_module(ML_ROOT / "runtime" / "vllm_config.py")
    parsers = {
        "ml/scripts/bakeoff_plan.py": plan_cli.build_parser(),
        "ml/scripts/run_bakeoff_items.py": run_cli.build_parser(),
        "ml/scripts/acquire_base_model.py": acquire_cli.build_parser(),
    }
    external_checked: set[tuple[str, ...]] = set()
    seen = {"run": 0, "select": 0, "gpu": 0, "vllm": 0, "probe": 0, "serving": 0, "build": 0}
    for step in plan["operatorSteps"]:
        assert step["status"] == "BLOCKED_REAL_ENV"
        # Placeholders are single shell tokens; a space inside one silently
        # splits an operator command (the defect the review found).
        assert not re.search(r"<[^>]* [^>]*>", step["command"]), step["command"]
        for seg in _segments(step["command"]):
            head = seg[0]
            if head == "python3" and seg[1] in parsers:
                args = parsers[seg[1]].parse_args(seg[2:])
                if seg[1].endswith("run_bakeoff_items.py"):
                    seen["run"] += 1
                    assert args.endpoint and args.plan and args.expected_plan_digest
                    assert args.candidate == step["candidateSlug"] == args.served_model_name
                    assert args.precision == step["precision"]
                    assert args.item_bank_kind in SELECTABLE_ITEM_BANK_KINDS
                    assert args.items and args.gpu_record and args.receipt_out and args.out
                    assert (
                        args.serving_record
                        == f"<evidence>/serving-record-{args.candidate}-{args.precision}.json"
                    )
                elif seg[1].endswith("bakeoff_plan.py") and args.command == "serving-record":
                    seen["serving"] += 1
                    assert args.candidate == step["candidateSlug"]
                    assert args.precision == step["precision"] == "bf16"
                    assert args.expected_digest == "<pinned-digest>"
                    assert (
                        args.out
                        == f"<evidence>/serving-record-{args.candidate}-{args.precision}.json"
                    )
                    assert step["servingArgvDigest"] == _serving_digest(
                        plan, args.candidate, args.precision
                    )
                elif seg[1].endswith("bakeoff_plan.py") and args.command == "build":
                    seen["build"] += 1
                    assert args.runtime_pins and args.item_banks
                elif seg[1].endswith("bakeoff_plan.py") and args.command == "select":
                    seen["select"] += 1
                    assert args.expected_digest == "<pinned-digest>"
                    assert args.scorecards and args.receipts and args.out
                elif seg[1].endswith("bakeoff_plan.py") and args.command == "capture-gpu-record":
                    seen["gpu"] += 1
                    assert args.out.endswith("gpu-record.json")
            elif head == "python3" and seg[1] == "-c":
                assert "vllm" in seg[2] and "transformers" in seg[2] and "torch" in seg[2]
            elif head == "python3":
                assert (REPO_ROOT / seg[1]).is_file(), seg[1]
                shape = (seg[1], *sorted(t for t in seg[2:] if t.startswith("--")))
                if shape not in external_checked:
                    external_checked.add(shape)
                    _parses_without_usage_error([str(REPO_ROOT / seg[1]), *seg[2:]], scratch)
                if seg[1].endswith("capacity_probe.py"):
                    seen["probe"] += 1
                    assert step["capacityProbe"] in CAPACITY_PROBE_PRECISIONS
                    assert ("--quantization" in seg) == (step["capacityProbe"] == "nf4")
            elif head == "bash":
                assert (REPO_ROOT / seg[1]).is_file(), seg[1]
            elif head == "vllm":
                seen["vllm"] += 1
                assert seg[1] == "serve"
                argv = seg[2:]
                entry = next(
                    c for c in plan["candidates"] if c["candidateSlug"] == step["candidateSlug"]
                )
                extra = []
                if any(a.startswith("--limit-mm-per-prompt") for a in argv):
                    assert entry["visionTowerPresent"] is True
                if "--tokenizer-mode" in argv:
                    extra = ["--tokenizer-mode", "mistral"]
                cfg = vllm_config.VllmRuntimeConfig(
                    model_snapshot_dir=argv[argv.index("--model") + 1],
                    served_model_name=step["candidateSlug"],
                    weights_digest=entry["weightsDigest"],
                    dtype=argv[argv.index("--dtype") + 1],
                    vision_enabled=bool(entry["visionTowerPresent"]),
                    extra_args=tuple(extra),
                )
                assert vllm_config.validate_runtime_config(cfg) == []
                assert argv == cfg.to_args(), (argv, cfg.to_args())
                assert (
                    cfg.model_snapshot_dir == f"/models/{step['candidateSlug']}/{entry['revision']}"
                )
                # The served argv IS the plan's bound serve for this precision.
                spec = serving_spec(entry, step["precision"])
                assert argv == spec["argv"] and cfg.to_env() == spec["env"]
                assert spec["servingArgvDigest"] == step["servingArgvDigest"]
                assert (
                    argv[argv.index("--dtype") + 1]
                    == SERVING_PRECISIONS[step["precision"]]["dtype"]
                )
            else:
                raise AssertionError(f"unexpected operator command head {head!r}: {seg}")
    runs = [(r["candidateSlug"], r["precision"]) for r in plan["candidatePrecisionRuns"]]
    assert seen["run"] == seen["vllm"] == seen["serving"] == len(runs) > 0
    assert seen["probe"] == len(plan["capacityProbeRuns"]) > len(runs)
    assert seen["select"] == 1 and seen["gpu"] == 1 and seen["build"] == 1


# ── Live run end to end on loopback: receipt validates, selection can select ──


class _FakeChatServer(http.server.ThreadingHTTPServer):
    daemon_threads = True
    requests_seen = 0
    model_probes = 0
    served_models = ("alpha-base", "beta-base", "alpha-instruct")
    max_model_len = 16384


class _FakeChatHandler(http.server.BaseHTTPRequestHandler):
    def _send(self, body: bytes) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):  # http.server API name
        self.server.model_probes += 1
        assert self.path == "/v1/models", self.path
        self._send(
            json.dumps(
                {
                    "object": "list",
                    "data": [
                        {"id": m, "object": "model", "max_model_len": self.server.max_model_len}
                        for m in self.server.served_models
                    ],
                }
            ).encode()
        )

    def do_POST(self):  # http.server API name
        length = int(self.headers.get("Content-Length") or 0)
        payload = json.loads(self.rfile.read(length) or b"{}")
        self.server.requests_seen += 1
        body = json.dumps(
            {"choices": [{"message": {"content": f"synthetic answer to {payload.get('model')}"}}]}
        ).encode()
        self._send(body)

    def log_message(self, *args):  # silent
        return


@pytest.fixture
def fake_chat_server():
    server = _FakeChatServer(("127.0.0.1", 0), _FakeChatHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield server, f"http://127.0.0.1:{server.server_address[1]}"
    finally:
        server.shutdown()
        server.server_close()


def _holdout_bank(path: Path, kind="private-holdout", prefix="t") -> Path:
    manifest = load_suite()
    bank = {
        "$comment": "SYNTHETIC test fixture in a temporary directory; never committed",
        "suiteVersion": manifest["suiteVersion"],
        "itemBankKind": kind,
        "items": _bank_items(prefix),
    }
    path.write_text(json.dumps(bank))
    return path


def _serving_record(tmp_path: Path, plan_path: Path, plan, slug, precision="bf16") -> Path:
    """The serving record the shipped `serving-record` command writes."""
    out = tmp_path / f"serving-record-{slug}-{precision}.json"
    proc = _cli(
        PLAN_SCRIPT,
        "serving-record",
        "--plan",
        str(plan_path),
        "--expected-digest",
        plan["pinnedDigest"],
        "--candidate",
        slug,
        "--precision",
        precision,
        "--out",
        str(out),
        "--now",
        NOW,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr
    record = json.loads(out.read_text())
    assert record["servingArgvDigest"] == _serving_digest(plan, slug, precision)
    assert record["commandLine"].startswith("VLLM_ALLOW_RUNTIME_LORA_UPDATING=0 ")
    assert " vllm serve --model /models/" in record["commandLine"]
    return out


def _scorecard_file(directory: Path, slug, precision, cost, evidence=None) -> None:
    card = _scorecard(slug, cost, precision=precision, evidence=evidence)
    directory.mkdir(parents=True, exist_ok=True)
    (directory / f"{slug}-{precision}.json").write_text(
        json.dumps(
            {
                "candidateSlug": card.candidate_slug,
                "trainingStage": card.training_stage,
                "evaluationTrack": card.evaluation_track,
                "precision": card.precision,
                "suiteVersion": card.suite_version,
                "executed": card.executed,
                "executionEvidence": card.execution_evidence,
                "categoryResults": card.category_results,
                "imageItemsExecuted": card.image_items_executed,
                "operational": card.operational,
                "successfulResponseRate": card.successful_response_rate,
                "costPerSuccessfulResponse": card.cost_per_successful_response,
            }
        )
    )


def _live_argv(
    plan_path, plan, slug, precision, endpoint, items, gpu, out, receipt, serving=None, **over
):
    args = {
        "--served-model-name": slug,
        "--endpoint": endpoint,
        "--items": str(items),
        "--item-bank-kind": "private-holdout",
        "--out": str(out),
        "--plan": str(plan_path),
        "--expected-plan-digest": plan["pinnedDigest"],
        "--candidate": slug,
        "--precision": precision,
        "--gpu-record": str(gpu),
        "--serving-record": str(serving) if serving is not None else None,
        "--receipt-out": str(receipt),
    }
    args.update(over)
    return [t for k, v in args.items() if v is not None for t in (k, v)]


def test_live_run_writes_a_receipt_that_validates_and_selection_can_select(
    tmp_path, synthetic, fake_chat_server
):
    server, endpoint = fake_chat_server
    records, snapshots = synthetic
    base_only = {k: v for k, v in records.items() if v["trainingStage"] == "base"}
    base_only["alpha-base"] = {**base_only["alpha-base"], "pairedCandidate": None}
    plan = sign_bakeoff_plan(_build(base_only, snapshots), "issuer", keyring_from_env())
    plan_path = tmp_path / "plan.json"
    plan_path.write_text(json.dumps(plan))
    items = _holdout_bank(tmp_path / "bank.json")
    gpu = tmp_path / "gpu-record.json"
    gpu.write_text(json.dumps(GPU_RECORD))
    receipts_dir = tmp_path / "receipts"
    receipts_dir.mkdir()
    cards_dir = tmp_path / "scorecards"
    costs = {"alpha-base": 0.005, "beta-base": 0.001}
    runs = [(r["candidateSlug"], r["precision"]) for r in plan["candidatePrecisionRuns"]]
    assert len(runs) == 2 and {p for _, p in runs} == {"bf16"}
    receipt_ids = {}
    for slug, precision in runs:
        out = tmp_path / f"execution-{slug}-{precision}.json"
        receipt_path = receipts_dir / f"run-receipt-{slug}-{precision}.json"
        serving = _serving_record(tmp_path, plan_path, plan, slug, precision)
        proc = _cli(
            RUN_SCRIPT,
            *_live_argv(
                plan_path, plan, slug, precision, endpoint, items, gpu, out, receipt_path, serving
            ),
        )
        assert proc.returncode == 0, proc.stdout + proc.stderr
        summary = json.loads(proc.stdout)
        assert summary["outcome"] == "EXECUTED" and summary["itemsExecuted"] == 4
        record = json.loads(out.read_text())
        assert record["itemBankKind"] == "private-holdout" and record["executed"] is True
        assert record["planBinding"]["planDigest"] == plan["pinnedDigest"]
        assert record["itemSetDigest"] == BANK_DIGEST
        assert record["servedRuntime"]["servingArgvDigest"] == _serving_digest(
            plan, slug, precision
        )
        assert record["servedRuntime"]["dtype"] == "bfloat16"
        assert record["servedRuntime"]["modelsEndpoint"] == {"id": slug, "maxModelLen": 16384}
        receipt = BakeoffRunReceipt.from_dict(json.loads(receipt_path.read_text()))
        assert receipt.validate(keyring_from_env()) == [], receipt.validate(keyring_from_env())
        assert receipt.outcome == "EXECUTED" and receipt.precision == precision
        assert receipt.gpu_record == GPU_RECORD and receipt.gpu_profile == "a100-pcie-80gb"
        assert receipt.item_set_digest == record["itemSetDigest"] == BANK_DIGEST
        assert receipt.runtime_image_digest == PINS["inferenceImageDigest"]
        assert receipt.serving_argv_digest == _serving_digest(plan, slug, precision)
        assert receipt.served_dtype == "bfloat16" and receipt.served_quantization is None
        receipt_ids[(slug, precision)] = receipt.receipt_id
        _scorecard_file(cards_dir, slug, precision, costs[slug], evidence=receipt.receipt_id)
    assert server.requests_seen == 4 * len(runs)
    assert server.model_probes == len(runs)
    # The library decision over the receipts the CLI wrote.
    receipts = [
        BakeoffRunReceipt.from_dict(json.loads(p.read_text()))
        for p in sorted(receipts_dir.glob("*.json"))
    ]
    cards = [_scorecard(s, costs[s], precision=p, evidence=receipt_ids[(s, p)]) for s, p in runs]
    decision = selection_decision(
        plan, cards, load_suite(), receipts, keyring_from_env(), now=lambda: NOW
    )
    assert decision["decision"] == "SELECTED_FOR_SFT_PENDING_APPROVAL", decision
    assert decision["selectedCandidate"] == "beta-base"
    # The shipped `select` command, exactly as the operator step spells it.
    decision_path = tmp_path / "selection-decision.json"
    proc = _cli(
        PLAN_SCRIPT,
        "select",
        "--plan",
        str(plan_path),
        "--expected-digest",
        plan["pinnedDigest"],
        "--scorecards",
        str(cards_dir),
        "--receipts",
        str(receipts_dir),
        "--out",
        str(decision_path),
        "--now",
        NOW,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr
    written = json.loads(decision_path.read_text())
    assert written["decision"] == "SELECTED_FOR_SFT_PENDING_APPROVAL"
    assert written["selectedCandidate"] == "beta-base" and written["approvesNothing"] is True
    # A tampered receipt on disk holds the decision again.
    victim = next(iter(sorted(receipts_dir.glob("*beta-base-bf16.json"))))
    doc = json.loads(victim.read_text())
    doc["gpuRecord"]["gpuCount"] = 8
    victim.write_text(json.dumps(doc))
    proc = _cli(
        PLAN_SCRIPT,
        "select",
        "--plan",
        str(plan_path),
        "--expected-digest",
        plan["pinnedDigest"],
        "--scorecards",
        str(cards_dir),
        "--receipts",
        str(receipts_dir),
        "--out",
        str(decision_path),
        "--now",
        NOW,
    )
    assert proc.returncode == 1
    held = json.loads(decision_path.read_text())
    assert held["decision"] == "HOLD"
    assert any(
        "payload-digest-mismatch" in m for m in held["candidates"]["beta-base"]["missingEvidence"]
    )


def test_live_run_refusals_happen_before_any_request(tmp_path, synthetic, fake_chat_server):
    server, endpoint = fake_chat_server
    records, snapshots = synthetic
    plan = sign_bakeoff_plan(_build(records, snapshots), "issuer", keyring_from_env())
    plan_path = tmp_path / "plan.json"
    plan_path.write_text(json.dumps(plan))
    items = _holdout_bank(tmp_path / "bank.json")
    seeds = _holdout_bank(tmp_path / "seeds.json", kind="synthetic-seed")
    # A relabelled seed bank: kind says private-holdout, items are NOT the pinned set.
    relabelled = _holdout_bank(tmp_path / "relabelled.json", prefix="seed")
    gpu = tmp_path / "gpu-record.json"
    gpu.write_text(json.dumps(GPU_RECORD))
    rtx = tmp_path / "rtx-gpu.json"
    rtx.write_text(json.dumps(RTX_RECORD))
    typed = tmp_path / "typed-gpu.json"
    typed.write_text(json.dumps({"gpu": "A100"}))
    out = tmp_path / "execution.json"
    receipt = tmp_path / "receipt.json"
    serving = _serving_record(tmp_path, plan_path, plan, "alpha-base")
    beta_serving = _serving_record(tmp_path, plan_path, plan, "beta-base")
    tampered_serving = tmp_path / "tampered-serving.json"
    doc = json.loads(serving.read_text())
    doc["argv"][doc["argv"].index("--dtype") + 1] = "float16"
    tampered_serving.write_text(json.dumps(doc))

    def refused(expected: str, **over):
        proc = _cli(
            RUN_SCRIPT,
            *_live_argv(
                plan_path,
                plan,
                "alpha-base",
                "bf16",
                endpoint,
                items,
                gpu,
                out,
                receipt,
                serving,
                **over,
            ),
        )
        assert proc.returncode == 2, (expected, proc.stdout, proc.stderr)
        issues = json.loads(proc.stdout)["issues"]
        assert any(expected in i for i in issues), (expected, issues)
        assert not out.exists() and not receipt.exists()

    refused("live-run-without-items", **{"--items": None})
    refused(
        "item-bank-kind-not-selectable:synthetic-seed", **{"--item-bank-kind": "synthetic-seed"}
    )
    refused(
        "item-bank-kind-not-selectable:committed-probes", **{"--item-bank-kind": "committed-probes"}
    )
    refused(
        "item-bank-kind-mismatch:file=synthetic-seed:flag=private-holdout",
        **{"--items": str(seeds)},
    )
    refused("precision-not-in-plan:fp16", **{"--precision": "fp16"})
    refused("served-model-name-not-candidate:alias!=alpha-base", **{"--served-model-name": "alias"})
    refused("live-run-without-receipt-out", **{"--receipt-out": None})
    refused("live-run-without-gpu-record", **{"--gpu-record": None})
    refused("gpu-record-missing:gpuName", **{"--gpu-record": str(typed)})
    refused("gpu-record-unreadable", **{"--gpu-record": str(tmp_path / "absent.json")})
    refused("gpu-record-not-plan-profile:a100-pcie-80gb", **{"--gpu-record": str(rtx)})
    refused("item-bank-not-pinned-in-plan", **{"--items": str(relabelled)})
    refused("live-run-without-serving-record", **{"--serving-record": None})
    refused("serving-record-not-plan-argv", **{"--serving-record": str(tampered_serving)})
    refused("serving-record-for-other-run", **{"--serving-record": str(beta_serving)})
    refused("serving-record-unreadable", **{"--serving-record": str(tmp_path / "absent.json")})
    assert server.requests_seen == 0 and server.model_probes == 0
    # The endpoint must SERVE the candidate under its own name with the
    # plan's bound; the probe is the only request made before a refusal.
    server.served_models = ("someone-else",)
    refused("served-model-not-candidate:alpha-base")
    server.served_models = ("alpha-base",)
    server.max_model_len = 4096
    refused("served-max-model-len-not-plan:4096!=16384")
    server.max_model_len = 16384
    assert server.requests_seen == 0 and server.model_probes == 2
    # The fully specified run then executes, and the seed default is
    # untouched for dry runs (no endpoint → BLOCKED_REAL_ENV receipt).
    proc = _cli(
        RUN_SCRIPT,
        *_live_argv(
            plan_path, plan, "alpha-base", "bf16", endpoint, items, gpu, out, receipt, serving
        ),
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert server.requests_seen == 4
