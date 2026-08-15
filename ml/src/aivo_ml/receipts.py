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

#: Twin of educore-production.ts TRAINING_STAGE_KINDS — restated exactly.
#: Closed; adding a stage kind is a reviewed contract change.
TRAINING_STAGE_KINDS = (
    "continued_pretraining",
    "tutor_sft",
    "tool_use_sft",
    "accessibility_sft",
    "safety_abstention_sft",
    "preference_dpo",
    "distillation",
    "evaluation_export",
    "quantization",
    "bundle_export",
)

#: Twin of educore-production.ts STAGE_OUTCOMES.
STAGE_OUTCOMES = ("completed", "failed", "cancelled")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
)
_KEY_ENV_RE = re.compile(r"^AIVO_TRAINING_RECEIPT_KEY_V(\d+)$")
_GIT_SHA_RE = re.compile(r"^[0-9a-f]{40}$")


def canonicalize(payload: Any) -> str:
    """Key-order-independent JSON, so a re-serialized receipt still verifies."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def payload_sha256(payload: Any) -> str:
    return hashlib.sha256(canonicalize(payload).encode("utf-8")).hexdigest()


def _mac(key: str, signer: str, signed_at: str, digest: str) -> str:
    """The shared MAC: signer and time are INSIDE it, so a receipt cannot
    be re-attributed or re-dated without the key."""
    message = f"{signer}\n{signed_at}\n{digest}".encode()
    return hmac.new(key.encode("utf-8"), message, hashlib.sha256).hexdigest()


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
    #: The GPU execution profile the run actually used (SIGNED — part of
    #: the receipt payload, so it cannot be edited after signing). The
    #: default is honest for every receipt that predates the field: absent
    #: means the CPU pipeline-proof path. "cpu-proof" receipts can register
    #: offline/shadow rungs but can never justify staging or beyond
    #: (EduCore production Phase 18; enforced in model-serving-svc
    #: routes/deployments.py). Real values come from
    #: gpu.device_plan.to_receipt_fields() on GPU hosts.
    gpu_profile: str = "cpu-proof"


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
    mac = _mac(key, signer, when, digest)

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

    expected_mac = _mac(key, signature.signer, signature.signed_at, signature.payload_sha256)
    if not hmac.compare_digest(expected_mac, signature.signature or ""):
        issues.append("signature-mismatch")
    return issues


# ── Stage receipts (EduCore Production, Phases 9-10) ──────────────────
#
# Python twin of `AivoTrainingStageReceipt` in
# `@aivo/aivo-intelligence-contracts` (src/educore-production.ts): the
# receipt for ONE stage of a production campaign. The terminal campaign
# receipt chains these; a stage without a receipt did not happen.
#
# CPU-proof status (honest): stdlib-only, fully exercised by tests on
# CPU with synthetic digests; no production campaign has emitted one.


@dataclass
class StageReceipt:
    """One stage of a production campaign — twin of AivoTrainingStageReceipt.

    `output_artifact_digest` is present iff the outcome is `completed`;
    `input_artifact_digest` is absent only for the first stage of a
    campaign; `failure_reason` is required iff the outcome is `failed`.
    Those invariants are enforced by :func:`validate_stage_receipt`, not
    merely documented.
    """

    receipt_id: str
    campaign_id: str
    #: Position in the campaign's stage plan, 1-based.
    stage_index: int
    stage_kind: str
    config_digest: str
    code_sha: str
    gpu_profile_id: str
    precision: str
    token_count: int
    step_count: int
    outcome: str
    started_at: str
    finished_at: str
    dataset_manifest_digests: list[str] = field(default_factory=list)
    input_artifact_digest: str | None = None
    output_artifact_digest: str | None = None
    checkpoint_digest: str | None = None
    failure_reason: str | None = None
    signature: ReceiptSignature | None = None

    def payload(self) -> dict[str, Any]:
        """The signed portion — everything except the signature block."""
        return {
            "receiptId": self.receipt_id,
            "campaignId": self.campaign_id,
            "stageIndex": self.stage_index,
            "stageKind": self.stage_kind,
            "inputArtifactDigest": self.input_artifact_digest,
            "outputArtifactDigest": self.output_artifact_digest,
            "datasetManifestDigests": list(self.dataset_manifest_digests),
            "configDigest": self.config_digest,
            "codeSha": self.code_sha,
            "gpuProfileId": self.gpu_profile_id,
            "precision": self.precision,
            "tokenCount": self.token_count,
            "stepCount": self.step_count,
            "checkpointDigest": self.checkpoint_digest,
            "outcome": self.outcome,
            "failureReason": self.failure_reason,
            "startedAt": self.started_at,
            "finishedAt": self.finished_at,
        }

    def digest(self) -> str:
        """Content address: ``"sha256:" + sha256(canonical sorted JSON)``."""
        return "sha256:" + payload_sha256(self.payload())

    def to_dict(self) -> dict[str, Any]:
        out = self.payload()
        out["receiptDigest"] = self.digest()
        out["signature"] = asdict(self.signature) if self.signature else None
        return out

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> StageReceipt:
        sig = raw.get("signature")
        return cls(
            receipt_id=raw.get("receiptId", ""),
            campaign_id=raw.get("campaignId", ""),
            stage_index=raw.get("stageIndex", 0),
            stage_kind=raw.get("stageKind", ""),
            input_artifact_digest=raw.get("inputArtifactDigest"),
            output_artifact_digest=raw.get("outputArtifactDigest"),
            dataset_manifest_digests=list(raw.get("datasetManifestDigests") or []),
            config_digest=raw.get("configDigest", ""),
            code_sha=raw.get("codeSha", ""),
            gpu_profile_id=raw.get("gpuProfileId", ""),
            precision=raw.get("precision", ""),
            token_count=raw.get("tokenCount", 0),
            step_count=raw.get("stepCount", 0),
            checkpoint_digest=raw.get("checkpointDigest"),
            outcome=raw.get("outcome", ""),
            failure_reason=raw.get("failureReason"),
            started_at=raw.get("startedAt", ""),
            finished_at=raw.get("finishedAt", ""),
            signature=ReceiptSignature(**sig) if sig else None,
        )


def validate_stage_receipt(receipt: StageReceipt) -> list[str]:
    """Every structural problem at once (issue-list convention)."""
    # Lazy import from the sibling twin module would be circular-free, but
    # the profile/precision vocabularies already live in aivo_ml.recipes
    # (stdlib-only) — import here keeps this module importable first.
    from aivo_ml.recipes import GPU_PROFILE_IDS, PRECISION_MODES

    issues: list[str] = []
    if not receipt.receipt_id.strip():
        issues.append("missing:receiptId")
    if not receipt.campaign_id.strip():
        issues.append("missing:campaignId")
    if not isinstance(receipt.stage_index, int) or receipt.stage_index < 1:
        issues.append(f"invalid:stageIndex:{receipt.stage_index!r}")
    if receipt.stage_kind not in TRAINING_STAGE_KINDS:
        issues.append(f"invalid:stageKind:{receipt.stage_kind!r}")
    if not _DIGEST_RE.match(receipt.config_digest or ""):
        issues.append("invalid:configDigest")
    if not _GIT_SHA_RE.match(receipt.code_sha or ""):
        issues.append("invalid:codeSha")
    if receipt.gpu_profile_id not in GPU_PROFILE_IDS:
        issues.append(f"invalid:gpuProfileId:{receipt.gpu_profile_id!r}")
    if receipt.precision not in PRECISION_MODES:
        issues.append(f"invalid:precision:{receipt.precision!r}")
    for name, count in (("tokenCount", receipt.token_count), ("stepCount", receipt.step_count)):
        if not isinstance(count, int) or count < 0:
            issues.append(f"invalid:{name}:{count!r}")
    for digest in receipt.dataset_manifest_digests:
        if not _DIGEST_RE.match(digest or ""):
            issues.append(f"invalid:datasetManifestDigest:{digest!r}")
    for name, optional in (
        ("inputArtifactDigest", receipt.input_artifact_digest),
        ("outputArtifactDigest", receipt.output_artifact_digest),
        ("checkpointDigest", receipt.checkpoint_digest),
    ):
        if optional is not None and not _DIGEST_RE.match(optional):
            issues.append(f"invalid:{name}")

    if receipt.outcome not in STAGE_OUTCOMES:
        issues.append(f"invalid:outcome:{receipt.outcome!r}")
    else:
        # outputArtifactDigest present IFF completed (contract comment).
        if receipt.outcome == "completed" and receipt.output_artifact_digest is None:
            issues.append("completed-stage-without-outputArtifactDigest")
        if receipt.outcome != "completed" and receipt.output_artifact_digest is not None:
            issues.append(f"outputArtifactDigest-on-{receipt.outcome}-stage")
        if receipt.outcome == "failed" and not (receipt.failure_reason or "").strip():
            issues.append("stage-failed-without-reason")
        if receipt.outcome == "completed" and receipt.failure_reason is not None:
            issues.append("failure-reason-on-completed-stage")

    for name, timestamp in (("startedAt", receipt.started_at), ("finishedAt", receipt.finished_at)):
        if not _RFC3339_RE.match(timestamp or ""):
            issues.append(f"invalid:{name}")
    return issues


def sign_stage_receipt(
    receipt: StageReceipt,
    signer: str,
    keyring: SigningKeyring | None = None,
    signed_at: str | None = None,
) -> StageReceipt:
    """Sign a stage receipt. FAILS CLOSED when no key is configured.

    Unlike :func:`sign_receipt`, a `failed` or `cancelled` stage receipt
    IS signable: the signature attests that the record is authentic, not
    that the stage succeeded — a campaign's honest failure record is
    evidence worth protecting. What is refused is a structurally invalid
    receipt (e.g. `completed` without an output digest): signing it would
    launder a malformed claim.
    """
    ring = keyring if keyring is not None else keyring_from_env()
    if ring is None:
        raise SigningUnavailable(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; refusing to emit an "
            "unsigned stage receipt"
        )
    issues = validate_stage_receipt(receipt)
    if issues:
        raise SigningUnavailable(
            "refusing to sign a malformed stage receipt: " + "; ".join(issues)
        )

    when = signed_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    digest = payload_sha256(receipt.payload())
    receipt.signature = ReceiptSignature(
        alg="hmac-sha256",
        key_version=ring.active_version,
        signer=signer,
        signed_at=when,
        payload_sha256=digest,
        signature=_mac(ring.keys[ring.active_version], signer, when, digest),
    )
    return receipt


def verify_stage_receipt(
    receipt: StageReceipt, keyring: SigningKeyring | None = None
) -> list[str]:
    """Every problem with a stage receipt (issue-list convention).

    Empty list = structurally valid AND signed by a key we hold. The
    signature checks mirror :func:`verify_receipt` exactly.
    """
    issues = validate_stage_receipt(receipt)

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
        issues.append("payload-digest-mismatch")

    ring = keyring if keyring is not None else keyring_from_env()
    if ring is None:
        issues.append("verification-key-unavailable")
        return issues
    key = ring.keys.get(signature.key_version)
    if key is None:
        issues.append(f"unknown-key-version:{signature.key_version}")
        return issues
    expected_mac = _mac(key, signature.signer, signature.signed_at, signature.payload_sha256)
    if not hmac.compare_digest(expected_mac, signature.signature or ""):
        issues.append("signature-mismatch")
    return issues


def validate_stage_chain(receipts: list[StageReceipt]) -> list[str]:
    """Issue-list validation of a campaign's stage-receipt chain.

    A completable campaign is a chain where: stage indexes are contiguous
    from 1 with no gaps or duplicates, every receipt names the same
    campaign, each stage's `input_artifact_digest` equals the previous
    stage's `output_artifact_digest` (only the FIRST stage may omit its
    input), and every stage completed. Anything else is reported; nothing
    is inferred or repaired.
    """
    issues: list[str] = []
    if not receipts:
        return ["empty-stage-chain"]

    campaigns = {r.campaign_id for r in receipts}
    if len(campaigns) > 1:
        issues.append(f"mixed-campaign-ids:{sorted(campaigns)}")

    ordered = sorted(receipts, key=lambda r: r.stage_index)
    seen: set[int] = set()
    for receipt in ordered:
        for issue in validate_stage_receipt(receipt):
            issues.append(f"stage[{receipt.stage_index}]:{issue}")
        if receipt.stage_index in seen:
            issues.append(f"duplicate-stageIndex:{receipt.stage_index}")
        seen.add(receipt.stage_index)

    expected = list(range(1, len(ordered) + 1))
    actual = [r.stage_index for r in ordered]
    if actual != expected:
        missing = sorted(set(expected) - set(actual))
        if missing:
            issues.append(f"stage-chain-gap:missing-indexes:{missing}")
        if actual and actual[0] != 1:
            issues.append(f"stage-chain-must-start-at-1:starts-at-{actual[0]}")

    previous: StageReceipt | None = None
    for receipt in ordered:
        # Only the first stage may omit its input (a first stage that DOES
        # name one — e.g. an approved base artifact — is fine).
        if previous is not None:
            if receipt.input_artifact_digest is None:
                issues.append(
                    f"stage[{receipt.stage_index}]:missing-inputArtifactDigest — "
                    "only the first stage may omit its input"
                )
            elif receipt.input_artifact_digest != previous.output_artifact_digest:
                issues.append(
                    f"stage[{receipt.stage_index}]:input-does-not-match-previous-output:"
                    f"{receipt.input_artifact_digest} != {previous.output_artifact_digest}"
                )
        if receipt.outcome != "completed":
            issues.append(
                f"stage[{receipt.stage_index}]:not-completed:{receipt.outcome} — "
                "a completable campaign has no failed or cancelled stages"
            )
        previous = receipt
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
