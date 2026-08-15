"""Export bundles + the minimal runtime (Phase 5).

The chain under test: a completed, SIGNED run becomes a content-addressed
bundle; the bundle refuses tampering on load; the runtime serves it with
full version attribution on every response.
"""
import json
import threading
import urllib.request

import pytest

from aivo_ml.export import BundleIntegrityError, load_bundle, write_bundle
from aivo_ml.receipts import SigningKeyring, TrainingInputs, sign_receipt

torch = pytest.importorskip("torch")

from aivo_ml.runtime import ModelRuntime, build_server  # noqa: E402
from aivo_ml.tokenizer.bpe import train_bpe  # noqa: E402
from aivo_ml.training.config import ModelConfig, TrainingConfig  # noqa: E402
from aivo_ml.training.pretrain import TokenDataset, pretrain  # noqa: E402

KEYRING = SigningKeyring(keys={1: "export-test-key"}, active_version=1)

TEXTS = [
    "Adding two whole numbers means combining their quantities into a total.",
    "Subtraction finds the difference between two whole numbers.",
    "Place value tells us what each digit in a number is worth.",
]


@pytest.fixture(scope="module")
def completed_run(tmp_path_factory):
    """One tiny completed+signed run shared by the bundle tests."""
    run_dir = tmp_path_factory.mktemp("run")
    tokenizer = train_bpe(TEXTS, vocab_size=350)
    config = TrainingConfig(
        run_name="export-test",
        model=ModelConfig(vocab_size=tokenizer.vocab_size, hidden_size=32,
                          num_layers=2, num_heads=4, max_seq_len=64),
        batch_size=2,
        seq_len=16,
        max_steps=6,
        checkpoint_every=100,
        log_every=100,
    )
    tokens = []
    for text in TEXTS:
        tokens.extend(tokenizer.encode(text, add_bos=True, add_eos=True))
    inputs = TrainingInputs(
        corpus_manifest_digest="sha256:" + "a" * 64,
        tokenizer_digest=tokenizer.digest(),
        config_digest=config.digest(),
        data_origin="synthetic",
    )
    result = pretrain(config, TokenDataset(tokens=tokens, seq_len=config.seq_len),
                      inputs, run_dir, model_version="0.0.1-export-test")
    assert result.receipt.run.status == "completed"
    sign_receipt(result.receipt, "export-test", KEYRING)
    tokenizer.save(run_dir / "tokenizer.json")
    return run_dir, result.receipt, config


def test_bundle_round_trips_and_binds_digests(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    bundle = write_bundle(run_dir, receipt.to_dict(), tmp_path / "bundle",
                          config.model.__dict__)
    assert bundle.model_id == "aivo-educore"
    assert bundle.artifact_digest == receipt.artifact_digest
    loaded = load_bundle(tmp_path / "bundle")
    assert loaded.bundle_digest == bundle.bundle_digest
    assert loaded.receipt()["signature"]["alg"] == "hmac-sha256"


def test_bundle_refuses_unsigned_receipts(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    unsigned = receipt.to_dict()
    unsigned["signature"] = None
    with pytest.raises(ValueError, match="unsigned"):
        write_bundle(run_dir, unsigned, tmp_path / "b2", config.model.__dict__)


def test_bundle_refuses_a_receipt_for_different_weights(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    wrong = receipt.to_dict()
    wrong["artifactDigest"] = "sha256:" + "0" * 64
    with pytest.raises(ValueError, match="does not"):
        write_bundle(run_dir, wrong, tmp_path / "b3", config.model.__dict__)


def test_a_tampered_bundle_is_never_served(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    write_bundle(run_dir, receipt.to_dict(), tmp_path / "b4", config.model.__dict__)
    weights = tmp_path / "b4" / "model.pt"
    weights.write_bytes(weights.read_bytes() + b"\x00")
    with pytest.raises(BundleIntegrityError):
        load_bundle(tmp_path / "b4")


def test_runtime_attributes_every_response(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    write_bundle(run_dir, receipt.to_dict(), tmp_path / "b5", config.model.__dict__)
    runtime = ModelRuntime.from_bundle_dir(tmp_path / "b5")
    out = runtime.generate("Adding two", max_new_tokens=8)
    assert out["modelId"] == "aivo-educore"
    assert out["modelVersion"] == "0.0.1-export-test"
    assert out["artifactDigest"] == receipt.artifact_digest
    assert out["usage"]["completionTokens"] <= 8
    # Greedy decoding is deterministic.
    assert runtime.generate("Adding two", max_new_tokens=8)["text"] == out["text"]
    with pytest.raises(ValueError):
        runtime.generate("")


def test_runtime_http_contract(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    write_bundle(run_dir, receipt.to_dict(), tmp_path / "b6", config.model.__dict__)
    runtime = ModelRuntime.from_bundle_dir(tmp_path / "b6")
    server = build_server(runtime)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        host, port = server.server_address
        health = json.loads(
            urllib.request.urlopen(f"http://{host}:{port}/healthz").read()
        )
        assert health["modelId"] == "aivo-educore"
        request = urllib.request.Request(
            f"http://{host}:{port}/generate",
            data=json.dumps({"prompt": "Place value", "maxNewTokens": 6}).encode(),
            headers={"content-type": "application/json"},
            method="POST",
        )
        out = json.loads(urllib.request.urlopen(request).read())
        assert out["artifactDigest"] == receipt.artifact_digest
        assert out["usage"]["completionTokens"] <= 6
    finally:
        server.shutdown()
        server.server_close()


# ── Bundle v2 (EduCore Production, Phases 9-10) ──────────────────────


from aivo_ml.export import (  # noqa: E402
    BUNDLE_V2_REQUIRED_FILES,
    BundleExportRejected,
    export_bundle_v2,
    load_bundle_v2,
    validate_lineage,
)

DIG = "sha256:" + "a" * 64


def _lineage(**overrides) -> dict:
    lineage = {
        "familyMember": "aivo-educore",
        "aivoModelVersion": "1.0.0",
        "baseCandidateId": "cand-1",
        "baseModelRef": "hf:Example/Base-8B@" + "b" * 40,
        "baseImmutableRevision": "b" * 40,
        "baseWeightsDigest": DIG,
        "baseTokenizerDigest": DIG,
        "baseConfigDigest": DIG,
        "baseModelCardDigest": DIG,
        "baseLicenseDigest": DIG,
        "trainingCampaignId": "campaign-1",
        "datasetManifestDigests": [DIG],
        "trainingRecipeVersion": "tutor_sft@1",
        "trainingCodeSha": "c" * 40,
        "runtimeImageDigest": DIG,
        "artifactDigest": DIG,
        "receiptDigest": DIG,
        "scorecardDigest": DIG,
    }
    lineage.update(overrides)
    return {k: v for k, v in lineage.items() if v is not None}


def _export_v2(receipt_dict, out_dir, **overrides):
    pytest.importorskip("safetensors")
    kwargs = dict(  # noqa: C408
        lineage=_lineage(),
        model_card="# AIVO EduCore (toy)\nCPU pipeline proof; not a production model.",
        tool_schemas={"present_step": {"type": "object"}},
        action_vocabulary=["present_step", "ask_check_question"],
        chat_template="{% for m in messages %}{{ m.content }}{% endfor %}",
        generation_config={"maxNewTokens": 64, "temperature": 0.0},
        base_notice="This bundle adapts Example Base 8B under Apache-2.0; see NOTICE terms.",
        receipt=receipt_dict,
        scorecard_ref={"scorecardDigest": DIG, "suiteVersion": "edu-eval/2.0.0"},
        model_config={"hiddenSize": 32, "numLayers": 2},
    )
    kwargs.update(overrides)
    state = kwargs.pop("state", {"w": torch.zeros(4, 4)})
    tokenizer = kwargs.pop("tokenizer", {"vocab": {"a": 0}, "merges": []})
    return export_bundle_v2(state, tokenizer, out_dir, **kwargs)


def test_bundle_v2_roundtrips_with_every_required_file(completed_run, tmp_path):
    _, receipt, _ = completed_run
    bundle = _export_v2(receipt.to_dict(), tmp_path / "v2",
                        quantization_report={"verdict": "fail"}, sbom={"packages": []})
    for name in BUNDLE_V2_REQUIRED_FILES:
        assert (tmp_path / "v2" / name).exists(), name
    assert bundle.weights_file == "model.safetensors"
    loaded = load_bundle_v2(tmp_path / "v2")
    assert loaded.bundle_digest == bundle.bundle_digest
    assert loaded.lineage()["baseTokenizerDigest"] == DIG
    assert loaded.quantization_report() == {"verdict": "fail"}
    # v1 loading is untouched and unaware of v2 layouts.
    from aivo_ml.export import BundleIntegrityError as V1Error
    with pytest.raises(V1Error):
        load_bundle(tmp_path / "v2")


def test_bundle_v2_refuses_incomplete_lineage_listing_the_issue(completed_run, tmp_path):
    _, receipt, _ = completed_run
    with pytest.raises(BundleExportRejected) as excinfo:
        _export_v2(receipt.to_dict(), tmp_path / "v2-bad",
                   lineage=_lineage(baseTokenizerDigest=None))
    assert any("baseTokenizerDigest" in issue for issue in excinfo.value.issues)
    assert not (tmp_path / "v2-bad" / "bundle.json").exists()  # nothing half-written


def test_lineage_validator_is_fail_closed_on_every_field():
    # The local twin of validateAivoModelLineage: one issue per problem.
    assert validate_lineage(_lineage()) == []
    issues = validate_lineage({})
    assert len(issues) >= 18  # 7 strings + 9 digests + code sha + manifests
    assert any("baseTokenizerDigest" in issue for issue in issues)
    bad_sha = validate_lineage(_lineage(trainingCodeSha="not-hex"))
    assert "lineage_code_sha_invalid:trainingCodeSha" in bad_sha


def test_bundle_v2_requires_a_nonempty_notice(completed_run, tmp_path):
    _, receipt, _ = completed_run
    with pytest.raises(BundleExportRejected) as excinfo:
        _export_v2(receipt.to_dict(), tmp_path / "v2-notice", base_notice="   ")
    assert any("notice-required" in issue for issue in excinfo.value.issues)


def test_bundle_v2_refuses_an_unsigned_receipt(completed_run, tmp_path):
    _, receipt, _ = completed_run
    unsigned = receipt.to_dict()
    unsigned["signature"] = None
    with pytest.raises(BundleExportRejected) as excinfo:
        _export_v2(unsigned, tmp_path / "v2-unsigned")
    assert any("receipt-unsigned" in issue for issue in excinfo.value.issues)


def test_bundle_v2_tampering_any_file_refuses_the_whole_bundle(completed_run, tmp_path):
    _, receipt, _ = completed_run
    _export_v2(receipt.to_dict(), tmp_path / "v2-tamper")
    target = tmp_path / "v2-tamper" / "tool_schemas.json"
    target.write_text(target.read_text() + " ", encoding="utf-8")
    with pytest.raises(BundleIntegrityError, match=r"tampered: tool_schemas\.json"):
        load_bundle_v2(tmp_path / "v2-tamper")


def test_bundle_v2_tampered_weights_refuse_load(completed_run, tmp_path):
    _, receipt, _ = completed_run
    _export_v2(receipt.to_dict(), tmp_path / "v2-weights")
    weights = tmp_path / "v2-weights" / "model.safetensors"
    weights.write_bytes(weights.read_bytes() + b"\x00")
    with pytest.raises(BundleIntegrityError, match=r"tampered: model\.safetensors"):
        load_bundle_v2(tmp_path / "v2-weights")


def test_bundle_v2_emptied_notice_refuses_load(completed_run, tmp_path):
    _, receipt, _ = completed_run
    _export_v2(receipt.to_dict(), tmp_path / "v2-strip")
    # Even a "consistent" tamper (rewriting the manifest too) cannot help:
    # blanking NOTICE changes its hash, so load refuses on integrity first.
    (tmp_path / "v2-strip" / "NOTICE").write_text("", encoding="utf-8")
    with pytest.raises(BundleIntegrityError):
        load_bundle_v2(tmp_path / "v2-strip")


# ── Quantization report (AivoQuantizationReport twin) ────────────────


from aivo_ml.training.quantize import (  # noqa: E402
    QUANTIZATION_METHODS,
    build_quantization_report,
    validate_quantization_report,
)


def test_quantization_methods_are_the_contract_twin():
    assert QUANTIZATION_METHODS == ("awq_int4", "int8_dynamic", "fp8")


def test_unmeasured_quantization_fails_closed():
    # The contract verdict vocabulary is pass|fail ONLY: no eval callable
    # means evalDeltas=[] and the verdict MUST be fail — we cannot certify
    # what was not measured, and the reason says so.
    report = build_quantization_report(
        report_id="qr-1",
        source_artifact_digest=DIG,
        quantized_artifact_digest="sha256:" + "b" * 64,
        generated_at="2026-08-15T00:00:00Z",
    )
    assert report["evalDeltas"] == []
    assert report["verdict"] == "fail"
    assert "unmeasured" in report["verdictReason"]
    assert validate_quantization_report(report) == []


def test_measured_deltas_within_tolerance_can_pass():
    deltas = [
        {"category": "math", "beforeScore": 0.82, "afterScore": 0.80},
        {"category": "reading", "beforeScore": 0.90, "afterScore": 0.91},
    ]
    report = build_quantization_report(
        report_id="qr-2",
        source_artifact_digest=DIG,
        quantized_artifact_digest="sha256:" + "b" * 64,
        eval_deltas=deltas,
        generated_at="2026-08-15T00:00:00Z",
    )
    assert report["verdict"] == "pass"
    assert validate_quantization_report(report) == []

    regressed = build_quantization_report(
        report_id="qr-3",
        source_artifact_digest=DIG,
        quantized_artifact_digest="sha256:" + "b" * 64,
        eval_deltas=[{"category": "math", "beforeScore": 0.82, "afterScore": 0.60}],
        generated_at="2026-08-15T00:00:00Z",
    )
    assert regressed["verdict"] == "fail"
    assert "math" in regressed["verdictReason"]


def test_a_forged_pass_without_measurements_is_caught():
    report = build_quantization_report(
        report_id="qr-4",
        source_artifact_digest=DIG,
        quantized_artifact_digest="sha256:" + "b" * 64,
        generated_at="2026-08-15T00:00:00Z",
    )
    report["verdict"] = "pass"  # the forgery
    issues = validate_quantization_report(report)
    assert "unmeasured-quantization-cannot-pass" in issues
    assert "report-digest-mismatch" in issues


def test_int8_quantization_emits_the_contract_report(completed_run, tmp_path):
    run_dir, _, config = completed_run
    from aivo_ml.training.quantize import quantize_dynamic_int8_with_report

    def eval_fn(model):
        # A deterministic toy eval: negative loss on a fixed batch, so
        # higher is better and before/after are genuinely measured.
        batch = torch.arange(16, dtype=torch.long).unsqueeze(0) % config.model.vocab_size
        with torch.no_grad():
            out = model(batch, labels=batch)
        return {"lm-negative-loss": -float(out["loss"].item())}

    legacy, document = quantize_dynamic_int8_with_report(
        run_dir / "model.pt", config.model, tmp_path / "int8.pt",
        report_id="qr-e2e", eval_fn=eval_fn, max_regression=10.0,
    )
    assert document["method"] == "int8_dynamic"
    assert document["bits"] == 8
    assert document["sourceArtifactDigest"] == legacy.source_artifact_digest
    assert document["quantizedArtifactDigest"] == legacy.quantized_artifact_digest
    assert [d["category"] for d in document["evalDeltas"]] == ["lm-negative-loss"]
    assert document["verdict"] == "pass"  # tolerance deliberately generous
    assert validate_quantization_report(document) == []

    _, unmeasured = quantize_dynamic_int8_with_report(
        run_dir / "model.pt", config.model, tmp_path / "int8-bare.pt",
        report_id="qr-e2e-bare",
    )
    assert unmeasured["verdict"] == "fail"
