"""C05/C06 at the training entry point (CLI and direct ``run_qlora``).

``governed_fixture`` assembles the FULL admitted scope on synthetic
artifacts: a released + approved SFT dataset materialized and sealed, a
toy snapshot acquired through the real path and climbed by four
reviewers, a CPU-fixture recipe with a signed compatibility receipt and
the immutable campaign request bound to all of it. With that scope every
governance gate passes and the run reaches the ENVIRONMENT gate
(``blocked_real_env`` on a gateless host — never a pass). Every other
test removes or tampers ONE thing: sealed inputs modified after sealing,
examples that are not the materialization's, dataset A's metadata with
dataset B's bytes, a snapshot whose tokenizer / config / weights changed
by one byte (refused BEFORE the model loader, which is a tripwire), a
fixture JSONL with ``--execute``, the retired free ``--train-examples``
flag, an SFT option nothing implements, and the committed 0.2.2 package
materialized honestly through the CLI without the program key.

The envelope tests (torch, CI) reuse ``governed_fixture``.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import types
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "scripts"))
sys.path.insert(0, str(ML_ROOT / "tests" / "fixtures" / "release"))

from release_testkit import KEYRING  # noqa: E402
from test_qlora_training_admission import registry_record  # noqa: E402
from test_training_materialize import (  # noqa: E402
    ReleasedSft,
    materialized_fixture,
    released_sft,
    request_for,
)
from test_training_recipe import toy_compatibility_receipt, toy_recipe  # noqa: E402
from test_training_snapshot_binding import ToySnapshot, toy_snapshot  # noqa: E402

from aivo_ml.acquisition.cache import thaw_snapshot  # noqa: E402
from aivo_ml.acquisition.receipts import find_credential_material, sign_document  # noqa: E402
from aivo_ml.receipts import SigningKeyring  # noqa: E402
from aivo_ml.training import qlora  # noqa: E402
from aivo_ml.training.adapter_run import ExperimentPlan, HeldOutGroups  # noqa: E402
from aivo_ml.training.campaign_request import (  # noqa: E402
    ImmutableCampaignRequest,
    build_campaign_request,
)
from aivo_ml.training.materialize import MaterializedInputs, materialize  # noqa: E402
from aivo_ml.training.preflight import (  # noqa: E402
    EnvironmentProbe,
    PreflightCheck,
    PreflightReport,
    RunPins,
)
from aivo_ml.training.qlora import GovernedRunInputs, QLoRAConfig, run_qlora  # noqa: E402
from aivo_ml.training.recipe import TrainingRecipe  # noqa: E402
from aivo_ml.training.stop_conditions import StopPolicy  # noqa: E402

SFT_CONFIG = ML_ROOT / "configs" / "sft" / "aivo-ali-pedagogy-tutor-v0.1.json"
RUN_CONFIG = ML_ROOT / "configs" / "adapter-runs" / "aivo-ali-pedagogy-tutor-v0.1.run.json"
COMMITTED_RELEASE = ML_ROOT / "distill" / "releases" / "aivo-educore-sft-distill-0.2.2"
CC02 = (
    REPO_ROOT / "docs" / "aivo-model-program" / "evidence" / "cc-02" / "qualification-summary.json"
)
CODE_SHA = "a" * 40
CONTAINER = "sha256:" + "4" * 64
GPU_PROBE = {
    "kind": "runpod-environment-probe",
    "gpu": {
        "status": "measured",
        "count": 1,
        "devices": [{"name": "cpu-fixture", "memoryTotalMiB": 0.0, "driverVersion": "0"}],
    },
}


@pytest.fixture(autouse=True)
def _key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-release-families-key")


# ── the governed fixture (reused by the envelope tests) ───────────────


@dataclass
class GovernedFixture:
    config: QLoRAConfig
    run_inputs: GovernedRunInputs
    released: ReleasedSft
    snapshot: ToySnapshot
    materialization: MaterializedInputs
    recipe: TrainingRecipe
    request: ImmutableCampaignRequest
    compatibility_receipt: dict[str, Any]
    keyring: SigningKeyring


def _pod_qualification(keyring: SigningKeyring) -> dict:
    payload = {
        "kind": "runpod-pod-qualification-summary",
        "decision": "PASS",
        "hostRole": "pod",
        "startedAt": "2026-09-02T00:00:00Z",
        "finishedAt": "2026-09-02T01:00:00Z",
        "gates": [],
    }
    return {**payload, "signature": sign_document(payload, "infra.runpod.qualification", keyring)}


def governed_fixture(
    root: Path,
    keyring: SigningKeyring = KEYRING,
    *,
    tokenizer: Any = None,
    sequence_length: int = 256,
) -> GovernedFixture:
    """The full admitted scope on synthetic artifacts, all under ``keyring``."""
    materialization, released = materialized_fixture(root / "release", keyring)
    snapshot = toy_snapshot(root / "snapshot", keyring)
    dataset_receipt = json.loads(
        (released.release_dir / "bundle" / "datasetReceipt.json").read_text(encoding="utf-8")
    )
    config = QLoRAConfig(
        adapter_name="aivo-ali-pedagogy-v0.1",
        architecture_family="qwen3_5",
        base_snapshot_dir=str(snapshot.directory),
        base_weights_digest=snapshot.weights_digest,
        base_approval_state="approved_for_adaptation",
        dataset_manifest_digest=released.manifest["datasetManifestDigest"],
        dataset_receipt=dataset_receipt,
        lora_r=4,
        lora_alpha=8,
        lora_dropout=0.0,
        learning_rate=5e-3,
        batch_size=4,
        gradient_accumulation=2,
        sequence_length=sequence_length,
        gradient_checkpointing=False,
        output_dir=str(root / "adapters"),
    )
    plan = ExperimentPlan(
        adapter_name=config.adapter_name,
        run_id="toy-01",
        campaign_id="toy-campaign",
        max_steps=4,
        checkpoint_every=2,
        validate_every=2,
        seed=config.seed,
        learning_rate=config.learning_rate,
        batch_size=config.batch_size,
        grad_accum_steps=config.gradient_accumulation,
        sequence_length=config.sequence_length,
        lora_r=config.lora_r,
        lora_alpha=config.lora_alpha,
        lora_dropout=config.lora_dropout,
        stop_policy=StopPolicy(warmup_steps=0),
    )
    pins = RunPins.from_dict(
        {
            "baseSnapshotDigest": snapshot.weights_digest,
            "baseModelRef": "hf:Acme/Tiny",
            "datasetReleaseId": released.release_id,
            "datasetManifestDigest": released.manifest["datasetManifestDigest"],
            "tokenizerDigest": snapshot.tokenizer_digest,
            "codeSha": CODE_SHA,
            "containerDigest": CONTAINER,
            "seed": config.seed,
            "hyperparametersDigest": config.digest(),
            "promptVersion": plan.prompt_version,
            "schemaVersion": plan.schema_version,
        }
    )
    preflight = PreflightReport(
        checks=[PreflightCheck("synthetic-all-pass", "PASS")],
        pins=pins,
        environment=EnvironmentProbe(
            torch_version=None,
            cuda_version=None,
            cuda_available=False,
            gpu_name=None,
            git_sha=CODE_SHA,
            container_digest=CONTAINER,
            installed={},
        ),
    )
    recipe = toy_recipe()
    compatibility = toy_compatibility_receipt(recipe, snapshot.weights_digest, keyring=keyring)
    request = build_campaign_request(
        plan=plan.to_dict(),
        config_digest=config.digest(),
        base_weights_digest=snapshot.weights_digest,
        base_tokenizer_digest=snapshot.tokenizer_digest,
        base_snapshot_id=snapshot.document["snapshotId"],
        dataset_release_id=released.release_id,
        dataset_manifest_digest=released.manifest["datasetManifestDigest"],
        release_manifest_digest=materialization.release_manifest_digest,
        materialization_digest=materialization.digest,
        container_digest=CONTAINER,
        recipe_id=recipe.recipe_id,
        recipe_version=recipe.version,
        pod_qualification=_pod_qualification(keyring),
        environment_probe=GPU_PROBE,
        source_sha=CODE_SHA,
    )
    run_inputs = GovernedRunInputs(
        plan=plan,
        preflight=preflight,
        train_examples=list(materialization.train_examples),
        validation_examples=list(materialization.validation_examples),
        heldout=materialization.heldout,
        tokenizer=tokenizer,
        registry_record=registry_record(),
        snapshot_document=snapshot.document,
        materialization=materialization,
        campaign_request=request,
        recipe=recipe,
        compatibility_receipt=compatibility,
    )
    return GovernedFixture(
        config=config,
        run_inputs=run_inputs,
        released=released,
        snapshot=snapshot,
        materialization=materialization,
        recipe=recipe,
        request=request,
        compatibility_receipt=compatibility,
        keyring=keyring,
    )


def _real(fixture: GovernedFixture, run_inputs: GovernedRunInputs | None = None) -> dict:
    return run_qlora(
        fixture.config,
        dry_run=False,
        release_authority=True,
        keyring=fixture.keyring,
        run_inputs=run_inputs or fixture.run_inputs,
    )


SCOPE_CODES = (
    "inputs-not-materialized",
    "materialized-input-",
    "materialization-",
    "examples-not-from-materialization",
    "recipe-",
    "campaign-request",
    "input-resolution",
    "snapshot-binding",
    "training-admission",
    "preflight:",
)


def _scope_issues(receipt: dict) -> list[str]:
    return [i for i in receipt["issues"] if i.startswith(SCOPE_CODES)]


# ── the full scope passes every gate up to the environment ────────────


def test_valid_governed_inputs_pass_every_gate_up_to_the_environment(tmp_path):
    fixture = governed_fixture(tmp_path)
    dry = run_qlora(fixture.config, keyring=fixture.keyring, run_inputs=fixture.run_inputs)
    assert dry["status"] == "dry_run"
    assert _scope_issues(dry) == [], dry["issues"]
    assert dry["materializedInputsDigest"] == fixture.materialization.digest
    assert dry["campaignRequestDigest"] == fixture.request.digest()
    assert dry["recipeId"] == fixture.recipe.recipe_id and dry["recipeVersion"] == "1.0.0"
    assert dry["inputsAdmission"] == "materialized"
    assert dry["materialization"]["liveSeeding"] == "verified-from-store"
    assert dry["heldOutGroups"] == fixture.materialization.heldout.to_dict()
    receipt = _real(fixture)
    # every governance gate passed; only the real environment is missing here
    assert receipt["status"] == "blocked_real_env", receipt["issues"]
    assert _scope_issues(receipt) == []
    assert all(
        i.startswith(("dependency-unavailable:", "no-cuda-device")) for i in receipt["issues"]
    )
    assert receipt["materializedInputsDigest"] == fixture.materialization.digest
    assert receipt["campaignRequestDigest"] == fixture.request.digest()
    assert receipt["trainingAdmission"]["admitted"] is True
    assert not Path(fixture.config.output_dir).exists()
    # no row text, no credential-shaped string, no host path on the receipt
    serialized = json.dumps(receipt)
    for example in fixture.materialization.train_examples:
        assert example.prompt not in serialized and example.response not in serialized
    assert find_credential_material(receipt) == []
    assert str(tmp_path) not in serialized


# ── one thing removed or tampered ─────────────────────────────────────


def test_sealed_inputs_modified_after_sealing_are_refused_before_anything_loads(tmp_path):
    fixture = governed_fixture(tmp_path)
    train = fixture.materialization.dest_dir / "adapter-examples" / "train.jsonl"
    os.chmod(train, 0o644)
    data = bytearray(train.read_bytes())
    data[-2] ^= 0x01
    train.write_bytes(bytes(data))
    receipt = _real(fixture)
    assert receipt["status"] == "refused"
    assert "materialized-input-modified:adapter-examples/train.jsonl" in receipt["issues"]
    assert not Path(fixture.config.output_dir).exists()


def test_examples_beside_the_materialization_never_train(tmp_path):
    fixture = governed_fixture(tmp_path)
    smuggled = replace(
        fixture.run_inputs,
        train_examples=[
            *fixture.run_inputs.train_examples,
            fixture.run_inputs.validation_examples[0],
        ],
    )
    receipt = _real(fixture, smuggled)
    assert receipt["status"] == "refused"
    assert any(i.startswith("examples-not-from-materialization") for i in receipt["issues"])
    other_heldout = replace(fixture.run_inputs, heldout=HeldOutGroups())
    assert any(
        i.startswith("examples-not-from-materialization")
        for i in _real(fixture, other_heldout)["issues"]
    )
    bare = replace(fixture.run_inputs, materialization=None)
    receipt = _real(fixture, bare)
    assert receipt["status"] == "refused"
    assert any(i.startswith("inputs-not-materialized") for i in receipt["issues"])
    assert receipt["materializedInputsDigest"] is None


def test_dataset_a_metadata_with_dataset_b_materialization_fails(tmp_path):
    fixture = governed_fixture(tmp_path / "a")
    released_b = released_sft(tmp_path / "b", version="1.0.1", keyring=fixture.keyring)
    result_b = materialize(request_for(released_b, tmp_path / "b" / "materialized"))
    assert result_b.ok and result_b.inputs is not None
    other = result_b.inputs
    assert other.dataset_manifest_digest != fixture.materialization.dataset_manifest_digest
    mixed = replace(fixture.run_inputs, materialization=other)
    receipt = _real(fixture, mixed)
    assert receipt["status"] == "refused"
    assert any(i.startswith("materialization-dataset-digest-mismatch:") for i in receipt["issues"])
    assert any(i.startswith("examples-not-from-materialization") for i in receipt["issues"])
    assert any(
        i.startswith("campaign-request-drift:materializationDigest") for i in receipt["issues"]
    )


def test_scope_without_recipe_or_request_or_with_a_drifted_request_is_refused(tmp_path):
    fixture = governed_fixture(tmp_path)
    receipt = _real(fixture, replace(fixture.run_inputs, recipe=None))
    assert any(i.startswith("recipe-required") for i in receipt["issues"])
    receipt = _real(fixture, replace(fixture.run_inputs, campaign_request=None))
    assert any(i.startswith("campaign-request-required") for i in receipt["issues"])
    receipt = _real(fixture, replace(fixture.run_inputs, compatibility_receipt=None))
    assert any(i.startswith("recipe-compatibility-receipt-missing") for i in receipt["issues"])
    bigger = replace(fixture.run_inputs.plan, max_steps=10_000_000)
    receipt = _real(fixture, replace(fixture.run_inputs, plan=bigger))
    assert receipt["status"] == "refused"
    assert "campaign-request-drift:maxSteps:10000000!=4" in receipt["issues"]
    fp8 = replace(
        fixture.run_inputs,
        recipe=TrainingRecipe.from_dict(
            {
                **fixture.recipe.to_dict(),
                "recipeId": "qwen3_5/fp8/cpu-fixture",
                "baseWeightsPrecision": "fp8",
                "compatibility": {"status": "unverified", "receiptRef": None},
            }
        ),
    )
    receipt = _real(fixture, fp8)
    assert any(
        i.startswith("recipe-compatibility-unverified:qwen3_5/fp8/cpu-fixture@1.0.0")
        for i in receipt["issues"]
    )
    assert any(i.startswith("campaign-request-drift:recipeId") for i in receipt["issues"])


# ── the snapshot bytes are verified before the loader ────────────────


@pytest.fixture
def stubbed_real_env(monkeypatch):
    """A torch-less double of the envelope's import surface with the CUDA
    seam open and the model loader as a TRIPWIRE: nothing may load."""
    torch = types.ModuleType("torch")
    torch.__version__ = "0.0.0+stub"  # type: ignore[attr-defined]
    torch.version = types.SimpleNamespace(cuda=None)  # type: ignore[attr-defined]
    torch.manual_seed = lambda seed: None  # type: ignore[attr-defined]
    torch.bfloat16 = "torch.bfloat16"  # type: ignore[attr-defined]
    torch.float16 = "torch.float16"  # type: ignore[attr-defined]
    torch.float32 = "torch.float32"  # type: ignore[attr-defined]
    # the CUDA gate is the qlora seam below; the environment record stays honest
    torch.cuda = types.SimpleNamespace(is_available=lambda: False)  # type: ignore[attr-defined]
    peft = types.ModuleType("peft")
    peft.LoraConfig = types.SimpleNamespace  # type: ignore[attr-defined]
    peft.get_peft_model = lambda model, lora: model  # type: ignore[attr-defined]
    transformers = types.ModuleType("transformers")

    class Tripwire:
        @staticmethod
        def from_pretrained(directory, **kwargs):  # pragma: no cover - must never run
            raise AssertionError("the model loader ran before the snapshot bytes were bound")

    transformers.AutoModelForImageTextToText = Tripwire  # type: ignore[attr-defined]
    transformers.AutoModelForCausalLM = Tripwire  # type: ignore[attr-defined]
    transformers.AutoTokenizer = Tripwire  # type: ignore[attr-defined]
    transformers.BitsAndBytesConfig = lambda **kwargs: kwargs  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "torch", torch)
    monkeypatch.setitem(sys.modules, "peft", peft)
    monkeypatch.setitem(sys.modules, "transformers", transformers)
    monkeypatch.setattr(qlora, "_cuda_available", lambda: True)
    loads = {"n": 0}

    def never_load(*args, **kwargs):  # pragma: no cover - must never run
        loads["n"] += 1
        raise AssertionError("load_headed_base_model ran before the snapshot bytes were bound")

    monkeypatch.setattr(qlora, "load_headed_base_model", never_load)
    return loads


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("tokenizer.json", "snapshot-binding:snapshot-file-digest-mismatch:tokenizer.json"),
        ("config.json", "snapshot-binding:snapshot-file-digest-mismatch:config.json"),
        ("model.safetensors", "snapshot-binding:weights:sha256-mismatch:model.safetensors"),
    ],
)
def test_one_byte_snapshot_modifications_fail_before_model_construction(
    tmp_path, stubbed_real_env, name, expected
):
    fixture = governed_fixture(tmp_path)
    thaw_snapshot(fixture.snapshot.directory)
    target = fixture.snapshot.directory / name
    data = bytearray(target.read_bytes())
    data[-1] ^= 0x01
    target.write_bytes(bytes(data))
    receipt = _real(fixture)
    assert receipt["status"] == "refused", receipt["issues"]
    assert expected in receipt["issues"]
    assert receipt["snapshotBinding"]["ok"] is False
    assert stubbed_real_env["n"] == 0  # the loader tripwire never fired
    assert not Path(fixture.config.output_dir).exists()


def test_an_extra_model_code_file_in_the_snapshot_fails_before_model_construction(
    tmp_path, stubbed_real_env
):
    fixture = governed_fixture(tmp_path)
    thaw_snapshot(fixture.snapshot.directory)
    (fixture.snapshot.directory / "modeling_custom.py").write_text("import os\n")
    receipt = _real(fixture)
    assert receipt["status"] == "refused"
    assert "snapshot-binding:snapshot-extra-executable:modeling_custom.py" in receipt["issues"]
    assert stubbed_real_env["n"] == 0


def test_a_broken_seal_is_caught_inside_the_envelope_too(tmp_path, stubbed_real_env, monkeypatch):
    """Even if the entry-point check were bypassed, the envelope re-verifies
    the seal before the snapshot is bound and before dataset construction."""
    fixture = governed_fixture(tmp_path)
    monkeypatch.setattr(qlora, "_scope_issues", lambda *a, **k: [])
    hashes = fixture.materialization.dest_dir / "row-hashes.jsonl"
    os.chmod(hashes, 0o644)
    hashes.write_text(hashes.read_text() + "\n")
    receipt = _real(fixture)
    assert receipt["status"] == "refused"
    assert "materialized-input-modified:row-hashes.jsonl" in receipt["issues"]
    assert stubbed_real_env["n"] == 0


# ── the CLI ───────────────────────────────────────────────────────────


def _cli(*args: str) -> tuple[int, str, str]:
    env = {k: v for k, v in os.environ.items() if not k.startswith("AIVO_TRAINING_RECEIPT_KEY_V")}
    env.pop("AIVO_RUNTIME_IMAGE_DIGEST", None)
    env["CUDA_VISIBLE_DEVICES"] = ""
    proc = subprocess.run(  # our own script, fixed argv
        [sys.executable, str(ML_ROOT / "scripts" / "train_qlora.py"), *args],
        capture_output=True,
        text=True,
        cwd=str(ML_ROOT),
        env=env,
        check=False,
        timeout=300,
    )
    return proc.returncode, proc.stdout, proc.stderr


def test_the_free_jsonl_inputs_are_gone_from_the_cli():
    code, _out, err = _cli("--config", str(SFT_CONFIG), "--train-examples", "x.jsonl")
    assert code == 2 and "unrecognized arguments: --train-examples" in err
    code, _out, err = _cli("--config", str(SFT_CONFIG), "--heldout", "h.json")
    assert code == 2 and "unrecognized arguments: --heldout" in err


def test_a_fixture_jsonl_is_dry_run_only(tmp_path):
    fixture = tmp_path / "fixture.jsonl"
    fixture.write_text(
        json.dumps(
            {
                "prompt": "synthetic prompt",
                "response": "synthetic response",
                "sourceDocumentId": "doc-1",
                "templateFamily": "t-1",
                "skillFamily": "k-1",
            }
        )
        + "\n"
    )
    code, out, _err = _cli(
        "--config",
        str(SFT_CONFIG),
        "--run-config",
        str(RUN_CONFIG),
        "--pod-qualification",
        str(CC02),
        "--fixture-examples-jsonl",
        str(fixture),
        "--allow-unsigned",
    )
    receipt = json.loads(out)
    assert code == 1 and receipt["status"] == "dry_run"
    assert receipt["inputsAdmission"] == "fixture-dry-run-only"
    assert receipt["materializedInputsDigest"] is None
    assert any(i.startswith("inputs-not-materialized") for i in receipt["issues"])
    code, out, _err = _cli(
        "--config",
        str(SFT_CONFIG),
        "--run-config",
        str(RUN_CONFIG),
        "--fixture-examples-jsonl",
        str(fixture),
        "--execute",
        "--release-authority",
        "--allow-unsigned",
        "--output-dir",
        str(tmp_path / "adapters"),
    )
    receipt = json.loads(out)
    assert code == 1 and receipt["status"] == "refused"
    assert any(i.startswith("fixture-examples-refused-for-execute") for i in receipt["issues"])
    assert not (tmp_path / "adapters").exists()


def test_an_sft_option_nothing_implements_is_refused_before_planning(tmp_path):
    raw = json.loads(SFT_CONFIG.read_text())
    raw["training"]["dropoutSchedule"] = "cosine"
    config = tmp_path / "sft.json"
    config.write_text(json.dumps(raw))
    code, out, _err = _cli("--config", str(config), "--allow-unsigned")
    receipt = json.loads(out)
    assert code == 1 and receipt["status"] == "refused"
    assert receipt["issues"] == ["config-option-ignored:dropoutSchedule"]


def test_the_committed_release_is_materialized_honestly_through_the_cli(tmp_path):
    """The repository package, on explicit request, without the program key:
    a blocked materialization report (no signature to trust), the campaign
    request resolved with its unresolved fields null, the preflight
    materialized-inputs check BLOCKED_REAL_ENV — and no row text anywhere."""
    materialize_dir = tmp_path / "materialized"
    report_path = tmp_path / "materialization.json"
    request_path = tmp_path / "campaign-request.json"
    preflight_path = tmp_path / "preflight.json"
    code, out, _err = _cli(
        "--config",
        str(SFT_CONFIG),
        "--run-config",
        str(RUN_CONFIG),
        "--snapshot-doc",
        str(ML_ROOT / "approvals" / "qwen3.5-35b-a3b-fp8" / "00-snapshot.json"),
        "--dataset-receipt",
        str(COMMITTED_RELEASE / "bundle" / "datasetReceipt.json"),
        "--release-receipt",
        str(COMMITTED_RELEASE / "release-receipt.json"),
        "--release-manifest",
        str(COMMITTED_RELEASE / "release-manifest.json"),
        "--release-id",
        "aivo_educore_sft/aivo-educore-sft-distill/0.2.2",
        "--release-dir",
        str(COMMITTED_RELEASE),
        "--release-source",
        "repository-package",
        "--materialize-dir",
        str(materialize_dir),
        "--pod-qualification",
        str(CC02),
        "--materialization-out",
        str(report_path),
        "--campaign-request-out",
        str(request_path),
        "--preflight-out",
        str(preflight_path),
        "--allow-unsigned",
    )
    receipt = json.loads(out)
    assert code == 1 and receipt["status"] == "dry_run"
    report = json.loads(report_path.read_text())
    assert report["outcome"] == "blocked_real_env"
    assert "release-receipt-signature-unverifiable:no-keyring" in report["issues"]
    assert report["source"]["kind"] == "repository-package"
    assert report["descriptor"] is None and not materialize_dir.exists()
    assert "input-resolution:materialization-blocked_real_env" in receipt["issues"]
    preflight = json.loads(preflight_path.read_text())
    statuses = {c["check"]: c["status"] for c in preflight["checks"]}
    assert statuses["materialized-inputs"] == "BLOCKED_REAL_ENV"
    assert statuses["recipe"] == "HOLD"  # the committed FP8 recipe is unverified
    assert statuses["release-authority"] == "HOLD"
    request = json.loads(request_path.read_text())
    assert request["kind"] == "aivo.campaign-request/1"
    assert request["materializationDigest"] is None
    assert request["recipeId"] == "qwen3_5_moe/fp8/a100-80gb"
    assert request["caps"]["maxSteps"] == 200 and request["caps"]["spendCeilingUsd"] == 60.0
    assert (
        "sourceSha" in request
        and "sourceSha" not in ImmutableCampaignRequest.from_dict(request).scope()
    )
    assert request["baseWeightsDigest"].startswith("sha256:ee5ed13e")
    for document in (receipt, report, preflight, request):
        assert find_credential_material(document) == []
        assert "A learner" not in json.dumps(document)


# ── the envelope reaches the loop only with the sealed examples ───────


class _ByteTokenizer:
    """A ``TokenizerLike`` double: bytes as ids, specials above them."""

    def encode(self, text: str, add_bos: bool = False, add_eos: bool = False) -> list[int]:
        ids = [b + 3 for b in text.encode("utf-8")]
        if add_bos:
            ids = [2, *ids]
        if add_eos:
            ids = [*ids, 1]
        return ids

    def special_id(self, token: str) -> int:
        return {"<|eos|>": 1, "<|bos|>": 2, "<|pad|>": 0}[token]


def test_the_envelope_reaches_the_loop_with_the_sealed_examples_and_records_the_bindings(
    tmp_path, stubbed_real_env, monkeypatch
):
    """With torch absent the real loop cannot run; every seam AFTER the
    snapshot binding is stubbed so the wiring is proven: the loader gets
    the recipe's kwargs, the recipe is applied and read back, the dataset
    is built from the MATERIALIZATION's examples, and the loop's receipt
    context carries the materialization / request / recipe / binding."""
    from test_training_recipe import FakeModel

    from aivo_ml.training import adapter_run

    fixture = governed_fixture(tmp_path, tokenizer=_ByteTokenizer())
    seen: dict[str, Any] = {}

    def load(transformers, directory, **kwargs):
        seen["load_kwargs"] = kwargs
        assert directory == fixture.config.base_snapshot_dir
        return FakeModel(), "AutoModelForImageTextToText"

    class FakeDataset:
        def __init__(self, examples, tokenizer, sequence_length):
            self.examples = list(examples)
            seen.setdefault("datasets", []).append(self)

    def train(model, dataset, plan, *, out_dir, context, validation, **kwargs):
        seen["dataset"] = dataset
        seen["validation"] = validation
        seen["context"] = context
        return types.SimpleNamespace(
            status="stopped",
            receipt={
                "status": "stopped",
                "issues": ["wall_time_ceiling"],
                "metrics": {"stepsCompleted": 0},
            },
            adapter_artifact=None,
        )

    monkeypatch.setattr(qlora, "load_headed_base_model", load)
    monkeypatch.setattr(
        qlora,
        "verify_target_modules",
        lambda family, model=None, adapt_vision_tower=False: {
            "verified": True,
            "targetModules": ["model.language_model.layers.0.q_proj"],
            "targetModuleLeaves": ["q_proj"],
            "visionTowerAdapted": False,
            "visionModulesExcluded": 1,
            "issues": [],
        },
    )
    monkeypatch.setattr(
        qlora,
        "probe_model_logits",
        lambda model, tokenizer: {"issues": [], "logitsVocab": 300, "tokenizerVocab": 259},
    )
    monkeypatch.setattr(adapter_run, "AdapterDataset", FakeDataset)
    monkeypatch.setattr(adapter_run, "train_adapter", train)
    receipt = _real(fixture)
    assert receipt["status"] == "stopped", receipt["issues"]
    assert seen["load_kwargs"]["attn_implementation"] == "eager"
    assert seen["load_kwargs"]["device_map"] == "cpu"
    assert seen["load_kwargs"]["quantization_config"]["bnb_4bit_quant_type"] == "nf4"
    assert seen["dataset"].examples == list(fixture.materialization.train_examples)
    assert seen["validation"].examples == list(fixture.materialization.validation_examples)
    context = seen["context"]
    assert context.materialization_digest == fixture.materialization.digest
    assert context.campaign_request_digest == fixture.request.digest()
    assert context.recipe_id == fixture.recipe.recipe_id
    assert context.snapshot_binding["ok"] is True
    assert context.applied_recipe["ok"] is True
    assert context.heldout == fixture.materialization.heldout
    assert receipt["appliedRecipe"]["applied"]["useCache"] is False
    assert receipt["appliedRecipe"]["applied"]["quantization"] == "nf4"
    assert receipt["snapshotBinding"]["weightsDigest"] == fixture.config.base_weights_digest
    assert receipt["materializedInputsDigest"] == fixture.materialization.digest
    assert stubbed_real_env["n"] == 0  # the tripwire was replaced by the counting loader above
