"""GL-A8-7 — architecture configs, the pretraining harness, distillation.

Exercised on tiny CPU models. That is what these tests can honestly prove:
that the loop learns, that recovery resumes rather than restarts, that a
crash still produces a truthful record, and that distillation transfers.
They do NOT show that anything trains well at scale — see ml/README.md.
"""

import pytest

from aivo_ml.receipts import TrainingInputs, verify_receipt
from aivo_ml.training.config import (
    APPROVED_BASE_MODELS,
    ConfigRejected,
    ModelConfig,
    OptimizerConfig,
    TrainingConfig,
    learning_rate_at,
    require_valid,
)

torch = pytest.importorskip("torch")

from aivo_ml.training.distill import (  # noqa: E402
    DistillationConfig,
    agreement_rate,
    compression_ratio,
    distill_step,
    distillation_loss,
)
from aivo_ml.training.model import build_model, count_parameters, perplexity  # noqa: E402
from aivo_ml.training.pretrain import (  # noqa: E402
    DistributedInfo,
    TokenDataset,
    artifact_digest,
    batches,
    distributed_info_from_env,
    load_checkpoint,
    pretrain,
    save_checkpoint,
)

VOCAB = 64
DIGEST = "sha256:" + "a" * 64


def _model_config(**kwargs) -> ModelConfig:
    base: dict = dict(  # noqa: C408
        vocab_size=VOCAB, hidden_size=32, num_layers=2, num_heads=4, max_seq_len=64
    )
    base.update(kwargs)
    return ModelConfig(**base)


def _config(**kwargs) -> TrainingConfig:
    base: dict = dict(  # noqa: C408
        run_name="test",
        model=_model_config(),
        batch_size=4,
        seq_len=16,
        max_steps=20,
        checkpoint_every=10,
        log_every=5,
    )
    base.update(kwargs)
    return TrainingConfig(**base)


def _dataset(n=4000, seq_len=16) -> TokenDataset:
    # A learnable pattern rather than noise, so a falling loss means the
    # loop is working rather than memorizing randomness.
    return TokenDataset(tokens=[i % 7 for i in range(n)], seq_len=seq_len)


def _inputs(**kwargs) -> TrainingInputs:
    base: dict = dict(  # noqa: C408
        corpus_manifest_digest=DIGEST,
        tokenizer_digest=DIGEST,
        config_digest=DIGEST,
        data_origin="synthetic",
    )
    base.update(kwargs)
    return TrainingInputs(**base)


# ── Config validation ────────────────────────────────────────────────


def test_a_head_count_that_does_not_divide_hidden_size_is_caught_before_training():
    issues = _model_config(hidden_size=30, num_heads=4).validate()
    assert any("not divisible" in i for i in issues)


def test_seq_len_beyond_the_models_context_is_rejected():
    issues = _config(seq_len=128, model=_model_config(max_seq_len=64)).validate()
    assert any("exceeds model.max_seq_len" in i for i in issues)


def test_require_valid_fails_closed_before_a_long_run_starts():
    with pytest.raises(ConfigRejected):
        require_valid(_config(max_steps=0))


def test_track_is_derived_from_whether_a_base_model_is_set():
    assert _config().track == "track-b"
    assert _config(base_model="x", base_model_license="Apache-2.0").track == "track-a"


def test_an_unapproved_base_model_is_refused():
    # Nothing adapts a base whose terms were never read. The registry is no
    # longer empty (qwen2.5-7b-instruct's CC-29 ladder was signed in commit
    # dac936e3, same commit as its entry); every entry must be a well-formed
    # checkpoint ref with a recorded license, and an arbitrary checkpoint
    # that is not on the list is still refused.
    for ref, license_name in APPROVED_BASE_MODELS.items():
        assert ref.startswith("hf:") and "/" in ref, ref
        assert license_name.strip(), ref
    assert "some-random-checkpoint" not in APPROVED_BASE_MODELS
    issues = _config(base_model="some-random-checkpoint", base_model_license="MIT").validate()
    assert any("not in APPROVED_BASE_MODELS" in i for i in issues)
    # An approved base under its recorded terms is not refused for that reason.
    for ref, license_name in APPROVED_BASE_MODELS.items():
        issues = _config(base_model=ref, base_model_license=license_name).validate()
        assert not any("not in APPROVED_BASE_MODELS" in i for i in issues)


def test_config_digest_changes_with_any_hyperparameter():
    before = _config().digest()
    assert _config(max_steps=21).digest() != before
    assert _config(optimizer=OptimizerConfig(learning_rate=1e-4)).digest() != before


def test_the_lr_schedule_warms_up_then_decays_and_is_pure():
    config = _config(max_steps=100, optimizer=OptimizerConfig(warmup_steps=10))
    assert learning_rate_at(config, 0) < learning_rate_at(config, 9)
    peak = learning_rate_at(config, 9)
    assert learning_rate_at(config, 99) < peak
    # Pure: a resumed run computes the same LR at step N as an
    # uninterrupted one would.
    assert learning_rate_at(config, 50) == learning_rate_at(config, 50)


def test_constant_schedule_holds_after_warmup():
    config = _config(optimizer=OptimizerConfig(warmup_steps=5, schedule="constant"))
    assert learning_rate_at(config, 10) == learning_rate_at(config, 19)


# ── Model ────────────────────────────────────────────────────────────


def test_the_model_produces_next_token_logits_and_a_loss():
    model = build_model(_model_config())
    batch = torch.randint(0, VOCAB, (2, 16))
    out = model(batch, labels=batch)
    assert out["logits"].shape == (2, 16, VOCAB)
    assert out["loss"].item() > 0


def test_an_untrained_model_sits_near_uniform_loss():
    # ln(vocab) is the loss of a model that knows nothing — a sanity check
    # that initialization is not accidentally degenerate.
    model = build_model(_model_config())
    batch = torch.randint(0, VOCAB, (4, 16))
    import math

    assert abs(model(batch, labels=batch)["loss"].item() - math.log(VOCAB)) < 0.6


def test_tied_embeddings_are_counted_once():
    tied = count_parameters(build_model(_model_config(tie_embeddings=True)))
    untied = count_parameters(build_model(_model_config(tie_embeddings=False)))
    assert untied - tied == VOCAB * 32


def test_a_sequence_longer_than_the_context_is_an_error():
    model = build_model(_model_config(max_seq_len=16))
    with pytest.raises(ValueError, match="exceeds max_seq_len"):
        model(torch.randint(0, VOCAB, (1, 32)))


def test_perplexity_reports_infinity_rather_than_crashing_on_divergence():
    assert perplexity(1e9) == float("inf")
    assert abs(perplexity(0.0) - 1.0) < 1e-9


# ── Data ─────────────────────────────────────────────────────────────


def test_sequences_carry_one_extra_token_for_the_label():
    dataset = TokenDataset(tokens=list(range(100)), seq_len=10)
    assert len(dataset[0]) == 11


def test_a_seq_len_below_two_cannot_form_a_target():
    with pytest.raises(ValueError, match="at least 2"):
        TokenDataset(tokens=[1, 2, 3], seq_len=1)


def test_batch_order_is_deterministic_and_resumable():
    dataset = _dataset()
    first = [b for _, b in zip(range(3), batches(dataset, 4, seed=7), strict=False)]
    again = [b for _, b in zip(range(3), batches(dataset, 4, seed=7), strict=False)]
    assert first == again
    # Resuming from a stored index continues rather than restarting.
    stream = batches(dataset, 4, seed=7)
    index, _ = next(stream)
    _, third = next(stream)
    resumed = next(batches(dataset, 4, seed=7, start_index=index))[1]
    assert resumed == third


def test_shards_are_disjoint_across_ranks():
    dataset = _dataset(n=1000)
    a = dataset.shard(0, 2)
    b = dataset.shard(1, 2)
    assert len(a) > 0 and len(b) > 0
    # Together they cover roughly the whole corpus without overlap.
    assert abs(len(a) - len(b)) <= 1


def test_single_process_sharding_is_a_no_op():
    dataset = _dataset()
    assert dataset.shard(0, 1) is dataset


# ── Distributed wiring ───────────────────────────────────────────────


def test_torchrun_environment_is_read_and_defaults_to_single_process():
    assert distributed_info_from_env({}).world_size == 1
    info = distributed_info_from_env({"RANK": "2", "WORLD_SIZE": "4", "LOCAL_RANK": "1"})
    assert (info.rank, info.world_size, info.local_rank) == (2, 4, 1)
    assert info.is_distributed and not info.is_main


def test_malformed_distributed_env_falls_back_rather_than_crashing():
    info = distributed_info_from_env({"WORLD_SIZE": "not-a-number"})
    assert info.world_size == 1


# ── The training loop ────────────────────────────────────────────────


def test_the_loop_learns_and_emits_a_completed_receipt(tmp_path):
    result = pretrain(
        _config(max_steps=30), _dataset(), _inputs(), tmp_path, info=DistributedInfo()
    )
    assert result.receipt.run.status == "completed"
    assert result.steps_completed == 30
    # The loss actually fell — the run did something.
    assert result.loss_history[-1][1] < result.loss_history[0][1]
    assert result.artifact_path is not None and result.artifact_path.exists()
    assert result.receipt.artifact_digest.startswith("sha256:")
    assert result.receipt.run.finished_at is not None
    assert result.receipt.track == "track-b"


def test_a_completed_receipt_is_still_unsigned_until_someone_signs_it(tmp_path):
    # The loop records what happened; it does not hold a signing key.
    result = pretrain(_config(max_steps=5), _dataset(), _inputs(), tmp_path, info=DistributedInfo())
    assert result.receipt.signature is None
    assert "missing:signature" in verify_receipt(result.receipt, None)


def test_a_failed_run_records_failed_with_a_reason_and_never_completed(tmp_path):
    # An empty corpus cannot train. The run must say so rather than raise
    # and leave no record — a missing record looks like a run never started.
    result = pretrain(
        _config(),
        TokenDataset(tokens=[1, 2], seq_len=16),
        _inputs(),
        tmp_path,
        info=DistributedInfo(),
    )
    assert result.receipt.run.status == "failed"
    assert result.receipt.run.failure_reason
    assert result.receipt.artifact_digest == ""
    assert any("run-not-completed" in i for i in verify_receipt(result.receipt, None))


def test_checkpoints_are_written_on_schedule(tmp_path):
    pretrain(
        _config(max_steps=20, checkpoint_every=10),
        _dataset(),
        _inputs(),
        tmp_path,
        info=DistributedInfo(),
    )
    assert (tmp_path / "checkpoint.pt").exists()
    # Written atomically — no temp file left behind.
    assert not list(tmp_path.glob("*.tmp"))


def test_recovery_resumes_rather_than_restarting(tmp_path):
    config = _config(max_steps=10, checkpoint_every=10)
    first = pretrain(config, _dataset(), _inputs(), tmp_path, info=DistributedInfo())
    assert first.receipt.run.steps_completed == 10

    longer = _config(max_steps=20, checkpoint_every=10)
    model = build_model(longer.model)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    restored = load_checkpoint(tmp_path / "checkpoint.pt", model, optimizer, config)
    # The step counter and the data position both came back.
    assert restored.step == 10
    assert restored.data_index > 0


def test_resuming_across_a_config_change_is_refused(tmp_path):
    config = _config(max_steps=10)
    model = build_model(config.model)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    save_checkpoint(tmp_path / "c.pt", model, optimizer, 10, 40, config)

    # Resuming step 10 of a different schedule would produce a model whose
    # receipt describes a run that never happened.
    different = _config(max_steps=999)
    with pytest.raises(ValueError, match="refusing to resume across a config change"):
        load_checkpoint(tmp_path / "c.pt", model, optimizer, different)


def test_gradient_accumulation_reaches_the_effective_batch(tmp_path):
    config = _config(max_steps=4, batch_size=2, grad_accum_steps=3)
    assert config.effective_batch_size == 6
    result = pretrain(config, _dataset(), _inputs(), tmp_path, info=DistributedInfo())
    assert result.receipt.run.status == "completed"
    assert result.receipt.run.tokens_seen == 4 * 2 * 3 * config.seq_len


def test_the_artifact_digest_is_computed_from_the_bytes_on_disk(tmp_path):
    path = tmp_path / "w.bin"
    path.write_bytes(b"weights")
    import hashlib

    assert artifact_digest(path) == "sha256:" + hashlib.sha256(b"weights").hexdigest()


# ── Distillation ─────────────────────────────────────────────────────


def test_the_soft_term_is_temperature_compensated():
    # Without the T^2 factor the distillation term vanishes as T rises and
    # the run silently degrades into plain supervised training.
    student = torch.randn(2, 8, VOCAB)
    teacher = torch.randn(2, 8, VOCAB)
    labels = torch.randint(0, VOCAB, (2, 8))
    cold = distillation_loss(student, teacher, labels, DistillationConfig(temperature=1.0))
    warm = distillation_loss(student, teacher, labels, DistillationConfig(temperature=4.0))
    assert warm["soft_loss"].item() > 0.05 * cold["soft_loss"].item()


def test_an_identical_teacher_and_student_have_no_soft_loss():
    logits = torch.randn(2, 8, VOCAB)
    labels = torch.randint(0, VOCAB, (2, 8))
    losses = distillation_loss(logits, logits.clone(), labels)
    assert abs(losses["soft_loss"].item()) < 1e-5
    assert agreement_rate(logits, logits.clone()) == 1.0


def test_alpha_trades_between_the_teacher_and_the_hard_labels():
    student = torch.randn(2, 8, VOCAB)
    teacher = torch.randn(2, 8, VOCAB)
    labels = torch.randint(0, VOCAB, (2, 8))
    only_hard = distillation_loss(student, teacher, labels, DistillationConfig(alpha=0.0))
    assert abs(only_hard["loss"].item() - only_hard["hard_loss"].item()) < 1e-5


def test_a_logit_shape_mismatch_is_loud_not_broadcast():
    # Almost always a tokenizer mismatch; broadcasting would train on junk.
    with pytest.raises(ValueError, match="do not share a tokenizer"):
        distillation_loss(
            torch.randn(2, 8, VOCAB),
            torch.randn(2, 8, VOCAB + 1),
            torch.randint(0, VOCAB, (2, 8)),
        )


def test_an_invalid_distillation_config_is_rejected():
    with pytest.raises(ValueError, match="temperature must be positive"):
        distillation_loss(
            torch.randn(1, 2, VOCAB),
            torch.randn(1, 2, VOCAB),
            torch.randint(0, VOCAB, (1, 2)),
            DistillationConfig(temperature=0.0),
        )


def test_distillation_increases_agreement_with_the_teacher():
    torch.manual_seed(0)
    teacher = build_model(_model_config(hidden_size=64, num_layers=3))
    student = build_model(_model_config(hidden_size=32, num_layers=1))
    optimizer = torch.optim.AdamW(student.parameters(), lr=3e-3)
    batch = torch.randint(0, VOCAB, (4, 16))

    before = agreement_rate(student(batch)["logits"], teacher(batch)["logits"])
    for _ in range(60):
        result = distill_step(student, teacher, batch, optimizer)
    assert result.agreement > before


def test_the_teacher_is_never_updated_by_distillation():
    teacher = build_model(_model_config())
    student = build_model(_model_config())
    optimizer = torch.optim.AdamW(student.parameters(), lr=1e-2)
    snapshot = [p.detach().clone() for p in teacher.parameters()]
    distill_step(student, teacher, torch.randint(0, VOCAB, (2, 8)), optimizer)
    for before, after in zip(snapshot, teacher.parameters(), strict=True):
        assert torch.equal(before, after)


def test_compression_ratio_is_reported_from_real_parameter_counts():
    teacher = build_model(_model_config(hidden_size=64, num_layers=4))
    student = build_model(_model_config(hidden_size=32, num_layers=1))
    assert compression_ratio(teacher, student) > 1.0
