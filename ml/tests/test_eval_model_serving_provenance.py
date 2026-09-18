"""The serving harness's GPU execution provenance is MEASURED, never asserted.

Session 2 (Hopper W8A8) evidence depends on records from the same harness on
different cards being mechanically distinguishable: an FP8 serve on sm>=8.9 is
native W8A8, below that vLLM falls back to weight-only W8A16, and a machine
that cannot be measured contributes NO provenance rather than invented fields
(parity_scorecard treats ``quantizedExecution`` as an execution-path key).
"""

from __future__ import annotations

import importlib.util
import subprocess
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ML_ROOT / "distill" / "eval_model_serving.py"

FP8_ARGV = "vllm serve /m --served-model-name aivo-tutor --quantization fp8"
BF16_ARGV = "vllm serve /m --served-model-name aivo-reasoner"


@pytest.fixture(scope="module")
def serving_mod():
    spec = importlib.util.spec_from_file_location("eval_model_serving_under_test", MODULE_PATH)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _smi(monkeypatch, stdout: str, returncode: int = 0):
    def fake_run(argv, **kwargs):
        assert argv[0] == "nvidia-smi"
        return subprocess.CompletedProcess(argv, returncode, stdout=stdout, stderr="")

    monkeypatch.setattr(subprocess, "run", fake_run)


def test_hopper_fp8_is_native_w8a8(serving_mod, monkeypatch):
    _smi(monkeypatch, "NVIDIA H100 80GB HBM3, 9.0\n")
    prov = serving_mod.gpu_execution_provenance(FP8_ARGV)
    assert prov == {
        "gpuName": "NVIDIA H100 80GB HBM3",
        "computeCapability": "9.0",
        "quantizedExecution": "native (W8A8)",
    }


def test_ampere_fp8_is_weight_only_w8a16(serving_mod, monkeypatch):
    _smi(monkeypatch, "NVIDIA A100-SXM4-80GB, 8.0\n")
    prov = serving_mod.gpu_execution_provenance(FP8_ARGV)
    assert prov["quantizedExecution"] == "weight-only (W8A16) on sm80"


def test_ada_fp8_boundary_is_native(serving_mod, monkeypatch):
    _smi(monkeypatch, "NVIDIA L40S, 8.9\n")
    assert serving_mod.gpu_execution_provenance(FP8_ARGV)["quantizedExecution"] == "native (W8A8)"


def test_unquantized_serve_records_gpu_but_no_execution_claim(serving_mod, monkeypatch):
    _smi(monkeypatch, "NVIDIA H100 80GB HBM3, 9.0\n")
    prov = serving_mod.gpu_execution_provenance(BF16_ARGV)
    assert prov["gpuName"] == "NVIDIA H100 80GB HBM3"
    assert "quantizedExecution" not in prov


def test_unmeasurable_gpu_contributes_nothing(serving_mod, monkeypatch):
    def raise_missing(argv, **kwargs):
        raise FileNotFoundError("nvidia-smi")

    monkeypatch.setattr(subprocess, "run", raise_missing)
    assert serving_mod.gpu_execution_provenance(FP8_ARGV) == {}


def test_smi_failure_contributes_nothing(serving_mod, monkeypatch):
    _smi(monkeypatch, "", returncode=9)
    assert serving_mod.gpu_execution_provenance(FP8_ARGV) == {}


def test_unparseable_capability_makes_no_execution_claim(serving_mod, monkeypatch):
    _smi(monkeypatch, "NVIDIA H100 80GB HBM3, [N/A]\n")
    prov = serving_mod.gpu_execution_provenance(FP8_ARGV)
    assert prov.get("gpuName") == "NVIDIA H100 80GB HBM3"
    assert "quantizedExecution" not in prov
