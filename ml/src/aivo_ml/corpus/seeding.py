"""Seeding canonical stores from a release (CC-28).

Only METADATA leaves the release directory: the release manifest (refs,
digests, index descriptors, gate summaries, source refs, split counts —
never a record), the signed release receipt, the signed approvals, the
bound-artifact refs and status. :func:`build_seed_plan` refuses a plan that
carries content-shaped keys, and the canonical stores refuse a plan with a
record payload. The full corpus stays in the object store, outside Git and
outside application images.

A plan is BOUND to the signed receipt (:func:`receipt_binding_issues`):
the release manifest it carries must hash to the digest the receipt signs,
and every field the plan repeats — family, manifest kind, prefix, manifest
key, digests, shards, indexes, record count, artifacts, releaser, time,
gate summary, source refs, splits — must equal the manifest / the receipt.
A store therefore never records a shard, a count, a gate summary or a
reports digest the signed receipt does not vouch for.

Two canonical stores implement one protocol:

* :class:`LocalCanonicalStore` — a JSON ledger for the offline proof
  (idempotent seed, activate / rollback, revocation tombstones with
  consumer flagging, deletion propagation), with the SAME rules the
  service enforces: it verifies the receipt signature with the keyring
  (no keyring ⇒ BLOCKED_REAL_ENV, never an unverified seed — the service
  answers 503), recomputes the seed digest, refuses activation of, and
  rollback onto, a release with revoked sources or deleted records, binds
  ``previousReleaseId`` — and therefore every rollback target — to the
  SAME family and dataset, and refuses a release whose manifest says
  ``clockSource: override`` unless its own dev posture is set;
* :class:`aivo_ml.corpus.canonical_client.ModelServingCanonicalStore` —
  the model-serving-svc API over migration 0256
  (``routes/dataset_releases.py``), reached with the service's workload
  credential; a transport-only module that persists nothing. Without a
  URL and credential it is BLOCKED_REAL_ENV, never simulated.

Seeding is idempotent on ``(releaseId, seedDigest)``, the seed digest
being RECOMPUTED by the store over the plan's facts (everything but the
digest itself, the actor and the approvals): a re-run with the same facts
is a no-op that records any approval not yet on the row; a different plan
for the same release id is a conflict, never an overwrite.
"""

from __future__ import annotations

import json
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.corpus.canonical_client import (
    MODEL_SERVING_ACTOR_ENV,
    MODEL_SERVING_TOKEN_ENV,
    MODEL_SERVING_URL_ENV,
    ModelServingCanonicalStore,
    RealEnvironmentUnavailable,
    SeedConflict,
    SeedRefused,
)
from aivo_ml.corpus.release_families import (
    APPROVAL_KINDS,
    CLOCK_SOURCES,
    RELEASE_FAMILIES,
    ReleaseApproval,
    approvals_issues,
    canonical_json,
    digest_of,
    load_approvals,
    load_release,
    previous_release_id_issues,
    sha256_hex,
    validate_family_key,
)
from aivo_ml.evals.fingerprints import content_field_leaks
from aivo_ml.receipts import SigningKeyring, keyring_from_env

SEED_PLAN_KIND = "aivo.seed-plan/1"
#: Keys a seed plan may never carry (record text would otherwise ride along).
FORBIDDEN_PLAN_KEYS: frozenset[str] = frozenset(
    {"records", "content", "text", "prompt", "response", "item", "answer"}
)
#: Excluded from the seed digest: the digest itself, the actor, and the
#: approvals — governance events recorded against the row, not facts of the
#: release (a re-seed with the same facts and more approvals records them).
SEED_DIGEST_EXCLUDED: frozenset[str] = frozenset({"seedDigest", "actorId", "approvals"})
#: Statuses a release may be activated from; ``revoked`` / ``deleted`` never.
ACTIVATABLE_STATUSES: tuple[str, ...] = ("released", "superseded", "rolled_back")
#: Plan fields that must equal the signed receipt's, verbatim.
RECEIPT_BOUND_FIELDS: tuple[str, ...] = (
    "releaseId",
    "family",
    "manifestKind",
    "releaseManifestDigest",
    "releaseManifestKey",
    "reportsDigest",
    "storagePrefix",
    "releasedAt",
    "clockSource",
    "releaser",
    "artifacts",
)
#: Plan fields that must equal the release manifest's, verbatim.
MANIFEST_BOUND_FIELDS: tuple[str, ...] = (
    "releaseId",
    "family",
    "manifestKind",
    "datasetName",
    "datasetVersion",
    "datasetManifestDigest",
    "reportsDigest",
    "reportDigests",
    "storeKind",
    "principal",
    "storagePrefix",
    "gateSummary",
    "sourceRefs",
    "recordCount",
    "releasedAt",
    "clockSource",
    "releaser",
    "previousReleaseId",
    "artifacts",
)
#: A source-card version that means "every edition" for tombstoning.
ANY_VERSION = "*"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── Seed plan ────────────────────────────────────────────────────────


def seed_plan_digest(plan: Mapping[str, Any]) -> str:
    """The digest a store recomputes: the plan's facts, never its declared digest."""
    return digest_of({k: v for k, v in plan.items() if k not in SEED_DIGEST_EXCLUDED})


def _shard_identity(shard: Any) -> tuple[Any, ...]:
    if not isinstance(shard, Mapping):
        return ("?",)
    return (
        str(shard.get("storageKey")),
        str(shard.get("sha256")),
        shard.get("byteSize"),
        shard.get("recordCount"),
        str(shard.get("split")),
    )


def _index_identity(index: Any) -> tuple[Any, ...]:
    if not isinstance(index, Mapping):
        return ("?",)
    return (
        str(index.get("indexKind")),
        str(index.get("status", "built")),
        index.get("digest"),
        index.get("storageKey"),
    )


def receipt_binding_issues(plan: Mapping[str, Any]) -> list[str]:
    """Why the plan is NOT what the signed receipt and the release manifest
    say (empty = bound). The manifest must hash to the digest the receipt
    signs; every repeated field, every shard, every index, the record count
    and the artifact refs must agree."""
    receipt = plan.get("receipt")
    manifest = plan.get("releaseManifest")
    if not isinstance(receipt, Mapping):
        return ["receipt-missing"]
    if not isinstance(manifest, Mapping):
        return ["release-manifest-missing-from-plan"]
    issues: list[str] = []
    if receipt.get("outcome") != "released":
        issues.append(f"receipt-outcome:{receipt.get('outcome')}")
    if digest_of(manifest) != receipt.get("releaseManifestDigest"):
        issues.append("release-manifest-digest-not-bound-by-receipt")
    for name in RECEIPT_BOUND_FIELDS:
        if plan.get(name) != receipt.get(name):
            issues.append(f"{name}:not-bound-by-receipt")
    for name in MANIFEST_BOUND_FIELDS:
        if plan.get(name) != manifest.get(name):
            issues.append(f"{name}:not-bound-by-manifest")
    if plan.get("releaseManifestDigest") != receipt.get("releaseManifestDigest"):
        issues.append("releaseManifestDigest:not-bound-by-receipt")
    splits = manifest.get("splits")
    if plan.get("splits") != (
        (splits or {}).get("counts", {}) if isinstance(splits, Mapping) else {}
    ):
        issues.append("splits:not-bound-by-manifest")
    if manifest.get("artifacts") != receipt.get("artifacts") or not manifest.get("artifacts"):
        issues.append("artifacts:manifest-and-receipt-differ-or-missing")

    plan_shards = [_shard_identity(s) for s in plan.get("shards") or []]
    receipt_shards = {_shard_identity(s) for s in receipt.get("shards") or []}
    manifest_shards = {_shard_identity(s) for s in manifest.get("shards") or []}
    if len(set(plan_shards)) != len(plan_shards):
        issues.append("shards:duplicated")
    for extra in sorted(set(plan_shards) - receipt_shards, key=str):
        issues.append(f"shard-not-bound-by-receipt:{extra[0]}")
    for missing in sorted(receipt_shards - set(plan_shards), key=str):
        issues.append(f"receipt-shard-missing-from-plan:{missing[0]}")
    if set(plan_shards) != manifest_shards:
        issues.append("shards:not-bound-by-manifest")
    plan_positions = {
        (str(s.get("storageKey")), s.get("shardIndex"))
        for s in plan.get("shards") or []
        if isinstance(s, Mapping)
    }
    manifest_positions = {
        (str(s.get("storageKey")), s.get("shardIndex"))
        for s in manifest.get("shards") or []
        if isinstance(s, Mapping)
    }
    if plan_positions != manifest_positions:
        issues.append("shards:index-positions-not-bound-by-manifest")

    plan_indexes = [_index_identity(i) for i in plan.get("indexes") or []]
    receipt_indexes = {_index_identity(i) for i in receipt.get("indexes") or []}
    manifest_indexes = {_index_identity(i) for i in manifest.get("indexes") or []}
    for extra in sorted(set(plan_indexes) - receipt_indexes, key=str):
        issues.append(f"index-not-bound-by-receipt:{extra[0]}")
    for missing in sorted(receipt_indexes - set(plan_indexes), key=str):
        issues.append(f"receipt-index-missing-from-plan:{missing[0]}")
    if set(plan_indexes) != manifest_indexes:
        issues.append("indexes:not-bound-by-manifest")

    expected = 0
    for shard in receipt.get("shards") or []:
        count = shard.get("recordCount") if isinstance(shard, Mapping) else None
        expected += int(count) if isinstance(count, int) else 0
    if plan.get("recordCount") != expected:
        issues.append(
            f"recordCount:not-the-receipt-shard-total:{plan.get('recordCount')}!={expected}"
        )
    return issues


def previous_release_binding_issues(
    row: Mapping[str, Any],
    previous: Mapping[str, Any] | None,
    previous_id: str,
    prefix: str = "previousReleaseId:",
) -> list[str]:
    """Why ``previous`` may not be ``row``'s predecessor — and so never its
    rollback target: it is unknown to the store, or it belongs to another
    family or dataset. A rollback never crosses families or datasets; the
    service route and the 0256 previous-release gate apply the same rule."""
    if previous is None:
        return [f"{prefix}unknown:{previous_id}"]
    if previous.get("family") != row.get("family") or previous.get("datasetName") != row.get(
        "datasetName"
    ):
        return [f"{prefix}not-the-same-family-and-dataset:{previous_id}"]
    return []


def receipt_signature_issues(
    receipt: Mapping[str, Any], keyring: SigningKeyring | None
) -> list[str]:
    """The receipt's signature verified with the keyring (empty = verified).
    ``None`` keyring is an issue, never a pass."""
    signature = receipt.get("signature")
    if not isinstance(signature, Mapping):
        return ["receipt-unsigned"]
    payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
    return [
        f"receipt-signature:{i}"
        for i in verify_document_signature(dict(payload), dict(signature), keyring)
    ]


def _plan_issues(plan: Mapping[str, Any]) -> list[str]:
    issues: list[str] = []
    if plan.get("planKind") != SEED_PLAN_KIND:
        issues.append(f"plan-kind:{plan.get('planKind')}")
    family = RELEASE_FAMILIES.get(str(plan.get("family")))
    if family is None:
        return [*issues, f"family-unknown:{plan.get('family')}"]
    if plan.get("manifestKind") != family.manifest_kind:
        issues.append(f"manifest-kind-mismatch:{plan.get('manifestKind')}")
    prefix = str(plan.get("storagePrefix", ""))
    if not prefix.startswith(family.key_prefix):
        issues.append(f"storage-prefix-outside-family:{prefix}")
    if plan.get("clockSource") not in CLOCK_SOURCES:
        issues.append(f"clock-source-unknown:{plan.get('clockSource')}")
    if plan.get("previousReleaseId") is not None:
        issues.extend(
            previous_release_id_issues(
                plan.get("previousReleaseId"),
                family.family_id,
                str(plan.get("datasetName")),
                str(plan.get("releaseId")),
            )
        )
    for shard in plan.get("shards", []):
        issues.extend(
            f"shard:{shard.get('storageKey')}:{i}"
            for i in validate_family_key(str(shard.get("storageKey")), family)
        )
    for index in plan.get("indexes", []):
        key = index.get("storageKey")
        if key and validate_family_key(str(key), family):
            issues.append(f"index-key-outside-family:{key}")
    artifacts = plan.get("artifacts")
    if isinstance(artifacts, Mapping):
        for name, ref in sorted(artifacts.items()):
            key = ref.get("storageKey") if isinstance(ref, Mapping) else None
            if not key or validate_family_key(str(key), family):
                issues.append(f"artifact-key-outside-family:{name}")
    leaks = content_field_leaks(dict(plan))
    issues.extend(f"content-in-plan:{p}" for p in leaks)

    def walk(value: Any, path: str) -> None:
        if isinstance(value, dict):
            for k, v in value.items():
                if k in FORBIDDEN_PLAN_KEYS:
                    issues.append(f"forbidden-key-in-plan:{path}.{k}")
                walk(v, f"{path}.{k}")
        elif isinstance(value, list):
            for i, v in enumerate(value):
                walk(v, f"{path}[{i}]")

    walk(dict(plan), "$")
    receipt = plan.get("receipt")
    if not isinstance(receipt, dict) or not receipt.get("signature"):
        issues.append("receipt-unsigned-or-missing")
    issues.extend(receipt_binding_issues(plan))
    return issues


def build_seed_plan(release_dir: str | Path) -> dict[str, Any]:
    """The metadata-only plan a canonical store accepts. Refuses content;
    carries the release manifest so the store can bind every field to the
    digest the signed receipt names."""
    manifest, receipt = load_release(release_dir)
    approvals = [a.to_dict() for a in load_approvals(release_dir)]
    plan: dict[str, Any] = {
        "planKind": SEED_PLAN_KIND,
        "releaseId": manifest["releaseId"],
        "family": manifest["family"],
        "manifestKind": manifest["manifestKind"],
        "datasetName": manifest["datasetName"],
        "datasetVersion": manifest["datasetVersion"],
        "releaseManifestDigest": digest_of(manifest),
        "releaseManifestKey": receipt.get("releaseManifestKey"),
        "datasetManifestDigest": manifest["datasetManifestDigest"],
        "reportsDigest": manifest["reportsDigest"],
        "reportDigests": manifest["reportDigests"],
        "storeKind": manifest["storeKind"],
        "principal": manifest["principal"],
        "storagePrefix": manifest["storagePrefix"],
        "shards": [
            {
                "shardIndex": s["shardIndex"],
                "sha256": s["sha256"],
                "byteSize": s["byteSize"],
                "recordCount": s["recordCount"],
                "storageKey": s["storageKey"],
                "split": s["split"],
            }
            for s in manifest["shards"]
        ],
        "indexes": [
            {
                "indexKind": i["indexKind"],
                "status": i.get("status", "built"),
                "digest": i.get("digest"),
                "storageKey": i.get("storageKey"),
                "descriptor": {
                    k: v
                    for k, v in i.items()
                    if k not in ("indexKind", "status", "digest", "storageKey")
                },
            }
            for i in manifest["indexes"]
        ],
        "artifacts": manifest.get("artifacts"),
        "gateSummary": manifest["gateSummary"],
        "sourceRefs": manifest["sourceRefs"],
        "recordCount": manifest["recordCount"],
        "splits": manifest["splits"].get("counts", {}),
        "releaseManifest": manifest,
        "receipt": receipt,
        "approvals": approvals,
        "previousReleaseId": manifest.get("previousReleaseId"),
        "releasedAt": manifest["releasedAt"],
        "clockSource": manifest.get("clockSource"),
        "releaser": manifest["releaser"],
    }
    issues = _plan_issues(plan)
    if issues:
        raise SeedRefused(issues)
    plan["seedDigest"] = seed_plan_digest(plan)
    return plan


# ── Protocol ─────────────────────────────────────────────────────────


class CanonicalStore(Protocol):
    def get_release(self, release_id: str) -> dict[str, Any] | None: ...

    def list_releases(self) -> list[dict[str, Any]]: ...

    def seed_release(self, plan: Mapping[str, Any], actor: str) -> dict[str, Any]: ...

    def record_approval(
        self, release_id: str, approval: Mapping[str, Any], actor: str
    ) -> dict[str, Any]: ...

    def activate(self, release_id: str, actor: str) -> dict[str, Any]: ...

    def rollback(self, release_id: str, actor: str, reason: str) -> dict[str, Any]: ...

    def tombstone_source(
        self, source_card_id: str, version: str, reason: str, actor: str
    ) -> dict[str, Any]: ...

    def propagate_deletion(
        self, affected: Sequence[Mapping[str, Any]], reason: str, actor: str
    ) -> dict[str, Any]: ...

    def bind_consumer(
        self, release_id: str, consumer_kind: str, consumer_ref: str, actor: str
    ) -> dict[str, Any]: ...

    def describe(self) -> dict[str, Any]: ...


# ── Local canonical store ───────────────────────────────────────────


def activation_blockers(row: Mapping[str, Any], allow_clock_override: bool = False) -> list[str]:
    """Why a seeded release may not become active — the same rules the
    service applies: revoked sources, deleted records (a re-release without
    them is the only way back into service), a terminal status, and a
    release whose clock was overridden unless the store's dev posture is set."""
    blockers: list[str] = []
    if row.get("clockSource") == "override" and not allow_clock_override:
        blockers.append("clock-source-override-refused-without-dev-posture")
    if row.get("containsRevokedSource"):
        blockers.append("contains-revoked-source")
    if row.get("containsDeletedRecords"):
        blockers.append(
            f"contains-deleted-records:{row.get('deletedRecordCount', 0)}:"
            "re-release-without-the-deleted-records"
        )
    if row.get("status") not in ACTIVATABLE_STATUSES:
        blockers.append(f"status-not-activatable:{row.get('status')}")
    return blockers


class LocalCanonicalStore:
    """JSON-ledger canonical store with the service's rules."""

    def __init__(
        self,
        root: str | Path,
        keyring: SigningKeyring | None = None,
        allow_clock_override: bool = False,
    ) -> None:
        #: Dev posture: accept and activate releases whose signed manifest
        #: says ``clockSource: override`` (never the default).
        self.allow_clock_override = allow_clock_override
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.path = self.root / "canonical.json"
        self.keyring = keyring if keyring is not None else keyring_from_env()
        if not self.path.exists():
            self._save({"storeKind": "aivo.local-canonical-store/1", "releases": {}, "events": []})

    def describe(self) -> dict[str, Any]:
        # No absolute path in a receipt / evidence: the ledger is named by
        # the digest of its resolved location.
        return {
            "kind": "local",
            "ledgerDigest": "sha256:" + sha256_hex(str(self.path.resolve()).encode("utf-8")),
            "authoritative": False,
            "allowClockOverride": self.allow_clock_override,
        }

    def _require_keyring(self) -> SigningKeyring:
        if self.keyring is None:
            raise RealEnvironmentUnavailable(
                "local canonical store is BLOCKED_REAL_ENV without AIVO_TRAINING_RECEIPT_KEY_V<N>: "
                "a release receipt or approval is never accepted unverified (the service "
                "answers 503 for the same reason)"
            )
        return self.keyring

    def _load(self) -> dict[str, Any]:
        return json.loads(self.path.read_text(encoding="utf-8"))

    def _save(self, state: Mapping[str, Any]) -> None:
        tmp = self.path.with_suffix(".json.tmp")
        tmp.write_text(
            json.dumps(state, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8"
        )
        tmp.replace(self.path)

    def _event(
        self,
        state: dict[str, Any],
        release_id: str | None,
        kind: str,
        actor: str,
        detail: Mapping[str, Any],
    ) -> None:
        state["events"].append(
            {
                "at": _now(),
                "releaseId": release_id,
                "kind": kind,
                "actor": actor,
                "detail": dict(detail),
            }
        )

    def get_release(self, release_id: str) -> dict[str, Any] | None:
        row = self._load()["releases"].get(release_id)
        return dict(row) if row else None

    def list_releases(self) -> list[dict[str, Any]]:
        return [dict(r) for _, r in sorted(self._load()["releases"].items())]

    def seed_release(self, plan: Mapping[str, Any], actor: str) -> dict[str, Any]:
        issues = _plan_issues(plan)
        if issues:
            raise SeedRefused(issues)
        ring = self._require_keyring()
        sig_issues = receipt_signature_issues(plan["receipt"], ring)
        if sig_issues:
            raise SeedRefused(sig_issues)
        seed_digest = seed_plan_digest(plan)
        if plan.get("seedDigest") != seed_digest:
            raise SeedRefused(
                [f"seed-digest-mismatch:declared:{plan.get('seedDigest')}:computed:{seed_digest}"]
            )
        if plan.get("clockSource") == "override" and not self.allow_clock_override:
            raise SeedRefused(
                [
                    "clock-source:override-refused-without-dev-posture:"
                    "the signed manifest says the release clock was overridden; "
                    "pass --allow-clock-override to this local ledger for a dev run"
                ]
            )
        state = self._load()
        release_id = str(plan["releaseId"])
        existing = state["releases"].get(release_id)
        if existing is not None:
            if existing["seedDigest"] == seed_digest:
                recorded = self._record_new_approvals(existing, plan.get("approvals") or [], ring)
                self._event(
                    state,
                    release_id,
                    "seed-idempotent",
                    actor,
                    {"seedDigest": seed_digest, "approvalsRecorded": recorded},
                )
                self._save(state)
                return {
                    "seeded": False,
                    "idempotent": True,
                    "releaseId": release_id,
                    "seedDigest": seed_digest,
                    "approvalState": existing["approvalState"],
                    "approvalsRecorded": recorded,
                }
            raise SeedConflict([f"seed-conflict:{release_id}:existing-seed-digest-differs"])
        previous_id = plan.get("previousReleaseId")
        if previous_id is not None:
            # The predecessor must exist here and be of the SAME family and
            # dataset — it is the only rollback target this row can ever have.
            problems = previous_release_binding_issues(
                plan, state["releases"].get(str(previous_id)), str(previous_id)
            )
            if problems:
                raise SeedRefused(problems)
        row = {
            **{k: v for k, v in plan.items() if k not in ("approvals", "seedDigest")},
            "seedDigest": seed_digest,
            "status": "released",
            "approvals": [],
            "approvalState": "pending",
            "containsRevokedSource": False,
            "containsDeletedRecords": False,
            "deletedRecordCount": 0,
            "revokedSources": [],
            "consumers": [],
            "seededBy": actor,
            "seededAt": _now(),
        }
        recorded = self._record_new_approvals(row, plan.get("approvals") or [], ring)
        state["releases"][release_id] = row
        self._event(
            state, release_id, "seeded", actor, {"seedDigest": seed_digest, "approvals": recorded}
        )
        self._save(state)
        return {
            "seeded": True,
            "idempotent": False,
            "releaseId": release_id,
            "seedDigest": seed_digest,
            "approvalState": row["approvalState"],
        }

    def _record_new_approvals(
        self, row: dict[str, Any], approvals: Sequence[Mapping[str, Any]], ring: SigningKeyring
    ) -> list[str]:
        """Approvals in a plan that the row does not hold yet: each one
        validated over the ROW's digests (never trusted from the plan)."""
        recorded: list[str] = []
        present = {a.get("kind") for a in row.get("approvals", [])}
        for raw in approvals:
            parsed = ReleaseApproval.from_dict(raw)
            if parsed.kind in present:
                continue
            problems = self._approval_problems(row, parsed, ring)
            if problems:
                raise SeedRefused(problems)
            row["approvals"].append(parsed.to_dict())
            present.add(parsed.kind)
            recorded.append(parsed.kind)
        self._refresh_approval_state(row)
        return recorded

    def _approval_problems(
        self, row: Mapping[str, Any], parsed: ReleaseApproval, ring: SigningKeyring
    ) -> list[str]:
        if parsed.release_id != row["releaseId"]:
            return [f"approval-release-mismatch:{parsed.release_id}"]
        if parsed.kind not in APPROVAL_KINDS:
            return [f"approval-kind-unknown:{parsed.kind}"]
        problems = [
            f"{parsed.kind}:{p}"
            for p in parsed.validate(
                row["releaseManifestDigest"], row["reportsDigest"], row["releaser"], ring
            )
        ]
        others = {
            a.get("approver") for a in row.get("approvals", []) if a.get("kind") != parsed.kind
        }
        if parsed.approver.strip() in others:
            problems.append(
                "approvers-not-distinct:legal_rights-and-educational_data-need-two-people"
            )
        return problems

    def _refresh_approval_state(self, row: dict[str, Any]) -> list[str]:
        approvals = [ReleaseApproval.from_dict(a) for a in row.get("approvals", [])]
        issues = approvals_issues(
            approvals,
            row["releaseManifestDigest"],
            row["reportsDigest"],
            row["releaser"],
            self.keyring,
        )
        row["approvalState"] = "approved" if not issues else "pending"
        row["approvalIssues"] = issues
        return issues

    def record_approval(
        self, release_id: str, approval: Mapping[str, Any], actor: str
    ) -> dict[str, Any]:
        ring = self._require_keyring()
        state = self._load()
        row = state["releases"].get(release_id)
        if row is None:
            raise SeedRefused([f"release-unknown:{release_id}"])
        parsed = ReleaseApproval.from_dict(approval)
        if any(a.get("kind") == parsed.kind for a in row["approvals"]):
            raise SeedRefused([f"approval-kind-duplicated:{parsed.kind}"])
        problems = self._approval_problems(row, parsed, ring)
        if problems:
            raise SeedRefused(problems)
        row["approvals"].append(parsed.to_dict())
        self._refresh_approval_state(row)
        self._event(
            state, release_id, "approval", actor, {"kind": parsed.kind, "approver": parsed.approver}
        )
        self._save(state)
        return {
            "recorded": True,
            "approvalState": row["approvalState"],
            "issues": row["approvalIssues"],
        }

    def activate(self, release_id: str, actor: str) -> dict[str, Any]:
        state = self._load()
        row = state["releases"].get(release_id)
        if row is None:
            raise SeedRefused([f"release-unknown:{release_id}"])
        if row["status"] == "active":
            return {"activated": False, "idempotent": True, "releaseId": release_id}
        issues = self._refresh_approval_state(row)
        blockers = [f"not-approved:{i}" for i in issues]
        blockers.extend(activation_blockers(row, self.allow_clock_override))
        if blockers:
            self._save(state)
            raise SeedRefused(blockers)
        superseded: list[str] = []
        for other_id, other in state["releases"].items():
            if (
                other_id != release_id
                and other["family"] == row["family"]
                and other["datasetName"] == row["datasetName"]
                and other["status"] == "active"
            ):
                other["status"] = "superseded"
                superseded.append(other_id)
                row["previousReleaseId"] = other_id
        row["status"] = "active"
        self._event(state, release_id, "activated", actor, {"superseded": superseded})
        self._save(state)
        return {
            "activated": True,
            "idempotent": False,
            "releaseId": release_id,
            "superseded": superseded,
        }

    def rollback(self, release_id: str, actor: str, reason: str) -> dict[str, Any]:
        if not reason.strip():
            raise SeedRefused(["reason-required"])
        state = self._load()
        row = state["releases"].get(release_id)
        if row is None:
            raise SeedRefused([f"release-unknown:{release_id}"])
        if row["status"] != "active":
            raise SeedRefused([f"not-active:{row['status']}"])
        previous_id = row.get("previousReleaseId")
        previous = state["releases"].get(previous_id) if previous_id else None
        if previous is None:
            raise SeedRefused(["no-previous-release-to-roll-back-to"])
        # The rollback target is BOUND to this release's family and dataset
        # (defence in depth: seed already refused any other predecessor),
        # and no other release of the dataset may be active meanwhile.
        blockers = previous_release_binding_issues(
            row, previous, str(previous_id), prefix="previous-release-"
        )
        blockers.extend(
            f"previous-release-{b}:{previous_id}"
            for b in activation_blockers(previous, self.allow_clock_override)
        )
        if self._refresh_approval_state(previous):
            blockers.append(f"previous-release-not-approved:{previous_id}")
        blockers.extend(
            f"another-release-active-in-dataset:{other_id}"
            for other_id, other in sorted(state["releases"].items())
            if other_id != release_id
            and other["family"] == row["family"]
            and other["datasetName"] == row["datasetName"]
            and other["status"] == "active"
        )
        if blockers:
            raise SeedRefused(blockers)
        row["status"] = "rolled_back"
        previous["status"] = "active"
        self._event(state, release_id, "rolled-back", actor, {"to": previous_id, "reason": reason})
        self._save(state)
        return {"rolledBack": True, "from": release_id, "to": previous_id}

    def tombstone_source(
        self, source_card_id: str, version: str, reason: str, actor: str
    ) -> dict[str, Any]:
        """Tombstone every release citing the card — this edition, or every
        edition with ``version == "*"``. Descendant cards are separate
        targets (the CLI expands them from the card ledger)."""
        if not reason.strip():
            raise SeedRefused(["reason-required"])
        if not source_card_id.strip() or not version.strip():
            raise SeedRefused(["source-card-id-and-version-required"])
        state = self._load()
        affected: list[str] = []
        consumers: list[dict[str, Any]] = []
        for release_id, row in sorted(state["releases"].items()):
            hit = any(
                ref.get("sourceCardId") == source_card_id
                and (version == ANY_VERSION or ref.get("sourceCardVersion") == version)
                for ref in row.get("sourceRefs", [])
            )
            if not hit:
                continue
            row["containsRevokedSource"] = True
            row["revokedSources"].append(
                {"sourceCardId": source_card_id, "version": version, "reason": reason, "at": _now()}
            )
            if row["status"] == "active":
                row["status"] = "revoked"
            affected.append(release_id)
            for consumer in row.get("consumers", []):
                consumer["containsRevokedSource"] = True
                consumers.append({"releaseId": release_id, **consumer})
        self._event(
            state,
            None,
            "tombstone-source",
            actor,
            {"sourceCardId": source_card_id, "version": version, "affected": affected},
        )
        self._save(state)
        return {
            "sourceCardId": source_card_id,
            "version": version,
            "affectedReleases": affected,
            "affectedConsumers": consumers,
        }

    def propagate_deletion(
        self, affected: Sequence[Mapping[str, Any]], reason: str, actor: str
    ) -> dict[str, Any]:
        if not reason.strip():
            raise SeedRefused(["reason-required"])
        state = self._load()
        touched: list[str] = []
        for item in affected:
            release_id = str(item["releaseId"])
            row = state["releases"].get(release_id)
            if row is None:
                raise SeedRefused([f"release-unknown:{release_id}"])
            count = int(item["recordCount"])
            row["containsDeletedRecords"] = True
            row["deletedRecordCount"] += count
            row.setdefault("deletions", []).append(
                {
                    "recordCount": count,
                    "recordHashesDigest": item["recordHashesDigest"],
                    "reason": reason,
                    "at": _now(),
                }
            )
            if row["status"] == "active":
                row["status"] = "deleted"
            for consumer in row.get("consumers", []):
                consumer["containsDeletedRecords"] = True
            touched.append(release_id)
        self._event(
            state, None, "propagate-deletion", actor, {"affected": touched, "reason": reason}
        )
        self._save(state)
        return {"affectedReleases": touched}

    def bind_consumer(
        self, release_id: str, consumer_kind: str, consumer_ref: str, actor: str
    ) -> dict[str, Any]:
        state = self._load()
        row = state["releases"].get(release_id)
        if row is None:
            raise SeedRefused([f"release-unknown:{release_id}"])
        family = RELEASE_FAMILIES[row["family"]]
        if consumer_kind == "training_campaign" and family.purpose_class not in (
            "training",
            "interaction_research",
        ):
            raise SeedRefused(
                [f"consumer-kind-incompatible:{consumer_kind}:for:{family.purpose_class}"]
            )
        row["consumers"].append(
            {
                "consumerKind": consumer_kind,
                "consumerRef": consumer_ref,
                "boundAt": _now(),
                "containsRevokedSource": row["containsRevokedSource"],
                "containsDeletedRecords": row["containsDeletedRecords"],
            }
        )
        self._event(
            state,
            release_id,
            "consumer-bound",
            actor,
            {"consumerKind": consumer_kind, "consumerRef": consumer_ref},
        )
        self._save(state)
        return {"bound": True}


def open_canonical_store(
    spec: str, keyring: SigningKeyring | None = None, allow_clock_override: bool = False
) -> CanonicalStore:
    """``local:<dir>`` → the JSON ledger (``allow_clock_override`` is ITS dev
    posture); ``model-serving`` → the service (URL + credential from the
    environment, else BLOCKED_REAL_ENV), whose posture is its own
    ``AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE`` — never a client flag."""
    if spec.startswith("local:"):
        return LocalCanonicalStore(spec[len("local:") :], keyring, allow_clock_override)
    if spec == "model-serving":
        return ModelServingCanonicalStore.from_env()
    raise ValueError(f"unknown canonical store spec {spec!r} (local:<dir> | model-serving)")


def seed_summary(plan: Mapping[str, Any]) -> dict[str, Any]:
    """What a seed sends, for the operator to see before it goes."""
    return {
        "releaseId": plan["releaseId"],
        "family": plan["family"],
        "manifestKind": plan["manifestKind"],
        "shards": len(plan["shards"]),
        "indexes": [i["indexKind"] for i in plan["indexes"]],
        "artifacts": sorted(plan.get("artifacts") or {}),
        "clockSource": plan.get("clockSource"),
        "previousReleaseId": plan.get("previousReleaseId"),
        "sourceRefs": len(plan["sourceRefs"]),
        "approvals": [a["kind"] for a in plan.get("approvals", [])],
        "seedDigest": plan["seedDigest"],
        "bytes": len(canonical_json(plan).encode("utf-8")),
    }


__all__ = [
    "ACTIVATABLE_STATUSES",
    "ANY_VERSION",
    "MODEL_SERVING_ACTOR_ENV",
    "MODEL_SERVING_TOKEN_ENV",
    "MODEL_SERVING_URL_ENV",
    "SEED_DIGEST_EXCLUDED",
    "SEED_PLAN_KIND",
    "CanonicalStore",
    "LocalCanonicalStore",
    "ModelServingCanonicalStore",
    "RealEnvironmentUnavailable",
    "SeedConflict",
    "SeedRefused",
    "activation_blockers",
    "build_seed_plan",
    "open_canonical_store",
    "previous_release_binding_issues",
    "receipt_binding_issues",
    "receipt_signature_issues",
    "seed_plan_digest",
    "seed_summary",
]
