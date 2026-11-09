"""``register-run`` — the ingestion path from a RUN_DIR into the 0255 acquisition ledger (CC-24).

Driver-free on purpose (``aivo-ml`` carries no PostgreSQL driver): the CLI
renders ONE idempotent, transactional SQL script from the signed receipt, the
exclusion ledger, the snapshot manifests and — when a landing zone is given —
the VERIFIED approvals, and the operator applies it with
``psql -v ON_ERROR_STOP=1 -f RUN_DIR/register-run.sql`` (the script is its
own transaction: an error anywhere rolls the whole registration back).

Fail closed BEFORE anything is rendered: the receipt must validate and
verify against the keyring, the plan must hash to the receipt's plan digest,
the ledger file must hash to the receipt's ledger digest, every manifest must
validate and name the receipt and plan digests and its own entry, and no
document may carry a content-shaped key (the DB's
``acquisition_ledger_has_content_key`` guard, mirrored here).

Injection-safe by construction: every value is a dollar-quoted literal under
a random tag that is refused if it occurs anywhere in the data; instants,
digests, ids and counts are checked against the column constraints before
they are embedded.

Idempotent by construction: every INSERT is ``ON CONFLICT DO NOTHING`` on the
table's natural key (plan digest, receipt digest, snapshot identity, object
key, approval identity); exclusion rows ride only with a NEW run row. A
snapshot id names ONE manifest: with ``--landing`` the zone's write-once
manifest (the one approvals sign) is registered — the RUN_DIR copy of an
identical re-acquisition must carry the same identity (id, source edition,
terms digest, object digests) or the run is refused, exactly the landing
zone's own rule. Snapshots are always inserted ``awaiting_review``; the ``approved``
transition is emitted only when the zone holds both approval kinds from two
distinct reviewers — and ``raw_snapshots_review_guard`` re-checks it. An
overstated outcome is refused by ``acquisition_run_outcome_honest`` on the
server, so the script fails as a whole.
"""

# ruff: noqa: S608 — this module IS the SQL renderer: every value is a dollar-quoted
# literal under a random tag proven absent from the data (``_Quoter``), instants /
# digests / ids / counts are validated against the column checks first, and the
# script is applied by the operator with psql (no connection is ever opened here).

from __future__ import annotations

import json
import re
import secrets
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from aivo_ml.acquisition.landing_zone import (
    LandingZone,
    ObjectCorrupt,
    snapshot_identity_fields,
    validate_snapshot_manifest,
)
from aivo_ml.acquisition.plan_verification import entries_digest, plan_digest
from aivo_ml.acquisition.receipts import payload_digest
from aivo_ml.acquisition.receipts_corpus import (
    CorpusAcquisitionReceipt,
    ledger_sha256,
    load_corpus_receipt,
)
from aivo_ml.receipts import SigningKeyring

REGISTRY_EXPORT_VERSION = "1.0.0"

#: Twin of ``acquisition_ledger_has_content_key`` (0255): keys that would make
#: a metadata row carry payload — refused here before the server refuses it.
CONTENT_KEYS: frozenset[str] = frozenset(
    {
        "text",
        "content",
        "body",
        "bodyText",
        "payload",
        "html",
        "extract",
        "passage",
        "excerpt",
        "rawBytes",
        "raw_bytes",
        "base64",
        "document",
        "documentText",
        "answer",
        "answers",
        "answerKey",
        "answer_key",
        "solution",
        "solutions",
    }
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$")
_RUN_ID_RE = re.compile(r"^acqrun-[0-9a-f]{16,32}$")
_SNAPSHOT_ID_RE = re.compile(r"^raw-[0-9a-f]{32}$")
_SOURCE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,63}$")
_PURPOSES = ("model_training", "kt_policy_research", "reference_retrieval", "evaluation")
_APPROVAL_KINDS = ("legal_rights", "educational_data")
_EXCLUSION_KINDS = ("refused", "failed", "excluded", "cancelled")


class RegistryExportRefused(ValueError):
    """The RUN_DIR cannot be registered as it is; ``issues`` say why."""

    def __init__(self, issues: list[str]) -> None:
        super().__init__("register-run refused: " + "; ".join(issues))
        self.issues = issues


def has_content_key(doc: Any) -> bool:
    if isinstance(doc, Mapping):
        return any(str(k) in CONTENT_KEYS or has_content_key(v) for k, v in doc.items())
    if isinstance(doc, list):
        return any(has_content_key(v) for v in doc)
    return False


# ── The bundle (everything checked) ──────────────────────────────────


@dataclass
class RegisterRunBundle:
    run_dir: Path
    receipt: CorpusAcquisitionReceipt
    receipt_digest: str
    plan: dict[str, Any]
    ledger_rows: list[dict[str, Any]]
    snapshots: list[dict[str, Any]]
    #: snapshot id → verified approval documents from the landing zone
    approvals: dict[str, list[dict[str, Any]]] = field(default_factory=dict)
    #: snapshot ids the zone counts as approved (both kinds, two reviewers)
    approved: set[str] = field(default_factory=set)
    #: snapshot id → "run-dir" | "zone" (which manifest bytes were registered)
    manifest_source: dict[str, str] = field(default_factory=dict)


def load_run_bundle(
    run_dir: str | Path,
    plan_doc: Mapping[str, Any],
    keyring: SigningKeyring | None,
    zone: LandingZone | None = None,
) -> RegisterRunBundle:
    """Read and cross-check RUN_DIR (receipt, ledger, snapshots) against the
    plan and, optionally, the landing zone's approvals. Raises
    :class:`RegistryExportRefused` with every problem found."""
    run_dir = Path(run_dir)
    issues: list[str] = []
    receipt_path = run_dir / "receipt.json"
    if not receipt_path.is_file():
        raise RegistryExportRefused([f"receipt-missing:{receipt_path.name}"])
    receipt = load_corpus_receipt(receipt_path)
    issues.extend(f"receipt:{i}" for i in receipt.verify(keyring))
    if not _RUN_ID_RE.match(receipt.run_id):
        issues.append("receipt:invalid:runId")
    if not isinstance(plan_doc, Mapping):
        raise RegistryExportRefused([*issues, "plan:not-an-object"])
    plan = dict(plan_doc)
    if plan_digest(plan) != receipt.plan_digest:
        issues.append("plan-digest-mismatch: the plan is not the one the receipt obeyed")
    if not isinstance(plan.get("entries"), list) or not plan["entries"]:
        issues.append("plan:entries-missing")
    if not isinstance(plan.get("signature"), Mapping):
        issues.append("plan:unsigned")
    for name in ("planId", "planVersion", "issuedAtUtc", "validUntilUtc", "issuedBy"):
        if not str(plan.get(name, "")).strip():
            issues.append(f"plan:missing:{name}")
    for name in ("issuedAtUtc", "validUntilUtc"):
        if not _RFC3339_RE.match(str(plan.get(name, ""))):
            issues.append(f"plan:invalid:{name}")
    if not _DIGEST_RE.match(str(plan.get("sourceDecisionLedgerDigest", ""))):
        issues.append("plan:invalid:sourceDecisionLedgerDigest")
    # exclusion ledger — must hash to what the receipt signed
    ledger_path = run_dir / "exclusions.jsonl"
    lines = ledger_path.read_text(encoding="utf-8").splitlines() if ledger_path.is_file() else []
    if ledger_sha256(lines) != receipt.exclusion_ledger_sha256:
        issues.append(
            "ledger-digest-mismatch: exclusions.jsonl is not the ledger the receipt signed"
        )
    ledger_rows: list[dict[str, Any]] = []
    for n, line in enumerate(lines):
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            issues.append(f"ledger:line-{n}:unparseable")
            continue
        if not isinstance(row, Mapping):
            issues.append(f"ledger:line-{n}:not-an-object")
            continue
        if row.get("kind") not in _EXCLUSION_KINDS:
            issues.append(f"ledger:line-{n}:invalid-kind")
        if not _RFC3339_RE.match(str(row.get("atUtc", ""))):
            issues.append(f"ledger:line-{n}:invalid-atUtc")
        if row.get("runId") != receipt.run_id:
            issues.append(f"ledger:line-{n}:run-id-mismatch")
        ledger_rows.append(dict(row))
    if len(ledger_rows) != receipt.exclusion_count:
        issues.append(f"ledger-count-mismatch:{len(ledger_rows)}!={receipt.exclusion_count}")
    # snapshots — each must validate and name this receipt, plan and entry
    receipt_digest = receipt.digest()
    entries_by_id = {str(e.get("entryId")): e for e in receipt.entries}
    snapshots: list[dict[str, Any]] = []
    for path in sorted((run_dir / "snapshots").glob("*.json")):
        manifest = json.loads(path.read_text(encoding="utf-8"))
        label = f"snapshot:{path.stem}"
        problems = validate_snapshot_manifest(manifest)
        issues.extend(f"{label}:{p}" for p in problems)
        if problems:
            continue
        entry = entries_by_id.get(path.stem)
        if entry is None or entry.get("snapshotId") != manifest.get("snapshotId"):
            issues.append(f"{label}:not-the-entry's-snapshot")
        if manifest.get("acquisitionReceiptDigest") != receipt_digest:
            issues.append(f"{label}:receipt-digest-mismatch")
        if manifest.get("acquisitionPlanDigest") != receipt.plan_digest:
            issues.append(f"{label}:plan-digest-mismatch")
        if not _SNAPSHOT_ID_RE.match(str(manifest.get("snapshotId", ""))):
            issues.append(f"{label}:invalid:snapshotId")
        if not _SOURCE_ID_RE.match(str(manifest.get("sourceCardId", ""))):
            issues.append(f"{label}:invalid:sourceCardId")
        if manifest.get("purpose") not in _PURPOSES:
            issues.append(f"{label}:invalid:purpose")
        if not _RFC3339_RE.match(str(manifest.get("createdAtUtc", ""))):
            issues.append(f"{label}:invalid:createdAtUtc")
        if not manifest.get("objects"):
            issues.append(f"{label}:no-objects")
        for i, obj in enumerate(manifest.get("objects") or []):
            if not _SHA256_RE.match(str(obj.get("sha256", ""))):
                issues.append(f"{label}:objects[{i}]:invalid:sha256")
            if not _RFC3339_RE.match(str(obj.get("retrievedAtUtc", ""))):
                issues.append(f"{label}:objects[{i}]:invalid:retrievedAtUtc")
            if not isinstance(obj.get("httpStatus"), int) or not 100 <= obj["httpStatus"] <= 599:
                issues.append(f"{label}:objects[{i}]:invalid:httpStatus")
        snapshots.append(manifest)
    for entry_id, entry in entries_by_id.items():
        if entry.get("snapshotId") and entry_id not in {
            p.stem for p in (run_dir / "snapshots").glob("*.json")
        }:
            issues.append(f"snapshot-missing:{entry_id}")
    # content-shaped keys — the server would refuse the row; say so here
    for name, doc in (
        ("receipt", receipt.to_dict()),
        ("plan.budgets", plan.get("budgets")),
        ("plan.approvals", plan.get("approvals")),
        *((f"snapshot:{s.get('snapshotId')}", s) for s in snapshots),
    ):
        if has_content_key(doc):
            issues.append(f"{name}:content-shaped-key")
    if issues:
        raise RegistryExportRefused(issues)
    bundle = RegisterRunBundle(
        run_dir=run_dir,
        receipt=receipt,
        receipt_digest=receipt_digest,
        plan=plan,
        ledger_rows=ledger_rows,
        snapshots=snapshots,
    )
    for manifest in snapshots:
        bundle.manifest_source[str(manifest["snapshotId"])] = "run-dir"
    if zone is not None:
        for index, manifest in enumerate(list(snapshots)):
            sid, ver, snap = (
                str(manifest["sourceCardId"]),
                str(manifest["sourceCardVersion"]),
                str(manifest["snapshotId"]),
            )
            # The zone's manifest for this id is the write-once one approvals
            # sign; a re-acquisition's own copy must be the SAME identity.
            try:
                in_zone = zone.read_snapshot(sid, ver, snap)
            except (FileNotFoundError, ObjectCorrupt, OSError, ValueError):
                raise RegistryExportRefused(
                    [f"snapshot:{snap}:missing-or-unreadable-in-landing-zone"]
                ) from None
            if snapshot_identity_fields(in_zone) != snapshot_identity_fields(manifest):
                raise RegistryExportRefused([f"snapshot:{snap}:zone-manifest-identity-mismatch"])
            if validate_snapshot_manifest(in_zone):
                raise RegistryExportRefused([f"snapshot:{snap}:zone-manifest-invalid"])
            registered = manifest
            if in_zone != manifest:
                snapshots[index] = in_zone
                bundle.manifest_source[snap] = "zone"
                registered = in_zone
            docs = zone.approvals(sid, ver, snap, keyring)
            expected = payload_digest({k: v for k, v in registered.items() if k != "signature"})
            for doc in docs:
                if doc.get("snapshotDigest") != expected:
                    raise RegistryExportRefused(
                        [f"approval:{snap}:digest-does-not-name-this-manifest"]
                    )
                if doc.get("kind") not in _APPROVAL_KINDS or "@" in str(doc.get("approver", "")):
                    raise RegistryExportRefused([f"approval:{snap}:invalid"])
                if not _RFC3339_RE.match(str(doc.get("approvedAtUtc", ""))):
                    raise RegistryExportRefused([f"approval:{snap}:invalid:approvedAtUtc"])
            bundle.approvals[snap] = docs
            if snap in zone.approved_snapshot_ids(sid, ver, keyring):
                bundle.approved.add(snap)
    return bundle


# ── Rendering ────────────────────────────────────────────────────────


class _Quoter:
    """Dollar-quoted literals under a tag that provably occurs nowhere in the
    data (checked against the JSON of everything that will be embedded)."""

    def __init__(self, probe: str) -> None:
        for _ in range(8):
            tag = f"$q{secrets.token_hex(6)}$"
            if tag not in probe:
                self.tag = tag
                break
        else:  # pragma: no cover - 2^48 tags against one document
            raise RegistryExportRefused(["quoting-tag-collision"])

    def text(self, value: Any) -> str:
        text = str(value)
        if self.tag in text:  # pragma: no cover - excluded by the probe
            raise RegistryExportRefused(["quoting-tag-collision"])
        return f"{self.tag}{text}{self.tag}"

    def opt_text(self, value: Any) -> str:
        return "NULL" if value is None else self.text(value)

    def jsonb(self, doc: Any) -> str:
        return (
            self.text(json.dumps(doc, sort_keys=True, separators=(",", ":"), ensure_ascii=True))
            + "::jsonb"
        )

    def opt_jsonb(self, doc: Any) -> str:
        return "NULL" if doc is None else self.jsonb(doc)

    def ts(self, iso: Any) -> str:
        if not _RFC3339_RE.match(str(iso)):
            raise RegistryExportRefused([f"invalid-instant:{str(iso)[:32]}"])
        return self.text(iso) + "::timestamptz"

    @staticmethod
    def integer(value: Any) -> str:
        if isinstance(value, bool) or not isinstance(value, int):
            raise RegistryExportRefused([f"invalid-integer:{str(value)[:32]}"])
        return str(value)

    @staticmethod
    def boolean(value: Any) -> str:
        return "true" if bool(value) else "false"


def _digest(value: Any, label: str) -> str:
    if not _DIGEST_RE.match(str(value)):
        raise RegistryExportRefused([f"invalid-digest:{label}"])
    return str(value)


def _sha(value: Any, label: str) -> str:
    if not _SHA256_RE.match(str(value)):
        raise RegistryExportRefused([f"invalid-sha256:{label}"])
    return str(value)


def render_register_run_sql(bundle: RegisterRunBundle, registered_by: str, now_iso: str) -> str:
    """The idempotent, single-transaction script that registers the bundle."""
    if "@" in registered_by or not registered_by.strip():
        raise RegistryExportRefused(["registered-by:must-be-an-opaque-id"])
    receipt = bundle.receipt
    plan = bundle.plan
    probe = json.dumps(
        [
            receipt.to_dict(),
            plan,
            bundle.ledger_rows,
            bundle.snapshots,
            bundle.approvals,
            registered_by,
            now_iso,
        ],
        ensure_ascii=True,
        sort_keys=True,
    )
    q = _Quoter(probe)
    body_tag = f"$do{secrets.token_hex(6)}$"
    if body_tag in probe:  # pragma: no cover - 2^48 tags against one document
        raise RegistryExportRefused(["quoting-tag-collision"])
    statements = 0
    out: list[str] = [
        f"-- register-run {receipt.run_id} (receipt {bundle.receipt_digest}) under plan "
        f"{receipt.plan_digest}; rendered {now_iso} by registry_export {REGISTRY_EXPORT_VERSION}.",
        "-- Idempotent: re-applying inserts nothing. One transaction (BEGIN … COMMIT below):",
        '--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f register-run.sql',
        "BEGIN;",
        f"DO {body_tag}",
        "DECLARE",
        "  v_run uuid;",
        "  v_attempt integer;",
        "  v_snapshot uuid;",
        "BEGIN",
    ]
    # -- plan --------------------------------------------------------------
    entries = list(plan["entries"])
    out.append(
        "  INSERT INTO acquisition_plans (plan_id, plan_digest, plan_version, issued_at, "
        "valid_until, issued_by, source_decision_ledger_digest, entries_digest, entry_count, "
        "budgets, approvals, signature, registered_by)\n"
        "  VALUES ("
        + ", ".join(
            (
                q.text(plan["planId"]),
                q.text(_digest(receipt.plan_digest, "planDigest")),
                q.text(plan["planVersion"]),
                q.ts(plan["issuedAtUtc"]),
                q.ts(plan["validUntilUtc"]),
                q.text(plan["issuedBy"]),
                q.text(_digest(plan["sourceDecisionLedgerDigest"], "sourceDecisionLedgerDigest")),
                q.text(_digest(entries_digest(entries), "entriesDigest")),
                q.integer(len(entries)),
                q.jsonb(plan.get("budgets") or {}),
                q.jsonb(plan.get("approvals") or []),
                q.jsonb(plan["signature"]),
                q.text(registered_by),
            )
        )
        + ")\n  ON CONFLICT (plan_digest) DO NOTHING;"
    )
    statements += 1
    # -- run + exclusions (only with a NEW run row) -------------------------
    receipt_doc = receipt.to_dict()
    out.append(
        "  SELECT id INTO v_run FROM acquisition_runs WHERE receipt_digest = "
        f"{q.text(_digest(bundle.receipt_digest, 'receiptDigest'))};"
    )
    out.append("  IF v_run IS NULL THEN")
    out.append(
        "    SELECT coalesce(max(attempt), 0) + 1 INTO v_attempt FROM acquisition_runs "
        f"WHERE run_id = {q.text(receipt.run_id)};"
    )
    out.append(
        "    INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, "
        "cancelled, resumed, fixture_mode, unsigned_allowed, started_at, finished_at, "
        "landing_zone, budgets_planned, budgets_consumed, exclusion_ledger_sha256, "
        "exclusion_count, receipt, signature, registered_by)\n"
        "    VALUES ("
        + ", ".join(
            (
                q.text(receipt.run_id),
                "v_attempt",
                q.text(receipt.plan_digest),
                q.text(bundle.receipt_digest),
                q.text(receipt.outcome),
                q.boolean(receipt.cancelled),
                q.boolean(receipt.resumed),
                q.boolean(receipt.fixture_mode),
                q.boolean(receipt.unsigned_allowed),
                q.ts(receipt.started_at),
                q.ts(receipt.finished_at),
                q.jsonb(receipt.landing_zone),
                q.jsonb(receipt.budgets_planned),
                q.jsonb(receipt.budgets_consumed),
                q.opt_text(
                    _sha(receipt.exclusion_ledger_sha256, "exclusionLedgerSha256")
                    if receipt.exclusion_ledger_sha256 is not None
                    else None
                ),
                q.integer(receipt.exclusion_count),
                q.jsonb(receipt_doc),
                q.opt_jsonb(receipt.signature),
                q.text(registered_by),
            )
        )
        + ")\n    RETURNING id INTO v_run;"
    )
    statements += 2
    if bundle.ledger_rows:
        values = ",\n".join(
            "      (v_run, "
            + ", ".join(
                (
                    q.text(row["entryId"]),
                    q.text(row["sourceCardId"]),
                    q.text(row["sourceCardVersion"]),
                    q.opt_text(row.get("objectRef")),
                    q.text(row["kind"]),
                    q.text(str(row["reason"])[:400]),
                    q.text(row.get("detail") or ""),
                    q.ts(row["atUtc"]),
                )
            )
            + ")"
            for row in bundle.ledger_rows
        )
        out.append(
            "    INSERT INTO acquisition_exclusions (run_id, entry_id, source_card_id, "
            "source_card_version, object_ref, kind, reason, detail, excluded_at)\n"
            "    VALUES\n" + values + ";"
        )
        statements += 1
    out.append("  END IF;")
    # -- snapshots + objects + approvals -------------------------------------
    parser_versions: dict[tuple[str, str], str | None] = {}
    for entry in receipt.entries:
        for obj in entry.get("objects") or []:
            parser_versions[(str(entry.get("snapshotId")), str(obj.get("objectRef")))] = obj.get(
                "parserVersion"
            )
    for manifest in bundle.snapshots:
        sid = str(manifest["sourceCardId"])
        ver = str(manifest["sourceCardVersion"])
        snap = str(manifest["snapshotId"])
        objects = list(manifest["objects"])
        identity = (
            f"source_card_id = {q.text(sid)} AND source_card_version = {q.text(ver)} "
            f"AND snapshot_id = {q.text(snap)}"
        )
        out.append(f"  -- snapshot {snap} of {sid}@{ver}")
        out.append(
            "  INSERT INTO raw_snapshots (snapshot_id, run_id, source_card_id, "
            "source_card_version, source_card_digest, terms_snapshot_sha256, "
            "robots_snapshot_sha256, purpose, authority_id, authority_version, snapshot_digest, "
            "acquisition_plan_digest, acquisition_receipt_digest, object_count, total_bytes, "
            "review_state, divergence, supersedes_snapshot_id, manifest)\n"
            "  VALUES ("
            + ", ".join(
                (
                    q.text(snap),
                    "v_run",
                    q.text(sid),
                    q.text(ver),
                    q.text(_digest(manifest["sourceCardDigest"], "sourceCardDigest")),
                    q.text(_sha(manifest["termsSnapshotSha256"], "termsSnapshotSha256")),
                    q.opt_text(
                        _sha(manifest["robotsSnapshotSha256"], "robotsSnapshotSha256")
                        if manifest.get("robotsSnapshotSha256")
                        else None
                    ),
                    q.text(manifest["purpose"]),
                    q.text(manifest.get("authorityId") or sid),
                    q.text(manifest.get("authorityVersion") or ver),
                    q.text(payload_digest({k: v for k, v in manifest.items() if k != "signature"})),
                    q.text(_digest(manifest["acquisitionPlanDigest"], "acquisitionPlanDigest")),
                    q.text(
                        _digest(manifest["acquisitionReceiptDigest"], "acquisitionReceiptDigest")
                    ),
                    q.integer(len(objects)),
                    q.integer(sum(int(o.get("byteSize", 0)) for o in objects)),
                    q.text("awaiting_review"),
                    q.jsonb(list(manifest.get("divergence") or [])),
                    q.opt_text(manifest.get("supersedesSnapshotId")),
                    q.jsonb(manifest),
                )
            )
            + ")\n  ON CONFLICT (source_card_id, source_card_version, snapshot_id) DO NOTHING;"
        )
        out.append(f"  SELECT id INTO v_snapshot FROM raw_snapshots WHERE {identity};")
        statements += 2
        connector_version = str((manifest.get("connector") or {}).get("version") or "unknown")
        values = ",\n".join(
            "    (v_snapshot, "
            + ", ".join(
                (
                    q.text(obj["objectRef"]),
                    q.text(obj["objectKey"]),
                    q.text(_sha(obj["sha256"], "objects.sha256")),
                    q.integer(int(obj.get("byteSize", 0))),
                    q.text(str(obj.get("mediaType") or "application/octet-stream")[:128]),
                    q.integer(int(obj["httpStatus"])),
                    q.text(urlsplit(str(obj.get("finalUrl") or "")).netloc[:255] or "unknown"),
                    q.opt_text(obj.get("etag")),
                    q.opt_text(obj.get("lastModified")),
                    q.ts(obj["retrievedAtUtc"]),
                    q.text(connector_version[:32]),
                    q.opt_text(parser_versions.get((snap, str(obj["objectRef"])))),
                )
            )
            + ")"
            for obj in objects
        )
        out.append(
            "  INSERT INTO raw_objects (snapshot_id, object_ref, object_key, sha256, byte_size, "
            "media_type, http_status, final_url_host, etag, last_modified, retrieved_at, "
            "connector_version, parser_version)\n  VALUES\n"
            + values
            + "\n  ON CONFLICT (snapshot_id, object_key) DO NOTHING;"
        )
        statements += 1
        for doc in bundle.approvals.get(snap, []):
            out.append(
                "  INSERT INTO raw_snapshot_approvals (snapshot_id, kind, approver, rationale, "
                "snapshot_digest, approved_at, signature)\n  VALUES ("
                + ", ".join(
                    (
                        "v_snapshot",
                        q.text(doc["kind"]),
                        q.text(doc["approver"]),
                        q.text(doc.get("rationale") or ""),
                        q.text(_digest(doc["snapshotDigest"], "approval.snapshotDigest")),
                        q.ts(doc["approvedAtUtc"]),
                        q.jsonb(doc["signature"]),
                    )
                )
                + ")\n  ON CONFLICT (snapshot_id, kind, approver) DO NOTHING;"
            )
            statements += 1
        if snap in bundle.approved:
            out.append(
                "  -- both approval kinds from two distinct reviewers are in the zone; the "
                "review guard re-checks the rows above"
            )
            out.append(
                "  UPDATE raw_snapshots SET review_state = 'approved' "
                "WHERE id = v_snapshot AND review_state = 'awaiting_review';"
            )
            statements += 1
    out.append("END")
    out.append(f"{body_tag};")
    out.append("COMMIT;")
    out.append(f"-- {statements} statement(s)")
    return "\n".join(out) + "\n"


__all__ = [
    "CONTENT_KEYS",
    "REGISTRY_EXPORT_VERSION",
    "RegisterRunBundle",
    "RegistryExportRefused",
    "has_content_key",
    "load_run_bundle",
    "render_register_run_sql",
]
