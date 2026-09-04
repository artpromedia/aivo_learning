#!/usr/bin/env python3
"""Seed canonical stores from a dataset release (CC-28) — METADATA ONLY.

    python ml/scripts/seed_canonical_stores.py seed      --release DIR --canonical local:DIR|model-serving --actor ID [--dry-run] [--allow-clock-override]
    python ml/scripts/seed_canonical_stores.py activate  --release-id ID --canonical … --actor ID [--allow-clock-override]
    python ml/scripts/seed_canonical_stores.py rollback  --release-id ID --canonical … --actor ID --reason TEXT [--allow-clock-override]
    python ml/scripts/seed_canonical_stores.py tombstone-source --source-card-id ID --version V|'*' --reason TEXT [--cards CARDS_DIR] --canonical … --actor ID
    python ml/scripts/seed_canonical_stores.py propagate-deletion --release DIR --record-hashes HASHES.txt --reason TEXT --canonical … --actor ID
    python ml/scripts/seed_canonical_stores.py bind-consumer --release-id ID --kind training_campaign|retrieval_index|evaluation_run --ref REF --canonical … --actor ID
    python ml/scripts/seed_canonical_stores.py status --canonical …

What a seed sends is the release manifest (refs, digests, index
descriptors, gate summaries, source refs, split counts), the signed
receipt, the signed approvals, the bound-artifact refs and status — never
a record. The store binds the plan to the receipt and recomputes the seed
digest. ``--dry-run`` prints the plan summary and sends nothing.
``local:<dir>`` is the offline JSON ledger with the service's rules (it
verifies the receipt signature with ``AIVO_TRAINING_RECEIPT_KEY_V<N>`` and
is BLOCKED_REAL_ENV without one, exit 2); ``model-serving`` is the
model-serving-svc registry over migration 0256, which needs
``AIVO_MODEL_SERVING_URL`` + ``AIVO_MODEL_SERVING_SERVICE_TOKEN`` and is
BLOCKED_REAL_ENV without them (exit 2), never simulated.

A release whose signed manifest says ``clockSource: override`` (released
under ``--clock-override``) is refused by every canonical store — seed,
activate and rollback onto it — unless the store's own dev posture is
set: ``--allow-clock-override`` for the local ledger; for ``model-serving``
the service's ``AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE=1``, never a
client flag. ``previousReleaseId`` must name a seeded release of the SAME
family and dataset (a rollback never crosses families).

``tombstone-source`` names one edition of a card, or every edition with
``--version '*'``; with ``--cards CARDS_DIR`` the card ledger is loaded and
every descendant card (per the CC-11 edition-exact ancestry) is
tombstoned too, so a revocation that propagates down the ancestry reaches
every release citing a descendant.

Exit codes: 0 = done / idempotent no-op; 1 = refused (the output says why);
2 = usage error or BLOCKED_REAL_ENV.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.release_families import digest_of  # noqa: E402
from aivo_ml.corpus.seeding import (  # noqa: E402
    ANY_VERSION,
    CanonicalStore,
    RealEnvironmentUnavailable,
    SeedConflict,
    SeedRefused,
    build_seed_plan,
    open_canonical_store,
    seed_summary,
)
from aivo_ml.corpus.source_cards import (  # noqa: E402
    SourceCardLedger,
    load_card_schema,
    load_cards_from_path,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402


def _out(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False))


def _store(spec: str, allow_clock_override: bool = False) -> CanonicalStore | None:
    try:
        return open_canonical_store(spec, keyring_from_env(), allow_clock_override)
    except RealEnvironmentUnavailable as exc:
        _out({"outcome": "BLOCKED_REAL_ENV", "reason": str(exc)})
    except ValueError as exc:
        _out({"outcome": "usage-error", "reason": str(exc)})
    return None


def _refusal(exc: SeedRefused) -> int:
    _out(
        {
            "outcome": "conflict" if isinstance(exc, SeedConflict) else "refused",
            "issues": exc.issues,
        }
    )
    return 1


def cmd_seed(args: argparse.Namespace) -> int:
    try:
        plan = build_seed_plan(args.release)
    except SeedRefused as exc:
        return _refusal(exc)
    summary = seed_summary(plan)
    if args.dry_run:
        _out({"outcome": "dry-run", "plan": summary})
        return 0
    store = _store(args.canonical, args.allow_clock_override)
    if store is None:
        return 2
    try:
        result = store.seed_release(plan, args.actor)
    except SeedRefused as exc:
        return _refusal(exc)
    except RealEnvironmentUnavailable as exc:
        _out({"outcome": "BLOCKED_REAL_ENV", "reason": str(exc)})
        return 2
    _out(
        {
            "outcome": "seeded" if result.get("seeded") else "idempotent",
            "result": result,
            "plan": summary,
        }
    )
    return 0


def cmd_activate(args: argparse.Namespace) -> int:
    store = _store(args.canonical, args.allow_clock_override)
    if store is None:
        return 2
    try:
        _out({"outcome": "activated", "result": store.activate(args.release_id, args.actor)})
    except SeedRefused as exc:
        return _refusal(exc)
    return 0


def cmd_rollback(args: argparse.Namespace) -> int:
    store = _store(args.canonical, args.allow_clock_override)
    if store is None:
        return 2
    try:
        _out(
            {
                "outcome": "rolled-back",
                "result": store.rollback(args.release_id, args.actor, args.reason),
            }
        )
    except SeedRefused as exc:
        return _refusal(exc)
    return 0


def _tombstone_targets(args: argparse.Namespace) -> list[tuple[str, str]]:
    """The card edition(s) named, plus — with ``--cards`` — every descendant
    card of that edition (or of every edition for ``'*'``)."""
    targets: list[tuple[str, str]] = [(args.source_card_id, args.version)]
    if not args.cards:
        return targets
    ledger = SourceCardLedger(schema=load_card_schema())
    for file, card in load_cards_from_path(Path(args.cards)):
        if not isinstance(card, dict):
            raise ValueError(f"{file}: not a card document")
        outcome = ledger.import_card(card, "cli:seed-canonical-stores", _now())
        if outcome.outcome == "rejected":
            raise ValueError(f"{file}: {outcome.issues[:5]}")
    version = None if args.version == ANY_VERSION else args.version
    for child in ledger.descendants(args.source_card_id, version):
        target = (str(child["sourceId"]), str(child["version"]))
        if target not in targets:
            targets.append(target)
    return targets


def _now() -> str:
    from datetime import UTC, datetime

    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def cmd_tombstone(args: argparse.Namespace) -> int:
    store = _store(args.canonical)
    if store is None:
        return 2
    try:
        targets = _tombstone_targets(args)
    except (ValueError, FileNotFoundError, json.JSONDecodeError) as exc:
        _out({"outcome": "usage-error", "reason": f"{exc.__class__.__name__}: {exc}"})
        return 2
    results = []
    try:
        for source_card_id, version in targets:
            results.append(store.tombstone_source(source_card_id, version, args.reason, args.actor))
    except SeedRefused as exc:
        return _refusal(exc)
    _out(
        {
            "outcome": "tombstoned",
            "targets": [{"sourceCardId": s, "version": v} for s, v in targets],
            "affectedReleases": sorted({r for res in results for r in res["affectedReleases"]}),
            "results": results,
        }
    )
    return 0


def cmd_propagate_deletion(args: argparse.Namespace) -> int:
    hashes = sorted(
        {
            h.strip()
            for h in Path(args.record_hashes).read_text(encoding="utf-8").splitlines()
            if h.strip()
        }
    )
    index_path = Path(args.release) / "record-index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    present = sorted(
        h for h in hashes if any(v["contentSha256"] == h for v in index["records"].values())
    )
    if not present:
        _out({"outcome": "no-op", "reason": "none of the record hashes are held by this release"})
        return 0
    affected = [
        {
            "releaseId": index["releaseId"],
            "recordCount": len(present),
            "recordHashesDigest": digest_of(present),
        }
    ]
    store = _store(args.canonical)
    if store is None:
        return 2
    try:
        result = store.propagate_deletion(affected, args.reason, args.actor)
    except SeedRefused as exc:
        return _refusal(exc)
    _out({"outcome": "propagated", "affected": affected, "result": result})
    return 0


def cmd_bind_consumer(args: argparse.Namespace) -> int:
    store = _store(args.canonical)
    if store is None:
        return 2
    try:
        _out(
            {
                "outcome": "bound",
                "result": store.bind_consumer(args.release_id, args.kind, args.ref, args.actor),
            }
        )
    except SeedRefused as exc:
        return _refusal(exc)
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    store = _store(args.canonical)
    if store is None:
        return 2
    rows = store.list_releases()
    _out(
        {
            "outcome": "ok",
            "store": store.describe(),
            "releases": [
                {
                    "releaseId": r.get("releaseId"),
                    "family": r.get("family"),
                    "status": r.get("status"),
                    "approvalState": r.get("approvalState"),
                    "containsRevokedSource": r.get("containsRevokedSource"),
                    "containsDeletedRecords": r.get("containsDeletedRecords"),
                }
                for r in rows
            ],
        }
    )
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)

    def common(p: argparse.ArgumentParser, actor: bool = True) -> None:
        p.add_argument("--canonical", required=True)
        if actor:
            p.add_argument("--actor", required=True)

    def clock_posture(p: argparse.ArgumentParser) -> None:
        p.add_argument(
            "--allow-clock-override",
            action="store_true",
            help="dev posture of the LOCAL ledger: accept / activate a release whose signed "
            "manifest says clockSource=override (the service decides by its own "
            "AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE)",
        )

    seed = sub.add_parser("seed")
    seed.add_argument("--release", required=True)
    seed.add_argument("--canonical", required=True)
    seed.add_argument("--actor", default="aivo-seed-cli")
    seed.add_argument("--dry-run", action="store_true")
    clock_posture(seed)
    seed.set_defaults(fn=cmd_seed)
    act = sub.add_parser("activate")
    act.add_argument("--release-id", required=True)
    common(act)
    clock_posture(act)
    act.set_defaults(fn=cmd_activate)
    rb = sub.add_parser("rollback")
    rb.add_argument("--release-id", required=True)
    rb.add_argument("--reason", required=True)
    common(rb)
    clock_posture(rb)
    rb.set_defaults(fn=cmd_rollback)
    tomb = sub.add_parser("tombstone-source")
    tomb.add_argument("--source-card-id", required=True)
    tomb.add_argument("--version", required=True, help="an edition, or '*' for every edition")
    tomb.add_argument("--reason", required=True)
    tomb.add_argument("--cards", help="cards dir: also tombstone every descendant card")
    common(tomb)
    tomb.set_defaults(fn=cmd_tombstone)
    dele = sub.add_parser("propagate-deletion")
    dele.add_argument("--release", required=True)
    dele.add_argument("--record-hashes", required=True)
    dele.add_argument("--reason", required=True)
    common(dele)
    dele.set_defaults(fn=cmd_propagate_deletion)
    bind = sub.add_parser("bind-consumer")
    bind.add_argument("--release-id", required=True)
    bind.add_argument("--kind", required=True)
    bind.add_argument("--ref", required=True)
    common(bind)
    bind.set_defaults(fn=cmd_bind_consumer)
    status = sub.add_parser("status")
    common(status, actor=False)
    status.set_defaults(fn=cmd_status)
    args = parser.parse_args(argv)
    return int(args.fn(args))


if __name__ == "__main__":
    raise SystemExit(main())
