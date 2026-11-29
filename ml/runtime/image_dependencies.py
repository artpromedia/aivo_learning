"""Check image dependencies, retaining vLLM's explicit NCCL override.

Upstream vLLM v0.33.0 requires NCCL >=2.30.4 for DeepEPv2 and writes the
2.31.2 pin to /etc/uv-overrides.txt. Downgrading to torch's metadata pin
would violate that runtime requirement. Only this verified combination is
accepted.
"""

from __future__ import annotations

import importlib.metadata as md
import json
import subprocess
import sys
from collections.abc import Mapping
from pathlib import Path

#: vLLM releases whose upstream Dockerfile documents the NCCL 2.31.2 override.
ACCEPTED_VLLM_VERSIONS = ("0.33.0",)
UPSTREAM_VERSIONS = {
    "vllm": ACCEPTED_VLLM_VERSIONS[-1],
    "torch": "2.14.0+cu130",
    "nvidia-nccl-cu13": "2.31.2",
}
UPSTREAM_OVERRIDE = "nvidia-nccl-cu13==2.31.2"
UPSTREAM_CONFLICT = (
    "torch 2.14.0+cu130 has requirement nvidia-nccl-cu13==2.30.7; "
    'platform_system == "Linux", but you have nvidia-nccl-cu13 2.31.2.'
)


def dependency_report(
    result: subprocess.CompletedProcess[str],
    versions: Mapping[str, str],
    overrides: str,
) -> dict[str, object]:
    upstream = versions == UPSTREAM_VERSIONS and overrides.strip() == UPSTREAM_OVERRIDE
    accepted = (
        upstream
        and result.returncode == 1
        and result.stdout.strip() == UPSTREAM_CONFLICT
        and not result.stderr.strip()
    )
    clean = (
        upstream
        and result.returncode == 0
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
