"""Offline load verification — prove the mirror loads with NO network.

Runs a SUBPROCESS that (1) hard-disables outbound network by replacing
``socket.socket`` with a refusing stub before anything else imports, (2)
sets HF_HUB_OFFLINE/TRANSFORMERS_OFFLINE, and (3) loads the snapshot's
config, tokenizer and (optionally) weights from local bytes only with
``trust_remote_code=False`` hard-coded — the flag is not a parameter of
the harness and cannot be passed in.

Outcome vocabulary (honest, fixed):

  * ``PASS`` — config + tokenizer (+ weights when requested) loaded
    offline with the network refused.
  * ``FAIL`` — a load raised (including any attempt to open a socket).
  * ``BLOCKED_REAL_ENV`` — transformers/torch are not installed in this
    environment; the verification CANNOT run and says so. Never PASS.

Stdlib-only in this module; the subprocess needs transformers (+ torch
for weights) to reach PASS.
"""

from __future__ import annotations

import json
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

OFFLINE_OUTCOMES: tuple[str, ...] = ("PASS", "FAIL", "BLOCKED_REAL_ENV")

#: The harness executed in the subprocess. socket is stubbed FIRST; any
#: network attempt raises. trust_remote_code is a literal False in every
#: call — there is nothing to configure.
_HARNESS = r"""
import json, sys

import socket as _socket
class _NoNetSocket:
    def __init__(self, *a, **k):
        raise OSError("outbound network is disabled for offline load verification")
_socket.socket = _NoNetSocket
_socket.create_connection = lambda *a, **k: (_ for _ in ()).throw(
    OSError("outbound network is disabled for offline load verification"))

import os
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

snapshot_dir = sys.argv[1]
load_weights = sys.argv[2] == "1"

result = {"outcome": "FAIL", "steps": [], "error": None}
try:
    try:
        import transformers  # noqa: F401
    except ImportError:
        result["outcome"] = "BLOCKED_REAL_ENV"
        result["error"] = "transformers not installed; offline load cannot be verified here"
        print(json.dumps(result)); sys.exit(0)

    from transformers import AutoConfig, AutoTokenizer
    config = AutoConfig.from_pretrained(
        snapshot_dir, local_files_only=True, trust_remote_code=False)
    result["steps"].append("config:" + type(config).__name__)
    tokenizer = AutoTokenizer.from_pretrained(
        snapshot_dir, local_files_only=True, trust_remote_code=False)
    result["steps"].append("tokenizer:" + type(tokenizer).__name__)
    if load_weights:
        try:
            import torch  # noqa: F401
        except ImportError:
            result["outcome"] = "BLOCKED_REAL_ENV"
            result["error"] = "torch not installed; weight load cannot be verified here"
            print(json.dumps(result)); sys.exit(0)
        from transformers import AutoModel
        # CC-10: use_safetensors=True is a literal — a pickle (*.bin/*.pt)
        # beside the safetensors is never an acceptable fallback; the loader
        # raises instead of unpickling.
        model = AutoModel.from_pretrained(
            snapshot_dir, local_files_only=True, trust_remote_code=False,
            use_safetensors=True)
        result["steps"].append("weights:" + type(model).__name__)
    result["outcome"] = "PASS"
except Exception as exc:  # noqa: BLE001 - harness reports every failure honestly
    result["outcome"] = "FAIL"
    result["error"] = type(exc).__name__ + ": " + str(exc)[:500]
print(json.dumps(result))
"""


@dataclass(frozen=True)
class OfflineLoadResult:
    outcome: str
    steps: tuple[str, ...]
    error: str | None

    def to_dict(self) -> dict:
        return {"outcome": self.outcome, "steps": list(self.steps), "error": self.error}


def verify_offline_load(
    snapshot_dir: Path,
    load_weights: bool = False,
    timeout_seconds: float = 600.0,
) -> OfflineLoadResult:
    """Verify the snapshot loads offline. Never raises on load failure —
    the outcome carries the truth. A harness crash is a FAIL."""
    proc = subprocess.run(  # noqa: S603 — fixed literal harness, no untrusted argv
        [sys.executable, "-c", _HARNESS, str(snapshot_dir), "1" if load_weights else "0"],
        check=False,
        capture_output=True,
        text=True,
        timeout=timeout_seconds,
    )
    try:
        payload = json.loads(proc.stdout.strip().splitlines()[-1])
    except (json.JSONDecodeError, IndexError):
        return OfflineLoadResult(
            outcome="FAIL",
            steps=(),
            error=f"harness produced no result (exit {proc.returncode}): {proc.stderr[-300:]}",
        )
    outcome = payload.get("outcome")
    if outcome not in OFFLINE_OUTCOMES:
        outcome = "FAIL"
    return OfflineLoadResult(
        outcome=outcome,
        steps=tuple(payload.get("steps", [])),
        error=payload.get("error"),
    )
