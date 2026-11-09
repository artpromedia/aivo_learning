#!/usr/bin/env python3
"""Release a versioned dataset FAMILY (CC-28).

    python ml/scripts/release_dataset.py families
    python ml/scripts/release_dataset.py release --request REQUEST.json --records RECORDS.jsonl
        --rights RIGHTS.json --manifest CORPUS-MANIFEST.json --cards CARDS_DIR --receipts RECEIPTS_DIR
        [--eval-items EVAL.jsonl] [--evaluation-index INDEX.json] --store local:DIR --out DIR
        [--allow-unsigned] [--clock-override ISO]
    python ml/scripts/release_dataset.py verify   --release DIR --store local:DIR
    python ml/scripts/release_dataset.py approve  --release DIR --kind legal_rights|educational_data
        --approver ID --rationale TEXT [--decided-at T] [--yes]
    python ml/scripts/release_dataset.py check-approvals --release DIR
    python ml/scripts/release_dataset.py restore  --receipt release-receipt.json --store local:DIR --out DIR

Runs OFFLINE. The store is the LOCAL store (``local:<dir>``); the
authoritative object store needs per-store credentials this environment does
not hold and is reported as BLOCKED_REAL_ENV (exit 2), never simulated.
Signing keys come from the environment (``AIVO_TRAINING_RECEIPT_KEY_V<N>``);
without one, ``release`` refuses unless ``--allow-unsigned`` (a dev posture
recorded in the receipt), ``approve`` refuses outright, and ``restore``
refuses (an unverifiable receipt restores nothing).

The release clock is the SYSTEM clock: the licence effective-date re-check,
the card-state derivation, ``releasedAt`` and the split salt all use it, and
``now`` in the request document is refused (exit 2). A replay / dev run may
pass ``--clock-override <iso>`` (or ``AIVO_RELEASE_CLOCK_OVERRIDE``): the
override is then RECORDED as ``clockSource: override`` in the signed
manifest and receipt (the approvers see it) and every canonical store
refuses to seed or activate that release unless its own dev posture is set.

Every output is ids, digests, counts and issue codes — never record text.

Exit codes: 0 = released / verified / approved / restored; 1 = refused (the
output says why); 2 = usage error, missing input, or BLOCKED_REAL_ENV.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.receipts import SigningRequired  # noqa: E402
from aivo_ml.corpus.manifest import CorpusManifest  # noqa: E402
from aivo_ml.corpus.release_families import (  # noqa: E402
    APPROVAL_KINDS,
    CLOCK_OVERRIDE_ENV,
    RELEASE_FAMILIES,
    FamilyReleaseRefused,
    FamilyReleaseRequest,
    IncompatibleRelease,
    RealObjectStoreUnavailable,
    ReleaseApproval,
    approvals_issues,
    digest_of,
    family_separation_issues,
    load_approvals,
    load_release,
    open_release_store,
    release_family,
    verify_release,
)
from aivo_ml.corpus.restore import RestoreRefused, restore_release  # noqa: E402
from aivo_ml.corpus.rights import RightsLedger  # noqa: E402
from aivo_ml.corpus.source_cards import (  # noqa: E402
    SourceCardLedger,
    load_card_schema,
    load_cards_from_path,
)
from aivo_ml.evals.fingerprints import FingerprintIndex  # noqa: E402
from aivo_ml.receipts import keyring_from_env  # noqa: E402


def _out(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False))


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _load_cards(path: Path, now_iso: str) -> SourceCardLedger:
    """The card ledger from an exported cards directory. Decisions ride
    with each card (``export_cards`` writes them) and ``import_card``
    derives the card's state from them; their signatures are verified per
    record by the provenance-chain gate at release time."""
    ledger = SourceCardLedger(schema=load_card_schema())
    for file, card in load_cards_from_path(path):
        if not isinstance(card, dict):
            raise ValueError(f"{file}: not a card document")
        outcome = ledger.import_card(card, "cli:release-dataset", now_iso)
        if outcome.outcome == "rejected":
            raise ValueError(f"{file}: {outcome.issues[:5]}")
    return ledger


def _load_records(path: Path) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not raw.strip():
            continue
        record = json.loads(raw)
        if not isinstance(record, dict):
            raise ValueError(f"{path}:{line_no}: not an object")
        out.append(record)
    return out


def _load_eval_items(path: Path | None) -> list[tuple[str, str]]:
    if path is None:
        return []
    items: list[tuple[str, str]] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        if raw.strip():
            row = json.loads(raw)
            items.append((str(row["id"]), str(row["text"])))
    return items


def _receipt_digests(path: Path) -> tuple[str, ...]:
    return tuple(
        sorted(digest_of(json.loads(p.read_text(encoding="utf-8"))) for p in path.glob("*.json"))
    )


def cmd_families(_args: argparse.Namespace) -> int:
    issues = family_separation_issues()
    _out(
        {
            "outcome": "valid" if not issues else "invalid",
            "issues": issues,
            "families": {k: f.to_dict() for k, f in RELEASE_FAMILIES.items()},
        }
    )
    return 0 if not issues else 1


def cmd_release(args: argparse.Namespace) -> int:
    try:
        store = open_release_store(args.store)
    except RealObjectStoreUnavailable as exc:
        _out({"outcome": "BLOCKED_REAL_ENV", "reason": str(exc)})
        return 2
    request_doc = json.loads(Path(args.request).read_text(encoding="utf-8"))
    if "now" in request_doc:
        _out(
            {
                "outcome": "usage-error",
                "reason": "request.now is not honoured: the release clock is the system clock; "
                "a replay or dev run must pass --clock-override <iso> (or "
                f"{CLOCK_OVERRIDE_ENV}), which is recorded as clockSource=override in the "
                "signed manifest and receipt",
            }
        )
        return 2
    override = str(args.clock_override or os.environ.get(CLOCK_OVERRIDE_ENV) or "").strip()
    now_iso = override or _now()
    clock_source = "override" if override else "wall-clock"
    try:
        cards = _load_cards(Path(args.cards), now_iso)
        request = FamilyReleaseRequest(
            family_id=str(request_doc["family"]),
            dataset_name=str(request_doc["datasetName"]),
            dataset_version=str(request_doc["datasetVersion"]),
            records=_load_records(Path(args.records)),
            manifest=CorpusManifest.load(args.manifest),
            rights=RightsLedger.load(args.rights),
            source_cards=cards,
            known_receipt_digests=_receipt_digests(Path(args.receipts)),
            eval_items=_load_eval_items(Path(args.eval_items) if args.eval_items else None),
            evaluation_index=(
                FingerprintIndex.from_dict(
                    json.loads(Path(args.evaluation_index).read_text(encoding="utf-8"))
                )
                if args.evaluation_index
                else None
            ),
            training_document_hashes=tuple(request_doc.get("trainingDocumentHashes") or ()),
            caps={**request_doc.get("caps", {})},
            eval_share=float(request_doc.get("evalShare", 0.2)),
            releaser=str(request_doc.get("releaser") or "aivo-release-cli"),
            previous_release_id=request_doc.get("previousReleaseId"),
            now=now_iso,
            clock_source=clock_source,
            min_quality_score=float(request_doc.get("minQualityScore", 0.6)),
        )
    except (KeyError, ValueError, FileNotFoundError, json.JSONDecodeError) as exc:
        _out({"outcome": "usage-error", "reason": f"{exc.__class__.__name__}: {exc}"})
        return 2
    keyring = keyring_from_env()
    if keyring is None and not args.allow_unsigned:
        _out(
            {
                "outcome": "BLOCKED_REAL_ENV",
                "reason": "no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment; a release "
                "receipt is never emitted unsigned (pass --allow-unsigned for a dev run)",
            }
        )
        return 2
    try:
        release = release_family(
            request, store, args.out, keyring=keyring, allow_unsigned=args.allow_unsigned
        )
    except IncompatibleRelease as exc:
        _out({"outcome": "refused", "stage": "type-level", "issues": exc.issues})
        return 1
    except FamilyReleaseRefused as exc:
        _out({"outcome": "refused", "stage": "gates", "issues": exc.issues[:200]})
        return 1
    _out(
        {
            "outcome": "released",
            "releaseId": release.request_id,
            "family": release.family.family_id,
            "manifestKind": release.family.manifest_kind,
            "releaseDir": str(release.out_dir),
            "releaseManifestDigest": release.release_receipt["releaseManifestDigest"],
            "releasedAt": release.release_manifest["releasedAt"],
            "clockSource": release.release_manifest["clockSource"],
            "shards": len(release.shard_refs),
            "splits": release.release_manifest["splits"].get("counts", {}),
            "gateSummary": release.release_manifest["gateSummary"],
            # The five artifacts are BOUND: their digests sit in the release
            # manifest (covered by the approvals) and in the signed receipt.
            "artifactDigests": {n: r["digest"] for n, r in release.artifact_refs.items()},
            "signed": release.release_receipt["signature"] is not None,
        }
    )
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    try:
        store = open_release_store(args.store)
    except RealObjectStoreUnavailable as exc:
        _out({"outcome": "BLOCKED_REAL_ENV", "reason": str(exc)})
        return 2
    manifest, receipt = load_release(args.release)
    issues = verify_release(store, manifest, receipt, keyring_from_env(), release_dir=args.release)
    _out(
        {
            "outcome": "verified" if not issues else "failed",
            "releaseId": manifest["releaseId"],
            "shards": len(manifest["shards"]),
            "artifacts": len(manifest.get("artifacts") or {}),
            "issues": issues,
        }
    )
    return 0 if not issues else 1


def cmd_approve(args: argparse.Namespace) -> int:
    if args.kind not in APPROVAL_KINDS:
        _out({"outcome": "usage-error", "reason": f"kind must be one of {APPROVAL_KINDS}"})
        return 2
    keyring = keyring_from_env()
    if keyring is None:
        _out(
            {
                "outcome": "BLOCKED_REAL_ENV",
                "reason": "no AIVO_TRAINING_RECEIPT_KEY_V<N>; an approval is never recorded unsigned",
            }
        )
        return 2
    manifest, _receipt = load_release(args.release)
    approval = ReleaseApproval(
        release_id=manifest["releaseId"],
        kind=args.kind,
        approver=args.approver,
        decided_at=args.decided_at or _now(),
        rationale=args.rationale,
        release_manifest_digest_seen=digest_of(manifest),
        reports_digest_seen=manifest["reportsDigest"],
    )
    print("You are about to SIGN this release approval, in your name:", file=sys.stderr)
    for key, value in approval.payload().items():
        print(f"  {key:30s}: {value}", file=sys.stderr)
    if not args.yes:
        try:
            if input("Type 'sign' to confirm: ").strip().lower() != "sign":
                _out({"outcome": "refused", "issues": ["not-confirmed"]})
                return 1
        except EOFError:
            _out({"outcome": "refused", "issues": ["no-tty-to-confirm; re-run with --yes"]})
            return 1
    existing = load_approvals(args.release)
    if any(a.kind == args.kind for a in existing):
        _out({"outcome": "refused", "issues": [f"approval-kind-already-recorded:{args.kind}"]})
        return 1
    try:
        approval.sign(keyring)
    except SigningRequired as exc:
        _out({"outcome": "BLOCKED_REAL_ENV", "reason": str(exc)})
        return 2
    # Validate the NEW approval together with the ones on disk: self-approval
    # and a second kind signed by the same person are refused here, not only
    # at seed / activation time. A still-missing other kind is expected.
    problems = [
        i
        for i in approvals_issues(
            [*existing, approval],
            digest_of(manifest),
            manifest["reportsDigest"],
            manifest["releaser"],
            keyring,
        )
        if not i.startswith("approval-missing:")
    ]
    if problems:
        _out({"outcome": "refused", "issues": problems})
        return 1
    target = Path(args.release) / "approvals" / f"{args.kind}.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        json.dumps(approval.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    _out({"outcome": "approved", "kind": args.kind, "approver": args.approver, "path": str(target)})
    return 0


def cmd_check_approvals(args: argparse.Namespace) -> int:
    manifest, _receipt = load_release(args.release)
    approvals = load_approvals(args.release)
    issues = approvals_issues(
        approvals,
        digest_of(manifest),
        manifest["reportsDigest"],
        manifest["releaser"],
        keyring_from_env(),
    )
    _out(
        {
            "outcome": "approved" if not issues else "pending",
            "releaseId": manifest["releaseId"],
            "approvals": [
                {"kind": a.kind, "approver": a.approver, "decidedAt": a.decided_at}
                for a in approvals
            ],
            "issues": issues,
        }
    )
    return 0 if not issues else 1


def cmd_restore(args: argparse.Namespace) -> int:
    try:
        store = open_release_store(args.store)
    except RealObjectStoreUnavailable as exc:
        _out({"outcome": "BLOCKED_REAL_ENV", "reason": str(exc)})
        return 2
    receipt = json.loads(Path(args.receipt).read_text(encoding="utf-8"))
    try:
        result = restore_release(store, receipt, args.out, keyring_from_env())
    except RestoreRefused as exc:
        _out({"outcome": "refused", "issues": exc.issues})
        return 1
    _out(
        {
            "outcome": "restored",
            "releaseId": result.release_id,
            "out": str(result.out_dir),
            "verifiedShards": result.verified_shards,
            "verifiedIndexes": result.verified_indexes,
            "verifiedArtifacts": result.verified_artifacts,
        }
    )
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("families").set_defaults(fn=cmd_families)
    rel = sub.add_parser("release")
    for name in (
        "--request",
        "--records",
        "--rights",
        "--manifest",
        "--cards",
        "--receipts",
        "--store",
        "--out",
    ):
        rel.add_argument(name, required=True)
    rel.add_argument("--eval-items")
    rel.add_argument("--evaluation-index")
    rel.add_argument("--allow-unsigned", action="store_true")
    rel.add_argument(
        "--clock-override",
        help="release under this ISO-8601 UTC instant instead of the system clock (dev / "
        "replay posture, recorded as clockSource=override in the signed manifest and "
        f"receipt; also read from {CLOCK_OVERRIDE_ENV})",
    )
    rel.set_defaults(fn=cmd_release)
    ver = sub.add_parser("verify")
    ver.add_argument("--release", required=True)
    ver.add_argument("--store", required=True)
    ver.set_defaults(fn=cmd_verify)
    app = sub.add_parser("approve")
    app.add_argument("--release", required=True)
    app.add_argument("--kind", required=True)
    app.add_argument("--approver", required=True)
    app.add_argument("--rationale", required=True)
    app.add_argument("--decided-at")
    app.add_argument("--yes", action="store_true")
    app.set_defaults(fn=cmd_approve)
    chk = sub.add_parser("check-approvals")
    chk.add_argument("--release", required=True)
    chk.set_defaults(fn=cmd_check_approvals)
    res = sub.add_parser("restore")
    res.add_argument("--receipt", required=True)
    res.add_argument("--store", required=True)
    res.add_argument("--out", required=True)
    res.set_defaults(fn=cmd_restore)
    args = parser.parse_args(argv)
    return int(args.fn(args))


if __name__ == "__main__":
    raise SystemExit(main())
