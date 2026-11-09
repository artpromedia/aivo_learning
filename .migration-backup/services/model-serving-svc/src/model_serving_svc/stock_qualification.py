"""The SIGNED stock serving-qualification record store (F01).

A derivative's traffic evidence is cross-checked against the campaign that
trained it (``training_campaigns``). An approved-stock checkpoint has no
campaign, so its results dimension binds to a record from THIS store
instead: one JSON file per qualification, written by the model program's
qualification flow (the measured serving scorecards + signed verdicts
under ``ml/approvals/**``) and HMAC-signed with the SAME training-receipt
keyring the gateway already trusts for derivative receipts
(``AIVO_TRAINING_RECEIPT_KEY_V<N>``).

Fail-closed rules:

  * no store configured (``AIVO_STOCK_SERVING_QUALIFICATIONS_DIR`` unset)
    → :func:`resolver_from_env` returns None and the authority refuses a
    stock traffic stage with ``stock-qualification-registry-unavailable``;
  * a configured store that cannot be read, holds an unparseable file, a
    structurally invalid record or a signature that does not verify →
    :class:`~model_serving_svc.scorecard_authority.StockQualificationRegistryUnavailable`
    (the 503 envelope) — one tampered record file stops the whole store
    loudly rather than being skipped quietly;
  * no keyring in the environment → the same: records that cannot be
    verified qualify nothing.

The store can only ever ADD verifiable evidence; nothing here (and no
environment variable) can lift the signed serving ceiling
(serving_ceiling.py) — both gates must clear independently.

Operator CLI (the runnable procedure for attaching future REAL
measurements — run from the repo with the signing key exported):

    python -m model_serving_svc.stock_qualification issue \\
        --scorecard ml/approvals/<slug>/evidence/<run>/sc-....json \\
        --acquisition-digest sha256:... --expires-at 2027-03-31T00:00:00Z \\
        --evidence-ref ml/approvals/<slug>/evidence/<run>/verdicts/... \\
        --out-dir <store>
    python -m model_serving_svc.stock_qualification revoke <record.json> --reason "..."
    python -m model_serving_svc.stock_qualification verify <record.json>

``issue`` refuses a scorecard with any non-passed category, a structural
defect, an identity/receipt-digest mismatch, or a non-real data origin —
a qualification record over failing evidence must not exist at all.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from model_serving_svc.scorecard_authority import (
    StockQualificationRegistryUnavailable,
    StockQualificationResolver,
)

RECORD_KIND = "stock-serving-qualification/1"
RECORD_SIGNER = "model-serving-svc:stock-serving-qualification"
STORE_DIR_ENV = "AIVO_STOCK_SERVING_QUALIFICATIONS_DIR"
RECORD_STATUSES = ("qualified", "revoked")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")


def record_issues(payload: Mapping[str, Any]) -> list[str]:
    """Every structural problem with an (unsigned) record payload."""
    issues: list[str] = []
    if payload.get("kind") != RECORD_KIND:
        issues.append(f"kind:{payload.get('kind')!r}")
    for field in ("qualificationId", "modelId", "modelVersion"):
        if not isinstance(payload.get(field), str) or not str(payload[field]).strip():
            issues.append(f"missing:{field}")
    for field in ("artifactDigest", "acquisitionDigest"):
        if not isinstance(payload.get(field), str) or not _DIGEST_RE.match(str(payload[field])):
            issues.append(f"missing-or-invalid:{field}")
    if payload.get("status") not in RECORD_STATUSES:
        issues.append(f"status-unknown:{payload.get('status')!r}")
    if not isinstance(payload.get("scorecard"), Mapping) or not payload["scorecard"]:
        issues.append("missing:scorecard")
    issued_at = payload.get("issuedAtUtc")
    if not isinstance(issued_at, str) or not _RFC3339_RE.match(issued_at):
        issues.append("missing-or-invalid-timestamp:issuedAtUtc")
    expires_at = payload.get("expiresAtUtc")
    if expires_at is not None and (
        not isinstance(expires_at, str) or not _RFC3339_RE.match(expires_at)
    ):
        issues.append("invalid-timestamp:expiresAtUtc")
    refs = payload.get("evidenceRefs")
    if not isinstance(refs, list) or not refs or not all(isinstance(r, str) and r for r in refs):
        issues.append("missing:evidenceRefs")
    return issues


def load_verified_records(root: Path) -> list[dict[str, Any]]:
    """Every record in the store, signature-verified. ANY defect raises
    :class:`StockQualificationRegistryUnavailable` — a store that cannot be
    fully verified cannot answer 'no record exists' either."""
    from aivo_ml.acquisition.receipts import verify_document_signature
    from aivo_ml.receipts import keyring_from_env

    if not root.is_dir():
        raise StockQualificationRegistryUnavailable(
            f"stock serving-qualification store is not a directory: {root}"
        )
    if keyring_from_env() is None:
        raise StockQualificationRegistryUnavailable(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> keyring — signed qualification "
            "records cannot be verified, so none can qualify anything"
        )
    records: list[dict[str, Any]] = []
    for path in sorted(root.glob("*.json")):
        try:
            document = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise StockQualificationRegistryUnavailable(
                f"unreadable qualification record {path.name}: {type(exc).__name__}"
            ) from exc
        if not isinstance(document, dict):
            raise StockQualificationRegistryUnavailable(
                f"qualification record {path.name} is not an object"
            )
        signature = document.pop("signature", None)
        if not isinstance(signature, dict):
            raise StockQualificationRegistryUnavailable(
                f"qualification record {path.name} is unsigned"
            )
        sig_issues = verify_document_signature(document, signature)
        if sig_issues:
            raise StockQualificationRegistryUnavailable(
                f"qualification record {path.name} does not verify: {', '.join(sig_issues)}"
            )
        structural = record_issues(document)
        if structural:
            raise StockQualificationRegistryUnavailable(
                f"qualification record {path.name} is malformed: {', '.join(structural)}"
            )
        records.append(document)
    return records


def resolver(root: Path) -> StockQualificationResolver:
    """A resolver over one store directory, keyed exactly like the campaign
    resolver: by the pins registration itself verified."""

    def resolve(artifact_digest: str, acquisition_digest: str) -> Mapping[str, Any] | None:
        for record in load_verified_records(root):
            if (
                record.get("artifactDigest") == artifact_digest
                and record.get("acquisitionDigest") == acquisition_digest
            ):
                return record
        return None

    return resolve


def resolver_from_env() -> StockQualificationResolver | None:
    """The production resolver, or None when no store is configured —
    the authority then refuses a stock traffic stage
    (``stock-qualification-registry-unavailable``), never passes."""
    root = os.environ.get(STORE_DIR_ENV, "").strip()
    if not root:
        return None
    return resolver(Path(root))


# ── Operator CLI ───────────────────────────────────────────────────────────


def _load_json(path: str) -> dict[str, Any]:
    with open(path, encoding="utf-8") as handle:
        loaded = json.load(handle)
    if not isinstance(loaded, dict):
        raise SystemExit(f"REFUSED: {path} is not a JSON object")
    return loaded


def _issue_refusals(scorecard_raw: Mapping[str, Any], acquisition_digest: str) -> list[str]:
    """Why a qualification record may NOT be issued over this scorecard."""
    from aivo_ml.evals import ModelScorecard

    scorecard = ModelScorecard.from_dict(dict(scorecard_raw))
    refusals = [f"scorecard-structural:{i}" for i in scorecard.validate()]
    for result in scorecard.results:
        if result.status != "passed":
            refusals.append(f"category-not-passed:{result.category}:{result.status}")
    if scorecard.data_origin != "real":
        refusals.append(f"data-origin-not-real:{scorecard.data_origin}")
    if scorecard.receipt_digest != acquisition_digest:
        # The measured run must have been minted against THIS acquisition
        # scope; a record cannot re-bind someone else's measurement.
        refusals.append(
            f"receipt-digest-not-acquisition-digest:{scorecard.receipt_digest}"
            f"!={acquisition_digest}"
        )
    return refusals


def _cmd_issue(args: argparse.Namespace) -> int:
    from aivo_ml.acquisition.receipts import sign_document
    from aivo_ml.evals import ModelScorecard
    from aivo_ml.receipts import keyring_from_env

    from model_serving_svc import serving_ceiling

    ring = keyring_from_env()
    if ring is None:
        print("REFUSED: no AIVO_TRAINING_RECEIPT_KEY_V<N> in this shell — nothing will be written")
        return 2
    scorecard_raw = _load_json(args.scorecard)
    refusals = _issue_refusals(scorecard_raw, args.acquisition_digest)
    if refusals:
        print("REFUSED: this scorecard cannot back a qualification record:")
        for refusal in refusals:
            print(f"  - {refusal}")
        return 1
    scorecard = ModelScorecard.from_dict(scorecard_raw)
    ceiling = serving_ceiling.ceiling_for(scorecard.model_id)
    if ceiling is not None:
        # A record and the ceiling gate independently: issuing one does NOT
        # authorize traffic while the signed cap stands.
        print(
            f"note: signed ceiling '{ceiling.name}' (max stage {ceiling.max_stage}) is in "
            f"force for {scorecard.model_id}; this record does not and cannot lift it"
        )
    payload: dict[str, Any] = {
        "kind": RECORD_KIND,
        "qualificationId": args.qualification_id
        or f"sq-{scorecard.model_id}-{scorecard.scorecard_id}",
        "modelId": scorecard.model_id,
        "modelVersion": scorecard.model_version,
        "artifactDigest": scorecard.artifact_digest,
        "acquisitionDigest": args.acquisition_digest,
        "status": "qualified",
        "scorecard": scorecard_raw,
        "issuedAtUtc": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        **({"expiresAtUtc": args.expires_at} if args.expires_at else {}),
        "evidenceRefs": list(args.evidence_ref),
    }
    structural = record_issues(payload)
    if structural:
        print(f"REFUSED: record would be malformed: {', '.join(structural)}")
        return 1
    signed = {**payload, "signature": sign_document(payload, RECORD_SIGNER, ring)}
    out_dir = Path(args.out_dir or os.environ.get(STORE_DIR_ENV, "").strip() or ".")
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{payload['qualificationId']}.json"
    if out.exists():
        print(f"REFUSED: {out} already exists — revoke or delete it deliberately first")
        return 1
    out.write_text(json.dumps(signed, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"signed qualification record written: {out}")
    return 0


def _cmd_revoke(args: argparse.Namespace) -> int:
    from aivo_ml.acquisition.receipts import sign_document, verify_document_signature
    from aivo_ml.receipts import keyring_from_env

    ring = keyring_from_env()
    if ring is None:
        print("REFUSED: no AIVO_TRAINING_RECEIPT_KEY_V<N> in this shell — nothing will be written")
        return 2
    path = Path(args.record)
    document = _load_json(str(path))
    signature = document.pop("signature", None)
    if not isinstance(signature, dict) or verify_document_signature(document, signature):
        print(
            "REFUSED: the existing record's signature does not verify — a revocation "
            "must supersede a genuine record, not launder a tampered one"
        )
        return 1
    document["status"] = "revoked"
    document["revokedAtUtc"] = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    document["revocationReason"] = args.reason
    signed = {**document, "signature": sign_document(document, RECORD_SIGNER, ring)}
    path.write_text(json.dumps(signed, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"record revoked: {path}")
    return 0


def _cmd_verify(args: argparse.Namespace) -> int:
    from aivo_ml.acquisition.receipts import verify_document_signature

    document = _load_json(args.record)
    signature = document.pop("signature", None)
    issues: list[str] = []
    if not isinstance(signature, dict):
        issues.append("unsigned")
    else:
        issues.extend(verify_document_signature(document, signature))
    issues.extend(record_issues(document))
    print(json.dumps({"outcome": "valid" if not issues else "invalid", "issues": issues}, indent=2))
    return 0 if not issues else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)
    issue = sub.add_parser("issue", help="sign a qualification record over a measured scorecard")
    issue.add_argument("--scorecard", required=True, help="measured serving scorecard JSON")
    issue.add_argument("--acquisition-digest", required=True)
    issue.add_argument("--qualification-id", default="")
    issue.add_argument("--expires-at", default="")
    issue.add_argument("--evidence-ref", action="append", required=True)
    issue.add_argument("--out-dir", default="")
    revoke = sub.add_parser("revoke", help="revoke an issued record (re-signed)")
    revoke.add_argument("record")
    revoke.add_argument("--reason", required=True)
    verify = sub.add_parser("verify", help="verify a record's signature and structure")
    verify.add_argument("record")
    args = parser.parse_args(argv)
    return {"issue": _cmd_issue, "revoke": _cmd_revoke, "verify": _cmd_verify}[args.command](args)


if __name__ == "__main__":
    sys.exit(main())
