"""Offline training-source card tooling (CC-11).

    python ml/scripts/source_cards.py validate <card.json | dir>
    python ml/scripts/source_cards.py import   <card.json | dir> --registry <registry.json> [--imported-by <id>]
    python ml/scripts/source_cards.py export   --registry <registry.json> <out-dir>

Runs OFFLINE against a directory of *.json cards — the discovery missions
(CC-13 … CC-21) run `validate` on their evidence output. Every card is
checked against the SAME JSON Schema artifact the TypeScript contract
generates (packages/curriculum-source-contract/schemas/
TrainingSourceCard.schema.json — override with AIVO_SOURCE_CARD_SCHEMA),
then against the cross-field rules; every problem is printed with its
JSON path. `validate` additionally reports the automation issues and
suggested classification the evidence supports, and flags a card whose
recorded suggestion/issues disagree with the evidence (an extractor may
not overstate).

Exit codes: 0 = every card valid / imported / exported; 1 = at least one
problem (the report says which); 2 = usage or schema/registry unavailable.

This tool DECIDES nothing: decisions are signed events recorded through
the model-serving-svc registry API (or `SourceCardLedger.decide` with the
operator's own key). It never downloads anything.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.source_cards import (  # noqa: E402
    SchemaUnsupported,
    SourceCardLedger,
    card_digest,
    card_issues,
    evidence_digest,
    load_card_schema,
    load_cards_from_path,
    resolve_schema_path,
    suggest_classification,
    validate_card,
)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(payload: dict, as_json: bool) -> None:
    if as_json:
        print(json.dumps(payload, indent=2, sort_keys=True))
        return
    for row in payload["cards"]:
        print(f"{row['file']}: {row['outcome']}")
        for issue in row.get("issues", []):
            print(f"  - {issue}")
        for note in row.get("notes", []):
            print(f"  ! {note}")
    print(
        f"{payload['summary']['ok']} ok, {payload['summary']['failed']} failed "
        f"(schema: {payload['schema']})"
    )


def cmd_validate(args: argparse.Namespace) -> int:
    schema = load_card_schema(args.schema)
    now = args.now or _now()
    rows = []
    failed = 0
    for file, card in load_cards_from_path(args.path):
        if isinstance(card, dict) and "__unparseable__" in card:
            rows.append(
                {
                    "file": str(file),
                    "outcome": "invalid",
                    "issues": [f"json:{card['__unparseable__']}"],
                }
            )
            failed += 1
            continue
        try:
            issues = validate_card(card, schema)
        except SchemaUnsupported as exc:
            print(f"REFUSED: {exc}", file=sys.stderr)
            return 2
        row: dict = {
            "file": str(file),
            "outcome": "valid" if not issues else "invalid",
            "issues": issues,
        }
        if not issues:
            derived_issues = card_issues(card, now)
            suggestion = suggest_classification(card, now)
            row["cardDigest"] = card_digest(card)
            row["evidenceDigest"] = evidence_digest(card)
            row["evidenceIssues"] = derived_issues
            row["evidenceSuggestion"] = suggestion
            notes = []
            recorded = card.get("automation", {})
            if recorded.get("suggestedClassification") != suggestion:
                notes.append(
                    f"automation.suggestedClassification:{recorded.get('suggestedClassification')} "
                    f"disagrees with the evidence ({suggestion}) — an extractor may not overstate"
                )
            if sorted(recorded.get("issues", [])) != derived_issues:
                notes.append(
                    f"automation.issues disagree with the evidence: recorded {sorted(recorded.get('issues', []))} "
                    f"vs derived {derived_issues}"
                )
            if notes and args.strict:
                row["outcome"] = "invalid"
                row["issues"] = notes
                failed += 1
            row["notes"] = notes
        else:
            failed += 1
        rows.append(row)
    payload = {
        "command": "validate",
        "schema": str(args.schema or resolve_schema_path()),
        "nowIso": now,
        "cards": rows,
        "summary": {"ok": len(rows) - failed, "failed": failed},
    }
    _emit(payload, args.json)
    return 0 if failed == 0 else 1


def cmd_import(args: argparse.Namespace) -> int:
    schema = load_card_schema(args.schema)
    registry = Path(args.registry)
    ledger = (
        SourceCardLedger.load(registry, schema)
        if registry.exists()
        else SourceCardLedger(schema=schema)
    )
    now = args.now or _now()
    rows = []
    failed = 0
    for file, card in load_cards_from_path(args.path):
        if isinstance(card, dict) and "__unparseable__" in card:
            rows.append(
                {
                    "file": str(file),
                    "outcome": "rejected",
                    "issues": [f"json:{card['__unparseable__']}"],
                }
            )
            failed += 1
            continue
        outcome = ledger.import_card(card, args.imported_by, now)
        row = {"file": str(file), **outcome.to_dict()}
        if outcome.outcome == "rejected":
            failed += 1
        rows.append(row)
    ledger.save(registry)
    payload = {
        "command": "import",
        "schema": str(args.schema or resolve_schema_path()),
        "registry": str(registry),
        "registryDigest": ledger.digest(),
        "nowIso": now,
        "cards": rows,
        "summary": {"ok": len(rows) - failed, "failed": failed},
    }
    _emit(payload, args.json)
    return 0 if failed == 0 else 1


def cmd_export(args: argparse.Namespace) -> int:
    schema = load_card_schema(args.schema)
    registry = Path(args.registry)
    if not registry.exists():
        print(f"REFUSED: registry {registry} does not exist", file=sys.stderr)
        return 2
    ledger = SourceCardLedger.load(registry, schema)
    written = ledger.export_cards(args.out_dir)
    payload = {
        "command": "export",
        "registry": str(registry),
        "registryDigest": ledger.digest(),
        "cards": [{"file": str(p), "outcome": "exported"} for p in written],
        "schema": str(args.schema or resolve_schema_path()),
        "summary": {"ok": len(written), "failed": 0},
    }
    _emit(payload, args.json)
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument(
        "--schema",
        help="override the schema path (default: repo artifact; env AIVO_SOURCE_CARD_SCHEMA)",
    )
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    ap.add_argument("--now", help="RFC3339 instant for date-sensitive checks (default: now)")
    sub = ap.add_subparsers(dest="command", required=True)

    v = sub.add_parser("validate", help="validate one card or every *.json in a directory")
    v.add_argument("path")
    v.add_argument(
        "--strict",
        action="store_true",
        help="fail when the recorded suggestion/issues disagree with the evidence",
    )
    v.set_defaults(func=cmd_validate)

    i = sub.add_parser("import", help="idempotently import cards into an offline registry file")
    i.add_argument("path")
    i.add_argument("--registry", required=True)
    i.add_argument(
        "--imported-by",
        default="cli:source_cards",
        help="opaque importer identity (never an email)",
    )
    i.set_defaults(func=cmd_import)

    e = sub.add_parser("export", help="export every current card revision from a registry file")
    e.add_argument("out_dir")
    e.add_argument("--registry", required=True)
    e.set_defaults(func=cmd_export)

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
