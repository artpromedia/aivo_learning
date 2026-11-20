"""Tests for vendor-aware GPU evidence (AMD ROCm/HIP vs NVIDIA CUDA vs CPU-only) in adapter_run (R23)."""

from __future__ import annotations

import json
import subprocess
import sys
import types
from types import SimpleNamespace
from typing import Any

import pytest

from aivo_ml.training import adapter_run


def _fake_torch(
    *,
    version: str = "2.5.1+rocm6.2",
    cuda: str | None = None,
    hip: str | None = None,
    available: bool = True,
    device_name: str = "AMD Radeon Graphics",
    total_memory: int = 96 * 1024**3,
    peak_mem: int = 12 * 1024**3,
) -> types.ModuleType:
    mod = types.ModuleType("torch")
    mod.__version__ = version  # type: ignore[attr-defined]
    mod.version = SimpleNamespace(cuda=cuda, hip=hip)  # type: ignore[attr-defined]
    mod.cuda = SimpleNamespace(  # type: ignore[attr-defined]
        is_available=lambda: available,
        get_device_properties=lambda idx: SimpleNamespace(
            name=device_name, total_memory=total_memory
        ),
        max_memory_allocated=lambda: peak_mem,
    )
    return mod


def test_amd_rocm_hip_evidence_via_amd_smi(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(
        sys.modules,
        "torch",
        _fake_torch(
            version="2.5.1+rocm6.2",
            cuda=None,
            hip="6.2.41133-dd7f95766",
            available=True,
            device_name="AMD Radeon 8060S",
            total_memory=96 * 1024**3,
            peak_mem=4 * 1024**3,
        ),
    )
    monkeypatch.delenv("ROCM_VERSION", raising=False)

    def fake_run(cmd: list[str], **kwargs: Any) -> subprocess.CompletedProcess[str]:
        if cmd[:2] == ["amd-smi", "metric"]:
            return subprocess.CompletedProcess(
                cmd, 0, stdout=json.dumps([{"usage": {"gfx_activity": {"value": 87}}}]), stderr=""
            )
        if cmd[:2] == ["amd-smi", "version"]:
            return subprocess.CompletedProcess(
                cmd, 0, stdout=json.dumps({"driver_version": "6.8.5"}), stderr=""
            )
        return subprocess.CompletedProcess(cmd, 1, stdout="", stderr="not found")

    monkeypatch.setattr(subprocess, "run", fake_run)

    env = adapter_run._environment_record()
    assert env["acceleratorVendor"] == "amd"
    assert env["acceleratorRuntime"] == "rocm_hip"
    assert env["hipVersion"] == "6.2.41133-dd7f95766"
    assert env["rocmVersion"] == "6.2.41133"
    assert env["cudaVersion"] is None

    ev = adapter_run.gpu_evidence()
    assert ev["status"] == "measured"
    assert ev["vendor"] == "amd"
    assert ev["runtime"] == "rocm_hip"
    assert ev["driverVersion"] == "6.8.5"
    assert ev["name"] == "AMD Radeon 8060S"
    assert ev["cudaVersion"] is None
    assert ev["hipVersion"] == "6.2.41133-dd7f95766"
    assert ev["rocmVersion"] == "6.2.41133"
    assert ev["utilizationPercent"] == 87.0
    assert ev["utilizationSource"] == "amd-smi"
    assert "AMD ROCm/HIP" in ev["note"]
    assert "CUDA" not in ev["note"]


def test_amd_rocm_hip_falls_back_to_rocm_smi(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(
        sys.modules,
        "torch",
        _fake_torch(
            version="2.5.1+rocm6.2",
            cuda=None,
            hip="6.2.0",
            available=True,
            device_name="AMD Instinct MI210",
        ),
    )
    monkeypatch.setenv("ROCM_VERSION", "6.2.2")

    def fake_run(cmd: list[str], **kwargs: Any) -> subprocess.CompletedProcess[str]:
        if cmd[0] == "amd-smi":
            raise FileNotFoundError("amd-smi not installed")
        if cmd[0] == "rocm-smi":
            return subprocess.CompletedProcess(
                cmd,
                0,
                stdout=json.dumps(
                    {
                        "system": {"Driver version": "6.7.0"},
                        "card0": {"GPU use (%)": "63"},
                    }
                ),
                stderr="",
            )
        return subprocess.CompletedProcess(cmd, 1, stdout="", stderr="")

    monkeypatch.setattr(subprocess, "run", fake_run)

    ev = adapter_run.gpu_evidence()
    assert ev["status"] == "measured"
    assert ev["vendor"] == "amd"
    assert ev["runtime"] == "rocm_hip"
    assert ev["rocmVersion"] == "6.2.2"
    assert ev["driverVersion"] == "6.7.0"
    assert ev["utilizationPercent"] == 63.0
    assert ev["utilizationSource"] == "rocm-smi"


def test_amd_rocm_hip_without_smi_reports_honest_null_utilization(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setitem(
        sys.modules,
        "torch",
        _fake_torch(version="2.5.1+rocm6.2", cuda=None, hip="6.2.0", available=True),
    )

    def fake_run(cmd: list[str], **kwargs: Any) -> subprocess.CompletedProcess[str]:
        raise FileNotFoundError(cmd[0])

    monkeypatch.setattr(subprocess, "run", fake_run)
    monkeypatch.setattr(adapter_run.Path, "glob", lambda self, pat: [])

    ev = adapter_run.gpu_evidence()
    assert ev["status"] == "measured"
    assert ev["vendor"] == "amd"
    assert ev["runtime"] == "rocm_hip"
    assert ev["utilizationPercent"] is None
    assert ev["utilizationSource"] is None
    assert "amd-smi/rocm-smi/sysfs" in ev["note"]


def test_nvidia_cuda_evidence_via_pynvml(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(
        sys.modules,
        "torch",
        _fake_torch(
            version="2.5.1+cu124",
            cuda="12.4",
            hip=None,
            available=True,
            device_name="NVIDIA L40S",
            total_memory=48 * 1024**3,
        ),
    )
    fake_pynvml = types.ModuleType("pynvml")
    fake_pynvml.nvmlInit = lambda: None  # type: ignore[attr-defined]
    fake_pynvml.nvmlDeviceGetHandleByIndex = lambda idx: object()  # type: ignore[attr-defined]
    fake_pynvml.nvmlDeviceGetUtilizationRates = lambda h: SimpleNamespace(gpu=72)  # type: ignore[attr-defined]
    fake_pynvml.nvmlSystemGetDriverVersion = lambda: b"550.90.07"  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "pynvml", fake_pynvml)

    env = adapter_run._environment_record()
    assert env["acceleratorVendor"] == "nvidia"
    assert env["acceleratorRuntime"] == "cuda"
    assert env["cudaVersion"] == "12.4"
    assert env["hipVersion"] is None
    assert env["rocmVersion"] is None

    ev = adapter_run.gpu_evidence()
    assert ev["status"] == "measured"
    assert ev["vendor"] == "nvidia"
    assert ev["runtime"] == "cuda"
    assert ev["driverVersion"] == "550.90.07"
    assert ev["utilizationPercent"] == 72.0
    assert ev["utilizationSource"] == "pynvml"
    assert ev["hipVersion"] is None
    assert ev["rocmVersion"] is None


def test_cpu_only_host_reports_blocked_real_env_with_nulls(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setitem(
        sys.modules,
        "torch",
        _fake_torch(version="2.5.1", cuda=None, hip=None, available=False),
    )

    ev = adapter_run.gpu_evidence()
    assert ev["status"] == "BLOCKED_REAL_ENV"
    assert ev["vendor"] is None
    assert ev["runtime"] is None
    assert ev["name"] is None
    assert ev["utilizationPercent"] is None
    assert ev["utilizationSource"] is None
