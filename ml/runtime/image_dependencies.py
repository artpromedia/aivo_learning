"""Check image dependencies, retaining vLLM's explicit NCCL override.

Upstream docker/Dockerfile requires NCCL >=2.30.4 for DeepEPv2 (GIN backend)
and writes the 2.30.7 pin to /etc/uv-overrides.txt — at tag v0.31.0 (lines
913-920) and unchanged at v0.32.0 (ARG NCCL_VERSION=2.30.7, lines 31-34 /
852-856). Downgrading to torch's metadata pin would violate that runtime
requirement. Only the vLLM releases listed below are accepted with it.
"""

from __future__ import annotations

import importlib.metadata as md
import json
import subprocess
import sys
from collections.abc import Mapping
from pathlib import Path

#: vLLM releases whose upstream Dockerfile documents the NCCL 2.30.7 override.
ACCEPTED_VLLM_VERSIONS = ("0.31.0", "0.32.0")
UPSTREAM_VERSIONS = {
    "vllm": ACCEPTED_VLLM_VERSIONS[-1],
    "torch": "2.13.0+cu130",
    "nvidia-nccl-cu13": "2.30.7",
}
UPSTREAM_CONFLICT = (
    "torch 2.13.0+cu130 has requirement nvidia-nccl-cu13==2.29.7; "
    'platform_system == "Linux", but you have nvidia-nccl-cu13 2.30.7.'
)


def dependency_report(
    result: subprocess.CompletedProcess[str],
    versions: Mapping[str, str],
    overrides: str,
) -> dict[str, object]:
    accepted = (
        result.returncode == 1
        and result.stdout.strip() == UPSTREAM_CONFLICT
        and not result.stderr.strip()
        and versions.get("vllm") in ACCEPTED_VLLM_VERSIONS
        and {k: v for k, v in versions.items() if k != "vllm"}
        == {k: v for k, v in UPSTREAM_VERSIONS.items() if k != "vllm"}
        and overrides.strip() == "nvidia-nccl-cu13==2.30.7"
    )
    clean = (
        result.returncode == 0
        and result.stdout.strip() == "No broken requirements found."
        and not result.stderr.strip()
    )
    return {
        "status": "pass" if clean or accepted else "fail",
        "versions": dict(versions),
        "upstreamOverrides": [UPSTREAM_CONFLICT] if accepted else [],
        "pipCheckExitCode": result.returncode,
        "pipCheckOutput": result.stdout.strip(),
        "pipCheckError": result.stderr.strip(),
    }


def main() -> int:
    result = subprocess.run(
        [sys.executable, "-m", "pip", "check"], capture_output=True, text=True, check=False
    )
    versions = {name: md.version(name) for name in UPSTREAM_VERSIONS}
    overrides = Path("/etc/uv-overrides.txt").read_text(encoding="utf-8")
    report = dependency_report(result, versions, overrides)
    print(json.dumps(report, sort_keys=True))
    return 0 if report["status"] == "pass" else 1


if __name__ == "__main__":
    raise SystemExit(main())
