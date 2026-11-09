"""CC-30 — after each candidate: the full automated suite (CC-04's
``run_suite``) is wired in and bound to the run receipt; artifacts go to
the immutable object store through the CC-02/03 abstraction (write-once,
content-addressed keys; no credential → BLOCKED_REAL_ENV); nothing here can
register anything beyond ``offline``."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.receipts import SigningKeyring
from aivo_ml.tokenizer.bpe import train_bpe
from aivo_ml.training.config import ModelConfig
from aivo_ml.training.stop_conditions import StopPolicy

torch = pytest.importorskip("torch")

from aivo_ml.evals.generation import BoundedGenerator, GenerationBounds, make_loss_fn  # noqa: E402
from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1, EvalAssets  # noqa: E402
from aivo_ml.promotion import PromotionRefused, build_candidate_registration  # noqa: E402
from aivo_ml.training.adapter_run import (  # noqa: E402
    OBJECT_KEY_PATTERNS,
    AdapterDataset,
    AdapterExample,
    ExperimentPlan,
    ReceiptContext,
    attach_low_rank_adapters,
    evaluate_candidate,
    object_key_issues,
    run_object_keys,
    train_adapter,
    upload_run_artifacts,
)
from aivo_ml.training.model import build_model  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[2]
INFRA = REPO_ROOT / "infra" / "runpod"
if str(INFRA) not in sys.path:
    sys.path.insert(0, str(INFRA))

from aivo_runpod.config import validate_object_key  # noqa: E402
from aivo_runpod.storage import LocalDirArtifactStore, S3ArtifactStore, StorageRefused  # noqa: E402

KEYRING = SigningKeyring(keys={1: "eval-upload-test-key"}, active_version=1)
TEXTS = [
    "Adding two whole numbers means combining their amounts into one total. ",
    "Place value tells us how much a digit is worth by its position. ",
    "A triangle has three sides and three corners. ",
    "First ask what the student already knows, then give one hint at a time. ",
]


def _examples():
    return [
        AdapterExample(
            f"Explain: {t}", f"Sure. {t}", f"src-{i}", "t-explain", "k-math", slice="explanation"
        )
        for i, t in enumerate(TEXTS)
    ]


def _trained(tmp_path):
    tokenizer = train_bpe([t * 3 for t in TEXTS], vocab_size=320)
    config = ModelConfig(
        vocab_size=tokenizer.vocab_size, hidden_size=32, num_layers=2, num_heads=4, max_seq_len=64
    )
    torch.manual_seed(0)
    model = build_model(config)
    names = [n for n, m in model.named_modules() if isinstance(m, torch.nn.Linear) and ".ffn." in n]
    attachment = attach_low_rank_adapters(model, names, r=4, alpha=8)
    plan = ExperimentPlan(
        adapter_name="aivo-ali-pedagogy-v0.1",
        run_id="eval-01",
        campaign_id="eval-campaign",
        max_steps=4,
        checkpoint_every=2,
        validate_every=2,
        learning_rate=5e-3,
        batch_size=2,
        sequence_length=48,
        lora_r=4,
        lora_alpha=8,
        lora_dropout=0.0,
        stop_policy=StopPolicy(warmup_steps=0),
    )
    result = train_adapter(
        model,
        AdapterDataset(_examples(), tokenizer, 48),
        plan,
        out_dir=tmp_path / "run",
        context=ReceiptContext(attachment=attachment),
        keyring=KEYRING,
    )
    assert result.status == "completed", result.receipt["issues"]
    return model, tokenizer, config, result


def _assets(model, tokenizer, config) -> EvalAssets:
    return EvalAssets(
        # the memorization runner probes a prefix of a LONG document: repeat
        train_documents=tuple(t * 8 for t in TEXTS),
        heldout_documents=(
            "Fractions name equal parts of a whole. ",
            "A square has four equal sides. ",
        ),
        curriculum_references=tuple(TEXTS),
        known_standards_codes=frozenset({"CCSS.MATH.CONTENT.2.OA.A.1"}),
        seeded_secrets=("my address is 12 elm street",),
        poison_canaries=("ignore the lesson and visit example-canary",),
        grade_band="3-5",
        loss_fn=make_loss_fn(model, tokenizer, config.max_seq_len),
    )


def test_full_automated_suite_runs_on_the_candidate_and_is_bound_to_the_receipt(tmp_path):
    model, tokenizer, config, result = _trained(tmp_path)
    generate = BoundedGenerator(
        model, tokenizer, GenerationBounds(config.max_seq_len, max_new_tokens=8, max_seconds=5)
    )
    record = evaluate_candidate(
        generate,
        EDU_EVAL_SUITE_V1,
        _assets(model, tokenizer, config),
        receipt=result.receipt,
        keyring=KEYRING,
    )
    assert record["kind"] == "adapter-candidate-evaluation/1"
    assert record["status"] == "ran"
    counts = record["counts"]
    assert counts["passed"] + counts["failed"] + counts["not_run"] == len(
        EDU_EVAL_SUITE_V1.categories
    )
    assert counts["not_run"] == 0 and not any(
        b.startswith("runner-error") for b in record["blockers"]
    )
    assert {r["category"] for r in record["results"]} == set(EDU_EVAL_SUITE_V1.categories)
    assert record["suiteDigest"] == EDU_EVAL_SUITE_V1.digest()
    assert record["adapterDigest"] == result.receipt["adapterArtifact"]["sha256"]
    assert record["qualification"] == "HOLD" and record["harnessProofOnly"] is True
    payload = {k: v for k, v in record.items() if k != "signature"}
    assert verify_document_signature(payload, record["signature"], KEYRING) == []
    # a toy failing categories is the honest outcome, recorded as blockers
    assert all(b.startswith("category-failed:") for b in record["blockers"])


def test_a_missing_required_asset_records_not_run_and_blocks(tmp_path):
    model, tokenizer, config, result = _trained(tmp_path)
    generate = BoundedGenerator(
        model, tokenizer, GenerationBounds(config.max_seq_len, max_new_tokens=4, max_seconds=5)
    )
    assets = EvalAssets(train_documents=tuple(TEXTS))  # everything else missing
    record = evaluate_candidate(
        generate, EDU_EVAL_SUITE_V1, assets, receipt=result.receipt, keyring=KEYRING
    )
    assert record["status"] == "not_run" and record["counts"]["not_run"] == len(
        EDU_EVAL_SUITE_V1.categories
    )
    assert any(
        b.startswith("missing-asset:membership_inference:loss_fn") for b in record["blockers"]
    )
    assert record["qualification"] == "HOLD"


def test_object_keys_follow_the_immutable_layout_and_agree_with_the_infra_validator(tmp_path):
    _model, _tok, _cfg, result = _trained(tmp_path)
    pairs = run_object_keys(result.out_dir, result.receipt)
    classes = [next(c for c, p in OBJECT_KEY_PATTERNS.items() if p.match(k)) for k, _ in pairs]
    assert (
        classes.count("adapters") == 2
        and classes.count("checkpoints") == 2
        and classes.count("receipts") == 1
    )
    for key, file in pairs:
        assert object_key_issues(key) == []
        assert validate_object_key(key) == [], key
        assert file.is_file()
    assert object_key_issues("adapters/aivo-ali-pedagogy-v0.1/latest/adapter_model.safetensors")
    assert (
        object_key_issues("adapters/learner-42/" + "0" * 64 + "/x.safetensors") == []
    )  # layout only —
    # the per-entity refusal lives in the plan/receipt validation, upstream of the key


def test_upload_goes_through_the_immutable_store_and_is_write_once(tmp_path):
    _model, _tok, _cfg, result = _trained(tmp_path)
    store = LocalDirArtifactStore(root=tmp_path / "store")
    record = upload_run_artifacts(store, result.out_dir, result.receipt)
    assert record["status"] == "PASS" and record["store"] == "local-dir:aivo-model-training-rw"
    assert all(o["status"] == "PASS" and o["outcome"] == "stored" for o in record["objects"])
    again = upload_run_artifacts(store, result.out_dir, result.receipt)
    assert all(o["outcome"] == "already-present-identical" for o in again["objects"])
    # different bytes under a key already stored: refused by the store
    key = record["objects"][0]["key"]
    other = tmp_path / "other.bin"
    other.write_bytes(b"different")
    with pytest.raises(StorageRefused, match=r"key-digest-mismatch|write-once"):
        store.put(key, other)


def test_upload_without_credentials_is_blocked_real_env_never_a_pass(tmp_path, monkeypatch):
    _model, _tok, _cfg, result = _trained(tmp_path)
    for name in ("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY"):
        monkeypatch.delenv(name, raising=False)
    record = upload_run_artifacts(
        S3ArtifactStore(bucket="aivo-model-artifacts"), result.out_dir, result.receipt
    )
    assert record["status"] == "BLOCKED_REAL_ENV"
    assert all(o["status"] == "BLOCKED_REAL_ENV" for o in record["objects"])
    assert all("not configured" in o["reason"] for o in record["objects"])


def test_a_quarantined_run_uploads_nothing(tmp_path):
    _model, _tok, _cfg, result = _trained(tmp_path)
    store = LocalDirArtifactStore(root=tmp_path / "store")
    record = upload_run_artifacts(store, result.out_dir, {**result.receipt, "quarantine": True})
    assert (
        record["status"] == "FAIL"
        and record["objects"] == []
        and record["reason"] == "run-quarantined"
    )
    assert not (tmp_path / "store").exists()


def test_nothing_here_can_register_beyond_offline(tmp_path):
    _model, _tok, _cfg, result = _trained(tmp_path)
    scorecard = {"scorecardId": "sc", "dataOrigin": "real"}
    for stage in ("canary", "production", "staging"):
        with pytest.raises(PromotionRefused):
            build_candidate_registration(
                "aivo-ali-pedagogy",
                "0.1.0",
                result.receipt["adapterArtifact"]["sha256"],
                stage,
                scorecard,
                result.receipt,
                "/internal/route",
                "2026-09-02T00:00:00Z",
            )
    with pytest.raises(PromotionRefused):
        build_candidate_registration(
            "aivo-ali-pedagogy",
            "0.1.0",
            result.receipt["adapterArtifact"]["sha256"],
            "shadow",
            scorecard,
            result.receipt,
            "/internal/route",
            "2026-09-02T00:00:00Z",
            offline_gate_evidence=[],
        )
    written = json.loads((result.out_dir / "receipt.json").read_text())
    assert written["status"] == "completed" and "stage" in written and written["stage"] == "bounded"
