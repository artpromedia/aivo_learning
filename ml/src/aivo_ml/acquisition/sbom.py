"""SBOM + dependency-lock record for an acquired snapshot.

A minimal, honest software-bill-of-materials in CycloneDX-flavored JSON:
every acquired file as a component with its sha256, plus the acquiring
toolchain (python version, and the versions of the packages that touched
bytes — huggingface_hub / safetensors — when importable). The dependency
lock records what was ACTUALLY importable at acquisition time; absence is
recorded as absence, never guessed.

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import platform
import sys
from typing import Any


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _package_version(name: str) -> str | None:
    try:
        from importlib.metadata import PackageNotFoundError, version

        try:
            return version(name)
        except PackageNotFoundError:
            return None
    except ImportError:  # pragma: no cover - importlib.metadata is 3.8+
        return None


def build_sbom(
    files: list[dict[str, Any]],
    repo: str,
    revision: str,
    generated_at: str,
) -> dict[str, Any]:
    """CycloneDX-flavored SBOM over the acquired files + toolchain."""
    components = [
        {
            "type": "data",
            "name": row["path"],
            "hashes": [{"alg": "SHA-256", "content": row["sha256"]}],
            "properties": [{"name": "byteSize", "value": str(row["byteSize"])}],
        }
        for row in sorted(files, key=lambda r: r["path"])
    ]
    tool_packages = {
        name: _package_version(name)
        for name in ("huggingface_hub", "safetensors", "numpy", "torch")
    }
    return {
        "bomFormat": "CycloneDX",
        "specVersion": "1.5",
        "metadata": {
            "timestamp": generated_at,
            "component": {"type": "machine-learning-model", "name": repo, "version": revision},
            "tools": [{"name": "aivo_ml.acquisition", "version": "2"}],
        },
        "components": components,
        "dependencyLock": {
            "python": sys.version.split()[0],
            "platform": platform.platform(),
            "packages": tool_packages,
        },
    }


def sbom_digest(sbom: dict[str, Any]) -> str:
    return "sha256:" + hashlib.sha256(_canonical(sbom).encode("utf-8")).hexdigest()
