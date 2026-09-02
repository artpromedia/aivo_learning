"""Normalize an approved raw snapshot into derived records (CC-25).

    python ml/scripts/normalize_snapshot.py run --snapshot-root DIR --manifest snapshot.json \\
        --registry registry.json --out DIR [--now RFC3339] [--config config.json] \\
        [--allow-unsigned] [--json]
    python ml/scripts/normalize_snapshot.py verify RUN_DIR [--skip-signature] [--json]
    python ml/scripts/normalize_snapshot.py diff RUN_A RUN_B [--json]
    python ml/scripts/normalize_snapshot.py schemas [--out DIR] [--check]

`run` reads the snapshot manifest the downloader (CC-24) wrote, resolves
every object's source card in the OFFLINE registry produced by
`ml/scripts/source_cards.py import`, and writes ONE derived version under
`--out/<derived-version-id>/` (content-addressed; an identical re-run is
reused, a different-bytes collision is refused). The run receipt is signed
with `AIVO_TRAINING_RECEIPT_KEY_V<N>` from the environment; without a key
the run is refused unless `--allow-unsigned` (a dev posture recorded on
the receipt). Nothing here fetches from the network.

Exit codes: 0 = completed / verified / identical / schemas in sync;
1 = refused (any object refusal makes the run `refused`), verification
failed, runs differ, or schema drift; 2 = usage, missing inputs, or the
card schema / registry unavailable.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.receipts import verify_document_signature  # noqa: E402
from aivo_ml.corpus.normalize import schemas  # noqa: E402
from aivo_ml.corpus.normalize.pipeline import (  # noqa: E402
    NormalizationConfig,
    NormalizationRefused,
    RawSnapshotManifest,
    SnapshotManifestInvalid,
    normalize_snapshot,
)
from aivo_ml.corpus.normalize.provenance import diff_runs, verify_outputs  # noqa: E402
from aivo_ml.corpus.source_cards import (  # noqa: E402
    SchemaUnsupported,
    SourceCardLedger,
    load_card_schema,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(payload: dict[str, Any], as_json: bool, lines: list[str]) -> None:
    if as_json:
        print(json.dumps(payload, indent=2, sort_keys=True))
        return
    for line in lines:
        print(line)


def _load_config(path: str | None) -> NormalizationConfig:
    if path is None:
        return NormalizationConfig()
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("config must be a JSON object")
    known = set(NormalizationConfig.__dataclass_fields__)
    unknown = set(raw) - known
    if unknown:
        raise ValueError(f"config:unknown-keys:{sorted(unknown)}")
    return NormalizationConfig(**raw)


def cmd_run(args: argparse.Namespace) -> int:
    schema = load_card_schema(args.schema)
    registry = Path(args.registry)
    if not registry.exists():
        print(f"REFUSED: registry {registry} does not exist", file=sys.stderr)
        return 2
    ledger = SourceCardLedger.load(registry, schema)
    try:
        manifest = RawSnapshotManifest.load(args.manifest)
    except SnapshotManifestInvalid as exc:
        print("REFUSED: " + "; ".join(exc.issues), file=sys.stderr)
        return 1
    try:
        config = _load_config(args.config)
    except ValueError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2
    keyring = keyring_from_env()
    try:
        run = normalize_snapshot(
            args.snapshot_root,
            manifest,
            ledger,
            args.out,
            config=config,
            now_iso=args.now or _now(),
            keyring=keyring,
            allow_unsigned=args.allow_unsigned,
        )
    except NormalizationRefused as exc:
        refusal: dict[str, Any] = {
            "command": "run",
            "outcome": "refused",
            "issues": exc.issues,
            "receipt": exc.receipt,
        }
        _emit(refusal, args.json, ["REFUSED: " + "; ".join(exc.issues)])
        return 1
    receipt = run.receipt
    payload: dict[str, Any] = {
        "command": "run",
        "runDir": str(run.run_dir),
        "derivedVersionId": run.derived_version_id,
        "reused": run.reused,
        "outcome": receipt["outcome"],
        "issues": receipt["issues"],
        "counts": receipt["counts"],
        "objects": [
            {
                "rawObjectKey": o["rawObjectKey"],
                "outcome": o["outcome"],
                "classification": o["classification"],
                "trainingEligible": o["trainingEligible"],
                "units": o["units"],
                "exclusions": o["exclusions"],
                "excludedSourceIds": o["excludedSourceIds"],
                "issues": o["issues"],
            }
            for o in receipt["objects"]
        ],
        "signed": receipt.get("signature") is not None,
    }
    lines = [
        f"derived version {run.derived_version_id} ({'reused' if run.reused else 'written'}) "
        f"→ {run.run_dir}",
        f"outcome: {receipt['outcome']}; signed: {payload['signed']}",
        "counts: " + json.dumps(receipt["counts"], sort_keys=True),
    ]
    for o in payload["objects"]:
        lines.append(
            f"  {o['rawObjectKey']}: {o['outcome']} classification={o['classification']} "
            f"training={o['trainingEligible']} units={o['units']} exclusions={o['exclusions']}"
        )
        for issue in o["issues"]:
            lines.append(f"    - {issue}")
    for issue in receipt["issues"]:
        lines.append(f"  ! {issue}")
    _emit(payload, args.json, lines)
    return 0 if receipt["outcome"] == "completed" else 1


def cmd_verify(args: argparse.Namespace) -> int:
    run_dir = Path(args.run_dir)
    receipt_path = run_dir / "run-receipt.json"
    if not receipt_path.exists():
        print(f"REFUSED: {receipt_path} does not exist", file=sys.stderr)
        return 2
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    issues = [f"output:{i}" for i in verify_outputs(run_dir, receipt)]
    issues.extend(f"receipt:{i}" for i in schemas.record_issues("NormalizationRunReceipt", receipt))
    signature = receipt.get("signature")
    if signature is None:
        if not receipt.get("unsignedAllowed"):
            issues.append("signature:missing-and-unsigned-not-allowed")
        elif not args.skip_signature:
            issues.append("signature:absent (unsigned run; pass --skip-signature to accept)")
    elif not args.skip_signature:
        keyring = keyring_from_env()
        if keyring is None:
            issues.append("signature:unverifiable-no-keyring (set AIVO_TRAINING_RECEIPT_KEY_V<N>)")
        else:
            payload = {k: v for k, v in receipt.items() if k != "signature"}
            issues.extend(
                f"signature:{i}" for i in verify_document_signature(payload, signature, keyring)
            )
    for record in receipt.get("objects", []):
        if record.get("outcome") != "normalized":
            issues.append(f"object-refused:{record.get('rawObjectKey')}")
    result: dict[str, Any] = {
        "command": "verify",
        "runDir": str(run_dir),
        "derivedVersionId": receipt.get("derivedVersionId"),
        "outcome": receipt.get("outcome"),
        "issues": issues,
        "verified": not issues,
    }
    _emit(
        result,
        args.json,
        [f"{run_dir}: {'VERIFIED' if not issues else 'FAILED'}", *(f"  - {i}" for i in issues)],
    )
    return 0 if not issues else 1


def cmd_diff(args: argparse.Namespace) -> int:
    try:
        report = diff_runs(Path(args.run_a), Path(args.run_b))
    except FileNotFoundError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2
    lines = [
        f"A {report['runA']['derivedVersionId']}  B {report['runB']['derivedVersionId']}",
        "parser changes: "
        + (
            ", ".join(f"{c['name']}:{c['from']}→{c['to']}" for c in report["parserVersionChanges"])
            or "none"
        ),
    ]
    for channel, delta in report["channels"].items():
        lines.append(
            f"  {channel}: +{len(delta['added'])} -{len(delta['removed'])} "
            f"~{len(delta['changed'])} ={delta['unchanged']}"
        )
    lines.append("identical" if report["identical"] else "DIFFERENT")
    _emit({"command": "diff", **report}, args.json, lines)
    return 0 if report["identical"] else 1


def cmd_schemas(args: argparse.Namespace) -> int:
    if args.check:
        drift = schemas.committed_schema_drift(args.out)
        _emit(
            {"command": "schemas", "check": True, "drift": drift},
            args.json,
            ["schemas in sync" if not drift else "schema drift: " + ", ".join(drift)],
        )
        return 0 if not drift else 1
    written = schemas.write_schemas(args.out)
    _emit(
        {"command": "schemas", "written": [str(p) for p in written]},
        args.json,
        [f"wrote {len(written)} schema files"],
    )
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    ap.add_argument(
        "--schema",
        help="override the TrainingSourceCard schema path (env AIVO_SOURCE_CARD_SCHEMA)",
    )
    sub = ap.add_subparsers(dest="command", required=True)

    r = sub.add_parser("run", help="normalize one snapshot into a derived version")
    r.add_argument("--snapshot-root", required=True)
    r.add_argument("--manifest", required=True, help="snapshot manifest JSON (CC-24 output)")
    r.add_argument("--registry", required=True, help="offline source-card registry JSON")
    r.add_argument("--out", required=True, help="derived-zone root")
    r.add_argument("--now", help="RFC3339 instant for date-sensitive rights checks")
    r.add_argument("--config", help="NormalizationConfig overrides (JSON object)")
    r.add_argument(
        "--allow-unsigned",
        action="store_true",
        help="dev only: write the run without a receipt signature (recorded on the receipt)",
    )
    r.set_defaults(func=cmd_run)

    v = sub.add_parser("verify", help="re-hash a derived version against its receipt")
    v.add_argument("run_dir")
    v.add_argument("--skip-signature", action="store_true")
    v.set_defaults(func=cmd_verify)

    d = sub.add_parser("diff", help="reproducible diff between two derived versions")
    d.add_argument("run_a")
    d.add_argument("run_b")
    d.set_defaults(func=cmd_diff)

    s = sub.add_parser("schemas", help="emit or check the committed JSON Schemas")
    s.add_argument("--out", help="directory (default: the package's schemas/ dir)")
    s.add_argument("--check", action="store_true")
    s.set_defaults(func=cmd_schemas)

    args = ap.parse_args(argv)
    try:
        return int(args.func(args))
    except FileNotFoundError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2
    except SchemaUnsupported as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
