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

CC-29 adds a second, transformers-FREE loader (:func:`verify_offline_load_structural`)
that runs in the same socket-disabled subprocess and proves the bytes
themselves load: config.json parses with a ``model_type`` and no remote-
code hook, ``tokenizer.json`` loads through the ``tokenizers`` library and
encodes text, every safetensors shard opens and materialises every tensor
the index names (no extra, no missing), and the sidecar acquisition
manifest re-hashes clean. It is what CI can run on a tiny synthetic model;
it never stands in for the transformers load on the real candidate, which
stays BLOCKED_REAL_ENV wherever transformers is absent
(:func:`verify_offline_load_full` reports both, honestly).
"""

from __future__ import annotations

import json
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

OFFLINE_OUTCOMES: tuple[str, ...] = ("PASS", "FAIL", "BLOCKED_REAL_ENV")
OFFLINE_LOADERS: tuple[str, ...] = ("transformers", "structural", "diffusers")

#: Shared prologue: socket stubbed FIRST, offline env, then a PROBE that
#: proves the stub is active — a harness whose probe does not raise is a
#: FAIL, never a PASS.
_PROLOGUE = r"""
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
result = {"outcome": "FAIL", "steps": [], "error": None, "networkProbe": None,
          "versions": {}, "remoteCodeAllowed": False, "details": {}}
try:
    _socket.socket()
    result["networkProbe"] = "socket-not-refused"
    result["error"] = "network stub inactive; refusing to report a load"
    print(json.dumps(result)); sys.exit(0)
except OSError:
    result["networkProbe"] = "refused"
    result["steps"].append("network:refused")
"""

#: The harness executed in the subprocess. socket is stubbed FIRST; any
#: network attempt raises. trust_remote_code is a literal False in every
#: call — there is nothing to configure.
_HARNESS = (
    _PROLOGUE
    + r"""
load_weights = sys.argv[2] == "1"
result["loader"] = "transformers"
try:
    try:
        import transformers  # noqa: F401
    except ImportError:
        result["outcome"] = "BLOCKED_REAL_ENV"
        result["error"] = "transformers not installed; offline load cannot be verified here"
        print(json.dumps(result)); sys.exit(0)
    result["versions"]["transformers"] = transformers.__version__

    from transformers import AutoConfig, AutoTokenizer
    config = AutoConfig.from_pretrained(
        snapshot_dir, local_files_only=True, trust_remote_code=False)
    result["steps"].append("config:" + type(config).__name__)
    result["details"]["modelType"] = getattr(config, "model_type", None)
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
        result["versions"]["torch"] = torch.__version__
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
)

#: CC-29: the transformers-free structural loader. Same prologue (sockets
#: refused, offline env). trust_remote_code has no meaning here — no code
#: is loaded at all; ``auto_map`` / ``trust_remote_code`` in config.json is
#: a refusal, a pickle/archive/executable beside the weights is a refusal.
_STRUCTURAL_HARNESS = (
    _PROLOGUE
    + r"""
import hashlib
from pathlib import Path
result["loader"] = "structural"
FORBIDDEN = (".bin", ".pt", ".pth", ".pkl", ".pickle", ".ckpt", ".joblib", ".h5",
             ".msgpack", ".py", ".pyc", ".sh", ".so", ".dll", ".dylib", ".zip", ".tar",
             ".tgz", ".gz", ".7z", ".rar", ".whl", ".egg", ".jar", ".exe")
try:
    root = Path(snapshot_dir)
    if not root.is_dir():
        raise RuntimeError("snapshot-dir-missing")
    entries = sorted(root.iterdir())
    for entry in entries:
        if entry.is_symlink():
            raise RuntimeError("symlink-refused:" + entry.name)
    forbidden = sorted(e.name for e in entries if e.name.lower().endswith(FORBIDDEN))
    if forbidden:
        raise RuntimeError("forbidden-file-present:" + ",".join(forbidden))
    config = json.loads((root / "config.json").read_text(encoding="utf-8"))
    serialized = json.dumps(config)
    if '"auto_map"' in serialized or '"custom_pipelines"' in serialized:
        raise RuntimeError("remote-code-required:config.json:auto_map")
    if config.get("trust_remote_code"):
        raise RuntimeError("trust-remote-code-required:config.json")
    model_type = config.get("model_type")
    if not isinstance(model_type, str) or not model_type.strip():
        raise RuntimeError("config-missing-model-type")
    result["details"]["modelType"] = model_type
    result["details"]["architectures"] = config.get("architectures")
    result["steps"].append("config:" + model_type)

    tok_cfg_path = root / "tokenizer_config.json"
    if tok_cfg_path.is_file():
        tok_cfg = json.loads(tok_cfg_path.read_text(encoding="utf-8"))
        if '"auto_map"' in json.dumps(tok_cfg):
            raise RuntimeError("remote-code-required:tokenizer_config.json:auto_map")
    import tokenizers as _tk
    from tokenizers import Tokenizer
    result["versions"]["tokenizers"] = _tk.__version__
    tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
    encoded = tokenizer.encode("aivo offline load probe: 2 + 2 = 4")
    if not encoded.ids:
        raise RuntimeError("tokenizer-encoded-nothing")
    result["steps"].append("tokenizer:tokenizers:%d-tokens" % len(encoded.ids))

    import safetensors as _st
    from safetensors import safe_open
    result["versions"]["safetensors"] = _st.__version__
    index_path = root / "model.safetensors.index.json"
    weight_map = None
    if index_path.is_file():
        weight_map = json.loads(index_path.read_text(encoding="utf-8")).get("weight_map") or {}
        shards = sorted(set(weight_map.values()))
    else:
        shards = ["model.safetensors"]
    seen = {}
    frameworks = []
    try:
        import torch as _torch  # noqa: F401
        frameworks.append("pt")
        result["versions"]["torch"] = _torch.__version__
    except ImportError:
        pass
    frameworks.append("np")
    for shard in shards:
        if "/" in shard or shard.startswith(".") or not shard.endswith(".safetensors"):
            raise RuntimeError("index-references-unsafe-shard:" + shard)
        path = root / shard
        if not path.is_file():
            raise RuntimeError("shard-missing:" + shard)
        last = None
        for framework in frameworks:
            try:
                with safe_open(str(path), framework=framework) as handle:
                    keys = list(handle.keys())
                    if not keys:
                        raise RuntimeError("safetensors-empty:" + shard)
                    for key in keys:
                        handle.get_tensor(key)  # materialise: the bytes must decode
                        seen[key] = shard
                last = None
                break
            except ImportError as exc:
                last = exc
                continue
        if last is not None:
            raise RuntimeError("no-safetensors-backend:%s" % last)
    if weight_map is not None:
        missing = sorted(set(weight_map) - set(seen))
        extra = sorted(set(seen) - set(weight_map))
        wrong = sorted(k for k, v in weight_map.items() if k in seen and seen[k] != v)
        if missing or extra or wrong:
            raise RuntimeError("index-tensor-mismatch:missing=%d:extra=%d:wrong-shard=%d"
                               % (len(missing), len(extra), len(wrong)))
    result["details"]["tensorsLoaded"] = len(seen)
    result["details"]["shards"] = len(shards)
    result["steps"].append("weights:safetensors:%d-tensors:%d-shards" % (len(seen), len(shards)))

    manifest_path = root / "acquisition_manifest.json"
    if manifest_path.is_file():
        rows = json.loads(manifest_path.read_text(encoding="utf-8")).get("files") or []
        for row in rows:
            rel = str(row.get("path"))
            if "/" in rel or rel.startswith("."):
                raise RuntimeError("manifest-unsafe-path:" + rel)
            digest = hashlib.sha256()
            with (root / rel).open("rb") as handle:
                while chunk := handle.read(1 << 20):
                    digest.update(chunk)
            if digest.hexdigest() != row.get("sha256"):
                raise RuntimeError("manifest-digest-mismatch:" + rel)
        result["steps"].append("manifest:verified:%d-files" % len(rows))
    result["outcome"] = "PASS"
except Exception as exc:  # noqa: BLE001 - harness reports every failure honestly
    result["outcome"] = "FAIL"
    result["error"] = type(exc).__name__ + ": " + str(exc)[:500]
print(json.dumps(result))
"""
)


_VIDEO_HARNESS = (
    _PROLOGUE
    + r"""
from pathlib import Path
sys.path.insert(0, sys.argv[3])
from aivo_ml.acquisition.cache import MANIFEST_FILENAME
from aivo_ml.acquisition.inspection import load_json_guarded
from aivo_ml.acquisition.video_layout import VIDEO_ARTIFACTS
from aivo_ml.acquisition.weights_validation import WeightsLimits, validate_video_snapshot

result["loader"] = "diffusers"
try:
    directory = Path(snapshot_dir)
    manifest, issues = load_json_guarded(directory / MANIFEST_FILENAME, 4 * 1024 * 1024)
    if issues or not isinstance(manifest, dict):
        raise ValueError("missing or unsafe video acquisition manifest")
    slug = manifest.get("videoArtifact")
    layout = VIDEO_ARTIFACTS.get(slug) if isinstance(slug, str) else None
    if layout is None:
        raise ValueError("unrecognized video artifact in acquisition manifest")
    # The reviewed A14B layouts exceed the legacy 64 GiB text quota.
    # Header verification applies a finite ceiling without reading the payload.
    configs, weights, issues = validate_video_snapshot(
        directory, layout, WeightsLimits.from_policy(max_total_bytes=150 * 1024**3),
        headers_only=True,
    )
    if issues:
        raise ValueError("; ".join(issues)[:1000])
    result["details"] = {
        "artifact": slug,
        "kind": layout.kind,
        "pipelineClass": layout.pipeline_class,
        "configs": configs,
        "safetensorsHeaders": len(weights),
    }
    result["steps"].extend(("component-configs:loaded", "safetensors-headers:validated"))
    if sys.argv[2] != "1":
        result["outcome"] = "PASS"
    elif layout.pipeline_class is None:
        result["outcome"] = "BLOCKED_REAL_ENV"
        result["error"] = (
            "the adapter must load with its signed base snapshot"
            if layout.adapter_path
            else "a reviewed stock LongCat pipeline is unavailable"
        )
    else:
        try:
            import torch
        except ImportError:
            torch = None
        if torch is None or not torch.cuda.is_available():
            result["outcome"] = "BLOCKED_REAL_ENV"
            result["error"] = "CUDA unavailable for full video weights load"
        else:
            try:
                import diffusers
            except ImportError:
                result["outcome"] = "BLOCKED_REAL_ENV"
                result["error"] = "reviewed Diffusers runtime unavailable"
            else:
                pipeline_type = getattr(diffusers, layout.pipeline_class)
                pipeline = pipeline_type.from_pretrained(
                    str(directory), local_files_only=True, use_safetensors=True,
                    trust_remote_code=False, torch_dtype=torch.bfloat16,
                )
                # The two A14B experts do not fit together on one 80 GB
                # GPU. Exercise GPU load of each weighted component in
                # sequence. Full inference is the separate worker self-check.
                for component in layout.weight_stems():
                    module = getattr(pipeline, component)
                    module.to("cuda")
                    torch.cuda.synchronize()
                    module.to("cpu")
                    torch.cuda.empty_cache()
                    result["steps"].append("cuda-loaded:" + component)
                result["outcome"] = "PASS"
                result["versions"] = {"torch": str(torch.__version__), "diffusers": diffusers.__version__}
except Exception as exc:
    result["outcome"] = "FAIL"
    result["error"] = type(exc).__name__ + ": " + str(exc)[:1000]
print(json.dumps(result))
"""
)


@dataclass(frozen=True)
class OfflineLoadResult:
    outcome: str
    steps: tuple[str, ...]
    error: str | None
    #: CC-29: which loader produced this, the network-probe result, the
    #: library versions the subprocess reported and loader details.
    loader: str = "transformers"
    network_probe: str | None = None
    versions: dict[str, str] = field(default_factory=dict)
    details: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "outcome": self.outcome,
            "steps": list(self.steps),
            "error": self.error,
            "loader": self.loader,
            "networkProbe": self.network_probe,
            "socketsDisabled": self.network_probe == "refused",
            "remoteCodeAllowed": False,
            "versions": dict(self.versions),
            "details": dict(self.details),
        }


def _run_harness(
    harness: str, argv: list[str], timeout_seconds: float, loader: str
) -> OfflineLoadResult:
    proc = subprocess.run(  # noqa: S603 — fixed literal harness, no untrusted argv
        [sys.executable, "-c", harness, *argv],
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
            loader=loader,
        )
    outcome = payload.get("outcome")
    if outcome not in OFFLINE_OUTCOMES:
        outcome = "FAIL"
    if payload.get("networkProbe") != "refused" and outcome == "PASS":
        outcome = "FAIL"  # a PASS without a proven network refusal is not a PASS
    return OfflineLoadResult(
        outcome=outcome,
        steps=tuple(payload.get("steps", [])),
        error=payload.get("error"),
        loader=str(payload.get("loader") or loader),
        network_probe=payload.get("networkProbe"),
        versions={str(k): str(v) for k, v in (payload.get("versions") or {}).items()},
        details=dict(payload.get("details") or {}),
    )


def _is_video_snapshot(snapshot_dir: Path) -> bool:
    if (snapshot_dir / "model_index.json").is_file():
        return True
    manifest = snapshot_dir / "acquisition_manifest.json"
    if manifest.is_symlink() or not manifest.is_file() or manifest.stat().st_size > 4 * 1024**2:
        return False
    try:
        payload = json.loads(manifest.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    return isinstance(payload, dict) and "videoArtifact" in payload


def _verify_video_offline(
    snapshot_dir: Path, load_weights: bool, timeout_seconds: float
) -> OfflineLoadResult:
    return _run_harness(
        _VIDEO_HARNESS,
        [str(snapshot_dir), "1" if load_weights else "0", str(Path(__file__).resolve().parents[2])],
        timeout_seconds,
        "diffusers",
    )


def verify_offline_load(
    snapshot_dir: Path,
    load_weights: bool = False,
    timeout_seconds: float = 600.0,
) -> OfflineLoadResult:
    """Verify the snapshot loads offline through transformers. Never raises
    on load failure — the outcome carries the truth. A harness crash is a
    FAIL; a missing transformers/torch is BLOCKED_REAL_ENV, never PASS."""
    if _is_video_snapshot(snapshot_dir):
        return _verify_video_offline(snapshot_dir, load_weights, timeout_seconds)
    return _run_harness(
        _HARNESS, [str(snapshot_dir), "1" if load_weights else "0"], timeout_seconds, "transformers"
    )


def verify_offline_load_structural(
    snapshot_dir: Path,
    timeout_seconds: float = 600.0,
) -> OfflineLoadResult:
    """CC-29: transformers-free byte-level load with sockets disabled.

    PASS proves config / tokenizer / every indexed tensor / manifest load
    from local bytes only. It is a HARNESS PROOF on the snapshot's bytes,
    not a substitute for the transformers load of a real candidate."""
    if _is_video_snapshot(snapshot_dir):
        return _verify_video_offline(snapshot_dir, False, timeout_seconds)
    return _run_harness(_STRUCTURAL_HARNESS, [str(snapshot_dir)], timeout_seconds, "structural")


def redacted_snapshot_dir(snapshot_dir: Path) -> str:
    """The snapshot's identity without its host location: the last three
    path components (``<org>/<name>/<revision>`` in the cache layout).
    Absolute cache roots are environment noise in evidence, never facts."""
    parts = [part for part in Path(snapshot_dir).parts if part not in ("/", "")]
    return "<snapshot-root>/" + "/".join(parts[-3:]) if parts else "<snapshot-root>"


def verify_offline_load_full(
    snapshot_dir: Path,
    load_weights: bool = True,
    timeout_seconds: float = 600.0,
) -> dict[str, Any]:
    """Both loaders, one honest document. ``outcome`` is PASS only when
    BOTH pass; FAIL when either fails; BLOCKED_REAL_ENV otherwise. The
    snapshot is named by its redacted identity, not its host path."""
    structural = verify_offline_load_structural(snapshot_dir, timeout_seconds)
    with_transformers = verify_offline_load(snapshot_dir, load_weights, timeout_seconds)
    outcomes = {structural.outcome, with_transformers.outcome}
    if outcomes == {"PASS"}:
        outcome = "PASS"
    elif "FAIL" in outcomes:
        outcome = "FAIL"
    else:
        outcome = "BLOCKED_REAL_ENV"
    return {
        "outcome": outcome,
        "snapshotDir": redacted_snapshot_dir(snapshot_dir),
        "structural": structural.to_dict(),
        with_transformers.loader: with_transformers.to_dict(),
        "note": (
            "structural PASS proves the bytes load with sockets disabled and no code executed; "
            "the full model load must run on a compatible Pod; missing runtime or GPU is BLOCKED_REAL_ENV"
        ),
    }
