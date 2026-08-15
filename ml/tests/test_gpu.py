"""Phase 6 — GPU execution machinery, proven on CPU.

What these tests can honestly prove on a CPU-only container: the seven
profile documents, the fail-closed cuda-unavailable gate (this container
HAS no CUDA — the refusal is asserted against the real machine), OOM
classification, dtype placement, the single-rank FSDP2 passthrough, a
gloo collective health check, and a DCP save/load roundtrip through the
same collective API a multi-rank run uses. They do NOT prove multi-rank
sharded execution — the GPU release lane must.
"""
import pytest

from aivo_ml.gpu.profiles import (
    GPU_PROFILES,
    ProfileRejected,
    profile_digest,
    require_valid_profile,
    validate_profile,
)
from aivo_ml.recipes import GPU_PROFILE_IDS

torch = pytest.importorskip("torch")

from aivo_ml.gpu.device_plan import (  # noqa: E402
    DevicePlan,
    build_device_plan,
    classify_oom,
    move_batch,
    place_model,
)
from aivo_ml.gpu.dist_checkpoint import (  # noqa: E402
    DigestMismatch,
    listing_digest,
    load_distributed,
    save_distributed,
)
from aivo_ml.gpu.fsdp import build_fsdp2_model, nccl_health_check  # noqa: E402
from aivo_ml.training.config import ModelConfig, TrainingConfig  # noqa: E402
from aivo_ml.training.model import build_model  # noqa: E402

# ── Profiles ─────────────────────────────────────────────────────────


def test_seven_profiles_match_contract_ids():
    assert set(GPU_PROFILES) == set(GPU_PROFILE_IDS)
    assert len(GPU_PROFILES) == 7
    for profile_id, profile in GPU_PROFILES.items():
        assert profile["profileId"] == profile_id


def test_all_profiles_valid_except_custom_reviewed_template():
    for profile_id, profile in GPU_PROFILES.items():
        issues = validate_profile(profile)
        if profile_id == "custom-reviewed":
            assert any("custom-reviewed-requires-review-ref" in i for i in issues)
        else:
            assert issues == [], profile_id


def test_custom_reviewed_usable_only_with_review_ref():
    with pytest.raises(ProfileRejected):
        require_valid_profile(GPU_PROFILES["custom-reviewed"])
    reviewed = dict(GPU_PROFILES["custom-reviewed"], reviewRef="sre-review-2026-08-01")
    assert validate_profile(reviewed) == []


def test_four_gpu_profiles_shape():
    for profile_id, gpu_type in (
        ("four-h100-sxm-80gb", "H100-SXM-80GB"),
        ("four-h200-141gb", "H200-141GB"),
    ):
        profile = GPU_PROFILES[profile_id]
        assert profile["gpuType"] == gpu_type
        assert profile["gpuCount"] == 4
        assert profile["precision"] == "bf16"
        assert profile["sharding"] == "fsdp2"
        assert profile["activationCheckpointing"] is True
        assert profile["distributedCheckpointing"] is True
        assert profile["interconnect"] == "nvlink"


def test_cpu_proof_profile_shape_and_digest():
    profile = GPU_PROFILES["cpu-proof"]
    assert profile["gpuCount"] == 0
    assert profile["precision"] == "fp32"
    assert "gpuType" not in profile
    digest = profile_digest(profile)
    assert digest.startswith("sha256:")
    assert digest == profile_digest(dict(profile))


# ── Device plan ──────────────────────────────────────────────────────


def test_gpu_profile_fails_closed_without_cuda():
    # This container has no CUDA; the refusal is asserted for real.
    assert not torch.cuda.is_available()
    result = build_device_plan(GPU_PROFILES["four-h100-sxm-80gb"], env={})
    assert result == ["cuda-unavailable: profile four-h100-sxm-80gb requires 4 GPUs"]
    result = build_device_plan(GPU_PROFILES["single-h100-qlora"], env={})
    assert result == ["cuda-unavailable: profile single-h100-qlora requires 1 GPUs"]


def test_cpu_proof_plan_builds_and_receipts_explicit_nulls():
    plan = build_device_plan(GPU_PROFILES["cpu-proof"], env={}, seed=7)
    assert isinstance(plan, DevicePlan)
    assert plan.device == "cpu"
    assert plan.world_size == 1 and plan.rank == 0
    fields = plan.to_receipt_fields()
    assert fields["gpuProfileId"] == "cpu-proof"
    assert fields["precision"] == "fp32"
    assert fields["worldSize"] == 1
    assert fields["seed"] == 7
    # Unknown GPU identity is an explicit null, never an omitted key.
    for key in ("cudaVersion", "driverVersion", "ncclVersion", "gpus"):
        assert key in fields and fields[key] is None


def test_cpu_proof_plan_honors_torchrun_env():
    plan = build_device_plan(
        GPU_PROFILES["cpu-proof"], env={"WORLD_SIZE": "4", "RANK": "2", "LOCAL_RANK": "2"}
    )
    assert isinstance(plan, DevicePlan)
    assert (plan.world_size, plan.rank, plan.local_rank) == (4, 2, 2)


def test_classify_oom():
    try:
        gpu_exc: BaseException = torch.cuda.OutOfMemoryError("CUDA out of memory")
    except TypeError:  # not constructible on this build
        gpu_exc = RuntimeError("CUDA out of memory. Tried to allocate 20.00 GiB")
    assert classify_oom(gpu_exc) == "gpu-oom"
    assert classify_oom(RuntimeError("CUDA out of memory")) == "gpu-oom"
    assert classify_oom(MemoryError()) == "cpu-oom"
    assert (
        classify_oom(RuntimeError("DefaultCPUAllocator: can't allocate memory")) == "cpu-oom"
    )
    assert classify_oom(ValueError("dimension mismatch")) == "not-oom"


def test_move_batch_recurses():
    batch = {"inputIds": torch.zeros(2, 3, dtype=torch.long), "extras": [torch.ones(1)]}
    moved = move_batch(batch, "cpu")
    assert moved["inputIds"].device.type == "cpu"
    assert moved["extras"][0].device.type == "cpu"


def test_place_model_bf16_allowed_on_cpu():
    model = torch.nn.Linear(4, 4)
    placed = place_model(model, "cpu", "bf16")
    assert not isinstance(placed, list)
    assert placed.weight.dtype == torch.bfloat16


def test_place_model_refuses_fp16_grad_scaled_on_cpu():
    model = torch.nn.Linear(4, 4)
    result = place_model(model, "cpu", "fp16_grad_scaled")
    assert isinstance(result, list)
    assert any("fp16-grad-scaler-requires-cuda" in issue for issue in result)


def test_place_model_refuses_fp8_experimental():
    result = place_model(torch.nn.Linear(4, 4), "cpu", "fp8_experimental")
    assert isinstance(result, list)
    assert any("unsupported-precision" in issue for issue in result)


# ── FSDP ─────────────────────────────────────────────────────────────


def _tiny_lm():
    return build_model(
        ModelConfig(vocab_size=64, hidden_size=32, num_layers=2, num_heads=2, max_seq_len=16)
    )


def _cpu_plan(world_size=1):
    return DevicePlan(
        profile_id="cpu-proof",
        world_size=world_size,
        rank=0,
        local_rank=0,
        device="cpu",
        precision="fp32",
        seed=1,
        torch_version=str(torch.__version__),
    )


def test_fsdp2_single_rank_passthrough_returns_same_module():
    model = _tiny_lm()
    wrapped, notes = build_fsdp2_model(model, _cpu_plan())
    assert wrapped is model
    assert "single-rank passthrough" in notes


def test_fsdp2_multi_rank_without_group_fails_closed():
    with pytest.raises(RuntimeError, match="no process group"):
        build_fsdp2_model(_tiny_lm(), _cpu_plan(world_size=4))


def test_activation_checkpointing_wrapper_preserves_forward_and_grads():
    torch.manual_seed(0)
    model = _tiny_lm()
    ids = torch.randint(0, 64, (2, 8))
    baseline = model(ids)["logits"].detach()
    wrapped, notes = build_fsdp2_model(model, _cpu_plan(), activation_checkpointing=True)
    assert any(note.startswith("activation-checkpointing: wrapped 2") for note in notes)
    out = wrapped(ids, labels=ids)
    assert torch.allclose(out["logits"], baseline, atol=1e-5)
    out["loss"].backward()  # recompute path still produces gradients
    assert wrapped.token_embedding.weight.grad is not None


def test_nccl_health_check_requires_group_then_passes_on_gloo(tmp_path):
    assert nccl_health_check() == ["process-group-not-initialized"]
    dist = torch.distributed
    dist.init_process_group(
        "gloo", init_method=f"file://{tmp_path}/pg-health", rank=0, world_size=1
    )
    try:
        assert nccl_health_check(timeout_seconds=30.0) == []
    finally:
        dist.destroy_process_group()


# ── Distributed checkpointing (DCP) ──────────────────────────────────


def _train_config(run_name="dcp-proof"):
    return TrainingConfig(
        run_name=run_name,
        model=ModelConfig(vocab_size=64, hidden_size=32, num_layers=2, num_heads=2, max_seq_len=16),
        batch_size=2,
        seq_len=8,
        max_steps=4,
    )


def _step(model, optimizer):
    ids = torch.randint(0, 64, (2, 8))
    loss = model(ids, labels=ids)["loss"]
    loss.backward()
    optimizer.step()
    optimizer.zero_grad()


def test_dcp_save_load_roundtrip_with_optimizer_state(tmp_path):
    torch.manual_seed(1)
    config = _train_config()
    model = build_model(config.model)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    _step(model, optimizer)

    out_dir = tmp_path / "ckpt"
    manifest = save_distributed(model, optimizer, 3, 17, config.digest(), out_dir)
    assert manifest["step"] == 3 and manifest["dataIndex"] == 17
    assert (out_dir / "manifest.json").is_file()
    assert manifest["listingDigest"] == listing_digest(out_dir)
    assert not torch.distributed.is_initialized()  # on-demand group torn down

    torch.manual_seed(2)
    fresh = build_model(config.model)
    fresh_opt = torch.optim.AdamW(fresh.parameters(), lr=1e-3)
    assert not torch.equal(fresh.token_embedding.weight, model.token_embedding.weight)

    loaded = load_distributed(fresh, fresh_opt, config.digest(), out_dir)
    # Resume continues the step count rather than restarting.
    assert loaded["step"] == 3 and loaded["dataIndex"] == 17
    assert torch.equal(fresh.token_embedding.weight, model.token_embedding.weight)
    assert torch.equal(fresh.lm_head.weight, model.lm_head.weight)

    state = optimizer.state_dict()["state"]
    fresh_state = fresh_opt.state_dict()["state"]
    compared = 0
    for key in list(state)[:3]:
        assert torch.equal(state[key]["exp_avg"], fresh_state[key]["exp_avg"])
        assert torch.equal(state[key]["exp_avg_sq"], fresh_state[key]["exp_avg_sq"])
        compared += 1
    assert compared > 0
    assert not torch.distributed.is_initialized()


def test_dcp_refuses_config_digest_mismatch(tmp_path):
    config = _train_config()
    model = build_model(config.model)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    _step(model, optimizer)
    out_dir = tmp_path / "ckpt"
    save_distributed(model, optimizer, 1, 2, config.digest(), out_dir)

    other = _train_config(run_name="different-run")
    assert other.digest() != config.digest()
    with pytest.raises(DigestMismatch, match="refusing to resume"):
        load_distributed(model, optimizer, other.digest(), out_dir)


def test_dcp_refuses_tampered_checkpoint_dir(tmp_path):
    config = _train_config()
    model = build_model(config.model)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    _step(model, optimizer)
    out_dir = tmp_path / "ckpt"
    save_distributed(model, optimizer, 1, 2, config.digest(), out_dir)

    shard = next(p for p in out_dir.iterdir() if p.name != "manifest.json")
    shard.write_bytes(shard.read_bytes() + b"tamper")
    with pytest.raises(ValueError, match="listing digest mismatch"):
        load_distributed(model, optimizer, config.digest(), out_dir)
