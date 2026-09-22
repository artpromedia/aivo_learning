"""Shared helpers for the C08/C09 process tests (TESTS ONLY).

Synthetic release-target documents, static-report fixtures, loopback port
allocation and subprocess spawn/wait helpers for the FakeEngine, the
ingress, the supervisor and the balancer. Every digest here is the
``sha256:`` + repeated-letter test convention — never a real artifact.
"""

from __future__ import annotations

import copy
import json
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
RUNTIME_DIR = REPO_ROOT / "ml" / "runtime"
BALANCER = REPO_ROOT / "infra" / "runpod" / "balancer" / "balancer.py"
PROXY = REPO_ROOT / "infra" / "runtime-proxy" / "proxy.py"
FAKE_ENGINE = Path(__file__).with_name("fake_engine.py")

WEIGHTS = "sha256:" + "a" * 64
TOKENIZER = "sha256:" + "b" * 64
MANIFEST = "sha256:" + "c" * 64
IMAGE = "sha256:" + "d" * 64
BUNDLE = "sha256:" + "e" * 64
TOKEN = "test-runtime-token-0123456789"

TOKEN_HEADER = "x-aivo-runtime-token"


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def child_env(**extra: str) -> dict[str, str]:
    """A hermetic child environment: the runtime + aivo_ml on PYTHONPATH,
    no ambient AIVO_*/RUNPOD_* (the ml conftest already stripped them)."""
    env = {k: v for k, v in os.environ.items() if not k.startswith(("AIVO_", "RUNPOD_"))}
    env["PYTHONPATH"] = os.pathsep.join([str(RUNTIME_DIR), str(REPO_ROOT / "ml" / "src")])
    env["PYTHONUNBUFFERED"] = "1"
    env.update(extra)
    return env


def release_target_document(**overrides: Any) -> dict[str, Any]:
    document: dict[str, Any] = {
        "kind": "aivo.release-target/1",
        "image": {"repository": "ghcr.io/artpromedia/aivo-ali-inference", "digest": IMAGE},
        "modelId": "aivo-tutor",
        "modelVersion": "1.0.0+test",
        "digests": {
            "weights": WEIGHTS,
            "tokenizer": TOKENIZER,
            "manifest": MANIFEST,
            "bundle": None,
        },
        "snapshotPath": "snapshots/test/" + "f" * 40,
        "stage": "shadow",
        "pool": "default-tutoring",
        "gpu": {"profile": "a100-pcie-80gb", "dataCenterId": "US-TEST-1"},
        "storageBindings": [{"role": "model-cache", "mountPath": "/models", "readOnly": True}],
        "endpoint": {"ingressPort": 9090, "authRef": "AIVO_RUNTIME_INGRESS_TOKEN", "tlsRef": None},
        "bounds": {
            "AIVO_POOL": "default-tutoring",
            "AIVO_MAX_MODEL_LEN": "4096",
            "AIVO_MAX_NUM_BATCHED_TOKENS": "4096",
            "AIVO_MAX_NUM_SEQS": "8",
            "AIVO_MAX_OUTPUT_TOKENS": "512",
            "AIVO_MAX_PROMPT_CHARS": "12288",
            "AIVO_MAX_IMAGES": "4",
            "AIVO_MAX_IMAGE_BYTES": "4194304",
            "AIVO_THINKING_MODES": "non_thinking,thinking",
            "AIVO_DEFAULT_THINKING_MODE": "non_thinking",
            "AIVO_REASONING_PARSER": "qwen3",
            "AIVO_QUANTIZATION": "",
            "AIVO_GPU_MEMORY_UTILIZATION": "0.9",
            "VLLM_ALLOW_RUNTIME_LORA_UPDATING": "0",
            "AIVO_RUNTIME_EGRESS_DISABLED": "1",
            "HF_HUB_OFFLINE": "1",
            "TRANSFORMERS_OFFLINE": "1",
        },
        "sourceSha": "0" * 40,
        "deploymentId": "dep-aivo-tutor-2026-09-22-shadow-01",
    }
    for key, value in overrides.items():
        if isinstance(value, dict) and isinstance(document.get(key), dict):
            document[key] = {**document[key], **value}
        else:
            document[key] = value
    return document


STATIC_STEPS = (
    "binding_pins_resolved",
    "container_identity",
    "model_snapshot_hashes",
    "adapter_hashes",
    "offline_load",
    "tokenizer_processor",
    "safetensors",
    "dynamic_lora_disabled",
    "bundle_verification",
)
LIVE_STEPS = (
    "schema_smoke",
    "tutor_explanation_smoke",
    "hint_only_smoke",
    "math_tool_smoke",
    "multimodal_smoke",
    "no_hosted_egress",
    "public_access_blocked",
    "deployment_receipt_published",
)
ORDER = (
    "binding_pins_resolved",
    "container_identity",
    "model_snapshot_hashes",
    "adapter_hashes",
    "offline_load",
    "tokenizer_processor",
    "safetensors",
    "schema_smoke",
    "tutor_explanation_smoke",
    "hint_only_smoke",
    "math_tool_smoke",
    "multimodal_smoke",
    "no_hosted_egress",
    "dynamic_lora_disabled",
    "public_access_blocked",
    "bundle_verification",
    "deployment_receipt_published",
)


def static_report_document(
    target: dict[str, Any], replica: str, *, failing: dict[str, str] | None = None
) -> dict[str, Any]:
    """A static-phase report FIXTURE for the target (every static step
    pass, the live steps deferred) — what the real static phase writes on
    a verified Pod. ``failing`` plants ``{step: detail}`` failures."""
    failing = failing or {}
    steps = []
    for name in ORDER:
        if name in failing:
            steps.append({"step": name, "result": "fail", "detail": failing[name]})
        elif name in STATIC_STEPS:
            result = (
                "not_applicable"
                if name in ("adapter_hashes", "bundle_verification")
                and not target["digests"].get("bundle")
                else "pass"
            )
            steps.append({"step": name, "result": result, "detail": "fixture"})
        else:
            steps.append(
                {"step": name, "result": "deferred", "detail": "deferred to the live phase"}
            )
    bundle = None
    if target["digests"].get("bundle"):
        bundle = {
            "bundleDir": "/models/bundle",
            "bundleDigest": target["digests"]["bundle"],
            "expectedBundleDigest": target["digests"]["bundle"],
            "artifactDigest": target["digests"]["weights"],
            "modelVersion": target["modelVersion"],
            "verdict": "PASS",
        }
    receipt = {
        "kind": "replica-deployment-receipt",
        "deploymentId": target["deploymentId"],
        "replica": replica,
        "servedModelName": target["modelId"],
        "servedModelVersion": target["modelVersion"],
        "imageDigest": target["image"]["digest"],
        "weightsDigest": target["digests"]["weights"],
        "manifestDigest": target["digests"]["manifest"],
        "approvalState": "approved_for_adaptation",
        "requiredApprovalState": "approved_for_adaptation",
        "adapters": [],
        "visionEnabled": int(target["bounds"]["AIVO_MAX_IMAGES"]) > 0,
        "bundle": bundle,
        "phase": "static",
        "steps": copy.deepcopy(steps),
    }
    static_ready = all(
        s["result"] in ("pass", "not_applicable") for s in steps if s["step"] in STATIC_STEPS
    )
    return {
        "kind": "aivo.startup-report/1",
        "phase": "static",
        "generatedAt": "2026-09-22T00:00:00+00:00",
        "ready": False,
        "staticReady": static_ready,
        "liveReady": False,
        "steps": steps,
        "blockers": [
            f"{s['step']}:{s['result']}:{s['detail']}"
            for s in steps
            if s["result"] not in ("pass", "not_applicable")
        ],
        "receipt": receipt,
    }


def http(
    url: str,
    method: str = "GET",
    body: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    timeout: float = 10.0,
) -> tuple[int, Any]:
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={"content-type": "application/json", **(headers or {})},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read()
            try:
                return response.status, (json.loads(raw) if raw else None)
            except ValueError:
                return response.status, raw
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            return error.code, (json.loads(raw) if raw else None)
        except ValueError:
            return error.code, raw
    except (urllib.error.URLError, OSError):
        return 0, None


def wait_until(predicate: Any, timeout: float = 30.0, interval: float = 0.2) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(interval)
    return False


def spawn(argv: list[str], env: dict[str, str], cwd: Path | None = None) -> subprocess.Popen[bytes]:
    return subprocess.Popen(argv, env=env, cwd=str(cwd) if cwd else None, stdin=subprocess.DEVNULL)


def spawn_fake_engine(port: int, served_model_name: str, *extra: str) -> subprocess.Popen[bytes]:
    return spawn(
        [
            sys.executable,
            str(FAKE_ENGINE),
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--served-model-name",
            served_model_name,
            *extra,
        ],
        child_env(),
    )


def spawn_ingress(
    target_path: Path,
    static_report_path: Path,
    run_dir: Path,
    *,
    port: int,
    engine_port: int,
    replica: str,
    token: str | None = TOKEN,
    egress_hosts: str = "",
    extra: tuple[str, ...] = (),
    env_extra: dict[str, str] | None = None,
) -> subprocess.Popen[bytes]:
    """The real ingress module as a process, live-verifying through itself
    against the FakeEngine. ``egress_hosts`` defaults to a closed loopback
    port so the egress probe is a REAL refused connect (never a stub).
    ``env_extra`` carries e.g. the receipt signing key for the live phase."""
    env = child_env(**({"AIVO_RUNTIME_INGRESS_TOKEN": token} if token else {}), **(env_extra or {}))
    argv = [
        sys.executable,
        "-m",
        "ingress",
        "--release-target",
        str(target_path),
        "--bind",
        f"127.0.0.1:{port}",
        "--engine-url",
        f"http://127.0.0.1:{engine_port}",
        "--replica",
        replica,
        "--run-dir",
        str(run_dir),
        "--snapshot-dir",
        str(run_dir / "snapshot"),
        "--snapshot-document",
        str(run_dir / "snapshot.approved.json"),
        "--live-verify",
        "--static-report",
        str(static_report_path),
        "--engine-wait-seconds",
        "20",
        "--live-retry-seconds",
        "1",
        "--egress-probe-hosts",
        egress_hosts or f"127.0.0.1:{free_port()}",
        *extra,
    ]
    if not token:
        argv.append("--allow-unauthenticated-loopback")
    return spawn(argv, env)


def stop(process: subprocess.Popen[bytes], timeout: float = 10.0) -> int | None:
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)
    return process.returncode


def pid_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    # A zombie (exited, not yet reaped) is not alive for our purposes.
    try:
        with open(f"/proc/{pid}/status", encoding="ascii") as handle:
            for line in handle:
                if line.startswith("State:"):
                    return "Z" not in line.split()[1]
    except OSError:
        return False
    return True
