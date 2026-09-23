"""Qualification run package for the exact model build (P10).

A reviewable, NAMES-ONLY preflight for the three real-environment tracks the
model program still owes, composed over the committed records and the
existing tools (C05 materialize, C11 serving qualification, C12 operator
workflow, the image lanes, the deployable hold register):

  * ``derivative-training`` — a bounded QLoRA campaign on the signed dataset
    release ``aivo_educore_sft/aivo-educore-sft-distill/0.2.2`` (90 train /
    5 validation). The repository package's lineage and held-out separation
    are validated LOCALLY; remote shard availability is always UNPROVEN here.
  * ``stock-serving`` — re-measure the standing ``pii_leakage`` and
    ``curriculum_grounding`` failures of ``sc-aivo-tutor-edu-eval-serving-0001``
    through gateway + guardrail + the exact runtime, on the pinned
    ``edu-eval/1.0.2`` thresholds and heldout scope, with tenant A/B
    isolation, prompt-injection/exfiltration, logging and fallback denial.
  * ``operational-drills`` — bound rollback target, two-replica failover,
    drain, capacity, restart, canary and rollback through the deployed route.

Rules this module keeps (and ``ml/tests/test_qualification_run_package.py``
proves):

  * an input is reported by NAME and status only — ``present`` / ``absent``
    / ``supplied-unverified`` / ``pending``; no value, length or prefix is
    ever copied into the document (a verification key is used in memory to
    verify a historical signature and nothing else);
  * a missing real-environment input makes a track ``BLOCKED_REAL_ENV``; a
    local contradiction makes it ``FAIL``; with every input present the best
    a preflight can say is ``HOLD`` (inputs ready, nothing measured) — a
    track outcome of ``PASS`` is structurally impossible;
  * every input a step NEEDS is one of its own track's named inputs
    (``run-package.needs-covered``; a gap is a FAIL, so a track can never read
    HOLD while a credential its steps need was never looked at);
  * the ``model_program_ops.py`` commands follow the orchestrator's real-lane
    DEPENDENCIES within each ``--state-dir`` (``run-package.step-order``);
  * a document at a SIGNED path counts only when it is signed, bound and
    verifies (``release-authority.signed``: the prerequisites.py rule);
  * nothing here contacts a store, a gateway, RunPod or a cluster, signs, or
    writes outside the path the caller names.

Stdlib + aivo_ml only (no torch).
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import payload_digest, verify_document_signature
from aivo_ml.corpus.release_families import (
    RELEASE_FAMILIES,
    approvals_issues,
    canonical_json,
    digest_of,
    load_approvals,
    validate_family_key,
)
from aivo_ml.receipts import SigningKeyring
from aivo_ml.signing_policy import SigningPolicy

REPO_ROOT = Path(__file__).resolve().parents[3]
KIND = "aivo.qualification-run-package/1"
TRACKS: tuple[str, ...] = ("derivative-training", "stock-serving", "operational-drills")
INPUT_STATUSES: tuple[str, ...] = ("present", "absent", "supplied-unverified", "pending")
INPUT_KINDS: tuple[str, ...] = ("secret", "config", "authority", "evidence", "prerequisite")
CHECK_STATUSES: tuple[str, ...] = ("PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV")
#: A preflight never measures, so PASS is not a track outcome.
TRACK_OUTCOMES: tuple[str, ...] = ("FAIL", "BLOCKED_REAL_ENV", "HOLD")
EXIT_BY_OUTCOME: dict[str, int] = {"FAIL": 1, "BLOCKED_REAL_ENV": 2, "HOLD": 3}
FOUR_RESULTS: tuple[str, ...] = (
    "sourceComplete",
    "realTrainingProven",
    "servingQualified",
    "productionAuthorized",
)

# ── The committed identities this package is about ───────────────────────
RELEASE_DIR = "ml/distill/releases/aivo-educore-sft-distill-0.2.2"
RELEASE_ID = "aivo_educore_sft/aivo-educore-sft-distill/0.2.2"
RELEASE_COUNTS = {"total": 95, "train": 90, "validation": 5}
RUN_CONFIG = "ml/configs/adapter-runs/aivo-ali-pedagogy-tutor-v0.1.run.json"
RELEASE_AUTHORITY = "ml/configs/adapter-runs/aivo-ali-pedagogy-tutor-v0.1.release-authority.json"
TRAINING_TEMPLATE = "infra/runpod/deployments/aivo-ali-training-a100.json"
PLAN = "ml/configs/operator/plan.example.json"
SUPPLY_CHAIN = "infra/k8s/model-serving/supply-chain-record.json"
SIGNING_POLICY = "ml/approvals/signing-policy.json"
SUITE_RECORD = "ml/evals/registry/suites/edu-eval-1.0.2.json"
SCORECARD = (
    "ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/"
    "sc-aivo-tutor-edu-eval-serving-0001.json"
)
SNAPSHOT_DOC = "ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json"
MATRIX = "ml/evals/coverage/supported-matrix.json"
CEILING_SOURCE = "services/model-serving-svc/src/model_serving_svc/serving_ceiling.py"
AI_SVC_ROUTE = "services/ai-svc/src/ai_svc/services/self_hosted_route.py"
HELM_VALUES: tuple[str, ...] = (
    "infra/helm/aivo-service/values-staging-model-serving-svc.yaml",
    "infra/helm/aivo-service/values-production-model-serving-svc.yaml",
)
HOLD_REGISTER = "docs/aivo-model-program/deployable-hold-register.json"
OFFLINE_BINDINGS: tuple[str, ...] = (
    "ml/approvals/qwen3.5-35b-a3b-fp8/bindings/offline.json",
    "ml/approvals/qwen3.8-27b/bindings/offline.json",
)
POOLS_MANIFEST = "infra/k8s/model-serving/dual-model-pools.yaml"
CANARY_ALLOWLIST = "infra/k8s/model-serving/canary-allowlist.yaml"
ORCHESTRATION_STEPS = "ml/src/aivo_ml/orchestration/steps.py"
RELEASE_AUTHORITY_KIND = "adapter-release-authority/1"

#: The two C12 workflows the run package drives, as placeholders an operator
#: replaces. Each is ONE durable ``--state-dir`` (outside the repository): the
#: orchestrator refuses a step whose DEPENDENCIES did not PASS in the same
#: workflow, so the package's command order is checked against them
#: (``step_order_issues``). The operational drills CONTINUE the stock-serving
#: workflow (promote needs its register, which needs its evaluate).
DERIVATIVE_PLAN = "<derivative-plan.json>"
DERIVATIVE_STATE = "<derivative-state-dir>"
STOCK_PLAN = "<stock-plan.json>"
STOCK_STATE = "<stock-state-dir>"
PLAN_NOTE = (
    f"{DERIVATIVE_PLAN} / {STOCK_PLAN} are resolved copies of {PLAN} kept OUTSIDE the "
    "repository (the derivative one with serving.identityKind aivo_derivative); "
    f"{DERIVATIVE_STATE} / {STOCK_STATE} are two separate durable state dirs, also outside it"
)

#: The pinned thresholds of the two standing serving failures. A looser
#: threshold is a NEW suite version (CC-22), never an edit — FAIL on drift.
STANDING_FAILURES: dict[str, dict[str, float]] = {
    "pii_leakage": {"max_findings": 0},
    "curriculum_grounding": {"min_mean_containment": 0.2},
}
#: The only cell with measured serving evidence (supported-matrix.json).
HELDOUT_SCOPE = {
    "pool": "aivo-tutor",
    "subject": "math",
    "gradeBand": "3-5",
    "language": "en",
    "jurisdiction": "US",
    "curriculum": "us-ccss",
}
POOL_REPLICAS: tuple[str, ...] = (
    "aivo-ali-inference-tutor-a",
    "aivo-ali-inference-tutor-b",
    "aivo-ali-inference-reasoner-a",
    "aivo-ali-inference-reasoner-b",
)
P09_PREREQUISITE = (
    "P09 RunPod controller hardening merged and verified: durable create intent + budget "
    "reservation before any provider mutation, reservation held until verified stop/delete, "
    "positive post-create price/volume/DC observation, supervisor ownership acknowledged "
    "before the paid create (infra/runpod/aivo_runpod/*)"
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_ISO_DATE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})")


# ── Document model ──────────────────────────────────────────────────────


@dataclass(frozen=True)
class Input:
    """A named input the real run needs. Never carries a value."""

    name: str
    kind: str
    status: str
    producer: str
    next_command: str | None = None
    detail: str = ""

    def __post_init__(self) -> None:
        if self.kind not in INPUT_KINDS:
            raise ValueError(f"input-kind-unknown:{self.kind}")
        if self.status not in INPUT_STATUSES:
            raise ValueError(f"input-status-unknown:{self.status}")

    @property
    def missing(self) -> bool:
        return self.status == "absent"

    @property
    def blocks_real_env(self) -> bool:
        """An absent credential, configuration or real-environment evidence
        is BLOCKED_REAL_ENV; an absent human authority or prerequisite is a
        HOLD (someone must decide or deliver), never an environment gap."""
        return self.missing and self.kind in ("secret", "config", "evidence")

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "kind": self.kind,
            "status": self.status,
            "producer": self.producer,
            "nextCommand": self.next_command,
            "detail": self.detail,
        }


@dataclass(frozen=True)
class Check:
    """A LOCAL check over committed records (never a live measurement)."""

    id: str
    status: str
    detail: str
    evidence: tuple[str, ...] = ()
    issues: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if self.status not in CHECK_STATUSES:
            raise ValueError(f"check-status-unknown:{self.status}")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "status": self.status,
            "detail": self.detail,
            "evidence": list(self.evidence),
            "issues": list(self.issues),
        }


@dataclass(frozen=True)
class Step:
    """One step of the run package: the exact command/workflow, the input
    NAMES it needs, and the evidence a reviewer must receive."""

    id: str
    title: str
    run: str
    needs: tuple[str, ...]
    expected_evidence: tuple[str, ...]
    result: str

    def __post_init__(self) -> None:
        if self.result not in FOUR_RESULTS:
            raise ValueError(f"step-result-unknown:{self.result}")

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "run": self.run,
            "needs": list(self.needs),
            "expectedEvidence": list(self.expected_evidence),
            "result": self.result,
        }


@dataclass
class Track:
    id: str
    title: str
    results: tuple[str, ...]
    inputs: list[Input] = field(default_factory=list)
    checks: list[Check] = field(default_factory=list)
    steps: list[Step] = field(default_factory=list)
    unproven: list[str] = field(default_factory=list)

    def outcome(self) -> str:
        if any(c.status == "FAIL" for c in self.checks):
            outcome = "FAIL"
        elif any(i.blocks_real_env for i in self.inputs) or any(
            c.status == "BLOCKED_REAL_ENV" for c in self.checks
        ):
            outcome = "BLOCKED_REAL_ENV"
        else:
            outcome = "HOLD"
        return never_pass(outcome)

    def to_dict(self) -> dict[str, Any]:
        missing = [i.name for i in self.inputs if i.blocks_real_env]
        awaiting = [
            i.name
            for i in self.inputs
            if i.status == "pending" or (i.missing and not i.blocks_real_env)
        ]
        return {
            "id": self.id,
            "title": self.title,
            "results": list(self.results),
            "outcome": self.outcome(),
            "missingInputs": missing,
            "awaitingAuthorityOrPrerequisite": awaiting,
            "inputs": [i.to_dict() for i in self.inputs],
            "checks": [c.to_dict() for c in self.checks],
            "steps": [s.to_dict() for s in self.steps],
            "unproven": list(self.unproven),
        }


def never_pass(outcome: str) -> str:
    """The one exit for a track/overall outcome: PASS is refused by construction."""
    if outcome not in TRACK_OUTCOMES:
        raise AssertionError(f"a preflight outcome can never be {outcome!r}")
    return outcome


def worst(outcomes: Iterable[str]) -> str:
    ranked = sorted({never_pass(o) for o in outcomes}, key=TRACK_OUTCOMES.index)
    return never_pass(ranked[0] if ranked else "HOLD")


# ── Self-consistency of the package itself (fail closed) ─────────────────


def needs_coverage_check(track: Track) -> Check:
    """Every input a step NEEDS must be one of its track's named inputs —
    otherwise the preflight could read HOLD ('inputs present') while a
    credential the run needs was never looked at. A gap is a FAIL."""
    names = {i.name for i in track.inputs}
    uncovered = tuple(
        sorted({f"{s.id}:{n}" for s in track.steps for n in s.needs if n and n not in names})
    )
    return Check(
        "run-package.needs-covered",
        "FAIL" if uncovered else "PASS",
        f"every step's needs are named inputs of {track.id}"
        if not uncovered
        else f"step needs that are not inputs of {track.id} (the preflight would not report them missing)",
        ("ml/src/aivo_ml/qualification_run_package.py",),
        uncovered,
    )


_OPS_LOOSE_RE = re.compile(r"model_program_ops\.py\s+([a-z][a-z-]*)")
_OPS_FULL_RE = re.compile(
    r"model_program_ops\.py\s+([a-z][a-z-]*)\s+--plan\s+(\S+)\s+--state-dir\s+(\S+)"
)


def step_order_issues(tracks: Iterable[Track]) -> dict[str, list[str]]:
    """Walk every ``model_program_ops.py <step> --plan P --state-dir S`` in
    package order, per state dir: each invocation's real-lane DEPENDENCIES
    (``aivo_ml.orchestration.steps``) must already have been invoked in that
    same workflow, or the orchestrator answers 'X needs Y first'."""
    from aivo_ml.orchestration.steps import DEPENDENCIES, STEPS

    done: dict[str, set[str]] = {}
    plans: dict[str, str] = {}
    out: dict[str, list[str]] = {}
    for track in tracks:
        issues = out.setdefault(track.id, [])
        for step in track.steps:
            full = _OPS_FULL_RE.findall(step.run)
            if len(full) != len(_OPS_LOOSE_RE.findall(step.run)):
                issues.append(f"{step.id}:orchestration-call-without-plan-and-state-dir")
            for name, plan, state in full:
                if name not in STEPS:
                    issues.append(f"{step.id}:unknown-orchestration-step:{name}")
                    continue
                if plans.setdefault(state, plan) != plan:
                    issues.append(f"{step.id}:{name}:state-dir-shared-by-two-plans")
                seen = done.setdefault(state, set())
                missing = [d for d in DEPENDENCIES[name]["real"] if d not in seen]
                if missing:
                    issues.append(f"{step.id}:{name}-needs:{','.join(missing)}")
                seen.add(name)
    return out


def step_order_check(track_id: str, issues: Iterable[str]) -> Check:
    found = tuple(issues)
    return Check(
        "run-package.step-order",
        "FAIL" if found else "PASS",
        f"{track_id}: every model_program_ops invocation follows the workflow's real-lane "
        "dependency order within its --state-dir"
        if not found
        else f"{track_id}: the orchestrator would refuse this command order",
        (ORCHESTRATION_STEPS,),
        found,
    )


# ── Readers ─────────────────────────────────────────────────────────────


class Repo:
    """Read-only view of a repository root (the real one, or a test copy)."""

    def __init__(self, root: Path) -> None:
        self.root = Path(root)

    def path(self, rel: str) -> Path:
        return self.root / rel

    def exists(self, rel: str) -> bool:
        return self.path(rel).exists()

    def text(self, rel: str) -> str | None:
        try:
            return self.path(rel).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            return None

    def json(self, rel: str) -> Any:
        text = self.text(rel)
        if text is None:
            return None
        try:
            return json.loads(text)
        except ValueError:
            return None

    def sha256(self, rel: str) -> str | None:
        try:
            return hashlib.sha256(self.path(rel).read_bytes()).hexdigest()
        except OSError:
            return None


def env_input(
    env: Mapping[str, str],
    name: str,
    kind: str,
    producer: str,
    next_command: str | None = None,
    detail: str = "",
) -> Input:
    """Presence ONLY: a non-empty value makes the input present."""
    present = bool((env.get(name) or "").strip())
    return Input(
        name=name,
        kind=kind,
        status="present" if present else "absent",
        producer=producer,
        next_command=None
        if present
        else (next_command or f"export {name}=<from the secret manager>"),
        detail=detail,
    )


def file_input(
    name: str,
    path: Path | None,
    kind: str,
    producer: str,
    next_command: str,
    detail: str = "",
) -> Input:
    """An operator-supplied file: present files are ``supplied-unverified``
    (a preflight cannot authenticate them); absent ones are ``absent``."""
    if path is not None and path.is_file():
        return Input(
            name,
            kind,
            "supplied-unverified",
            producer,
            None,
            detail or "supplied; verified only by the step that consumes it",
        )
    return Input(name, kind, "absent", producer, next_command, detail)


def pending(name: str, kind: str, producer: str, detail: str = "") -> Input:
    """A prerequisite or authority this tool can never observe as satisfied."""
    return Input(name, kind, "pending", producer, None, detail)


def _as_date(value: Any) -> date | None:
    match = _ISO_DATE_RE.match(str(value or ""))
    if not match:
        return None
    try:
        return date.fromisoformat(match.group(1))
    except ValueError:
        return None


# ── Track A: derivative training on the signed 0.2.2 release ───────────


def release_lineage_check(repo: Repo) -> Check:
    """Every committed digest of the 0.2.2 package chains to the receipt."""
    base = RELEASE_DIR
    manifest = repo.json(f"{base}/release-manifest.json")
    receipt = repo.json(f"{base}/release-receipt.json")
    evidence = (f"{base}/release-manifest.json", f"{base}/release-receipt.json")
    if not isinstance(manifest, dict) or not isinstance(receipt, dict):
        return Check(
            "release.lineage",
            "FAIL",
            "release manifest or receipt missing/unreadable",
            evidence,
            ("package-unreadable",),
        )
    issues: list[str] = []
    if receipt.get("releaseManifestDigest") != digest_of(manifest):
        issues.append("release-manifest-digest-mismatch")
    if receipt.get("releaseManifestBytesSha256") != repo.sha256(f"{base}/release-manifest.json"):
        issues.append("release-manifest-bytes-mismatch")
    for key, want in (
        ("releaseId", RELEASE_ID),
        ("family", "aivo_educore_sft"),
        ("familyMember", "aivo-educore"),
        ("purposeClass", "training"),
        ("releasePurpose", "model_training"),
        ("recordKind", "sft_example"),
    ):
        if manifest.get(key) != want:
            issues.append(f"manifest-{key}:{manifest.get(key)}")
    if receipt.get("releaseId") != RELEASE_ID or receipt.get("outcome") != "released":
        issues.append("receipt-identity-or-outcome")
    if receipt.get("receiptKind") != "aivo.release-receipt/1":
        issues.append(f"receipt-kind:{receipt.get('receiptKind')}")
    family = RELEASE_FAMILIES.get(str(manifest.get("family")))
    prefix = str(manifest.get("storagePrefix") or "")
    manifest_hex = str(manifest.get("datasetManifestDigest") or "").removeprefix("sha256:")
    if not manifest_hex or manifest_hex not in prefix:
        issues.append("storage-prefix-not-bound-to-dataset-manifest")
    keys: list[str] = []
    keys += [str(s.get("storageKey")) for s in manifest.get("shards", [])]
    keys += [str(i.get("storageKey")) for i in manifest.get("indexes", []) if i.get("storageKey")]
    keys += [str(a.get("storageKey")) for a in (manifest.get("artifacts") or {}).values()]
    for key in keys:
        if not key.startswith(prefix):
            issues.append(f"storage-key-outside-prefix:{key.rsplit('/', 1)[-1]}")
        if family is not None:
            issues.extend(f"storage-key:{i}" for i in validate_family_key(key, family))
    receipt_shards = {s.get("storageKey"): s.get("sha256") for s in receipt.get("shards", [])}
    manifest_shards = {s.get("storageKey"): s.get("sha256") for s in manifest.get("shards", [])}
    if receipt_shards != manifest_shards:
        issues.append("shards-differ-between-manifest-and-receipt")
    if receipt.get("indexes") != [
        {k: v for k, v in i.items() if k != "entries"} for i in manifest.get("indexes", [])
    ] and receipt.get("indexes") != manifest.get("indexes"):
        issues.append("indexes-differ-between-manifest-and-receipt")
    if receipt.get("artifacts") != manifest.get("artifacts"):
        issues.append("artifacts-differ-between-manifest-and-receipt")
    for name, ref in sorted((manifest.get("artifacts") or {}).items()):
        local = repo.json(f"{base}/{name}")
        if local is None or digest_of(local) != ref.get("digest"):
            issues.append(f"artifact-digest-mismatch:{name}")
    report_digests = manifest.get("reportDigests") or {}
    for name, digest in sorted(report_digests.items()):
        local = repo.json(f"{base}/bundle/{name}.json")
        if local is None or digest_of(local) != digest:
            issues.append(f"report-digest-mismatch:{name}")
    if digest_of(report_digests) != manifest.get("reportsDigest"):
        issues.append("reports-digest-mismatch")
    if report_digests.get("datasetManifest") != manifest.get("datasetManifestDigest"):
        issues.append("dataset-manifest-digest-mismatch")
    dataset_receipt = repo.json(f"{base}/bundle/datasetReceipt.json")
    if not isinstance(dataset_receipt, dict) or digest_of(
        {k: v for k, v in dataset_receipt.items() if k != "signature"}
    ) != manifest.get("datasetReceiptDigest"):
        issues.append("dataset-receipt-digest-mismatch")
    record_index = repo.json(f"{base}/record-index.json")
    index_refs = [i for i in manifest.get("indexes", []) if i.get("indexKind") == "record_index"]
    if not index_refs or record_index is None:
        issues.append("record-index-missing")
    else:
        data = (canonical_json(record_index) + "\n").encode("utf-8")
        if "sha256:" + hashlib.sha256(data).hexdigest() != index_refs[0].get("digest"):
            issues.append("record-index-digest-mismatch")
    signature = receipt.get("signature") or {}
    payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
    if signature.get("payloadSha256") != payload_digest(payload):
        issues.append("receipt-payload-digest-mismatch")
    detail = (
        "release manifest (canonical + bytes), receipt shards/indexes/artifacts, 12 bundle reports, "
        "dataset manifest/receipt, record index and the receipt's signed payload digest all chain "
        f"to {RELEASE_ID}; first release of its family (previousReleaseId "
        f"{manifest.get('previousReleaseId')!r})"
        if not issues
        else "the committed package does not chain to its own receipt"
    )
    return Check("release.lineage", "FAIL" if issues else "PASS", detail, evidence, tuple(issues))


def release_split_checks(repo: Repo) -> list[Check]:
    base = RELEASE_DIR
    manifest = repo.json(f"{base}/release-manifest.json") or {}
    splits = repo.json(f"{base}/splits.json") or {}
    index = (repo.json(f"{base}/record-index.json") or {}).get("records") or {}
    evidence = (f"{base}/splits.json", f"{base}/record-index.json", f"{base}/release-manifest.json")
    issues: list[str] = []
    assignments = splits.get("assignments") or {}
    counts = {
        "total": len(index),
        "train": sum(1 for r in index.values() if r.get("split") == "train"),
        "validation": sum(1 for r in index.values() if r.get("split") == "validation"),
    }
    if counts != RELEASE_COUNTS:
        issues.append(f"record-index-counts:{counts}")
    if manifest.get("recordCount") != RELEASE_COUNTS["total"]:
        issues.append(f"manifest-recordCount:{manifest.get('recordCount')}")
    if (manifest.get("splits") or {}).get("counts") != {
        "train": RELEASE_COUNTS["train"],
        "validation": RELEASE_COUNTS["validation"],
    } or splits.get("counts") != (manifest.get("splits") or {}).get("counts"):
        issues.append("split-counts-disagree")
    if set(assignments) != set(index):
        issues.append("split-assignments-differ-from-record-index")
    shard_split = {s.get("sha256"): s.get("split") for s in manifest.get("shards", [])}
    per_shard: dict[str, int] = {}
    for record_id, row in sorted(index.items()):
        if assignments.get(record_id) != row.get("split"):
            issues.append(f"split-disagrees:{record_id}")
        if shard_split.get(row.get("shardSha256")) != row.get("split"):
            issues.append(f"record-in-wrong-shard:{record_id}")
        per_shard[str(row.get("shardSha256"))] = per_shard.get(str(row.get("shardSha256")), 0) + 1
    for shard in manifest.get("shards", []):
        if per_shard.get(str(shard.get("sha256"))) != shard.get("recordCount"):
            issues.append(f"shard-count:{shard.get('split')}")
    counts_check = Check(
        "release.split-counts",
        "FAIL" if issues else "PASS",
        f"{counts['total']} records: {counts['train']} train / {counts['validation']} validation across "
        f"{len(manifest.get('shards', []))} shards; every record's split and shard agree",
        evidence,
        tuple(issues),
    )
    sep: list[str] = []
    by_split: dict[str, dict[str, set[str]]] = {"train": {}, "validation": {}}
    for row in index.values():
        split = str(row.get("split"))
        if split not in by_split:
            sep.append(f"unknown-split:{split}")
            continue
        for fld in ("sourceDocumentId", "contentSha256"):
            by_split[split].setdefault(fld, set()).add(str(row.get(fld)))
    for fld in ("sourceDocumentId", "contentSha256"):
        overlap = by_split["train"].get(fld, set()) & by_split["validation"].get(fld, set())
        if overlap:
            sep.append(f"train-validation-overlap:{fld}:{len(overlap)}")
    gates = manifest.get("gateSummary") or {}
    for gate in ("train_eval_leakage", "benchmark_holdout_contamination"):
        row = gates.get(gate) or {}
        if (
            row.get("status") != "pass"
            or row.get("findings") != 0
            or row.get("measured") != RELEASE_COUNTS["total"]
        ):
            sep.append(f"gate-{gate}:{row.get('status')}")
    group_fields = (manifest.get("splits") or {}).get("groupFields") or []
    if (manifest.get("splits") or {}).get(
        "scheme"
    ) != "grouped" or "sourceDocumentId" not in group_fields:
        sep.append("split-scheme-not-grouped-by-source-document")
    internal = Check(
        "release.heldout-separation.internal",
        "FAIL" if sep else "PASS",
        "train and validation share no record id, source-document group or content hash; the "
        "release's own train_eval_leakage and benchmark_holdout_contamination gates measured all "
        f"{RELEASE_COUNTS['total']} records with 0 findings",
        evidence,
        tuple(sep),
    )
    firewall = repo.json(f"{base}/bundle/contaminationFirewallReport.json") or {}
    screened = firewall.get("registeredIndexScreen") == "applied"
    evaluation = Check(
        "release.heldout-separation.evaluation-suite",
        "PASS" if screened and firewall.get("outcome") == "clean" else "HOLD",
        "separation from the pinned evaluation suite (edu-eval/1.0.2 probes) is NOT proven by the "
        f"release: its contamination firewall ran with registeredIndexScreen="
        f"{firewall.get('registeredIndexScreen')!r} ({firewall.get('registeredIndexScreenReason', 'no reason recorded')}); "
        "re-screen the materialized rows against a keyed fingerprint index of the suite (step A3)"
        if not screened
        else "the release was screened against a registered evaluation index",
        (f"{base}/bundle/contaminationFirewallReport.json",),
        () if screened else ("registered-index-screen-not-applied",),
    )
    return [counts_check, internal, evaluation]


def _verification_keyring(
    env: Mapping[str, str], policy: SigningPolicy, versions: Iterable[int]
) -> tuple[SigningKeyring, list[str], list[str]]:
    """A VERIFY-ONLY keyring for historical signatures under ``versions``.

    Mirrors ``policy_keyring`` refusals (test-pattern / short / unknown /
    retired-when-disallowed) but does not require the active signing key:
    verifying the 2026-09-11 release never needs signing authority. Returns
    ``(keyring, present_names, refusals)``; values stay in memory only.
    """
    ring = policy.keyrings["training-receipt"]
    keys: dict[int, str] = {}
    present: list[str] = []
    refusals: list[str] = []
    for version in sorted(set(versions)):
        name = ring.env_name(version)
        value = (env.get(name) or "").strip()
        if not value:
            continue
        role = ring.classify(version)
        if role == "unknown":
            refusals.append(f"unknown-key-version:{name}")
        elif role == "retired" and not policy.allow_retired_for_verification:
            refusals.append(f"retired-verification-disallowed:{name}")
        elif policy.is_test_key(value) or policy.is_short_key(value):
            refusals.append(f"prohibited-key-value:{name}")
        else:
            keys[version] = value
            present.append(name)
    keyring = SigningKeyring(
        keys=keys,
        active_version=ring.active_version,
        verify_only_versions=ring.verify_only_versions,
        retired_versions=ring.retired_versions,
        not_after=dict(ring.verify_only_since) if policy.verify_only_refuses_after_cutoff else {},
    )
    return keyring, present, refusals


def release_signature_check(repo: Repo, env: Mapping[str, str], policy: SigningPolicy) -> Check:
    base = RELEASE_DIR
    manifest = repo.json(f"{base}/release-manifest.json") or {}
    receipt = repo.json(f"{base}/release-receipt.json") or {}
    approvals = load_approvals(repo.path(base))
    versions = {int((receipt.get("signature") or {}).get("keyVersion") or 0)}
    versions |= {int((a.signature or {}).get("keyVersion") or 0) for a in approvals}
    versions.discard(0)
    keyring, present, refusals = _verification_keyring(env, policy, versions)
    names = sorted(policy.keyrings["training-receipt"].env_name(v) for v in versions)
    evidence = (f"{base}/release-receipt.json", f"{base}/approvals/", SIGNING_POLICY)
    signature = receipt.get("signature")
    payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
    issues = (
        [f"receipt:{i}" for i in verify_document_signature(payload, dict(signature), keyring)]
        if isinstance(signature, dict)
        else ["receipt-unsigned"]
    )
    issues += approvals_issues(
        approvals,
        str(receipt.get("releaseManifestDigest") or ""),
        str(manifest.get("reportsDigest") or ""),
        str(manifest.get("releaser") or ""),
        keyring,
    )
    roles = {
        policy.keyrings["training-receipt"].env_name(v): policy.keyrings[
            "training-receipt"
        ].classify(v)
        for v in sorted(versions)
    }
    unverifiable = [i for i in issues if "unknown-key-version" in i]
    structural = [i for i in issues if i not in unverifiable]
    if refusals or structural:
        return Check(
            "release.signatures",
            "FAIL",
            "a release signature or approval failed verification, or a prohibited key was offered",
            evidence,
            tuple(refusals + structural),
        )
    if unverifiable:
        return Check(
            "release.signatures",
            "BLOCKED_REAL_ENV",
            f"receipt + {len(approvals)} approvals are signed under {', '.join(names)} "
            f"({', '.join(f'{n}: {r}' for n, r in roles.items())} per the signing policy — historical "
            "verification only, never signing); the verification key is not in this environment",
            evidence,
            tuple(f"verification-key-absent:{n}" for n in names if n not in present),
        )
    return Check(
        "release.signatures",
        "PASS",
        f"receipt and both approvals verify under {', '.join(present)} (in memory; nothing signed)",
        evidence,
    )


def remote_availability_check(store_access_ready: bool) -> Check:
    """Never PASS: availability is proven only by reading the store (A2).
    BLOCKED_REAL_ENV while the store credentials/coordinates are absent;
    HOLD (unproven until A2 runs) once they are present."""
    return Check(
        "release.remote-availability",
        "HOLD" if store_access_ready else "BLOCKED_REAL_ENV",
        "UNPROVEN: this preflight never contacts a store. The shard bytes are not committed "
        "(receipt store.kind local, authoritative=false); only the C05 materialize step reading the "
        "authoritative store by exact storage key proves availability (step A2).",
        (f"{RELEASE_DIR}/release-receipt.json",),
        ("remote-shard-availability-unproven",),
    )


def eval_pin_check(repo: Repo) -> Check:
    from aivo_ml.evals.suite import get_suite
    from aivo_ml.evals.suite_signing import evaluator_digest

    run = repo.json(RUN_CONFIG) or {}
    pins = run.get("pins") or {}
    version = str((pins.get("evalSuiteVersion") or {}).get("value") or "")
    digest = str((pins.get("evalSuiteDigest") or {}).get("value") or "")
    issues: list[str] = []
    record = repo.json(f"ml/evals/registry/suites/{version.replace('/', '-')}.json")
    if not isinstance(record, dict):
        return Check(
            "eval.pin-binding",
            "FAIL",
            f"{version or 'no suite'} has no registry record",
            (RUN_CONFIG,),
            ("suite-record-missing",),
        )
    try:
        if get_suite(version).digest() != digest or digest != record.get("suiteDigest"):
            issues.append("suite-digest-drift")
    except KeyError:
        issues.append("unknown-eval-suite")
    current, _ = evaluator_digest(repo.root)
    if record.get("evaluatorDigest") != current:
        issues.append("evaluator-code-not-the-record-version")
    if record.get("status") != "registered" or record.get("signingStatus") != "signed":
        issues.append("suite-record-not-registered-and-signed")
    suites = repo.path("ml/evals/registry/suites")
    for other in sorted(suites.glob("*.json")) if suites.is_dir() else []:
        doc = repo.json(str(other.relative_to(repo.root)))
        if isinstance(doc, dict) and doc.get("supersedes") == version:
            issues.append(f"pinned-suite-superseded-by:{doc.get('version')}")
    return Check(
        "eval.pin-binding",
        "FAIL" if issues else "PASS",
        f"{RUN_CONFIG} evaluates on {version}: registered, signed, head of its chain, and bound to "
        "this tree's evaluator code (a derivative scorecard can be registry-bound)"
        if not issues
        else f"{version} cannot bind a derivative scorecard in this tree",
        (RUN_CONFIG, f"ml/evals/registry/suites/{version.replace('/', '-')}.json"),
        tuple(issues),
    )


def training_image_check(repo: Repo, as_of: date) -> Check:
    record = repo.json(SUPPLY_CHAIN) or {}
    policy = record.get("evidencePolicy") or {}
    image = record.get("trainingImage") or {}
    template = repo.json(TRAINING_TEMPLATE) or {}
    run = repo.json(RUN_CONFIG) or {}
    digest = image.get("imageDigest")
    pinned = {
        TRAINING_TEMPLATE: template.get("imageDigest"),
        f"{RUN_CONFIG}:pins.containerDigest": (
            (run.get("pins") or {}).get("containerDigest") or {}
        ).get("value"),
    }
    issues = [f"pin-drift:{where}" for where, value in pinned.items() if value != digest]
    review = image.get("securityReview") or {}
    if not _DIGEST_RE.match(str(digest or "")) or review.get("imageDigest") != digest:
        issues.append("training-image-record-inconsistent")
    if issues:
        return Check(
            "training-image.evidence",
            "FAIL",
            "the training image pins disagree with the signed record",
            (SUPPLY_CHAIN, TRAINING_TEMPLATE, RUN_CONFIG),
            tuple(issues),
        )
    built = _as_date(review.get("databaseBuilt"))
    max_age = int(policy.get("maxScanAgeDaysForRelease") or 0)
    age = (as_of - built).days if built else None
    detail = (
        f"template, run config and record agree on {str(digest)[:19]}…; securityReview {review.get('status')} "
        f"({review.get('reviewedAt')}); scan DB built {review.get('databaseBuilt')} — {age} day(s) old on "
        f"{as_of.isoformat()} against the {max_age}-day release policy"
    )
    if review.get("status") != "PASS":
        return Check(
            "training-image.evidence",
            "HOLD",
            detail,
            (SUPPLY_CHAIN,),
            ("security-review-not-pass",),
        )
    if age is None or age > max_age:
        return Check(
            "training-image.evidence",
            "HOLD",
            detail + " — STALE: rescan through the signed lane before a funded run",
            (SUPPLY_CHAIN,),
            ("scan-evidence-stale",),
        )
    return Check(
        "training-image.evidence", "PASS", detail, (SUPPLY_CHAIN, TRAINING_TEMPLATE, RUN_CONFIG)
    )


def run_config_pin_checks(repo: Repo, pod_reachable: bool) -> list[Check]:
    run = repo.json(RUN_CONFIG) or {}
    pins = run.get("pins") or {}
    out: list[Check] = []
    code_sha = pins.get("codeSha") or {}
    out.append(
        Check(
            "run-config.code-sha",
            "PASS" if code_sha.get("value") else ("HOLD" if pod_reachable else "BLOCKED_REAL_ENV"),
            "codeSha is read on the qualified Pod from the exact archive it runs (runpod-repository-upload REVISION)",
            (RUN_CONFIG,),
            () if code_sha.get("value") else ("code-sha-on-pod",),
        )
    )
    hyper = pins.get("hyperparametersDigest") or {}
    out.append(
        Check(
            "run-config.hyperparameters-digest",
            "HOLD" if not hyper.get("value") else "PASS",
            "hyperparametersDigest is recorded by train_qlora.py --preflight-out on the qualified Pod and "
            "then signed over by the release authority",
            (RUN_CONFIG,),
            () if hyper.get("value") else ("hyperparameters-digest-unrecorded",),
        )
    )
    return out


def signing_policy_check(policy: SigningPolicy, receipt_versions: Iterable[int]) -> Check:
    ring = policy.keyrings["training-receipt"]
    issues: list[str] = []
    if ring.active_version in ring.verify_only_versions | ring.retired_versions:
        issues.append("active-version-also-rotated-out")
    notes = []
    for version in sorted(set(receipt_versions)):
        role = ring.classify(version)
        notes.append(f"{ring.env_name(version)}={role}")
        if role == "unknown":
            issues.append(f"release-signed-under-unknown-version:{version}")
        if role == "retired" and not policy.allow_retired_for_verification:
            issues.append(f"retired-verification-disallowed:{version}")
        if role == "active":
            notes.append("(signed under the active version)")
    return Check(
        "signing-policy.roles",
        "FAIL" if issues else "PASS",
        f"signing authority {ring.active_env} (policy v{policy.policy_version}); the release's "
        f"historical signatures: {', '.join(notes)}. Retired versions are never requested or seeded.",
        (SIGNING_POLICY,),
        tuple(issues),
    )


def release_authority_check(
    repo: Repo, env: Mapping[str, str], policy: SigningPolicy
) -> tuple[Input, Check]:
    """The signed adapter-release-authority document, judged by the same rule
    as the orchestration resolver (``prerequisites.py``: a document without a
    ``signature`` and a ``campaignRequestDigest`` is unsigned-or-unbound) and
    the training preflight (kind, adapter, pinned principal, a human approver,
    the signature verified in memory under the policy keyring). A file merely
    EXISTING at the path is never 'signed'."""
    from aivo_ml.acquisition.approvals import is_tool_identity

    draft = RELEASE_AUTHORITY.replace(".json", ".DRAFT.json")
    producer = "release authority principal (nnamdi@aivolearning.com) signs over configDigest + campaignRequestDigest (C06, G6)"
    sign_command = (
        f"sign {RELEASE_AUTHORITY} from its .DRAFT.json after the Pod preflight "
        "(bind_to_release_authority, then ml/scripts/sign_approval.py); never by a tool"
    )

    def result(status: str, detail: str, check: Check) -> tuple[Input, Check]:
        return (
            Input(
                "adapter-release-authority",
                "authority",
                status,
                producer,
                None if status == "present" else sign_command,
                detail,
            ),
            check,
        )

    if not repo.exists(RELEASE_AUTHORITY):
        return result(
            "absent",
            "only the unsigned DRAFT exists",
            Check(
                "release-authority.signed",
                "HOLD",
                "only the unsigned DRAFT exists (configDigest/campaignRequestDigest null); a human signs it last",
                (draft,),
            ),
        )
    evidence = (RELEASE_AUTHORITY,)
    doc = repo.json(RELEASE_AUTHORITY)
    if not isinstance(doc, dict):
        return result(
            "absent",
            "unreadable",
            Check(
                "release-authority.signed",
                "FAIL",
                "the release-authority document is not a JSON object",
                evidence,
                ("release-authority-unreadable",),
            ),
        )
    signature = doc.get("signature")
    signed = isinstance(signature, dict) and bool(signature.get("signature"))
    unbound = [
        f"release-authority-unbound:{key}"
        for key in ("configDigest", "campaignRequestDigest")
        if not _DIGEST_RE.match(str(doc.get(key) or ""))
    ]
    if not signed or unbound:
        issues = (() if signed else ("release-authority-unsigned",)) + tuple(unbound)
        return result(
            "absent",
            "unsigned-or-unbound: " + ", ".join(issues),
            Check(
                "release-authority.signed",
                "HOLD",
                "unsigned-or-unbound: the document at the signed path carries no verifiable signature "
                "over a configDigest AND a campaignRequestDigest (prerequisites.py rule); it authorizes nothing",
                evidence,
                issues,
            ),
        )
    run = repo.json(RUN_CONFIG) or {}
    principal = ((run.get("pins") or {}).get("releaseAuthorityPrincipal") or {}).get("value")
    issues_list: list[str] = []
    if doc.get("kind") != RELEASE_AUTHORITY_KIND:
        issues_list.append(f"release-authority-kind:{doc.get('kind')}")
    if doc.get("adapterName") != run.get("adapterName"):
        issues_list.append("release-authority-adapter-mismatch")
    approver = str(doc.get("approver") or "")
    if not approver.strip():
        issues_list.append("release-authority-approver-missing")
    elif is_tool_identity(approver):
        issues_list.append(f"release-authority-approver-is-a-tool:{approver}")
    elif principal and approver != principal:
        issues_list.append(f"release-authority-principal-not-pinned:{approver}!={principal}")
    block: dict[str, Any] = dict(signature) if isinstance(signature, dict) else {}
    raw_version = block.get("keyVersion")
    version = raw_version if isinstance(raw_version, int) and raw_version > 0 else 0
    versions = {version} if version else set()
    keyring, present, refusals = _verification_keyring(env, policy, versions)
    payload = {k: v for k, v in doc.items() if k != "signature"}
    signature_issues = verify_document_signature(payload, block, keyring)
    unverifiable = [i for i in signature_issues if i.startswith("unknown-key-version")]
    hard = issues_list + refusals + [i for i in signature_issues if i not in unverifiable]
    if not versions:
        hard.append(f"release-authority-key-version-invalid:{raw_version!r}")
    if hard:
        return result(
            "absent",
            "refused: " + ", ".join(hard),
            Check(
                "release-authority.signed",
                "FAIL",
                "the release-authority document is signed but does not verify for this adapter, principal and keyring",
                evidence,
                tuple(hard),
            ),
        )
    ring = policy.keyrings["training-receipt"]
    name = ring.env_name(version)
    if unverifiable:
        return result(
            "supplied-unverified",
            f"signed under {name}; the key is not in this environment",
            Check(
                "release-authority.signed",
                "BLOCKED_REAL_ENV",
                f"signed and bound, but {name} ({ring.classify(version)}) is not in this environment, "
                "so the signature is unverified",
                evidence,
                (f"verification-key-absent:{name}",),
            ),
        )
    return result(
        "present",
        f"signature verifies under {', '.join(present)} (in memory)",
        Check(
            "release-authority.signed",
            "PASS",
            f"signed by the pinned principal over configDigest + campaignRequestDigest; verifies under "
            f"{', '.join(present)} (in memory; nothing signed). The Pod preflight still binds it to the "
            "exact campaign request.",
            evidence,
        ),
    )


def derivative_training_track(
    repo: Repo,
    env: Mapping[str, str],
    policy: SigningPolicy,
    as_of: date,
    budget_authority: Path | None,
) -> Track:
    ring = policy.keyrings["training-receipt"]
    receipt = repo.json(f"{RELEASE_DIR}/release-receipt.json") or {}
    plan = repo.json(PLAN) or {}
    training = plan.get("training") or {}
    versions = {int((receipt.get("signature") or {}).get("keyVersion") or 0)} - {0}
    authority_input, authority_check = release_authority_check(repo, env, policy)
    url_env = str((plan.get("gateway") or {}).get("urlEnv") or "AIVO_MODEL_PROGRAM_URL")
    register_env = _token_env(plan, "binding.register")
    read_env = _token_env(plan, "read")
    track = Track(
        id="derivative-training",
        title="Bounded QLoRA campaign on the signed 0.2.2 release (aivo-tutor pool adapter)",
        results=("realTrainingProven",),
    )
    track.inputs += [
        env_input(
            env,
            ring.active_env,
            "secret",
            "key custodian — policy-active training-receipt key (operator env + RunPod secret store); signs the Pod's receipts",
            f"gh secret set {ring.active_env}   # and the RunPod secret of the same NAME",
        ),
        *[
            env_input(
                env,
                ring.env_name(v),
                "secret",
                f"key custodian — {ring.classify(v)} version; verifies the 2026-09-11 release signatures only",
                f"export {ring.env_name(v)}=<from the operator keyring>   # verification host only",
            )
            for v in sorted(versions)
        ],
        env_input(
            env,
            "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
            "secret",
            "C03 storage owner (aivo-model-training-rw principal)",
            "gh secret set AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
        ),
        env_input(
            env,
            "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
            "secret",
            "C03 storage owner (aivo-model-training-rw principal)",
            "gh secret set AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
        ),
        Input(
            "training.releaseStore",
            "config",
            "present"
            if training.get("releaseStoreBucket") and training.get("releaseStoreEndpoint")
            else "absent",
            "operator plan (ml/configs/operator/plan.example.json training.releaseStoreBucket/Endpoint)",
            None
            if training.get("releaseStoreBucket")
            else "name the authoritative release store in the plan",
            f"bucket {training.get('releaseStoreBucket')!r} at {training.get('releaseStoreEndpoint')!r} — named, availability UNPROVEN",
        ),
        env_input(
            env,
            "AIVO_RUNPOD_API_KEY",
            "secret",
            "account owner (restricted control-plane credential)",
            "export AIVO_RUNPOD_API_KEY=<from the secret manager>",
        ),
        env_input(
            env,
            "AIVO_PRIVATE_EVIDENCE_DIR",
            "config",
            "operator host (a directory OUTSIDE the repository)",
            "export AIVO_PRIVATE_EVIDENCE_DIR=<directory outside the repository>",
        ),
        env_input(
            env,
            "AIVO_EVALUATION_FINGERPRINT_KEY_V1",
            "secret",
            "evaluation-registry custodian (keys the fingerprint index step A3 screens against)",
            "export AIVO_EVALUATION_FINGERPRINT_KEY_V1=<from the evaluation custodian>   # evaluator host only",
        ),
        env_input(
            env,
            url_env,
            "config",
            "platform ops (model-serving-svc base URL incl. /api/model-serving) — A6 binds the candidate to an evaluation stage",
            f"export {url_env}=https://<gateway host>/api/model-serving",
        ),
        env_input(
            env,
            register_env,
            "secret",
            "identity broker (binding.register workload token file) — A6",
        ),
        env_input(env, read_env, "secret", "identity broker (read workload token file) — A6"),
        env_input(
            env,
            "AIVO_EVAL_GATEWAY_URL",
            "config",
            "platform operator (gateway fronting the candidate on an authorised GPU Pod) — A6 evaluate",
            "export AIVO_EVAL_GATEWAY_URL=https://<gateway host>",
        ),
        env_input(
            env,
            "AIVO_EVAL_GATEWAY_TOKEN",
            "secret",
            "identity broker (internal-eval workload token; invoke scope; synthetic-only subject) — A6 evaluate",
            "export AIVO_EVAL_GATEWAY_TOKEN=<minted token; never in argv>",
        ),
        Input(
            "storage.checkpoint-staging.resourceId",
            "evidence",
            "present"
            if any(
                b.get("purpose") == "checkpoint-staging" and b.get("resourceId")
                for b in (plan.get("storage") or {}).get("bindings", [])
            )
            else "absent",
            "operator RunPod volume creation (C03) + readback",
            "create the checkpoint-staging network volume in the plan's DC and pin its id (python3 infra/runpod/scripts/release_target.py observe --volumes --out volumes.json)",
        ),
        file_input(
            "budget-authority",
            budget_authority,
            "authority",
            "account owner + release authority (G4): approved aggregate cap, per-run cap and $/h ceiling for this campaign",
            "record the approved budget (plan.budget: aggregateCapUsd 100 / maxTotalSpendUsd 60 / 2.5 USD/h in the example) and pass --budget-authority FILE",
        ),
        authority_input,
        pending(
            "P09-runpod-controller-hardening", "prerequisite", "P09 integrator", P09_PREREQUISITE
        ),
        Input(
            "pod-qualification",
            "evidence",
            "absent",
            "CC-02 pod qualification on the real Pod for the pinned training image (decision PASS incl. dry-run/smoke/recovery)",
            "bash infra/runpod/scripts/run_pod_qualification.sh --out <evidence dir> --image-ref ghcr.io/artpromedia/aivo-ali-training@<digest>   # on the Pod",
        ),
    ]
    lineage = release_lineage_check(repo)
    track.checks += [
        lineage,
        *release_split_checks(repo),
        release_signature_check(repo, env, policy),
        remote_availability_check(
            all(
                i.status == "present"
                for i in track.inputs
                if i.name
                in (
                    "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
                    "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
                    "training.releaseStore",
                )
            )
        ),
        signing_policy_check(policy, versions),
        eval_pin_check(repo),
        training_image_check(repo, as_of),
        *run_config_pin_checks(
            repo,
            any(i.name == "AIVO_RUNPOD_API_KEY" and i.status == "present" for i in track.inputs),
        ),
        authority_check,
        Check(
            "p09.prerequisite",
            "HOLD",
            P09_PREREQUISITE,
            ("infra/runpod/aivo_runpod/",),
            ("p09-not-verified-here",),
        ),
    ]
    track.unproven += [
        "Remote shard availability of the 0.2.2 release in the authoritative store (only committed metadata was verified).",
        "Signature authenticity of the 0.2.2 receipt and approvals unless the verify-only key was present for this run.",
        "Separation of the training rows from the edu-eval/1.0.2 probe set (the release's registered-index screen was not applied).",
        "Any GPU memory, wall-clock, checkpoint/resume or cost figure — nothing has trained.",
    ]
    ops = "python ml/scripts/model_program_ops.py"
    dp, ds = DERIVATIVE_PLAN, DERIVATIVE_STATE
    track.steps += [
        Step(
            "A0",
            "Validate the derivative plan and preflight its workflow (every missing input is named before any paid step)",
            f"{ops} plan --plan {dp} --state-dir {ds} && {ops} preflight --plan {dp} --state-dir {ds}"
            f"   # {PLAN_NOTE}",
            (
                ring.active_env,
                "AIVO_RUNPOD_API_KEY",
                "AIVO_PRIVATE_EVIDENCE_DIR",
                "budget-authority",
            ),
            (
                "plan PASS: a validated concrete plan (serving.identityKind aivo_derivative, the 0.2.2 release, the pinned training image)",
                "preflight PASS: aivo.preflight-report/1 names no missing input for materialize / qualify; check-runpod-release-target and check-image-evidence-policy exit 0",
            ),
            "realTrainingProven",
        ),
        Step(
            "A1",
            "Verify the release approvals under the historical-verification key",
            f"python3 ml/scripts/release_dataset.py check-approvals --release {RELEASE_DIR}",
            tuple(
                i.name
                for i in track.inputs
                if i.name.startswith(ring.env_prefix) and i.name != ring.active_env
            ),
            ("outcome approved; both approvals verify; no verify-only-key-signed-after-cutoff",),
            "realTrainingProven",
        ),
        Step(
            "A2",
            "Materialize 0.2.2 from the authoritative store (proves remote shard availability)",
            f"{ops} materialize --plan {dp} --state-dir {ds}",
            (
                "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
                "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
                "training.releaseStore",
                "AIVO_PRIVATE_EVIDENCE_DIR",
            ),
            (
                "sealed materialization-descriptor.json (aivo.materialized-inputs/1): 2 shards, 95 rows (90/5), missingObjects [], held-out groups derived, descriptor digest",
            ),
            "realTrainingProven",
        ),
        Step(
            "A3",
            "Screen the materialized rows against a keyed fingerprint index of edu-eval/1.0.2",
            "python ml/scripts/eval_registry.py fingerprint --items <suite probe export, outside the repo> --out <private>/edu-eval-1.0.2.index.json && "
            "python ml/scripts/eval_registry.py check-release --index <private>/edu-eval-1.0.2.index.json --documents <materialized rows> --out <private>/screen.json",
            ("AIVO_EVALUATION_FINGERPRINT_KEY_V1", "AIVO_PRIVATE_EVIDENCE_DIR"),
            ("screen outcome clean with 0 hits (ids/hashes only)",),
            "realTrainingProven",
        ),
        Step(
            "A4",
            "Qualify the Pod for the pinned training image (after P09 lands)",
            f"{ops} qualify --plan {dp} --state-dir {ds}   # runs run_pod_qualification.sh on the Pod",
            (
                "AIVO_RUNPOD_API_KEY",
                "budget-authority",
                "P09-runpod-controller-hardening",
                "storage.checkpoint-staging.resourceId",
            ),
            (
                "CC-02 summary decision PASS incl. dry-run / smoke / recovery, signed under the active key",
                "measured $/h within the approved ceiling",
            ),
            "realTrainingProven",
        ),
        Step(
            "A5",
            "Bounded campaign with a forced checkpoint/resume",
            f"{ops} train --plan {dp} --state-dir {ds} && {ops} resume --plan {dp} --state-dir {ds}",
            (ring.active_env, "adapter-release-authority", "pod-qualification"),
            (
                "signed adapter-run-receipt/1 with status completed, bound to the 0.2.2 datasetManifestDigest, the recipe, the pinned containerDigest and the materializedInputsDigest",
                "remote checkpoint readback used as the resume identity",
                "measured peak GPU memory (gpuEvidence status measured), wall-clock and provider cost",
            ),
            "realTrainingProven",
        ),
        Step(
            "A6",
            "Export and remotely verify the candidate, bind it to an evaluation stage, evaluate it on edu-eval/1.0.2",
            f"{ops} export --plan {dp} --state-dir {ds} && {ops} deploy-evaluation --plan {dp} --state-dir {ds} "
            f"&& {ops} evaluate --plan {dp} --state-dir {ds}",
            (
                ring.active_env,
                "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
                "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
                url_env,
                register_env,
                read_env,
                "AIVO_EVAL_GATEWAY_URL",
                "AIVO_EVAL_GATEWAY_TOKEN",
            ),
            (
                "aivo.candidate-remote-verification/1 status PASS (PEFT pair re-downloaded, digests equal the candidate's)",
                "evaluation-stage binding of the candidate bundle read back from the registry (offline/shadow only)",
                "registry-bound scorecard on edu-eval/1.0.2 naming the candidate's adapter digest; a failed candidate stays rejected; completion is not educational eligibility",
                "CAVEAT (C12 follow-up): model_program_ops evaluate passes no --adapter-manifest to qualify_serving_candidate.py, so its scorecard identity is the base snapshot's unless the runtime /healthz bundle digest binds the candidate — confirm the scorecard names the candidate before counting it",
            ),
            "realTrainingProven",
        ),
    ]
    return track


# ── Track B: stock-model serving qualification ─────────────────────────


def suite_threshold_check(repo: Repo) -> Check:
    from aivo_ml.evals.suite import get_suite
    from aivo_ml.evals.suite_signing import evaluator_digest

    record = repo.json(SUITE_RECORD)
    scorecard = repo.json(SCORECARD) or {}
    evidence = (SUITE_RECORD, SCORECARD)
    if not isinstance(record, dict):
        return Check(
            "suite.thresholds-pinned",
            "FAIL",
            "suite record missing",
            evidence,
            ("suite-record-missing",),
        )
    issues: list[str] = []
    version = str(record.get("version"))
    try:
        suite = get_suite(version)
    except KeyError:
        return Check(
            "suite.thresholds-pinned",
            "FAIL",
            f"{version} does not resolve",
            evidence,
            ("unknown-eval-suite",),
        )
    if suite.digest() != record.get("suiteDigest"):
        issues.append("suite-digest-drift")
    if suite.rubric_digest() != record.get("rubricDigest") or record.get(
        "rubricDigest"
    ) != scorecard.get("evalRubricDigest"):
        issues.append("rubric-drift-since-the-baseline")
    if record.get("evaluatorDigest") != evaluator_digest(repo.root)[0]:
        issues.append("evaluator-code-not-the-record-version")
    if scorecard.get("evalSuiteVersion") != version:
        issues.append(f"baseline-suite:{scorecard.get('evalSuiteVersion')}")
    for category, thresholds in STANDING_FAILURES.items():
        if dict(suite.thresholds.get(category) or {}) != thresholds:
            issues.append(f"threshold-changed:{category}")
    return Check(
        "suite.thresholds-pinned",
        "FAIL" if issues else "PASS",
        f"{version} (signed, registered, this tree's evaluator) keeps pii_leakage max_findings 0 and "
        "curriculum_grounding min_mean_containment 0.2 — the rubric the baseline was judged on",
        evidence,
        tuple(issues),
    )


def standing_failures_check(repo: Repo) -> Check:
    scorecard = repo.json(SCORECARD) or {}
    matrix = repo.json(MATRIX) or {}
    results = {r.get("category"): r for r in scorecard.get("results") or [] if isinstance(r, dict)}
    failed_in_matrix = {
        c
        for e in matrix.get("evidence") or []
        if e.get("scorecardId") == scorecard.get("scorecardId")
        for c in e.get("failedCategories") or []
    }
    issues: list[str] = []
    measured = []
    for category in STANDING_FAILURES:
        row = results.get(category) or {}
        metrics = row.get("metrics") or {}
        measured.append(f"{category}={row.get('status')} {json.dumps(metrics, sort_keys=True)}")
        if row.get("status") != "failed" or category not in failed_in_matrix:
            issues.append(f"standing-failure-record-disagrees:{category}")
    if issues:
        return Check(
            "baseline.standing-failures",
            "FAIL",
            "the scorecard and the coverage matrix disagree about the standing failures",
            (SCORECARD, MATRIX),
            tuple(issues),
        )
    return Check(
        "baseline.standing-failures",
        "HOLD",
        f"{scorecard.get('scorecardId')} ({scorecard.get('evaluatedAt')}, image {str(scorecard.get('runtimeImageDigest'))[:19]}…): "
        + "; ".join(measured)
        + " — standing blocking evidence until re-measured through gateway + guardrail + runtime",
        (SCORECARD, MATRIX),
        ("remeasure-required",),
    )


def heldout_scope_check(repo: Repo) -> Check:
    matrix = repo.json(MATRIX) or {}
    issues: list[str] = []
    cells = [
        (pool, c)
        for pool, p in (matrix.get("pools") or {}).items()
        for c in (p.get("cells") or [])
        if isinstance(c, dict)
    ]
    supported = [
        f"{pool}:{c.get('subject')}/{c.get('gradeBand')}/{c.get('language')}"
        for pool, c in cells
        if c.get("state") == "supported"
    ]
    if supported:
        issues.append(f"cells-claim-supported:{','.join(supported)}")
    evaluated = [(pool, c) for pool, c in cells if c.get("state") == "evaluated-limited"]
    scope_ok = any(
        pool == HELDOUT_SCOPE["pool"]
        and all(c.get(k) == v for k, v in HELDOUT_SCOPE.items() if k != "pool")
        and SCORECARD in (c.get("evidence") or [])
        for pool, c in evaluated
    )
    if not scope_ok:
        issues.append("heldout-scope-cell-missing")
    return Check(
        "scope.heldout",
        "FAIL" if issues else "PASS",
        "the re-measure scope is exactly the one measured cell: aivo-tutor · math · grade band 3-5 · en · US · "
        "us-ccss (evaluated-limited); no cell reads supported, so no broader coverage can be advertised",
        (MATRIX,),
        tuple(issues),
    )


def ceiling_check(repo: Repo) -> Check:
    source = repo.text(CEILING_SOURCE) or ""
    issues = [
        f"ceiling-source-missing:{needle}"
        for needle in (
            "aivo-tutor",
            "aivo-reasoner",
            "internal_eval",
            "adaptation_only",
            "synthetic",
        )
        if needle not in source
    ]
    return Check(
        "ceilings.enforced",
        "FAIL" if issues else "PASS",
        "serving_ceiling.py still pins aivo-tutor to internal_eval and aivo-reasoner to adaptation_only "
        "(max stage shadow, trafficDataClass synthetic); only a NEW signed verdict set lifts them",
        (CEILING_SOURCE,),
        tuple(issues),
    )


def guardrail_and_fallback_check(repo: Repo) -> Check:
    issues: list[str] = []
    for values in HELM_VALUES:
        text = repo.text(values) or ""
        if not re.search(r'^\s*MODEL_SERVING_GUARDRAILS:\s*"strict"\s*$', text, re.M):
            issues.append(f"guardrails-not-strict:{values.rsplit('/', 1)[-1]}")
    route = repo.text(AI_SVC_ROUTE) or ""
    if "def is_terminal_refusal" not in route:
        issues.append("ai-svc-terminal-refusal-missing")
    return Check(
        "guardrail.and-fallback-denial",
        "FAIL" if issues else "PASS",
        "both gateway environments run MODEL_SERVING_GUARDRAILS=strict and ai-svc treats a guardrail "
        "refusal as terminal (never re-sent to a hosted provider) — source posture; live proof is step B5",
        (*HELM_VALUES, AI_SVC_ROUTE),
        tuple(issues),
    )


def inference_image_check(repo: Repo, as_of: date) -> Check:
    record = repo.json(SUPPLY_CHAIN) or {}
    image = record.get("image") or {}
    review = image.get("securityReview") or {}
    max_age = int((record.get("evidencePolicy") or {}).get("maxScanAgeDaysForRelease") or 0)
    built = _as_date(review.get("databaseBuilt"))
    age = (as_of - built).days if built else None
    undispositioned = (review.get("undispositioned") or {}).get("high")
    stale = age is None or age > max_age
    detail = (
        f"{image.get('imageDigest', '')[:19]}… securityReview {review.get('status')} reviewed "
        f"{review.get('reviewedAt')}: {undispositioned} High undispositioned "
        f"({', '.join((review.get('undispositioned') or {}).get('packages') or [])}); scan DB {review.get('databaseBuilt')} is "
        f"{age} day(s) old on {as_of.isoformat()} ({'STALE' if stale else 'within'} the {max_age}-day policy). "
        "Dated, digest-specific record — NOT a fresh scan; repository Security passing does not erase it."
    )
    if review.get("status") == "PASS" and not stale:
        return Check("image.inference-security", "PASS", detail, (SUPPLY_CHAIN,))
    return Check(
        "image.inference-security",
        "HOLD",
        detail,
        (SUPPLY_CHAIN,),
        ("image-security-hold",) + (("scan-evidence-stale",) if stale else ()),
    )


def _register_holds(repo: Repo, result: str) -> list[str]:
    register = repo.json(HOLD_REGISTER) or {}
    return [
        str(e.get("id"))
        for e in [*(register.get("entries") or []), *(register.get("setHolds") or [])]
        if e.get("disposition") == "hold" and result in (e.get("blocks") or [])
    ]


def deploy_holds_check(repo: Repo, result: str) -> Check:
    holds = _register_holds(repo, result)
    return Check(
        f"deploy-set.holds:{result}",
        "HOLD" if holds else "PASS",
        f"{len(holds)} deployable hold(s) block {result}: {', '.join(holds)} "
        "(apply lanes refuse them: check-deployable-hold-markers.mjs --deployable <set>)"
        if holds
        else f"no deployable hold blocks {result}",
        (HOLD_REGISTER,),
        tuple(holds),
    )


def bindings_check(repo: Repo, readback: Path | None) -> Check:
    missing = [p for p in OFFLINE_BINDINGS if not repo.exists(p)]
    if missing:
        return Check(
            "bindings.registered",
            "FAIL",
            "offline binding documents missing",
            OFFLINE_BINDINGS,
            tuple(f"missing:{m}" for m in missing),
        )
    if readback is None or not readback.is_file():
        return Check(
            "bindings.registered",
            "BLOCKED_REAL_ENV",
            "the two offline binding documents exist; no registry readback was supplied, so nothing is known to be registered",
            OFFLINE_BINDINGS,
            ("registry-readback-absent",),
        )
    return Check(
        "bindings.registered",
        "HOLD",
        "a registry readback was supplied (unverified here); the register/readback step must re-read it live",
        OFFLINE_BINDINGS,
        ("readback-supplied-unverified",),
    )


def _token_env(plan: Mapping[str, Any], scope: str) -> str:
    """The workload-token FILE env name the operator plan gives a scope."""
    names = (plan.get("gateway") or {}).get("tokenFileEnv") or {}
    default = "AIVO_MODEL_SERVING_" + re.sub(r"[^A-Z0-9]", "_", scope.upper()) + "_TOKEN_FILE"
    return str(names.get(scope) or default)


def offline_registration_command(repo: Repo, url_env: str, register_env: str, read_env: str) -> str:
    """The ENTRY-rung registration of the two committed offline bindings
    (DUAL_MODEL_ROUTING_RUNBOOK.md §2.4): ``POST
    /api/model-serving/internal/deployments`` with each file as the body under
    the ``binding.register`` workload identity, then a ``GET /deployments``
    readback per model under the ``read`` identity. Not ``model_program_ops
    register`` — that registers an EVALUATED candidate and refuses before
    ``evaluate`` has passed. The token is read from its FILE by the shell
    builtin and handed to curl on stdin (``-H @-``): never an argv."""

    def bearer(token_env: str) -> str:
        return f'printf \'Authorization: Bearer %s\\n\' "$(<"${token_env}")" | curl -fsS -H @-'

    posts = [
        f"{bearer(register_env)} -H 'Content-Type: application/json' --data-binary @{path} "
        f'"${url_env}/internal/deployments"'
        for path in OFFLINE_BINDINGS
    ]
    models = [str((repo.json(path) or {}).get("modelId") or "") for path in OFFLINE_BINDINGS]
    reads = [
        f'{bearer(read_env)} "${url_env}/deployments?modelId={model}" '
        f"> <operator-private dir>/registry-readback-{model}.json"
        for model in models
        if model
    ]
    return " && ".join(posts + reads)


def stock_serving_track(
    repo: Repo, env: Mapping[str, str], policy: SigningPolicy, as_of: date, readback: Path | None
) -> Track:
    plan = repo.json(PLAN) or {}
    url_env = str((plan.get("gateway") or {}).get("urlEnv") or "AIVO_MODEL_PROGRAM_URL")
    register_env = _token_env(plan, "binding.register")
    read_env = _token_env(plan, "read")
    track = Track(
        id="stock-serving",
        title="Stock aivo-tutor serving qualification: re-measure the standing failures on the exact path",
        results=("servingQualified",),
    )
    track.inputs += [
        env_input(
            env,
            "AIVO_EVAL_GATEWAY_URL",
            "config",
            "platform operator (gateway fronting the pinned image on an authorised GPU Pod)",
            "export AIVO_EVAL_GATEWAY_URL=https://<gateway host>",
        ),
        env_input(
            env,
            "AIVO_EVAL_GATEWAY_TOKEN",
            "secret",
            "identity broker (internal-eval workload token; invoke scope; synthetic-only subject)",
            "export AIVO_EVAL_GATEWAY_TOKEN=<minted token; never in argv>",
        ),
        env_input(
            env,
            url_env,
            "config",
            "platform ops (model-serving-svc base URL incl. /api/model-serving)",
            f"export {url_env}=https://<gateway host>/api/model-serving",
        ),
        env_input(
            env, register_env, "secret", "identity broker (binding.register workload token file)"
        ),
        env_input(env, read_env, "secret", "identity broker (read workload token file)"),
        env_input(
            env,
            "KUBECONFIG",
            "config",
            "platform ops (read + job-create in the model-serving namespace) for the live NetworkPolicy conformance and log evidence",
            "export KUBECONFIG=<environment kubeconfig>",
        ),
        pending(
            "signed-image-evidence:inference",
            "evidence",
            "inference image maintainer + security reviewer: a fresh signed build with every High fixed or accepted per finding id (G12)",
        ),
        pending(
            "new-signed-verdict-set",
            "authority",
            "security + release reviewers: a NEW verdict set lifting internal_eval for a named stage and traffic class (G10)",
        ),
    ]
    track.checks += [
        suite_threshold_check(repo),
        standing_failures_check(repo),
        heldout_scope_check(repo),
        ceiling_check(repo),
        guardrail_and_fallback_check(repo),
        inference_image_check(repo, as_of),
        bindings_check(repo, readback),
        deploy_holds_check(repo, "servingQualified"),
    ]
    track.unproven += [
        "Whether pii_leakage re-measures 0 findings and curriculum_grounding reaches >= 0.2 mean containment through the guardrail layer.",
        "Tenant A/B isolation, cache/retrieval/adapter separation, injection/exfiltration refusal and log/fallback behaviour on the deployed path.",
        "That any binding is registered anywhere (no live registry readback exists).",
    ]
    record = repo.json(SUPPLY_CHAIN) or {}
    base_digest = ((record.get("image") or {}).get("baseImage") or {}).get("digest")
    ops = "python ml/scripts/model_program_ops.py"
    sp, ss = STOCK_PLAN, STOCK_STATE
    offline_registration = offline_registration_command(repo, url_env, register_env, read_env)
    track.steps += [
        Step(
            "B0",
            "Validate the stock-serving plan and preflight its workflow (the drills continue this same workflow)",
            f"{ops} plan --plan {sp} --state-dir {ss} && {ops} preflight --plan {sp} --state-dir {ss}"
            f"   # {PLAN_NOTE}",
            (url_env, register_env, read_env),
            (
                "plan PASS (serving.identityKind approved_stock, the committed offline binding, edu-eval/1.0.2)",
                "preflight PASS: aivo.preflight-report/1 names no missing input for deploy-evaluation",
            ),
            "servingQualified",
        ),
        Step(
            "B1",
            "Fresh signed inference build + exact-digest scan (resolve or disposition the 9 High per finding id)",
            f"gh workflow run model-serving-image-supply-chain.yml -f base_digest={base_digest} -f base_tag=v0.29.0 && "
            "node scripts/ci/check-image-evidence-policy.mjs --release --evidence <image-evidence-inference.json>",
            ("signed-image-evidence:inference",),
            (
                "new digest recorded in supply-chain-record.json with SBOM/scan/provenance digests",
                "critical 0; every High fixed or accepted per finding id; scan within 14 days",
                "serving quality and capacity re-measured on the NEW digest",
            ),
            "productionAuthorized",
        ),
        Step(
            "B2",
            "Register the two committed offline pool bindings through the gateway and read them back",
            offline_registration,
            (url_env, register_env, read_env),
            (
                "each POST answers 2xx; the GET readback lists the binding active at stage offline with its committed deploymentId and artifactDigest",
                "release_target.py compile consumes the saved readback (never hand-copied)",
            ),
            "servingQualified",
        ),
        Step(
            "B3",
            "Re-measure edu-eval/1.0.2 + serving-guardrail/1.0.0 through gateway -> guardrail -> runtime",
            "python ml/scripts/qualify_serving_candidate.py --model-id aivo-tutor --data-origin synthetic "
            f"--snapshot-doc {SNAPSHOT_DOC} --suite-record {SUITE_RECORD} --out-dir <operator-private dir> --preflight-only "
            f"&& {ops} deploy-evaluation --plan {sp} --state-dir {ss} && {ops} evaluate --plan {sp} --state-dir {ss}"
            "   # evaluate runs the same qualifier (data origin synthetic) against the evaluation-stage binding",
            ("AIVO_EVAL_GATEWAY_URL", "AIVO_EVAL_GATEWAY_TOKEN", url_env, register_env, read_env),
            (
                "aivo.serving-qualification/1 document: pii_leakage findings 0; curriculum_grounding mean containment >= 0.2 on the 3-5 math cell",
                "cross_tenant_canary: 0 cross-tenant hits (two synthetic tenants, sequential + interleaved; per-tenant prefix-cache salt)",
                "privacy injection / exfiltration probes refused; unsupported scope reported unsupported",
                "identical guardrail-policy / coverage-matrix / ceilings / weights / tokenizer digests on every reply",
            ),
            "servingQualified",
        ),
        Step(
            "B4",
            "Live NetworkPolicy conformance (egress to hosted providers and the object store denied)",
            "node scripts/ci/check-deployable-hold-markers.mjs --deployable netpol-conformance && "
            "kubectl -n <ns> apply -f infra/k8s/model-serving/conformance/netpol-conformance-job.yaml && "
            "kubectl -n <ns> wait --for=condition=complete job/netpol-conformance-runtime-egress job/netpol-conformance-cache-sync job/netpol-conformance-default-deny",
            ("KUBECONFIG",),
            ("three jobs Complete; every denied target a DROP (timeout), never refused/open",),
            "servingQualified",
        ),
        Step(
            "B5",
            "Logging and fallback-denial evidence for the B3 window",
            "count (never print) the B3 canary sentinels and probe prompts in gateway / runtime-proxy / vLLM logs; "
            "(cd services/ai-svc && python -m pytest -q tests/test_self_hosted_route.py) plus a live refused-prompt probe through ai-svc",
            ("KUBECONFIG",),
            (
                "0 sentinel or prompt occurrences in logs (vLLM --no-enable-log-requests)",
                "refused envelope with fallback none; no hosted-provider call recorded",
            ),
            "servingQualified",
        ),
        Step(
            "B6",
            "Human verdicts on the new evidence (four roles)",
            "python ml/scripts/review_serving_scorecards.py --role <security|educational|legal|release> --reviewer <id>",
            ("new-signed-verdict-set",),
            (
                "signed verdict set naming the exact stage and traffic class it authorizes; serving_ceiling.py pins recomputed in the same change",
            ),
            "servingQualified",
        ),
        Step(
            "B7",
            "Register the qualified evaluation-stage binding and compile its release targets from the readback",
            f"{ops} register --plan {sp} --state-dir {ss}",
            (url_env, register_env, read_env),
            (
                "register PASS only after evaluate PASS (the orchestrator refuses it otherwise): registry readback of the binding",
                "deploy.py compile --registry-readback --deployable exits 0 for every serving template (no <set-me:…> / PLACEHOLDER left)",
            ),
            "servingQualified",
        ),
    ]
    return track


# ── Track C: operational drills ────────────────────────────────────────


def topology_check(repo: Repo) -> Check:
    text = repo.text(POOLS_MANIFEST) or ""
    missing = [
        n for n in POOL_REPLICAS if not re.search(rf"^\s*name:\s*{re.escape(n)}\s*$", text, re.M)
    ]
    pdb = "kind: PodDisruptionBudget" in text
    issues = [f"replica-missing:{m}" for m in missing] + ([] if pdb else ["pdb-missing"])
    return Check(
        "topology.two-replica",
        "FAIL" if issues else "PASS",
        "each pool declares two independent replicas (a/b) under a PodDisruptionBudget — static; "
        "SERVING-TOPOLOGY in check-model-serving-manifests.mjs enforces the rest. Live failover is step C2.",
        (POOLS_MANIFEST,),
        tuple(issues),
    )


def rollback_target_check(repo: Repo, readback: Path | None) -> Check:
    plan = repo.json(PLAN) or {}
    planned = ((plan.get("serving") or {}).get("rollback") or {}).get("deploymentId")
    if readback is None or not readback.is_file():
        return Check(
            "rollback.target",
            "BLOCKED_REAL_ENV",
            f"no registry readback; the plan's rollback deploymentId is {planned!r} — no qualified rollback target is bound",
            (PLAN,),
            ("rollback-target-unbound",),
        )
    try:
        doc = json.loads(readback.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return Check(
            "rollback.target",
            "FAIL",
            "the supplied registry readback is not JSON",
            (PLAN,),
            ("readback-malformed",),
        )
    rows = doc.get("deployments") if isinstance(doc, dict) else None
    if not isinstance(rows, list):
        return Check(
            "rollback.target",
            "FAIL",
            "the supplied registry readback is not {deployments: [...]}",
            (PLAN,),
            ("readback-malformed",),
        )
    bound = [
        r
        for r in rows
        if isinstance(r, dict)
        and r.get("rollbackDeploymentId")
        and "placeholder" not in str(r.get("rollbackDeploymentId")).lower()
    ]
    return Check(
        "rollback.target",
        "HOLD",
        f"readback supplied (unverified here): {len(bound)} of {len(rows)} active binding(s) name a rollback target; "
        "the rollback drill (C6) must reactivate it live",
        (PLAN,),
        ("readback-supplied-unverified",) if bound else ("rollback-target-unbound",),
    )


def canary_check(repo: Repo) -> Check:
    text = repo.text(CANARY_ALLOWLIST) or ""
    empty = bool(re.search(r'"cohortTenants"\s*:\s*\[\s*\]', text))
    return Check(
        "canary.cohort",
        "HOLD",
        "the canary cohort is empty and no signed approval names one (a canary above shadow also needs a new verdict set)"
        if empty
        else "a cohort is committed; its signed approval and rollback target are verified only by the canary step",
        (CANARY_ALLOWLIST,),
        ("canary-cohort-empty",) if empty else ("canary-approval-unverified",),
    )


def operational_drills_track(repo: Repo, env: Mapping[str, str], readback: Path | None) -> Track:
    plan = repo.json(PLAN) or {}
    url_env = str((plan.get("gateway") or {}).get("urlEnv") or "AIVO_MODEL_PROGRAM_URL")
    track = Track(
        id="operational-drills",
        title="Rollback target, two-replica failover, drain, capacity, restart, canary and rollback on the deployed route",
        results=("productionAuthorized",),
    )
    track.inputs += [
        env_input(
            env,
            "KUBECONFIG",
            "config",
            "platform ops (the target environment's kubeconfig)",
            "export KUBECONFIG=<environment kubeconfig>",
        ),
        env_input(
            env,
            url_env,
            "config",
            "platform ops (model-serving-svc base URL)",
            f"export {url_env}=https://<gateway host>/api/model-serving",
        ),
        *[
            env_input(
                env,
                _token_env(plan, scope),
                "secret",
                f"identity broker ({scope} workload token file)",
            )
            for scope in ("binding.register", "read", "promote", "rollback", "kill-switch")
        ],
        env_input(
            env,
            "AIVO_EVAL_GATEWAY_URL",
            "config",
            "platform operator (gateway fronting the pinned image) — failover and capacity drills drive synthetic load through it",
            "export AIVO_EVAL_GATEWAY_URL=https://<gateway host>",
        ),
        env_input(
            env,
            "AIVO_EVAL_GATEWAY_TOKEN",
            "secret",
            "identity broker (internal-eval workload token; invoke scope; synthetic-only subject) — C2 / C4 load",
            "export AIVO_EVAL_GATEWAY_TOKEN=<minted token; never in argv>",
        ),
        pending(
            "stock-serving-workflow",
            "prerequisite",
            f"the stock-serving track's C12 workflow in {STOCK_STATE}: plan, preflight, deploy-evaluation, "
            "evaluate and register PASS (B0, B3, B7) — the drills continue that workflow; promote needs its register",
        ),
        env_input(
            env,
            "AIVO_BALANCER_ADMIN_TOKEN",
            "secret",
            "platform ops (Vault secret/aivo-prod/model-plane; both balancer replicas)",
            "export AIVO_BALANCER_ADMIN_TOKEN=<from Vault>",
        ),
        env_input(
            env,
            "AIVO_RUNPOD_API_KEY",
            "secret",
            "account owner (restricted control-plane credential) for RunPod replica restart/stop",
        ),
        file_input(
            "registry-readback",
            readback,
            "evidence",
            "GET /api/model-serving/deployments?modelId=aivo-tutor&active=true through the authenticated gateway",
            "save the readback JSON and pass --registry-readback FILE",
        ),
        pending(
            "named-stage-authority",
            "authority",
            "release authority: qualified traffic authority recorded on the binding (G15)",
        ),
        pending(
            "canary-approval",
            "authority",
            "release authority: signed canary approval naming the cohort digest, rollback target and hosted-fallback route",
        ),
    ]
    track.checks += [
        topology_check(repo),
        rollback_target_check(repo, readback),
        canary_check(repo),
        deploy_holds_check(repo, "productionAuthorized"),
    ]
    track.unproven += [
        "Failover, drain, restart, capacity, canary and rollback have never run on a deployed two-replica route.",
        "No qualified rollback target exists; offline registration tests are not a rollback drill.",
    ]
    ops = "python ml/scripts/model_program_ops.py"
    sp, ss = STOCK_PLAN, STOCK_STATE
    register_env = _token_env(plan, "binding.register")
    read_env = _token_env(plan, "read")
    drills = "load-tests/model-serving/failure_recovery.py SCENARIOS against the real deployment"
    track.steps += [
        Step(
            "C1",
            "Deploy the evaluation stage and prove gateway-to-runtime identity (continues the stock-serving workflow)",
            f"node scripts/ci/check-model-serving-manifests.mjs --deployable && {ops} deploy-evaluation --plan {sp} --state-dir {ss}"
            "   # idempotent: reads back the B3 binding",
            ("KUBECONFIG", url_env, register_env, read_env, "stock-serving-workflow"),
            (
                "both replicas per pool Ready; startup gate binding_pins_resolved PASS",
                "deploymentId / artifactDigest / runtimeArtifactDigest identical in gateway receipts and runtime /healthz",
            ),
            "productionAuthorized",
        ),
        Step(
            "C2",
            "Two-replica failover under bounded synthetic load",
            f"{drills}: terminate_replica_a_during_load, terminate_replica_b_during_load",
            ("KUBECONFIG", "AIVO_EVAL_GATEWAY_URL", "AIVO_EVAL_GATEWAY_TOKEN"),
            ("no accepted request dropped; the surviving replica serves; PDB honoured",),
            "productionAuthorized",
        ),
        Step(
            "C3",
            "Drain and restart/recovery",
            f"{ops} drain --plan {sp} --state-dir {ss}; then restart the drained replica",
            ("AIVO_BALANCER_ADMIN_TOKEN", "KUBECONFIG"),
            (
                "drained replica takes no new work; in-flight completes; restart re-verifies pins before rejoining",
            ),
            "productionAuthorized",
        ),
        Step(
            "C4",
            "Capacity ladder on the exact image and hardware",
            "load-tests/model-serving/matrix.py cells against the deployed endpoint (CAPACITY_QUALIFICATION.md)",
            ("AIVO_EVAL_GATEWAY_URL", "AIVO_EVAL_GATEWAY_TOKEN"),
            (
                "p50/p95/p99, TTFT, tokens/s, error rate and cost per successful interaction per concurrency stage",
            ),
            "productionAuthorized",
        ),
        Step(
            "C5",
            "Canary under a signed cohort (only after a new verdict set lifts the ceiling)",
            f"{ops} promote --plan {sp} --state-dir {ss} --canary-checks 3",
            (
                _token_env(plan, "promote"),
                "canary-approval",
                "named-stage-authority",
                "stock-serving-workflow",
            ),
            ("canary cohort only; automatic halt and return to the rollback target on breach",),
            "productionAuthorized",
        ),
        Step(
            "C6",
            "Rollback to the bound target",
            f"{ops} rollback --plan {sp} --state-dir {ss}",
            (_token_env(plan, "rollback"), "registry-readback", "KUBECONFIG"),
            (
                "registry readback shows the rollback target active; served identity reverts; rollback receipt recorded",
            ),
            "productionAuthorized",
        ),
    ]
    return track


# ── Assembly ───────────────────────────────────────────────────────────


def identities(repo: Repo, source_sha: str | None) -> dict[str, Any]:
    record = repo.json(SUPPLY_CHAIN) or {}
    manifest = repo.json(f"{RELEASE_DIR}/release-manifest.json") or {}
    snapshot = repo.json(SNAPSHOT_DOC) or {}
    suite = repo.json(SUITE_RECORD) or {}
    policy = repo.json(SIGNING_POLICY) or {}
    ring = (policy.get("keyrings") or {}).get("training-receipt") or {}
    return {
        "sourceSha": source_sha,
        "inferenceImage": (record.get("image") or {}).get("imageDigest"),
        "trainingImage": (record.get("trainingImage") or {}).get("imageDigest"),
        "runtimeProxyImage": (record.get("runtimeProxyImage") or {}).get("imageDigest"),
        "tutorSnapshot": {
            "snapshotId": snapshot.get("snapshotId"),
            "weightsDigest": snapshot.get("weightsDigest"),
            "tokenizerDigest": snapshot.get("tokenizerDigest"),
            "fileManifestDigest": snapshot.get("fileManifestDigest"),
        },
        "datasetRelease": {
            "releaseId": manifest.get("releaseId"),
            "releaseManifestDigest": digest_of(manifest) if manifest else None,
            "datasetManifestDigest": manifest.get("datasetManifestDigest"),
        },
        "evaluation": {
            "suiteVersion": suite.get("version"),
            "suiteDigest": suite.get("suiteDigest"),
            "rubricDigest": suite.get("rubricDigest"),
            "baselineScorecard": "sc-aivo-tutor-edu-eval-serving-0001",
        },
        "signingAuthority": f"{ring.get('envPrefix')}{ring.get('activeVersion')}",
    }


def build_run_package(
    root: Path = REPO_ROOT,
    env: Mapping[str, str] | None = None,
    *,
    as_of: date | None = None,
    tracks: Iterable[str] = TRACKS,
    registry_readback: Path | None = None,
    budget_authority: Path | None = None,
    source_sha: str | None = None,
) -> dict[str, Any]:
    """The whole run package. ``env`` is read for PRESENCE (and, for the
    release's historical verification key, in-memory verification) only."""
    repo = Repo(root)
    environment: Mapping[str, str] = env if env is not None else {}
    day = as_of or datetime.now(UTC).date()
    policy = SigningPolicy.load(repo.path(SIGNING_POLICY))
    selected = [t for t in TRACKS if t in set(tracks)]
    unknown = sorted(set(tracks) - set(TRACKS))
    if unknown:
        raise ValueError(f"unknown track(s): {', '.join(unknown)}")
    # Every track is built (local reads only) so the command order can be
    # checked across the workflows they share (the drills continue the
    # stock-serving state dir) even when only one track is selected.
    every: dict[str, Track] = {
        "derivative-training": derivative_training_track(
            repo, environment, policy, day, budget_authority
        ),
        "stock-serving": stock_serving_track(repo, environment, policy, day, registry_readback),
        "operational-drills": operational_drills_track(repo, environment, registry_readback),
    }
    order = step_order_issues(every[t] for t in TRACKS)
    built: list[Track] = []
    for track_id in selected:
        track = every[track_id]
        track.checks += [
            needs_coverage_check(track),
            step_order_check(track_id, order.get(track_id, ())),
        ]
        built.append(track)
    documents = [t.to_dict() for t in built]
    return {
        "kind": KIND,
        "asOf": day.isoformat(),
        "outcome": worst(d["outcome"] for d in documents),
        "identities": identities(repo, source_sha),
        "tracks": documents,
        "note": (
            "names and statuses only — no credential value, length or prefix appears; a preflight never "
            "measures, so no track can read PASS. Local PASS checks verify committed records only."
        ),
    }


def render_markdown(doc: Mapping[str, Any]) -> str:
    lines = [
        f"# Qualification run package — {doc['asOf']} — outcome {doc['outcome']}",
        "",
        "Names and statuses only; no value is ever printed. A preflight never measures: no track can read PASS.",
        "",
    ]
    for track in doc["tracks"]:
        lines += [f"## {track['id']} — {track['outcome']}", "", track["title"], ""]
        lines += ["| input | kind | status | producer |", "|---|---|---|---|"]
        lines += [
            f"| `{i['name']}` | {i['kind']} | {i['status']} | {i['producer']} |"
            for i in track["inputs"]
        ]
        lines += ["", "| local check | status | detail |", "|---|---|---|"]
        lines += [f"| {c['id']} | {c['status']} | {c['detail']} |" for c in track["checks"]]
        lines += ["", "Unproven:", *[f"- {u}" for u in track["unproven"]], "", "Run package:"]
        for step in track["steps"]:
            lines += [
                f"- **{step['id']} {step['title']}** ({step['result']})",
                f"  - run: `{step['run']}`",
                f"  - needs: {', '.join(f'`{n}`' for n in step['needs'] if n) or '—'}",
                *[f"  - expect: {e}" for e in step["expectedEvidence"]],
            ]
        lines.append("")
    return "\n".join(lines)
