"""Track A execution gate — load an APPROVED base, or nothing at all.

:func:`load_approved_base` is the only intended path from registry
documents (twins of ``BaseModelCandidate`` / ``BaseModelSnapshot`` /
``BaseModelTerms`` in educore-production.ts) to an in-memory model. It
implements the program's 14 required checks as an ordered fail-closed
pipeline; every failure raises :class:`TrackAViolation` carrying the FULL
issue list (house convention — every problem at once, not the first).

The 14 steps, and where each lives (stage order below; pure byte/config
checks deliberately run BEFORE any weights are mapped into memory —
fail-closed means an unreviewed or tampered checkpoint is refused without
ever being loaded):

  Stage 1 — records (stdlib only, no disk access):
    (1)  approvalState in TRAINABLE_BASE_STATES ("approved_base")
                                                → ``_record_issues``
    (2)  approvalExpiresOn present and later than the SUPPLIED now
                                                → ``_record_issues``
    (3)  not revoked                            → ``_record_issues``
    (4)  metadataVerified is true               → ``_record_issues``
    (5)  architecture family has a reviewed adapter
                                                → ``adapter_for`` (fail-closed)
    (6)  adapter.validate_candidate             → ``_record_issues``
    (8)  terms commercialUse + derivativeModels == "allowed"
         (twin of termsCommercialBlockers: "unverified" blocks like
         "prohibited")                          → ``_record_issues``
  Stage 2 — local bytes (stdlib only, nothing loaded yet):
    (7)  adapter.verify_snapshot: per-file sha256 vs fileManifest,
         weightsDigest / tokenizerDigest / configDigest recomputed over
         the LOCAL directory bytes             → ``_bytes_issues``
    (12) recomputed tokenizer digest == snapshot.tokenizerDigest
         (tokenizer-substitution refusal)       → ``_bytes_issues``
    (13) config ``architectures`` matches the adapter family
         (architecture-substitution refusal)    → ``_bytes_issues``
    (14) trust_remote_code NEVER enabled: the load constant is False and
         a config/tokenizer_config carrying ``auto_map`` (custom code)
         refuses — "remote code requires separate security review"
                                                → ``_bytes_issues``
  Stage 3 — load + proof of base initialization:
    (9)  tokenizer load, trust_remote_code=False, local_files_only=True
    (10) model weights load, same posture, dtype from PRECISION mapping
    (11) PROOF OF BASE INITIALIZATION, two parts:
         a. ``weight_fingerprint(model)`` recorded in :class:`TrackAProof`
            and compared against ``snapshot["weightFingerprint"]`` when
            the snapshot carries one (else this first-load fingerprint IS
            the recorded reference);
         b. random-init refusal (:func:`base_initialization_issues`): at
            least one weight tensor's sha256 recomputed from the loaded
            model's state dict must equal the sha256 of the SAME tensor
            read directly from the safetensors file on disk. A
            ``from_config`` random initialization cannot pass this —
            "fingerprints differ" alone was rejected as the mechanism
            because it only proves difference, not disk provenance.

SECOND GATE, left intact on purpose: ``training/config.py`` keeps its
EMPTY ``APPROVED_BASE_MODELS`` literal untouched — the local-path
training configs still refuse every base. This module takes EXPLICIT
registry documents instead; it never reads or populates that dict, so
approving a base for Track A remains two independent acts.

CPU-proof status (honest): the full pipeline including both halves of
step 11 is exercised by tests on CPU against the repo-owned tiny-qwen2
fixture (random toy-scale weights, no network, no downloads). No real
base is approved, so nothing production-scale has ever passed this gate.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.policy import TRUST_REMOTE_CODE
from aivo_ml.adapters import (
    ADAPTERS,
    AdapterRefusal,
    ArchitectureAdapter,
    UnreviewedArchitecture,
    adapter_for,
    house_digest,
    snapshot_digests,
)

#: Twin of TRAINABLE_BASE_STATES (educore-production.ts). Exactly one.
TRAINABLE_BASE_STATES: tuple[str, ...] = ("approved_base",)

#: Terms fields that must be "allowed" — twin of termsCommercialBlockers:
#: "unverified" blocks exactly like "prohibited" (evidence, never inference).
_REQUIRED_ALLOWED_TERMS: tuple[str, ...] = ("commercialUse", "derivativeModels")


class TrackAViolation(RuntimeError):
    """The gate refused. Carries the full issue list."""

    def __init__(self, issues: list[str]):
        super().__init__("track A gate violation: " + "; ".join(issues))
        self.issues = issues


@dataclass
class TrackAProof:
    """What was verified before the base entered memory. Content-addressed."""

    base_candidate_id: str
    immutable_revision: str
    weights_digest: str
    tokenizer_digest: str
    config_digest: str
    weight_fingerprint: str
    verified_at: str
    issues: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "baseCandidateId": self.base_candidate_id,
            "immutableRevision": self.immutable_revision,
            "weightsDigest": self.weights_digest,
            "tokenizerDigest": self.tokenizer_digest,
            "configDigest": self.config_digest,
            "weightFingerprint": self.weight_fingerprint,
            "verifiedAt": self.verified_at,
            "issues": list(self.issues),
        }

    def digest(self) -> str:
        return house_digest(self.to_dict())


def base_initialization_issues(model: Any, local_dir: Path | str) -> list[str]:
    """Step 11b: prove the loaded weights came from the bytes on disk.

    Reads one deterministic tensor (``model.embed_tokens.weight`` when
    present, else the first key in sorted order) directly from the first
    safetensors file in ``local_dir`` via ``safetensors.torch.load_file``
    and compares its sha256 against the same tensor in the loaded model's
    state dict (disk tensor cast to the model's dtype first, mirroring
    what a cast-on-load would do). A ``from_config`` random init cannot
    match the file bytes; issue list per house convention.
    """
    import torch  # lazy heavy import
    from safetensors.torch import load_file  # lazy heavy import

    weight_files = sorted(Path(local_dir).glob("*.safetensors"))
    if not weight_files:
        return ["base-init: no safetensors weight file on disk to prove against"]
    disk = load_file(str(weight_files[0]))
    if not disk:
        return [f"base-init: {weight_files[0].name} contains no tensors"]
    keys = sorted(disk.keys())
    probe = next((k for k in keys if k.endswith("embed_tokens.weight")), keys[0])
    state = model.state_dict()
    if probe not in state:
        return [f"base-init: probe tensor {probe!r} absent from the loaded model"]

    def _tensor_sha256(tensor: Any) -> str:
        flat = tensor.detach().to("cpu").contiguous().reshape(-1)
        return hashlib.sha256(flat.view(torch.uint8).numpy().tobytes()).hexdigest()

    loaded = state[probe]
    on_disk = disk[probe].to(loaded.dtype)
    if _tensor_sha256(loaded) != _tensor_sha256(on_disk):
        return [
            f"base-init: tensor {probe!r} in the loaded model does not match the "
            f"bytes of {weight_files[0].name} on disk — the model was NOT "
            "initialized from the verified snapshot (random or substituted init)"
        ]
    return []


def _record_issues(
    candidate: dict[str, Any],
    snapshot: dict[str, Any],
    terms: dict[str, Any],
    now: str,
    adapter: ArchitectureAdapter | None,
) -> list[str]:
    """Steps 1-6 and 8: pure record checks, all collected at once."""
    issues: list[str] = []
    state = candidate.get("approvalState")
    if state not in TRAINABLE_BASE_STATES:  # step 1
        issues.append(
            f"approval-state: {state!r} is not trainable — only "
            f"{list(TRAINABLE_BASE_STATES)} may load"
        )
    expires = candidate.get("approvalExpiresOn")  # step 2 (REQUIRED field)
    if not isinstance(expires, str) or not expires.strip():
        issues.append(
            "approval-expiry: approvalExpiresOn is required — an approval "
            "without a re-review date never loads"
        )
    elif expires <= now:
        issues.append(f"approval-expired: approvalExpiresOn {expires} is not after now {now}")
    if state == "revoked" or candidate.get("revoked") is True:  # step 3
        issues.append("approval-revoked: a revoked base never loads")
    if candidate.get("metadataVerified") is not True:  # step 4
        issues.append(
            "metadata-unverified: official metadata was never digest-captured "
            "by the acquisition tooling"
        )
    if adapter is not None:  # step 6 (step 5 is the adapter lookup itself)
        issues += adapter.validate_candidate(candidate)
    if snapshot.get("candidateId") != candidate.get("candidateId"):
        issues.append(
            f"snapshot-binding: snapshot candidateId {snapshot.get('candidateId')!r} "
            f"is not this candidate {candidate.get('candidateId')!r}"
        )
    for key in _REQUIRED_ALLOWED_TERMS:  # step 8
        term_state = terms.get(key)
        if term_state != "allowed":
            issues.append(
                f"terms: {key} is {term_state!r} — only \"allowed\" (verified "
                "against the captured license text) is eligible; "
                "\"unverified\" blocks like \"prohibited\""
            )
    return issues


def _bytes_issues(
    adapter: ArchitectureAdapter,
    local_dir: Path,
    snapshot: dict[str, Any],
) -> tuple[list[str], dict[str, Any]]:
    """Steps 7, 12 (byte half), 13, 14: local bytes; nothing loaded yet."""
    issues = adapter.verify_snapshot(local_dir, snapshot)  # step 7
    local = snapshot_digests(local_dir)
    if local["tokenizerDigest"] != snapshot.get("tokenizerDigest"):  # step 12
        issues.append(
            "tokenizer-substituted: tokenizer bytes on disk do not match the "
            f"snapshot tokenizerDigest {snapshot.get('tokenizerDigest')!r}"
        )
    config_path = local_dir / "config.json"
    config: dict[str, Any] = {}
    if not config_path.is_file():
        issues.append("config: config.json missing from the local snapshot")
    else:
        config = json.loads(config_path.read_text(encoding="utf-8"))
        issues += [f"architecture: {i}" for i in adapter.validate_config(config)]  # step 13
    if TRUST_REMOTE_CODE:  # step 14 — a constant, never a knob
        issues.append("remote-code: TRUST_REMOTE_CODE must be False")
    for name in ("config.json", "tokenizer_config.json"):  # step 14
        path = local_dir / name
        if path.is_file() and "auto_map" in json.loads(path.read_text(encoding="utf-8")):
            issues.append(
                f"remote-code: {name} carries auto_map (custom modeling code) — "
                "remote code requires separate security review; refused"
            )
    return issues, local


def load_approved_base(
    snapshot_record: dict[str, Any],
    candidate_record: dict[str, Any],
    local_dir: Path | str,
    precision: str,
    adapters: dict[str, ArchitectureAdapter] | None = None,
    *,
    terms_record: dict[str, Any],
    now: str,
) -> tuple[Any, Any, TrackAProof]:
    """The Track A gate. Returns ``(model, tokenizer, TrackAProof)``.

    ``now`` is a supplied RFC3339 timestamp, required — approval expiry is
    checked against the caller's clock, never an implicit one, so a run
    receipt can bind to the exact instant the gate was evaluated.
    Any failure raises :class:`TrackAViolation` with the full issue list.
    """
    registry = ADAPTERS if adapters is None else adapters
    local_dir = Path(local_dir)

    # ── Stage 1: records (steps 1-6, 8) ───────────────────────────────
    family = candidate_record.get("architectureFamily")
    adapter: ArchitectureAdapter | None
    issues: list[str] = []
    try:
        adapter = adapter_for(family, registry)  # step 5
    except UnreviewedArchitecture as exc:
        adapter = None
        issues.append(f"architecture-unreviewed: {exc.args[0]}")
    issues += _record_issues(candidate_record, snapshot_record, terms_record, now, adapter)
    if issues or adapter is None:
        raise TrackAViolation(issues)

    # ── Stage 2: local bytes (steps 7, 12, 13, 14) ────────────────────
    issues, local = _bytes_issues(adapter, local_dir, snapshot_record)
    if issues:
        raise TrackAViolation(issues)

    # ── Stage 3: load + proof of base initialization (9, 10, 11) ─────
    try:
        tokenizer = adapter.load_tokenizer(local_dir)  # step 9
        model = adapter.load_model(local_dir, precision)  # step 10
    except AdapterRefusal as exc:
        raise TrackAViolation(exc.issues) from None

    issues = adapter.validate_context_length(model, int(candidate_record["contextLength"]))
    fingerprint = adapter.weight_fingerprint(model)  # step 11a
    reference = snapshot_record.get("weightFingerprint")
    if reference is not None and reference != fingerprint:
        issues.append(
            f"weight-fingerprint: loaded fingerprint {fingerprint} does not match "
            f"the snapshot's recorded reference {reference}"
        )
    issues += base_initialization_issues(model, local_dir)  # step 11b
    if issues:
        raise TrackAViolation(issues)

    proof = TrackAProof(
        base_candidate_id=str(candidate_record["candidateId"]),
        immutable_revision=str(candidate_record["immutableRevision"]),
        weights_digest=str(local["weightsDigest"]),
        tokenizer_digest=str(local["tokenizerDigest"]),
        config_digest=str(local["configDigest"]),
        weight_fingerprint=fingerprint,
        verified_at=now,
    )
    return model, tokenizer, proof
