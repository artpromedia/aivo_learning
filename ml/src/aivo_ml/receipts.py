"""Training receipts (Workstream A8, GL-A8-7).

The problem this exists to solve is not technical, it is evidentiary.

Every other part of the model plane already fails closed: model-serving
refuses a binding without a matching scorecard, refuses canary/production
without real-data evaluation and a rollback target, and enforces the
offline→shadow→staging→canary→production ladder. But all of that trusts
one upstream claim it had no way to check — that the artifact being
registered is a model that was actually TRAINED, on text we were actually
licensed to use.

A training receipt is that missing evidence. It binds an artifact digest
to the exact inputs that produced it:

  * the corpus manifest digest (which licensed text),
  * the dedup and contamination report digests (which controls ran),
  * the tokenizer digest (which vocabulary),
  * the training config digest (which architecture and schedule),

and it carries the run's HONEST STATUS. A run that was never started, or
that crashed, produces a receipt saying so — :func:`verify_receipt`
rejects it, and the promotion gate refuses the artifact. There is no code
path that emits a `completed` receipt for a run that did not complete;
the status is written by the training loop from its own outcome.

Signing mirrors `packages/security/src/receipt-signing.ts`: HMAC-SHA256
over (signer ‖ signed_at ‖ canonical payload hash) with a versioned
rotatable keyring, the signature block's own fields covered by the MAC,
and signing that FAILS CLOSED — no key means no signature, never an
unsigned receipt passed off as signed.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from typing import Any

#: Run outcomes. Only `completed` can back a promotion.
RUN_STATUSES = ("not-started", "running", "failed", "aborted", "completed")

#: Which charter track produced the artifact.
TRACKS = ("track-a", "track-b")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
)
_KEY_ENV_RE = re.compile(r"^AIVO_TRAINING_RECEIPT_KEY_V(\d+)$")


def canonicalize(payload: Any) -> str:
    """Key-order-independent JSON, so a re-serialized receipt still verifies."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def payload_sha256(payload: Any) -> str:
    return hashlib.sha256(canonicalize(payload).encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class SigningKeyring:
    keys: dict[int, str]
    active_version: int


def keyring_from_env(env: dict[str, str] | None = None) -> SigningKeyring | None:
    """Load AIVO_TRAINING_RECEIPT_KEY_V<N>. None when no key is configured."""
    source = env if env is not None else dict(os.environ)
    keys: dict[int, str] = {}
    for name, value in source.items():
        match = _KEY_ENV_RE.match(name)
        if match and value:
            keys[int(match.group(1))] = value
    if not keys:
        return None
    return SigningKeyring(keys=keys, active_version=max(keys))


@dataclass(frozen=True)
class ReceiptSignature:
    alg: str
    key_version: int
    signer: str
    signed_at: str
    payload_sha256: str
    signature: str


@dataclass
class TrainingInputs:
    """Everything that determined the artifact. All content-addressed."""

    corpus_manifest_digest: str
    tokenizer_digest: str
    config_digest: str
    dedup_report_digest: str | None = None
    contamination_report_digest: str | None = None
    #: The corpus's honest data origin (real / synthetic / mixed).
    data_origin: str = "synthetic"
    #: Base checkpoint for Track A adaptation; None for Track B from-scratch.
    base_model: str | None = None
    base_model_license: str | None = None


@dataclass
class TrainingRun:
    """What the training loop actually did — written by the loop itself."""

    status: str
    started_at: str | None = None
    finished_at: str | None = None
    steps_completed: int = 0
    steps_planned: int = 0
    tokens_seen: int = 0
    final_loss: float | None = None
    #: Set when status is `failed`/`aborted`. Never blank on a failure.
    failure_reason: str | None = None
    #: World size the run actually used, for reproducibility.
    world_size: int = 1


@dataclass
class TrainingReceipt:
    """The signed record binding an artifact to what produced it."""

    model_id: str
    model_version: str
    track: str
    #: `sha256:<hex>` of the emitted weights.
    artifact_digest: str
    inputs: TrainingInputs
    run: TrainingRun
    signature: ReceiptSignature | None = None
    notes: str = ""

    # ── Payload / signing ─────────────────────────────────────────────

    def payload(self) -> dict[str, Any]:
        """The signed portion — everything except the signature block."""
        return {
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "track": self.track,
            "artifactDigest": self.artifact_digest,
            "inputs": asdict(self.inputs),
            "run": asdict(self.run),
            "notes": self.notes,
        }

    def to_dict(self) -> dict[str, Any]:
        out = self.payload()
        out["signature"] = asdict(self.signature) if self.signature else None
        return out

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> TrainingReceipt:
        sig = raw.get("signature")
        return cls(
            model_id=raw.get("modelId", ""),
            model_version=raw.get("modelVersion", ""),
            track=raw.get("track", ""),
            artifact_digest=raw.get("artifactDigest", ""),
            inputs=TrainingInputs(**raw.get("inputs", {})),
            run=TrainingRun(**raw.get("run", {})),
            notes=raw.get("notes", ""),
            signature=ReceiptSignature(**sig) if sig else None,
        )


class SigningUnavailable(RuntimeError):
    """No signing key. Raised rather than emitting an unsigned receipt."""


def sign_receipt(
    receipt: TrainingReceipt,
    signer: str,
    keyring: SigningKeyring | None = None,
    signed_at: str | None = None,
) -> TrainingReceipt:
    """Sign a receipt. FAILS CLOSED when no key is configured.

    Refuses to sign a run that did not complete: a signature is an
    assertion that this artifact came from this corpus, and there is no
    such artifact until the run finished. A `failed` run's receipt is still
    worth keeping as a record — it just does not get a signature that would
    let it pass the promotion gate.
    """
    ring = keyring if keyring is not None else keyring_from_env()
    if ring is None:
        raise SigningUnavailable(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; refusing to emit an "
            "unsigned training receipt"
        )
    if receipt.run.status != "completed":
        raise SigningUnavailable(
            f"refusing to sign a receipt for a run with status "
            f"'{receipt.run.status}' — only a completed run produces an artifact"
        )

    when = signed_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    digest = payload_sha256(receipt.payload())
    key = ring.keys[ring.active_version]
    # Signer and time are inside the MAC, so a receipt cannot be
    # re-attributed or re-dated without the key.
    message = f"{signer}\n{when}\n{digest}".encode()
    mac = hmac.new(key.encode("utf-8"), message, hashlib.sha256).hexdigest()

    receipt.signature = ReceiptSignature(
        alg="hmac-sha256",
        key_version=ring.active_version,
        signer=signer,
        signed_at=when,
        payload_sha256=digest,
        signature=mac,
    )
    return receipt


def verify_receipt(
    receipt: TrainingReceipt, keyring: SigningKeyring | None = None
) -> list[str]:
    """Every problem with a receipt (issue-list convention).

    An empty list means: well-formed, internally consistent, from a
    completed run, and signed by a key we hold.
    """
    issues: list[str] = []

    if not receipt.model_id.strip():
        issues.append("missing:modelId")
    if not receipt.model_version.strip():
        issues.append("missing:modelVersion")
    if receipt.track not in TRACKS:
        issues.append(f"invalid:track:{receipt.track!r}")
    if not _DIGEST_RE.match(receipt.artifact_digest or ""):
        issues.append("invalid:artifactDigest")

    inputs = receipt.inputs
    for name, value in (
        ("corpusManifestDigest", inputs.corpus_manifest_digest),
        ("tokenizerDigest", inputs.tokenizer_digest),
        ("configDigest", inputs.config_digest),
    ):
        if not _DIGEST_RE.match(value or ""):
            issues.append(f"invalid:inputs.{name}")
    for name, optional in (
        ("dedupReportDigest", inputs.dedup_report_digest),
        ("contaminationReportDigest", inputs.contamination_report_digest),
    ):
        if optional is not None and not _DIGEST_RE.match(optional):
            issues.append(f"invalid:inputs.{name}")
    # Track A adapts a base checkpoint, and that base has its own license.
    # Omitting it would put an unlicensed model behind a licensed corpus.
    if receipt.track == "track-a":
        if not (inputs.base_model or "").strip():
            issues.append("track-a:missing:inputs.baseModel")
        if not (inputs.base_model_license or "").strip():
            issues.append("track-a:missing:inputs.baseModelLicense")

    run = receipt.run
    if run.status not in RUN_STATUSES:
        issues.append(f"invalid:run.status:{run.status!r}")
    elif run.status != "completed":
        issues.append(f"run-not-completed:{run.status}")
    if run.status in {"failed", "aborted"} and not (run.failure_reason or "").strip():
        issues.append("run-failed-without-reason")
    for name, timestamp in (("startedAt", run.started_at), ("finishedAt", run.finished_at)):
        if timestamp is not None and not _RFC3339_RE.match(timestamp):
            issues.append(f"invalid:run.{name}")
    if run.status == "completed":
        if run.steps_completed <= 0:
            issues.append("completed-run-with-no-steps")
        if run.steps_planned and run.steps_completed < run.steps_planned:
            # A run that stopped early is not a completed run.
            issues.append(
                f"completed-run-short-of-plan:{run.steps_completed}/{run.steps_planned}"
            )
        if run.finished_at is None:
            issues.append("completed-run-without-finishedAt")

    signature = receipt.signature
    if signature is None:
        issues.append("missing:signature")
        return issues
    if signature.alg != "hmac-sha256":
        issues.append(f"unsupported:signature.alg:{signature.alg!r}")
    if not (signature.signer or "").strip():
        issues.append("missing:signature.signer")
    if not _RFC3339_RE.match(signature.signed_at or ""):
        issues.append("invalid:signature.signedAt")

    expected_digest = payload_sha256(receipt.payload())
    if signature.payload_sha256 != expected_digest:
        # The receipt body changed after signing.
        issues.append("payload-digest-mismatch")

    ring = keyring if keyring is not None else keyring_from_env()
    if ring is None:
        issues.append("verification-key-unavailable")
        return issues
    key = ring.keys.get(signature.key_version)
    if key is None:
        issues.append(f"unknown-key-version:{signature.key_version}")
        return issues

    message = f"{signature.signer}\n{signature.signed_at}\n{signature.payload_sha256}".encode()
    expected_mac = hmac.new(key.encode("utf-8"), message, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_mac, signature.signature or ""):
        issues.append("signature-mismatch")
    return issues


@dataclass
class PromotionDecision:
    """Whether an artifact may be registered at a stage, and why not."""

    allowed: bool
    stage: str
    blockers: list[str] = field(default_factory=list)


#: Stages that carry real traffic — the ones with the strictest evidence bar.
TRAFFIC_STAGES = ("canary", "production")


def evaluate_promotion(
    receipt: TrainingReceipt,
    stage: str,
    keyring: SigningKeyring | None = None,
) -> PromotionDecision:
    """The fail-closed gate model-serving consults before registering.

    `offline` and `shadow` accept a valid receipt: that is where a model
    that has not yet earned trust is supposed to live. `staging` and above
    additionally require that the corpus was REAL — invariant 19, enforced
    here at the point where a synthetic-corpus model would otherwise start
    accumulating a track record that looks like evidence.

    Traffic stages additionally require the contamination scan to have run.
    Without it, the scorecard that justifies the promotion may be measuring
    memorization of its own answer key.
    """
    blockers = verify_receipt(receipt, keyring)

    if stage not in ("offline", "shadow", "staging", "canary", "production"):
        blockers.append(f"unknown-stage:{stage}")
        return PromotionDecision(False, stage, blockers)

    if stage in ("staging", *TRAFFIC_STAGES) and receipt.inputs.data_origin != "real":
        blockers.append(f"corpus-data-origin-not-real:{receipt.inputs.data_origin}")

    if stage in TRAFFIC_STAGES and receipt.inputs.contamination_report_digest is None:
        blockers.append("no-contamination-scan-for-traffic-stage")

    return PromotionDecision(not blockers, stage, blockers)
