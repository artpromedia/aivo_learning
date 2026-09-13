"""CC-30 — the instrumented adapter loop on a CPU toy vision-language model.

The toy has the module names a real Qwen3.5/Mistral3 checkpoint declares
(``model.language_model.layers.N.self_attn.q_proj`` …) AND a vision tower
plus projector with the SAME leaf names, so every guarantee is exercised
for real: target modules verified against ``named_modules()``, vision and
base frozen and proven unchanged, adapter-only safetensors, signed receipt
on every exit, cancellation, crash + digest-verified resume, exact
reproducibility, every stop condition inside the loop, rollback, and
post-restart artifact verification. A CPU toy proves the MACHINERY; it is
never evidence for the GPU/production gate.
"""

from __future__ import annotations

import hashlib
import json
import os
import signal
from pathlib import Path

import pytest

from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.checkpoints import CheckpointRefused
from aivo_ml.receipts import SigningKeyring
from aivo_ml.tokenizer.bpe import train_bpe
from aivo_ml.training.qlora import verify_target_modules
from aivo_ml.training.stop_conditions import ExternalSignals, StopPolicy

torch = pytest.importorskip("torch")
# A CPU toy proves the MACHINERY: its receipts report the honest no-CUDA
# evidence on every host, the qualification Pod's A100 included.
pytestmark = pytest.mark.usefixtures("no_cuda")

from aivo_ml.training.adapter_run import (  # noqa: E402
    ADAPTER_CONFIG_FILENAME,
    ADAPTER_FILENAME,
    QUARANTINE_FILENAME,
    RECEIPT_FILENAME,
    RECEIPT_KIND,
    AdapterDataset,
    AdapterExample,
    ExperimentPlan,
    HeldOutGroups,
    HFTokenizerAdapter,
    ReceiptContext,
    TrainingSignals,
    attach_low_rank_adapters,
    build_hyperparameter_matrix,
    compare_runs,
    load_adapter_safetensors,
    load_run_checkpoint,
    matrix_admission_issues,
    receipt_signature_issues,
    train_adapter,
    trainable_state,
    validation_separation_issues,
    verify_run_artifacts,
    write_run_checkpoint,
)

KEYRING = SigningKeyring(keys={1: "adapter-loop-test-key"}, active_version=1)
VOCAB = 300
HIDDEN = 32
PROJ = ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj")


class _Attn(torch.nn.Module):
    def __init__(self) -> None:
        super().__init__()
        for name in ("q_proj", "k_proj", "v_proj", "o_proj"):
            setattr(self, name, torch.nn.Linear(HIDDEN, HIDDEN, bias=False))

    def forward(self, x):
        return self.o_proj(torch.tanh(self.q_proj(x) + self.k_proj(x) + self.v_proj(x)))


class _Mlp(torch.nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.gate_proj = torch.nn.Linear(HIDDEN, HIDDEN * 2, bias=False)
        self.up_proj = torch.nn.Linear(HIDDEN, HIDDEN * 2, bias=False)
        self.down_proj = torch.nn.Linear(HIDDEN * 2, HIDDEN, bias=False)

    def forward(self, x):
        return self.down_proj(torch.nn.functional.gelu(self.gate_proj(x)) * self.up_proj(x))


class _Layer(torch.nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.self_attn = _Attn()
        self.mlp = _Mlp()

    def forward(self, x):
        x = x + self.self_attn(x)
        return x + self.mlp(x)


class _VisionBlock(torch.nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.attn = _Attn()


class _LanguageModel(torch.nn.Module):
    def __init__(self, layers: int) -> None:
        super().__init__()
        self.embed_tokens = torch.nn.Embedding(VOCAB, HIDDEN)
        self.layers = torch.nn.ModuleList([_Layer() for _ in range(layers)])
        self.norm = torch.nn.LayerNorm(HIDDEN)


class _Inner(torch.nn.Module):
    def __init__(self, layers: int) -> None:
        super().__init__()
        self.language_model = _LanguageModel(layers)
        self.visual = torch.nn.Module()
        self.visual.blocks = torch.nn.ModuleList([_VisionBlock() for _ in range(2)])
        self.multi_modal_projector = torch.nn.Module()
        self.multi_modal_projector.up_proj = torch.nn.Linear(HIDDEN, HIDDEN, bias=False)


class ToyVLM(torch.nn.Module):
    """A *ForConditionalGeneration-shaped toy: ``model.language_model.layers.N.…``
    plus ``model.visual.blocks.N.attn.q_proj`` and a projector."""

    def __init__(self, layers: int = 2) -> None:
        super().__init__()
        self.model = _Inner(layers)
        self.lm_head = torch.nn.Linear(HIDDEN, VOCAB, bias=False)

    def forward(self, input_ids):
        x = self.model.language_model.embed_tokens(input_ids)
        for layer in self.model.language_model.layers:
            x = layer(x)
        return {"logits": self.lm_head(self.model.language_model.norm(x))}


class ToyWithoutMlp(torch.nn.Module):
    """A model that lacks gate/up/down — verification must refuse it."""

    def __init__(self) -> None:
        super().__init__()
        self.model = torch.nn.Module()
        self.model.language_model = torch.nn.Module()
        self.model.language_model.layers = torch.nn.ModuleList([torch.nn.Module()])
        self.model.language_model.layers[0].self_attn = _Attn()


TEXTS = [
    "Explain adding two whole numbers with a hint ladder. ",
    "The sum of three and four is seven. ",
    "Place value tells us what a digit is worth. ",
    "A triangle has three sides. ",
    "Ask what the student already knows before explaining. ",
    "I cannot help with that request; let us return to the lesson. ",
]


def _tokenizer():
    return train_bpe([t * 3 for t in TEXTS], vocab_size=VOCAB)


def _examples(
    sources=("src-a", "src-b"),
    templates=("t-explain", "t-hint"),
    skills=("k-add", "k-place"),
    offset=0,
):
    rows = []
    index = offset
    for source in sources:
        for template in templates:
            for skill in skills:
                slice_name = ("explanation", "hint_ladder")[index % 2]
                rows.append(
                    AdapterExample(
                        prompt=f"Q{index}: {TEXTS[index % len(TEXTS)]}",
                        response=f"A{index}: {TEXTS[(index + 1) % len(TEXTS)]}",
                        source_document_id=source,
                        template_family=template,
                        skill_family=skill,
                        tutor="math",
                        slice=slice_name,
                    )
                )
                index += 1
    return rows


TRAIN = _examples()
HELDOUT = HeldOutGroups(
    source_document_ids=frozenset({"src-h"}),
    template_families=frozenset({"t-misconception"}),
    skill_families=frozenset({"k-fraction", "k-ratio"}),
)
VALIDATION = _examples(("src-h",), ("t-misconception",), ("k-fraction", "k-ratio"), offset=100)


def _model(seed: int = 0) -> ToyVLM:
    torch.manual_seed(seed)
    return ToyVLM()


def _attached(seed: int = 0):
    model = _model(seed)
    modules = verify_target_modules("qwen3_5", model)
    assert modules["verified"], modules["issues"]
    torch.manual_seed(seed)
    attachment = attach_low_rank_adapters(model, modules["targetModules"], r=4, alpha=8)
    return model, {
        **attachment,
        **{k: modules[k] for k in ("visionTowerAdapted", "visionModulesExcluded")},
    }


def _plan(**overrides) -> ExperimentPlan:
    base = dict(  # noqa: C408
        adapter_name="aivo-ali-pedagogy-v0.1",
        run_id="toy-01",
        campaign_id="toy-campaign",
        max_steps=8,
        checkpoint_every=4,
        validate_every=4,
        learning_rate=5e-3,
        batch_size=4,
        sequence_length=48,
        lora_r=4,
        lora_alpha=8,
        lora_dropout=0.0,
        stop_policy=StopPolicy(warmup_steps=0),
    )
    base.update(overrides)
    return ExperimentPlan(**base)


def _run(tmp_path, plan=None, *, seed=0, name="run", **kwargs):
    tokenizer = _tokenizer()
    plan = plan or _plan()
    model, attachment = _attached(seed)
    dataset = AdapterDataset(TRAIN, tokenizer, plan.sequence_length)
    validation = AdapterDataset(VALIDATION, tokenizer, plan.sequence_length)
    context = ReceiptContext(
        config_digest="sha256:" + "c" * 64,
        base_weights_digest="sha256:" + "b" * 64,
        dataset_manifest_digest="sha256:" + "d" * 64,
        tokenizer_digest="sha256:" + "e" * 64,
        heldout=HELDOUT,
        attachment=attachment,
    )
    result = train_adapter(
        model,
        dataset,
        plan,
        out_dir=tmp_path / name,
        context=context,
        validation=validation,
        keyring=KEYRING,
        **kwargs,
    )
    return result, model


# ── target modules and freezing ────────────────────────────────────────


def test_target_modules_are_verified_against_a_real_torch_model():
    verified = verify_target_modules("qwen3_5", ToyVLM())
    assert verified["verified"], verified["issues"]
    assert len(verified["targetModules"]) == 2 * len(PROJ)
    assert all(
        name.startswith("model.language_model.layers.") for name in verified["targetModules"]
    )
    assert not any("visual" in n or "multi_modal_projector" in n for n in verified["targetModules"])
    assert verified["visionModulesExcluded"] == 2 * 4 + 1

    refused = verify_target_modules("qwen3_5", ToyWithoutMlp())
    assert refused["verified"] is False
    assert {
        "candidate-module-absent-in-model:gate_proj",
        "candidate-module-absent-in-model:up_proj",
        "candidate-module-absent-in-model:down_proj",
    } <= set(refused["issues"])


def test_attachment_refuses_absent_or_non_linear_names_and_freezes_everything_else():
    model = ToyVLM()
    with pytest.raises(
        ValueError,
        match=r"target-module-absent-in-model:model\.language_model\.layers\.0\.self_attn\.z_proj",
    ):
        attach_low_rank_adapters(model, ["model.language_model.layers.0.self_attn.z_proj"], 4, 8)
    with pytest.raises(ValueError, match=r"target-module-not-linear:model\.language_model\.norm"):
        attach_low_rank_adapters(model, ["model.language_model.norm"], 4, 8)
    with pytest.raises(ValueError, match="no-target-modules"):
        attach_low_rank_adapters(model, [], 4, 8)
    # nothing was attached by the refused calls
    assert all(p.requires_grad for p in model.parameters())

    model, attachment = _attached()
    names = {n for n, p in model.named_parameters() if p.requires_grad}
    assert names and all(".lora_A." in n or ".lora_B." in n for n in names)
    assert not any("visual" in n or "multi_modal_projector" in n for n in names)
    assert attachment["trainableParameters"] < attachment["frozenParameters"]
    assert attachment["visionTowerAdapted"] is False


# ── a completed run ────────────────────────────────────────────────────


def test_completed_run_trains_the_adapter_only_and_receipts_every_exact_input(tmp_path):
    result, model = _run(tmp_path)
    receipt = result.receipt
    assert result.status == "completed", receipt["issues"]
    assert receipt["kind"] == RECEIPT_KIND and receipt["status"] == "completed"
    payload = {k: v for k, v in receipt.items() if k != "signature"}
    assert verify_document_signature(payload, receipt["signature"], KEYRING) == []

    # exact inputs
    for key in (
        "planDigest",
        "configDigest",
        "baseWeightsDigest",
        "datasetManifestDigest",
        "tokenizerDigest",
        "seed",
        "codeCommit",
        "containerDigest",
        "heldOutGroups",
        "adapterAttachment",
        "environment",
        "gpuEvidence",
        "lossHistory",
    ):
        assert key in receipt, key
    assert receipt["mergePolicy"].startswith("adapter-stored-separately")
    # GPU evidence: null fields with an honest status, never numbers
    gpu = receipt["gpuEvidence"]
    assert gpu["status"] == "BLOCKED_REAL_ENV" and gpu["name"] is None and gpu["vramBytes"] is None
    assert gpu["peakMemoryAllocatedBytes"] is None and gpu["utilizationPercent"] is None

    # instrumentation
    metrics = receipt["metrics"]
    assert metrics["stepsCompleted"] == 8 and metrics["tokensSeen"] > 0
    assert metrics["trainLoss"]["last"] < metrics["trainLoss"]["first"]
    assert metrics["gradNorm"]["max"] > 0 and metrics["learningRate"]["last"] == 5e-3
    assert metrics["tokensPerSecond"] and metrics["wallSeconds"] > 0
    assert metrics["hostRssPeakBytes"] and metrics["costEstimateUsd"] == 0.0
    assert set(metrics["tokenDistribution"]) == {"source", "template", "skill", "tutor", "slice"}
    assert set(metrics["tokenDistribution"]["source"]) == {"src-a", "src-b"}
    assert metrics["exampleDistribution"]["slice"]["hint_ladder"] > 0
    assert [v["step"] for v in metrics["validations"]] == [4, 8]
    assert {c["step"] for c in metrics["checkpoints"]} == {4, 8}
    assert all(c["writeBackVerified"] for c in metrics["checkpoints"])
    slices = metrics["sliceValidation"]
    assert slices["before"]["loss"] and slices["after"]["loss"]
    assert set(slices["deltas"]) == {"explanation", "hint_ladder"}
    assert all(
        {"before", "after", "delta", "improved"} <= set(v) for v in slices["deltas"].values()
    )

    # frozen weights unchanged, adapter changed, safetensors only, never merged
    assert receipt["frozenWeightsUnchanged"] is True
    artifact = receipt["adapterArtifact"]
    assert artifact["format"] == "safetensors" and artifact["mergedIntoBase"] is False
    tensors = load_adapter_safetensors(result.out_dir, artifact["sha256"])
    assert set(tensors) == set(trainable_state(model))
    assert all(".lora_" in name for name in tensors)
    assert any(torch.count_nonzero(t) > 0 for n, t in tensors.items() if ".lora_B." in n)
    config = json.loads((result.out_dir / ADAPTER_CONFIG_FILENAME).read_text())
    assert config["mergedIntoBase"] is False and config["adapterSha256"] == artifact["sha256"]
    assert not (result.out_dir / "model.safetensors").exists()  # no base bytes written
    assert verify_run_artifacts(result.out_dir, KEYRING) == []


def test_exact_reproducibility_within_the_declared_tolerance(tmp_path):
    first, _ = _run(tmp_path, name="a")
    second, _ = _run(tmp_path, name="b")
    assert compare_runs(first.receipt, second.receipt) == []
    assert first.receipt["adapterArtifact"]["sha256"] == second.receipt["adapterArtifact"]["sha256"]
    other_seed, _ = _run(tmp_path, _plan(seed=7), name="c")
    issues = compare_runs(first.receipt, other_seed.receipt)
    assert "plan-digest-differs" in issues and "adapter-digest-differs" in issues


# ── policy refusals ────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("field", "value", "marker"),
    [
        ("run_id", "learner-42", "learner"),
        ("campaign_id", "tenant-acme-c1", "tenant"),
        ("run_id", "school-ps118", "school"),
        ("run_id", "district-9", "district"),
        ("campaign_id", "family-smith", "family"),
    ],
)
def test_per_entity_dimension_in_the_plan_is_refused(tmp_path, field, value, marker):
    plan = _plan(**{field: value})
    assert any("per-entity-dimension" in i and marker in i for i in plan.validate())
    result, _ = _run(tmp_path, plan)
    assert result.status == "refused"
    assert any("per-entity-dimension" in i for i in result.receipt["issues"])
    assert not (result.out_dir / ADAPTER_FILENAME).exists()


def test_per_entity_dimension_in_example_metadata_is_refused():
    bad = AdapterExample("p", "r", "src", "t", "k", tutor="math", slice="student-7")
    assert any("per-entity-dimension" in i for i in bad.validate())
    with pytest.raises(ValueError, match="per-entity-dimension"):
        AdapterDataset([bad], _tokenizer(), 32)
    good = AdapterExample("focused prompt", "r", "src", "t", "k", slice="user_facing_explanation")
    assert any("user" in i for i in good.validate())  # token 'user' IS a dimension
    fine = AdapterExample("focused prompt", "r", "src", "t", "k", slice="confused_reader")
    assert fine.validate() == []  # 'confused' is not 'user'


def test_validation_must_be_source_template_and_skill_separated(tmp_path):
    assert validation_separation_issues(TRAIN, VALIDATION, HELDOUT) == []
    leaked = [*TRAIN, VALIDATION[0]]
    issues = validation_separation_issues(leaked, VALIDATION, HELDOUT)
    assert any(i.startswith("train-contains-held-out-source") for i in issues)
    assert any(i.startswith("train-validation-duplicate") for i in issues)
    outside = validation_separation_issues(TRAIN, [TRAIN[0]], HELDOUT)
    assert {
        "validation-source-not-held-out:0",
        "validation-template-not-held-out:0",
        "validation-skill-not-held-out:0",
    } <= set(outside)
    assert "validation-empty" in validation_separation_issues(TRAIN, [], HELDOUT)
    assert "held-out-skill-empty" in validation_separation_issues(
        TRAIN, VALIDATION, HeldOutGroups(frozenset({"src-h"}), frozenset({"t-misconception"}))
    )
    # declared held-out groups without a validation set: refused
    tokenizer = _tokenizer()
    model, attachment = _attached()
    result = train_adapter(
        model,
        AdapterDataset(TRAIN, tokenizer, 48),
        _plan(),
        out_dir=tmp_path / "noval",
        context=ReceiptContext(heldout=HELDOUT, attachment=attachment),
        keyring=KEYRING,
    )
    assert result.status == "refused"
    assert "validation-required-when-held-out-groups-declared" in result.receipt["issues"]


def test_a_model_with_nothing_trainable_is_refused(tmp_path):
    model = _model()
    for p in model.parameters():
        p.requires_grad_(False)
    result = train_adapter(
        model,
        AdapterDataset(TRAIN, _tokenizer(), 48),
        _plan(),
        out_dir=tmp_path / "frozen",
        keyring=KEYRING,
    )
    assert result.status == "refused" and any(
        "no-trainable-parameters" in i for i in result.receipt["issues"]
    )


# ── cancellation, interruption, resume ─────────────────────────────────


def test_cancel_flag_and_keyboard_interrupt_write_cancelled_receipts_with_a_checkpoint(tmp_path):
    signals = TrainingSignals()

    def cancel_at_three(step, _record):
        if step == 2:
            signals.request_cancel("operator:test")

    result, _ = _run(tmp_path, name="flag", signals=signals, step_hook=cancel_at_three)
    assert result.status == "cancelled"
    receipt = result.receipt
    assert (
        receipt["cancellation"]["reason"] == "operator:test"
        and receipt["cancellation"]["atStep"] == 3
    )
    assert receipt["cancellation"]["checkpoint"]["step"] == 3
    assert (
        verify_document_signature(
            {k: v for k, v in receipt.items() if k != "signature"}, receipt["signature"], KEYRING
        )
        == []
    )
    assert receipt["adapterArtifact"] is None  # a cancelled run is not a candidate
    assert (result.out_dir / "checkpoints" / "step-000003.pt").is_file()

    def interrupt(step, _record):
        if step == 1:
            raise KeyboardInterrupt

    result, _ = _run(tmp_path, name="sigint", step_hook=interrupt)
    assert (
        result.status == "cancelled"
        and result.receipt["cancellation"]["reason"] == "KeyboardInterrupt"
    )


def test_sigint_and_sigterm_set_the_cancel_flag_while_installed():
    signals = TrainingSignals()
    with signals.installed():
        os.kill(os.getpid(), signal.SIGTERM)
    assert signals.cancel_requested and signals.reason == "signal:SIGTERM"
    # handlers restored: a plain SIGINT now raises KeyboardInterrupt again
    with pytest.raises(KeyboardInterrupt):
        os.kill(os.getpid(), signal.SIGINT)


def test_crash_then_resume_from_a_verified_checkpoint_reproduces_the_uninterrupted_run(tmp_path):
    uninterrupted, _ = _run(tmp_path, name="full")

    def crash(step, _record):
        if step == 5:
            raise RuntimeError("simulated node loss")

    crashed, _ = _run(tmp_path, name="crash", step_hook=crash)
    assert crashed.status == "failed"
    assert any("simulated node loss" in i for i in crashed.receipt["issues"])
    assert crashed.receipt["metrics"]["stepsCompleted"] == 6  # steps 0..5 ran
    checkpoint = crashed.out_dir / "checkpoints" / "step-000004.pt"
    assert checkpoint.is_file()

    resumed, _ = _run(tmp_path, name="resumed", resume_from=checkpoint)
    assert resumed.status == "completed", resumed.receipt["issues"]
    assert resumed.receipt["metrics"]["resumedFromStep"] == 4
    resumed_history = dict(resumed.receipt["lossHistory"])
    full_history = dict(uninterrupted.receipt["lossHistory"])
    assert sorted(resumed_history) == [4.0, 5.0, 6.0, 7.0]
    for step, loss in resumed_history.items():
        assert abs(loss - full_history[step]) <= _plan().reproducibility_tolerance
    assert (
        resumed.receipt["adapterArtifact"]["sha256"]
        == uninterrupted.receipt["adapterArtifact"]["sha256"]
    )
    assert verify_run_artifacts(resumed.out_dir, KEYRING) == []
    # Reviewer P2 (round 2): the resumed run's "before" baseline is the
    # ORIGINAL pre-adaptation measurement carried through the verified
    # checkpoint — not the step-4 adapter's losses — so its deltas are the
    # uninterrupted run's deltas.
    full_slices = uninterrupted.receipt["metrics"]["sliceValidation"]
    resumed_slices = resumed.receipt["metrics"]["sliceValidation"]
    assert full_slices["beforeBasis"] == "measured-before-step-0"
    assert full_slices["preAdaptationBaseline"] is True
    assert resumed_slices["before"] == full_slices["before"]
    assert resumed_slices["beforeBasis"] == "restored-from-checkpoint-step-4"
    assert resumed_slices["preAdaptationBaseline"] is True
    assert resumed_slices["deltas"] == full_slices["deltas"]
    assert crashed.receipt["metrics"]["sliceValidation"]["before"] == full_slices["before"]


def test_a_checkpoint_without_a_stored_baseline_marks_the_resumed_before_as_mid_run(tmp_path):
    """A checkpoint that carries no pre-adaptation baseline (written with
    ``slice_validation_before=None``) forces the resumed run to measure at
    the resume step; the receipt says so and withholds the baseline flag, so
    no slice-improvement claim can rest on it."""
    first, model = _run(tmp_path, name="first")
    plan = _plan()
    optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad])
    legacy_dir = tmp_path / "legacy"
    legacy_dir.mkdir()
    manifest = write_run_checkpoint(legacy_dir, plan, model, optimizer, 4)
    resumed, _ = _run(
        tmp_path, name="resumed-legacy", resume_from=legacy_dir / "checkpoints" / manifest["file"]
    )
    assert resumed.status == "completed", resumed.receipt["issues"]
    slices = resumed.receipt["metrics"]["sliceValidation"]
    assert slices["beforeBasis"] == "measured-at-resume-step-4"
    assert slices["preAdaptationBaseline"] is False
    assert slices["before"] != first.receipt["metrics"]["sliceValidation"]["before"]


def test_pre_loop_validation_failures_are_receipted_in_the_run_directory(tmp_path, monkeypatch):
    """Reviewer P2 (round 2): the pre-loop held-out pass is inside the
    receipted path — a plain exception ends in a signed ``failed`` receipt,
    an OOM in ``stopped`` (classified), an interrupt in ``cancelled`` — each
    written to the run directory, never a bare traceback."""
    from aivo_ml.training import adapter_run

    def raising(error):
        def fake(model, dataset, batch_size):
            raise error

        return fake

    monkeypatch.setattr(adapter_run, "validation_losses", raising(RuntimeError("no logits")))
    failed, _ = _run(tmp_path, name="failed")
    assert failed.status == "failed"
    assert failed.receipt["issues"] == ["pre-loop-validation-failed:RuntimeError: no logits"]
    assert failed.receipt["metrics"]["stepsCompleted"] == 0
    on_disk = json.loads((failed.out_dir / RECEIPT_FILENAME).read_text())
    assert on_disk["status"] == "failed" and receipt_signature_issues(on_disk, KEYRING) == []

    monkeypatch.setattr(
        adapter_run,
        "validation_losses",
        raising(torch.cuda.OutOfMemoryError("CUDA out of memory (simulated, first forward)")),
    )
    stopped, _ = _run(tmp_path, name="oom")
    assert stopped.status == "stopped"
    assert stopped.receipt["stopDecision"]["kind"] == "oom"
    assert stopped.receipt["stopDecision"]["step"] == 0
    assert (stopped.out_dir / RECEIPT_FILENAME).is_file()

    monkeypatch.setattr(adapter_run, "validation_losses", raising(KeyboardInterrupt()))
    cancelled, _ = _run(tmp_path, name="interrupted")
    assert cancelled.status == "cancelled"
    assert cancelled.receipt["cancellation"] == {
        "reason": "KeyboardInterrupt",
        "atStep": 0,
        "checkpoint": None,
    }
    assert (cancelled.out_dir / RECEIPT_FILENAME).is_file()


def test_a_receipted_run_directory_is_never_overwritten(tmp_path):
    """Reviewer P2 (round 2): local run-directory immutability. The same
    run id again without ``resume_from`` is refused and nothing in the
    directory changes (the refusal is the ONE exit that writes no receipt —
    writing it would be the overwrite); a resume into a ``completed``
    directory is refused; a resume into a crashed directory preserves the
    prior receipt as ``receipt.prior-1.json``."""
    done, _ = _run(tmp_path, name="same")
    assert done.status == "completed"
    before = {p.name: p.read_bytes() for p in done.out_dir.iterdir() if p.is_file()}
    assert RECEIPT_FILENAME in before and ADAPTER_FILENAME in before

    again, _ = _run(tmp_path, name="same")
    assert again.status == "refused"
    assert again.receipt["issues"] == [
        "run-dir-already-receipted:toy-01: the run directory holds a 'completed' receipt; "
        "choose a new run id or pass resume_from"
    ]
    assert receipt_signature_issues(again.receipt, KEYRING) == []  # signed, in memory
    assert {p.name: p.read_bytes() for p in done.out_dir.iterdir() if p.is_file()} == before
    assert verify_run_artifacts(done.out_dir, KEYRING) == []

    checkpoint = done.out_dir / "checkpoints" / "step-000004.pt"
    resumed_into_completed, _ = _run(tmp_path, name="same", resume_from=checkpoint)
    assert resumed_into_completed.status == "refused"
    assert resumed_into_completed.receipt["issues"][0].startswith(
        "run-dir-already-completed:toy-01:"
    )
    assert {p.name: p.read_bytes() for p in done.out_dir.iterdir() if p.is_file()} == before

    def crash(step, _record):
        if step == 5:
            raise RuntimeError("simulated node loss")

    crashed, _ = _run(tmp_path, name="crash", step_hook=crash)
    assert crashed.status == "failed"
    prior_bytes = (crashed.out_dir / RECEIPT_FILENAME).read_bytes()
    resumed, _ = _run(
        tmp_path,
        name="crash",
        resume_from=crashed.out_dir / "checkpoints" / "step-000004.pt",
    )
    assert resumed.status == "completed", resumed.receipt["issues"]
    assert (crashed.out_dir / "receipt.prior-1.json").read_bytes() == prior_bytes
    superseded = resumed.receipt["metrics"]["supersededReceipts"]
    assert [s["file"] for s in superseded] == ["receipt.prior-1.json"]
    assert superseded[0]["status"] == "failed"
    assert superseded[0]["sha256"] == "sha256:" + hashlib.sha256(prior_bytes).hexdigest()
    assert resumed.receipt["adapterArtifact"]["sha256"] == done.receipt["adapterArtifact"]["sha256"]
    assert verify_run_artifacts(crashed.out_dir, KEYRING) == []


def test_a_corrupted_or_foreign_checkpoint_refuses_to_resume(tmp_path):
    first, _ = _run(tmp_path, name="first")
    checkpoint = first.out_dir / "checkpoints" / "step-000004.pt"
    data = bytearray(checkpoint.read_bytes())
    data[len(data) // 2] ^= 0x55
    checkpoint.write_bytes(bytes(data))
    stopped, _ = _run(tmp_path, name="corrupt", resume_from=checkpoint)
    assert stopped.status == "stopped"
    assert stopped.receipt["stopDecision"]["kind"] == "checkpoint_corruption"
    assert stopped.receipt["metrics"]["stepsCompleted"] == 0
    assert verify_run_artifacts(first.out_dir, KEYRING) == [
        "checkpoint-digest-mismatch:step-000004.pt"
    ]

    good, _ = _run(tmp_path, name="good")
    foreign = _plan(learning_rate=1e-3)  # a different schedule
    model, _attachment = _attached()
    optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad])
    with pytest.raises(CheckpointRefused, match="checkpoint-plan-mismatch"):
        load_run_checkpoint(
            good.out_dir / "checkpoints" / "step-000004.pt", foreign, model, optimizer
        )


# ── stop conditions inside the loop ────────────────────────────────────


def test_contamination_discovery_quarantines_the_run(tmp_path):
    found = {"reason": None}

    def hook(step, _record):
        if step == 4:
            found["reason"] = "holdout item found in shard train-00001"

    result, _ = _run(
        tmp_path,
        name="contam",
        step_hook=hook,
        external=ExternalSignals(contamination=lambda: found["reason"]),
    )
    assert result.status == "stopped"
    decision = result.receipt["stopDecision"]
    assert (
        decision["kind"] == "contamination_discovered"
        and decision["action"] == "stop_and_quarantine"
    )
    assert result.receipt["quarantine"] is True and result.receipt["adapterArtifact"] is None
    assert (result.out_dir / QUARANTINE_FILENAME).is_file()
    assert not (result.out_dir / ADAPTER_FILENAME).exists()
    assert "run-quarantined: artifacts and checkpoints must not be used" in verify_run_artifacts(
        result.out_dir, KEYRING
    )


def test_rights_revocation_quarantines_the_run(tmp_path):
    result, _ = _run(
        tmp_path,
        name="rights",
        external=ExternalSignals(rights_revocation=lambda: "source src-a revoked"),
    )
    assert result.status == "stopped" and result.receipt["stopDecision"]["kind"] == "rights_revoked"
    assert result.receipt["quarantine"] is True and result.receipt["metrics"]["stepsCompleted"] == 0


def test_spend_ceiling_stops_with_a_checkpoint(tmp_path):
    ticks = {"t": 0.0}

    def clock():
        ticks["t"] += 900.0  # every call advances 15 minutes
        return ticks["t"]

    plan = _plan(stop_policy=StopPolicy(spend_ceiling_usd=2.0, hourly_rate_usd=2.5, warmup_steps=0))
    result, _ = _run(tmp_path, plan, name="spend", clock=clock)
    assert result.status == "stopped"
    decision = result.receipt["stopDecision"]
    assert decision["kind"] == "spend_ceiling" and decision["action"] == "stop_and_checkpoint"
    assert result.receipt["metrics"]["costEstimateUsd"] >= 2.0
    assert result.receipt["metrics"]["checkpoints"]  # checkpointed before stopping


def test_divergence_rolls_back_to_the_last_verified_checkpoint(tmp_path, monkeypatch):
    import aivo_ml.training.adapter_run as module
    from aivo_ml.checkpoints import load_payload

    real_loss = module._loss
    calls = {"n": 0}

    def exploding(model, batch):
        calls["n"] += 1
        loss = real_loss(model, batch)
        return loss * 100.0 if calls["n"] == 6 else loss  # step 5, after the step-4 checkpoint

    monkeypatch.setattr(module, "_loss", exploding)
    plan = _plan(
        stop_policy=StopPolicy(warmup_steps=0, divergence_factor=1.5, divergence_patience=8)
    )
    result, model = _run(tmp_path, plan, name="diverge")
    assert result.status == "stopped"
    decision = result.receipt["stopDecision"]
    assert decision["kind"] == "divergence" and decision["step"] == 5
    assert decision["action"] == "rollback_to_last_verified_checkpoint"
    assert result.receipt["metrics"]["rolledBackToStep"] == 4
    assert result.receipt["adapterArtifact"] is None
    manifest = json.loads(
        (result.out_dir / "checkpoints" / "step-000004.pt.manifest.json").read_text()
    )
    checkpoint = load_payload(result.out_dir / "checkpoints" / "step-000004.pt", manifest["sha256"])
    restored = trainable_state(model)
    assert all(torch.equal(restored[n], checkpoint["adapter"][n]) for n in restored)


def test_nan_loss_stops_and_rolls_back(tmp_path, monkeypatch):
    import aivo_ml.training.adapter_run as module

    real_loss = module._loss
    calls = {"n": 0}

    def poisoned(model, batch):
        calls["n"] += 1
        loss = real_loss(model, batch)
        if calls["n"] == 6:
            return loss * float("nan")
        return loss

    monkeypatch.setattr(module, "_loss", poisoned)
    result, _ = _run(tmp_path, name="nan")
    assert result.status == "stopped"
    assert result.receipt["stopDecision"]["kind"] == "nan_inf"
    assert result.receipt["metrics"]["rolledBackToStep"] == 4
    assert result.receipt["adapterArtifact"] is None


def test_out_of_memory_stops_with_a_checkpoint(tmp_path):
    def oom(step, _record):
        if step == 5:
            raise torch.cuda.OutOfMemoryError("CUDA out of memory (simulated)")

    result, _ = _run(tmp_path, name="oom", step_hook=oom)
    assert result.status == "stopped"
    decision = result.receipt["stopDecision"]
    assert decision["kind"] == "oom" and decision["action"] == "stop_and_checkpoint"
    assert result.receipt["metrics"]["checkpoints"][-1]["step"] == 6


def test_quality_collapse_on_held_out_validation(tmp_path, monkeypatch):
    import aivo_ml.training.adapter_run as module

    real = module.validation_losses
    calls = {"n": 0}

    def collapsing(model, dataset, batch_size):
        out = real(model, dataset, batch_size)
        calls["n"] += 1
        if calls["n"] == 3:  # before, step 4, step 8 → collapse at step 8
            out["loss"] = out["loss"] * 10
        return out

    monkeypatch.setattr(module, "validation_losses", collapsing)
    result, _ = _run(tmp_path, name="collapse")
    assert result.status == "stopped"
    assert result.receipt["stopDecision"]["kind"] == "quality_collapse"
    assert result.receipt["metrics"]["rolledBackToStep"] == 4


# ── after a restart ────────────────────────────────────────────────────


def test_receipt_and_artifacts_verify_after_a_simulated_restart_and_tamper_is_caught(tmp_path):
    result, _ = _run(tmp_path, name="restart")
    run_dir = Path(result.out_dir)
    # "restart": nothing in memory, only the directory
    assert verify_run_artifacts(run_dir, KEYRING) == []
    assert verify_run_artifacts(run_dir, None) == [
        "receipt-signature:signature-unverifiable: no keyring configured"
    ]

    adapter = run_dir / ADAPTER_FILENAME
    original = adapter.read_bytes()
    adapter.write_bytes(original + b"\x00")
    assert "adapter-digest-mismatch" in verify_run_artifacts(run_dir, KEYRING)
    adapter.write_bytes(original)

    receipt_file = run_dir / "receipt.json"
    receipt = json.loads(receipt_file.read_text())
    receipt["status"] = "completed-and-promoted"
    receipt_file.write_text(json.dumps(receipt))
    assert any(i.startswith("receipt-signature:") for i in verify_run_artifacts(run_dir, KEYRING))


def test_hyperparameter_matrix_needs_a_completed_bounded_run(tmp_path):
    base = _plan()
    grid = {"learning_rate": [1e-4, 2e-4], "lora_r": [4, 8]}
    plans = build_hyperparameter_matrix(base, grid, "m01")
    assert len(plans) == 4 and len({p.digest() for p in plans}) == 4
    assert all(p.stage == "matrix" and p.matrix_id == "m01" and p.validate() == [] for p in plans)
    with pytest.raises(ValueError, match="non-hyperparameters"):
        build_hyperparameter_matrix(base, {"max_steps": [1]}, "m02")
    bounded, _ = _run(tmp_path, name="bounded")
    assert matrix_admission_issues(bounded.receipt, base) == []
    cancelled = {**bounded.receipt, "status": "cancelled", "adapterArtifact": None}
    issues = matrix_admission_issues(cancelled, base)
    assert (
        "bounded-run-not-completed:cancelled" in issues
        and "bounded-run-produced-no-adapter" in issues
    )
    assert "bounded-run-quarantined" in matrix_admission_issues(
        {**bounded.receipt, "quarantine": True}, base
    )


def test_hf_tokenizer_adapter_maps_specials_and_refuses_missing_eos():
    class FakeHF:
        eos_token_id = 2
        bos_token_id = 1
        pad_token_id = None

        def encode(self, text, add_special_tokens=False):
            return [10 + len(text) % 5, 20]

    adapter = HFTokenizerAdapter(FakeHF())
    assert adapter.encode("hi", add_bos=True, add_eos=True) == [1, 12, 20, 2]
    assert adapter.special_id("<|pad|>") == 2 and adapter.special_id("<|bos|>") == 1
    with pytest.raises(KeyError):
        adapter.special_id("<|mask|>")

    class NoEos:
        eos_token_id = None

    with pytest.raises(ValueError, match="eos_token_id"):
        HFTokenizerAdapter(NoEos())


# ── reviewer defects (CC-30 fix round): dtype, device, accumulation ────


def _bf16_model_with_uint8_storage(seed: int = 0):
    """The Pod shape: a bf16 base (``torch_dtype=torch.bfloat16``) that also
    carries a frozen uint8 parameter, as bitsandbytes' ``Params4bit`` storage
    does — neither can pass through ``.numpy()``."""
    torch.manual_seed(seed)
    model = ToyVLM().to(torch.bfloat16)
    model.model.language_model.quant_absmax = torch.nn.Parameter(
        torch.randint(0, 255, (37,), dtype=torch.uint8), requires_grad=False
    )
    modules = verify_target_modules("qwen3_5", model)
    assert modules["verified"], modules["issues"]
    torch.manual_seed(seed)
    attachment = attach_low_rank_adapters(model, modules["targetModules"], r=4, alpha=8)
    return model, attachment


def test_frozen_digest_hashes_raw_storage_bytes_for_bf16_and_uint8_without_numpy():
    from aivo_ml.training.adapter_run import _tensor_bytes, frozen_state_digest

    model, _ = _bf16_model_with_uint8_storage()
    frozen = {n: p for n, p in model.named_parameters() if not p.requires_grad}
    dtypes = {p.dtype for p in frozen.values()}
    assert torch.bfloat16 in dtypes and torch.uint8 in dtypes
    # the control the reviewer reproduced: numpy cannot take bf16 at all
    bf16 = next(p for p in frozen.values() if p.dtype == torch.bfloat16)
    with pytest.raises(TypeError):
        bf16.detach().numpy()
    # raw bytes, every dtype, chunked to a bounded host copy
    assert b"".join(_tensor_bytes(bf16, chunk_bytes=5)) == b"".join(_tensor_bytes(bf16))
    assert len(b"".join(_tensor_bytes(bf16))) == bf16.numel() * 2
    u8 = frozen["model.language_model.quant_absmax"]
    assert b"".join(_tensor_bytes(u8)) == bytes(u8.tolist())
    assert list(_tensor_bytes(torch.empty(0, dtype=torch.bfloat16))) == []
    digest = frozen_state_digest(model)
    assert digest == frozen_state_digest(model, chunk_bytes=3)
    assert digest.startswith("sha256:")
    # only the adapter may move: touching one frozen bf16 weight changes the digest,
    # training the adapter does not
    with torch.no_grad():
        bf16.view(-1)[0] += 1
    assert frozen_state_digest(model) != digest


def test_a_bf16_base_with_uint8_storage_completes_with_frozen_weights_proven(tmp_path):
    tokenizer = _tokenizer()
    plan = _plan()
    model, attachment = _bf16_model_with_uint8_storage()
    result = train_adapter(
        model,
        AdapterDataset(TRAIN, tokenizer, plan.sequence_length),
        plan,
        out_dir=tmp_path / "bf16",
        context=ReceiptContext(heldout=HELDOUT, attachment=attachment),
        validation=AdapterDataset(VALIDATION, tokenizer, plan.sequence_length),
        keyring=KEYRING,
    )
    assert result.status == "completed", result.receipt["issues"]
    receipt = result.receipt
    assert receipt["frozenWeightsUnchanged"] is True
    assert receipt["metrics"]["stepsCompleted"] == plan.max_steps
    assert all(isinstance(loss, float) for _, loss in receipt["lossHistory"])
    assert receipt["metrics"]["sliceValidation"]["after"]["loss"] is not None
    state = load_adapter_safetensors(result.out_dir, receipt["adapterArtifact"]["sha256"])
    assert all(t.dtype == torch.float32 for t in state.values())  # adapter stays fp32
    assert verify_run_artifacts(result.out_dir, KEYRING) == []


def test_batches_are_moved_to_the_trainable_parameters_device(tmp_path, monkeypatch):
    """On the Pod the PEFT model lives on CUDA and the dataset builds CPU
    tensors. There is no second device here, so the move is proven by
    identity: ``_to_device`` is replaced by a spy that hands back a NEW
    tensor and records it; the model's forward and the loss must only ever
    see tensors the spy produced — never the dataset's originals."""
    import aivo_ml.training.adapter_run as module

    moved: set[int] = set()
    devices_seen: list[object] = []

    def spy_to_device(tensor, device):
        devices_seen.append(device)
        copy = tensor.clone()
        moved.add(id(copy))
        return copy

    monkeypatch.setattr(module, "_to_device", spy_to_device)
    real_loss = module._loss

    def loss_sees_moved_only(model, batch):
        assert id(batch.input_ids) in moved and id(batch.labels) in moved
        return real_loss(model, batch)

    monkeypatch.setattr(module, "_loss", loss_sees_moved_only)

    class Spy(ToyVLM):
        forwards = 0

        def forward(self, input_ids):
            assert id(input_ids) in moved, "forward received a tensor that was not moved"
            Spy.forwards += 1
            return super().forward(input_ids)

    torch.manual_seed(0)
    model = Spy()
    modules = verify_target_modules("qwen3_5", model)
    attach_low_rank_adapters(model, modules["targetModules"], r=4, alpha=8)
    expected_device = next(p.device for p in model.parameters() if p.requires_grad)
    assert module._model_device(model) == expected_device
    tokenizer = _tokenizer()
    plan = _plan(max_steps=3, checkpoint_every=3, validate_every=3)
    result = train_adapter(
        model,
        AdapterDataset(TRAIN, tokenizer, plan.sequence_length),
        plan,
        out_dir=tmp_path / "dev",
        validation=AdapterDataset(VALIDATION, tokenizer, plan.sequence_length),
        keyring=KEYRING,
    )
    assert result.status == "completed", result.receipt["issues"]
    validation_batches = -(-len(VALIDATION) // plan.batch_size)
    # before + at step 3 + after = three validation passes, plus three train steps
    assert Spy.forwards == 3 * validation_batches + plan.max_steps
    assert len(devices_seen) == 2 * Spy.forwards  # input_ids + labels per batch
    assert set(devices_seen) == {expected_device}


def test_model_device_falls_back_to_the_first_parameter_then_cpu():
    from aivo_ml.training.adapter_run import _model_device

    frozen = torch.nn.Linear(2, 2)
    frozen.weight.requires_grad_(False)
    frozen.bias.requires_grad_(False)
    assert _model_device(frozen) == frozen.weight.device
    assert _model_device(torch.nn.Identity()) == torch.device("cpu")


def test_gradient_accumulation_steps_the_optimizer_once_per_accumulated_micro_batches(
    tmp_path, monkeypatch
):
    import aivo_ml.training.adapter_run as module

    tokenizer = _tokenizer()
    plan = _plan(grad_accum_steps=2, max_steps=4, checkpoint_every=4, validate_every=4)
    assert plan.to_dict()["gradientAccumulation"] == 2
    assert plan.digest() != _plan().digest()  # the pin is part of the plan digest

    micro: list[tuple[list[str], float]] = []
    real_loss = module._loss

    def recording_loss(model, batch):
        loss = real_loss(model, batch)
        if model.training:
            micro.append(([r["source"] for r in batch.rows], float(loss.item())))
        return loss

    monkeypatch.setattr(module, "_loss", recording_loss)
    optimizer_steps = {"n": 0}
    real_step = torch.optim.AdamW.step

    def counting_step(self, *args, **kwargs):
        optimizer_steps["n"] += 1
        return real_step(self, *args, **kwargs)

    monkeypatch.setattr(torch.optim.AdamW, "step", counting_step)

    result, _ = _run(tmp_path, plan, name="accum")
    assert result.status == "completed", result.receipt["issues"]
    records = result.receipt["metrics"]["validations"]
    assert records and records[-1]["step"] == 4
    assert result.receipt["metrics"]["stepsCompleted"] == 4  # optimizer steps, not micro-batches
    assert optimizer_steps["n"] == 4
    assert len(micro) == 8  # 4 steps x 2 micro-batches
    history = result.receipt["lossHistory"]
    assert len(history) == 4
    for step, (_, loss) in enumerate(history):
        pair = micro[2 * step : 2 * step + 2]
        assert loss == pytest.approx(sum(value for _, value in pair) / 2, abs=1e-6)
    # batch order is a pure function of (seed, step, micro): the micro-batches
    # of step s are the dataset's batches for indices 2s and 2s+1
    dataset = AdapterDataset(TRAIN, tokenizer, plan.sequence_length)
    for index, (sources, _) in enumerate(micro):
        assert sources == [
            r["source"] for r in dataset.batch(plan.seed, index, plan.batch_size).rows
        ]
    tokens = result.receipt["metrics"]["tokensSeen"]
    assert tokens == sum(dataset.batch(plan.seed, i, plan.batch_size).tokens for i in range(8))
    # and the accumulated update equals the mean-of-micro-batch gradient step
    model_a, _ = _attached(0)
    one_step = _plan(grad_accum_steps=2, max_steps=1, checkpoint_every=1, validate_every=1)
    result_a, model_a = _run(tmp_path, one_step, name="one-step")
    assert result_a.status == "completed"
    model_b, _ = _attached(0)
    params_b = [p for p in model_b.parameters() if p.requires_grad]
    torch.manual_seed(one_step.seed)
    optimizer_b = torch.optim.AdamW(params_b, lr=one_step.learning_rate, weight_decay=0.0)
    model_b.train()
    optimizer_b.zero_grad(set_to_none=True)
    for index in range(2):
        (
            real_loss(model_b, dataset.batch(one_step.seed, index, one_step.batch_size)) / 2
        ).backward()
    torch.nn.utils.clip_grad_norm_(params_b, one_step.grad_clip)
    optimizer_b.step()
    for (name, a), (name_b, b) in zip(
        sorted(trainable_state(model_a).items()),
        sorted(trainable_state(model_b).items()),
        strict=True,
    ):
        assert name == name_b
        assert torch.equal(a, b), name
    # two accumulated runs reproduce each other exactly
    again, _ = _run(tmp_path, plan, name="accum-again")
    assert compare_runs(result.receipt, again.receipt) == []


def test_plan_refuses_unknown_keys_and_carries_gradient_accumulation():
    from aivo_ml.training.adapter_run import PLAN_KEYS

    base = _plan().to_dict()
    assert set(base) == PLAN_KEYS
    plan = ExperimentPlan.from_dict({**base, "gradientAccumulation": 8, "$comment": "annotation"})
    assert plan.grad_accum_steps == 8 and plan.to_dict()["gradientAccumulation"] == 8
    with pytest.raises(ValueError, match="unknown-plan-key:gradientAccum"):
        ExperimentPlan.from_dict({**base, "gradientAccum": 8})
    with pytest.raises(ValueError, match="unknown-plan-key:spendControlsSource"):
        ExperimentPlan.from_dict({**base, "spendControlsSource": "x"})
    assert "non-positive:gradientAccumulation" in _plan(grad_accum_steps=0).validate()
    # the committed run config's bounded experiment parses (annotations only)
    run_config = json.loads(
        (
            Path(__file__).resolve().parents[1]
            / "configs"
            / "adapter-runs"
            / "aivo-ali-pedagogy-tutor-v0.1.run.json"
        ).read_text()
    )
    bounded = ExperimentPlan.from_dict(
        {
            **run_config["boundedExperiment"],
            "adapterName": run_config["adapterName"],
            "campaignId": run_config["campaignId"],
        }
    )
    assert bounded.grad_accum_steps == 8 and bounded.validate() == []
    matrix = build_hyperparameter_matrix(bounded, {"grad_accum_steps": [4, 8]}, "m")
    assert [p.grad_accum_steps for p in matrix] == [4, 8]
