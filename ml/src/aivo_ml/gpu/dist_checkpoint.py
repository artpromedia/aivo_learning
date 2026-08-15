"""Distributed checkpointing via torch.distributed.checkpoint (DCP).

Rank-safe by construction: save and load go through DCP's collective
APIs (``dcp.save`` / ``dcp.load`` with the ``get_state_dict`` /
``set_state_dict`` helpers) and NEVER through a rank-0 monolithic
``torch.save`` of gathered optimizer state — gathering a sharded
optimizer onto one rank is exactly the OOM-at-the-worst-moment failure
mode distributed checkpointing exists to avoid.

Single-process runs use the SAME code path: when no process group is
initialized, a single-rank gloo group is initialized on demand (file://
rendezvous in a temp dir) and torn down afterwards, so the checkpoint a
CPU test writes and the checkpoint a 4-GPU FSDP2 run writes come from
the identical API surface. That is what makes the CPU roundtrip test
evidence rather than theater.

Resume is guarded like ``training/pretrain.py``: a checkpoint written
under a different config digest is REFUSED — resuming step N of a
different architecture or schedule would produce a model whose receipt
describes a run that never happened.

Every save writes ``manifest.json`` (camelCase: step, dataIndex,
configDigest, listingDigest) where ``listingDigest`` is
``sha256:<hex>`` over the canonical sorted listing of the checkpoint
directory's files (name, size, per-file sha256) — a tamper/truncation
check for the DCP shard files themselves.

CPU-proof status (honest): the single-rank (on-demand gloo) save/load
roundtrip, digest guard and manifest are exercised by tests on CPU.
Multi-rank sharded save/load and mid-run failure recovery are
UNEXERCISED in CI; the GPU release lane must prove them.
"""
from __future__ import annotations

import hashlib
import json
import tempfile
from pathlib import Path
from typing import Any

from aivo_ml.gpu.device_plan import _torch

MANIFEST_NAME = "manifest.json"


class DigestMismatch(ValueError):
    """Checkpoint written under a different config. Never resumable."""


def _ensure_group() -> bool:
    """Ensure a process group exists; returns True if WE initialized one.

    On-demand group: single-rank gloo with a file:// rendezvous in a
    fresh temp path (file stores are single-use, so never reused).
    """
    torch = _torch()
    dist = torch.distributed
    if dist.is_available() and dist.is_initialized():
        return False
    rendezvous = Path(tempfile.mkdtemp(prefix="aivo-dcp-pg-")) / "store"
    dist.init_process_group(
        "gloo", init_method=f"file://{rendezvous}", rank=0, world_size=1
    )
    return True


def _teardown_group(we_initialized: bool) -> None:
    if we_initialized:
        torch = _torch()
        torch.distributed.destroy_process_group()


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def listing_digest(checkpoint_dir: str | Path) -> str:
    """``sha256:<hex>`` over the sorted (name, size, sha256) file listing.

    The manifest itself is excluded — it records this digest.
    """
    root = Path(checkpoint_dir)
    listing = []
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        if path.name == MANIFEST_NAME:
            continue
        listing.append(
            {
                "name": path.relative_to(root).as_posix(),
                "sizeBytes": path.stat().st_size,
                "sha256": _file_sha256(path),
            }
        )
    canonical = json.dumps(listing, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def save_distributed(
    model: Any,
    optimizer: Any,
    step: int,
    data_index: int,
    config_digest: str,
    out_dir: str | Path,
) -> dict[str, Any]:
    """Collective checkpoint save; returns the manifest document.

    Every rank calls this (DCP save is collective); the manifest is
    written once, by rank 0, AFTER the collective completes, so a
    manifest's existence implies a fully written checkpoint.
    """
    torch = _torch()
    import torch.distributed.checkpoint as dcp
    from torch.distributed.checkpoint.state_dict import get_state_dict

    target = Path(out_dir)
    target.mkdir(parents=True, exist_ok=True)
    we_initialized = _ensure_group()
    try:
        model_state, optim_state = get_state_dict(model, optimizers=optimizer)
        dcp.save({"model": model_state, "optim": optim_state}, checkpoint_id=str(target))
        manifest = {
            "step": int(step),
            "dataIndex": int(data_index),
            "configDigest": config_digest,
            "listingDigest": listing_digest(target),
        }
        if torch.distributed.get_rank() == 0:
            manifest_path = target / MANIFEST_NAME
            tmp = manifest_path.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
            tmp.replace(manifest_path)
        return manifest
    finally:
        _teardown_group(we_initialized)


def load_distributed(
    model: Any,
    optimizer: Any,
    config_digest: str,
    checkpoint_dir: str | Path,
) -> dict[str, Any]:
    """Collective checkpoint load into ``model``/``optimizer``.

    Refuses (raises :class:`DigestMismatch`) when the manifest's
    ``configDigest`` differs from ``config_digest`` — mirror of the
    ``training/pretrain.py`` resume guard. Returns the manifest (step,
    dataIndex, configDigest, listingDigest) so the loop can continue
    from the recorded position.
    """
    _torch()
    import torch.distributed.checkpoint as dcp
    from torch.distributed.checkpoint.state_dict import get_state_dict, set_state_dict

    source = Path(checkpoint_dir)
    manifest_path = source / MANIFEST_NAME
    if not manifest_path.is_file():
        raise FileNotFoundError(f"no {MANIFEST_NAME} in {source} — not a finished checkpoint")
    manifest = json.loads(manifest_path.read_text())
    stored = manifest.get("configDigest")
    if stored != config_digest:
        raise DigestMismatch(
            f"checkpoint was written under config {stored}, but this run is "
            f"{config_digest} — refusing to resume across a config change"
        )
    observed_listing = listing_digest(source)
    if observed_listing != manifest.get("listingDigest"):
        raise ValueError(
            f"checkpoint listing digest mismatch in {source}: manifest says "
            f"{manifest.get('listingDigest')}, observed {observed_listing} — "
            "refusing to load a modified or truncated checkpoint"
        )

    we_initialized = _ensure_group()
    try:
        model_state, optim_state = get_state_dict(model, optimizers=optimizer)
        dcp.load({"model": model_state, "optim": optim_state}, checkpoint_id=str(source))
        set_state_dict(
            model,
            optimizers=optimizer,
            model_state_dict=model_state,
            optim_state_dict=optim_state,
        )
    finally:
        _teardown_group(we_initialized)
    return manifest
