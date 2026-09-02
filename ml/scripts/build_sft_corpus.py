#!/usr/bin/env python3
"""Build, verify and stage the AIVO-owned pedagogy/SFT corpus (CC-27).

Commands (run from ``ml/``: ``PYTHONPATH=src python3 scripts/build_sft_corpus.py …``):

``build``
    Loads every AIVO-owned seed source content-addressed, generates the
    template corpus deterministically (``--seed``), runs the verification
    pipeline (contract + JSON Schema, independent deterministic tool
    recomputation, pedagogy rules, PII/secret/identifier scans, dedup,
    contamination against the evaluation items and — when
    ``--fingerprint-index`` is given — the CC-22 firewall), applies the
    signed educator decisions in the review ledger, measures coverage against
    the matrix, and writes the honest manifest. Output goes OUTSIDE Git by
    default (``ml/build/sft-corpus``). A missing ``--eval-items`` file REFUSES
    the build (an absent scan is not a clean scan); without
    ``--fingerprint-index`` the manifest records the private-evaluation pass
    as ``BLOCKED_REAL_ENV`` with the operator command, and lists it as a
    release blocker. The exit code is 0 when the build completed, whatever
    its status; pass ``--require-release-candidate`` to fail unless every
    blocker is clear.

``attest``
    Records the owner attestation (DATA_RIGHTS_PLAN §2.2) as a SIGNED row
    under your own named identity. Refuses without a signing key.

``status``
    Prints the rights-basis status and the last manifest summary.

House rules: reports are real scans over the written items; the manifest
never claims ``release-candidate`` while a blocker stands; the teacher-model
path is not run here (no governed client in this repository → the ``build``
summary reports it as BLOCKED_REAL_ENV).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_DIR / "src"))

from aivo_ml.acquisition.receipts import SigningRequired, sign_document  # noqa: E402
from aivo_ml.corpus.sft_corpus.balance import measure_coverage  # noqa: E402
from aivo_ml.corpus.sft_corpus.example_contract import load_example_schema  # noqa: E402
from aivo_ml.corpus.sft_corpus.generator import DEFAULT_SEED, generate_corpus  # noqa: E402
from aivo_ml.corpus.sft_corpus.review import (  # noqa: E402
    DATASET_NAME,
    LEDGER_FILENAME,
    apply_reviews,
    build_release_candidate_manifest,
    dataset_lines,
    load_ledger,
    release_candidates,
)
from aivo_ml.corpus.sft_corpus.seeds import (  # noqa: E402
    ATTESTATION_SIGNATURES_FILE,
    ATTESTATION_SIGNER_ROLE,
    attestation_payload,
    load_seeds,
    rights_basis_status,
)
from aivo_ml.corpus.sft_corpus.teacher_provenance import (  # noqa: E402
    TEACHER_CLIENT_ENV,
    TeacherGenerationRefused,
    teacher_client_from_env,
)
from aivo_ml.corpus.sft_corpus.verification import verifier_sids, verify_corpus  # noqa: E402
from aivo_ml.evals.fingerprints import FingerprintIndex, FingerprintKeyRequired  # noqa: E402
from aivo_ml.receipts import keyring_from_env  # noqa: E402

DEFAULT_OUT = ML_DIR / "build" / "sft-corpus"
DEFAULT_EVAL_ITEMS = ML_DIR / "tests" / "fixtures" / "eval-assets" / "heldout-documents.jsonl"
CORPUS_VERSION = "0.1.0"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


FIXTURE_MARKER = str(Path("tests") / "fixtures")


def _load_eval_items(path: Path) -> list[tuple[str, str]]:
    """Evaluation items for the n-gram scan. A missing file is an error: the
    build must never proceed on an empty scan it did not ask for."""
    items: list[tuple[str, str]] = []
    if not path.exists():
        raise FileNotFoundError(f"evaluation items file not found: {path}")
    for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        line = raw.strip()
        if not line:
            continue
        record = json.loads(line)
        items.append((str(record.get("id") or f"eval-{line_no}"), str(record.get("text") or "")))
    return items


def _eval_items_record(path: Path, count: int) -> dict[str, Any]:
    """Where the n-gram evaluation items came from, without absolute paths.
    A file under ``tests/fixtures`` is a FIXTURE: the scan it feeds is never a
    private-evaluation pass."""
    resolved = path.resolve()
    try:
        shown = str(resolved.relative_to(ML_DIR))
    except ValueError:
        shown = resolved.name
    scope = "fixture" if FIXTURE_MARKER in str(resolved) else "supplied"
    return {"path": shown, "scope": scope, "count": count}


def cmd_build(args: argparse.Namespace) -> int:
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    eval_path = Path(args.eval_items)
    try:
        eval_items = _load_eval_items(eval_path)
    except FileNotFoundError as exc:
        print(f"REFUSED: {exc}; an absent evaluation-items file is not an empty scan")
        return 1
    index = None
    if args.fingerprint_index:
        # A serialised CC-22 index is keyed; its key comes ONLY from the
        # operator's environment (AIVO_EVALUATION_FINGERPRINT_KEY_V<N>). Without
        # it the index is sealed and the build refuses rather than scan half-keyed.
        try:
            index = FingerprintIndex.from_dict(
                json.loads(Path(args.fingerprint_index).read_text(encoding="utf-8"))
            ).resolve_key()
        except (ValueError, FingerprintKeyRequired) as exc:
            print(f"REFUSED: fingerprint index unusable ({exc}); BLOCKED_REAL_ENV")
            return 1
    bundle = load_seeds()
    schema = load_example_schema()
    keyring = keyring_from_env()

    examples = generate_corpus(bundle, seed=args.seed)
    result = verify_corpus(examples, bundle, eval_items, schema, evaluation_index=index)
    result.reports["contamination"]["evalItemsSource"] = _eval_items_record(
        eval_path, len(eval_items)
    )

    ledger_path = Path(args.ledger) if args.ledger else out / LEDGER_FILENAME
    rows = load_ledger(ledger_path)
    reviewed, review_report = apply_reviews(result.accepted, rows, keyring)
    coverage = measure_coverage(reviewed, bundle, verifier_sids())
    signatures = Path(args.signatures) if args.signatures else None
    rights = rights_basis_status(bundle, keyring, signatures)
    manifest = build_release_candidate_manifest(
        examples,
        result.accepted,
        reviewed,
        bundle,
        coverage,
        result.reports,
        rights,
        args.seed,
        CORPUS_VERSION,
        rows=rows,
        keyring=keyring,
    )
    manifest["reviewLedger"] = {
        "path": str(ledger_path),
        "applied": review_report["applied"],
        "ignoredRows": len(review_report["ignored"]),
    }
    manifest["teacherModelPath"] = _teacher_path_record(dict(os.environ))

    verified_path = out / f"{DATASET_NAME}.verified.jsonl"
    verified_path.write_text("\n".join(dataset_lines(reviewed)) + "\n", encoding="utf-8")
    approved = release_candidates(reviewed, rows, keyring)
    candidate_path = out / f"{DATASET_NAME}.release-candidate.jsonl"
    if approved:
        candidate_path.write_text("\n".join(dataset_lines(approved)) + "\n", encoding="utf-8")
    elif candidate_path.exists():
        candidate_path.unlink()
    _write_json(out / f"{DATASET_NAME}.manifest.json", manifest)
    _write_json(out / "verification-report.json", result.to_dict())
    _write_json(out / "coverage-report.json", coverage.to_dict())
    _write_json(out / "review-report.json", review_report)

    counts = manifest["counts"]
    contamination = result.reports["contamination"]
    print(
        f"[{DATASET_NAME}] generated={counts['generated']} verified={counts['verified']} "
        f"approved={counts['approved']} rejected={counts['rejected']} pending={counts['pending']} "
        f"coverage={coverage.status} rights={rights['status']} "
        f"firewall={contamination['firewallStatus']} status={manifest['status']}"
    )
    for blocker in manifest["releaseBlockers"]:
        print(f"  blocker: {blocker}")
    for kind, report in result.reports.items():
        print(f"  report {kind}: {report['status']} ({report['count']})")
    print(
        f"  contamination: n-gram {contamination['ngramStatus']} over "
        f"{contamination['evalItemsSource']['scope']} evaluation items "
        f"({contamination['evalItems']}); firewall {contamination['firewallStatus']}"
        + (
            f" — operator: {contamination['operatorCommand']}"
            if contamination.get("operatorCommand")
            else ""
        )
    )
    print(f"  wrote {verified_path}")
    if args.require_release_candidate and manifest["status"] != "release-candidate":
        print("REFUSING: release candidate required but blockers stand.")
        return 1
    return 0


def _teacher_path_record(env: dict[str, str]) -> dict[str, Any]:
    """The honest teacher-model-path record for this build: BLOCKED_REAL_ENV
    either way (the build never runs the teacher path), with the exact
    blockers when the selector is set but no governed client is injected —
    recorded, never raised, so the build still completes and reports."""
    reason = (
        f"no governed teacher client is configured ({TEACHER_CLIENT_ENV} unset); the path "
        "fails closed without terms/legal basis, pinned model+revision, prompts, "
        "temperature/seed, source digests and moderation version — see SFT_CORPUS_RUNBOOK.md"
    )
    blockers: list[str] = []
    configured = False
    try:
        configured = teacher_client_from_env(env) is not None
    except TeacherGenerationRefused as refused:
        blockers = list(refused.blockers)
        reason = (
            f"{TEACHER_CLIENT_ENV} is set but this repository holds no governed teacher client "
            "or credential; the path refuses (blockers listed) — see SFT_CORPUS_RUNBOOK.md §6"
        )
    return {
        "status": "BLOCKED_REAL_ENV",
        "reason": reason,
        "clientConfigured": configured,
        "blockers": blockers,
    }


def cmd_attest(args: argparse.Namespace) -> int:
    bundle = load_seeds()
    attested_by = args.attested_by.strip()
    if not attested_by:
        print("REFUSED: --attested-by must name a person and role")
        return 1
    payload = attestation_payload(bundle, attested_by, args.statement.strip(), _now())
    try:
        signature = sign_document(payload, ATTESTATION_SIGNER_ROLE, keyring_from_env())
    except SigningRequired:
        print(
            "REFUSED: no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; an owner attestation is a "
            "signed human act and is never recorded unsigned."
        )
        return 1
    path = Path(args.signatures) if args.signatures else bundle.root / ATTESTATION_SIGNATURES_FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps({**payload, "signature": signature}, sort_keys=True) + "\n")
    status = rights_basis_status(bundle, keyring_from_env(), path)
    print(f"attestation row appended to {path}; status now {status['status']}")
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    bundle = load_seeds()
    signatures = Path(args.signatures) if args.signatures else None
    status = rights_basis_status(bundle, keyring_from_env(), signatures)
    print(f"rights basis: {status['status']} ({status['reference']})")
    for reason in status["reasons"]:
        print(f"  {reason}")
    manifest_path = Path(args.out) / f"{DATASET_NAME}.manifest.json"
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        print(f"manifest: status={manifest['status']} counts={manifest['counts']}")
        for blocker in manifest["releaseBlockers"]:
            print(f"  blocker: {blocker}")
    else:
        print(f"manifest: none at {manifest_path} (run build)")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    p_build = sub.add_parser("build", help="generate, verify, apply reviews, write the manifest")
    p_build.add_argument("--seed", type=int, default=DEFAULT_SEED)
    p_build.add_argument("--out", default=str(DEFAULT_OUT))
    p_build.add_argument("--eval-items", default=str(DEFAULT_EVAL_ITEMS))
    p_build.add_argument("--fingerprint-index", default=None, help="CC-22 FingerprintIndex JSON")
    p_build.add_argument("--ledger", default=None, help="review ledger path (default: <out>/…)")
    p_build.add_argument("--require-release-candidate", action="store_true")
    p_build.add_argument("--signatures", default=None, help="owner-attestation signatures path")
    p_build.set_defaults(func=cmd_build)
    p_attest = sub.add_parser("attest", help="record the signed owner attestation")
    p_attest.add_argument("--attested-by", required=True)
    p_attest.add_argument("--statement", required=True)
    p_attest.add_argument("--signatures", default=None, help="owner-attestation signatures path")
    p_attest.set_defaults(func=cmd_attest)
    p_status = sub.add_parser("status", help="rights basis + last manifest summary")
    p_status.add_argument("--out", default=str(DEFAULT_OUT))
    p_status.add_argument("--signatures", default=None, help="owner-attestation signatures path")
    p_status.set_defaults(func=cmd_status)
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
