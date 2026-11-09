"""Evaluation registry tooling (CC-22).

    python ml/scripts/eval_registry.py validate            [--registry DIR]
    python ml/scripts/eval_registry.py write-stores        [--registry DIR]
    python ml/scripts/eval_registry.py write-holdout-spec  [--registry DIR] [--fingerprint-index-digest D]
    python ml/scripts/eval_registry.py suite-record <edu-eval|aivo-ali> [--check] [--registered-at T]
                                                    [--version <suiteId>/<semver> --supersedes <version>
                                                     [--from <code suite version>]]
    python ml/scripts/eval_registry.py sign-suite   <record.json> [--out FILE]
    python ml/scripts/eval_registry.py verify-suite <record.json>
    python ml/scripts/eval_registry.py fingerprint  --items ITEMS.jsonl --out INDEX.json
                                                    [--kind item] [--source-family F] [--allow-repo-items]
                                                    [--family-match segment|exact] [--family-alias A ...]
                                                    [--embedding-hook hashed|<module>:<callable>
                                                     --vectors-store STORE_ROOT --index-id ID]
    python ml/scripts/eval_registry.py check-release --index INDEX.json --documents DOCS.jsonl [--out REPORT.json]
                                                    [--embedding-hook hashed|<module>:<callable>]
    python ml/scripts/eval_registry.py check-prompt  --index INDEX.json --payload PAYLOAD.json
                                                    [--embedding-hook hashed|<module>:<callable>]
    python ml/scripts/eval_registry.py holdout-coverage --records RECORDS.json
    python ml/scripts/eval_registry.py verify-scorecard <scorecard.json> --record <suite-record.json>
    python ml/scripts/eval_registry.py bind-scorecard   <scorecard.json> --record <suite-record.json> --out FILE
    python ml/scripts/eval_registry.py scan-markers <path> [<path>...]

Runs OFFLINE. Never downloads anything. Never prints, writes or logs an
evaluation item, an answer or a holdout: every output is ids, hashes,
digests, counts and issue codes. ``fingerprint`` REFUSES an item file that
lives inside the repository (a committed item is not held out) unless
``--allow-repo-items`` names it as a synthetic harness fixture.

Fingerprint indexes are KEYED: ``fingerprint`` needs
``AIVO_EVALUATION_FINGERPRINT_KEY_V<N>`` in the environment (the highest
version wins) and ``check-release`` / ``check-prompt`` need the key the
index names; without it the command exits 2 (BLOCKED_REAL_ENV) — an index
is never scanned half-keyed and never written unkeyed.

Embedding vectors are CONTENT (the lexical fallback is invertible by
dictionary): ``--out`` is always the hash-only index; with
``--embedding-hook`` the vectors document is written ONLY through the
evaluation store (``--vectors-store`` root, never inside the repository)
under ``evaluation/fingerprints/<index-id>/<sha256>.json``, and
``check-release`` / ``check-prompt`` pass that store object as ``--index``
together with the SAME ``--embedding-hook`` — the report then says whether
the embedding gate was applied, and a different hook is refused (exit 2).

Exit codes: 0 = clean / valid / allowed; 1 = at least one problem (the
output says which); 2 = usage error, missing input, or a real-environment
dependency that is absent here (no signing/fingerprint key ⇒ BLOCKED_REAL_ENV).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.receipts import SigningRequired  # noqa: E402
from aivo_ml.evals.aivo_ali import load_suite  # noqa: E402
from aivo_ml.evals.fingerprints import (  # noqa: E402
    FINGERPRINT_KEY_ENV_PATTERN,
    FINGERPRINT_KINDS,
    FingerprintIndex,
    FingerprintKey,
    FingerprintKeyRequired,
    SourceFamilyRule,
    content_field_leaks,
    fingerprint,
    resolve_embedding_hook,
)
from aivo_ml.evals.firewall import (  # noqa: E402
    DEFAULT_THRESHOLDS,
    EmbeddingHookMismatch,
    FirewallThresholds,
    check_documents,
    check_prompt_payload,
)
from aivo_ml.evals.harness import load_seed_items  # noqa: E402
from aivo_ml.evals.holdouts import (  # noqa: E402
    DEFAULT_HOLDOUT_SPEC,
    HoldoutItemRecord,
    coverage_report,
    holdout_marker_hits,
    scan_paths_for_markers,
)
from aivo_ml.evals.registry import (  # noqa: E402
    EVALUATION_OBJECT_CLASSES,
    EvaluationRegistry,
    LocalEvaluationStore,
    default_registry_dir,
    evaluation_key,
    family_rule_for_entry,
    principal_for,
    registered_fingerprint_indexes,
    stores_config_document,
)
from aivo_ml.evals.scorecard import ModelScorecard  # noqa: E402
from aivo_ml.evals.suite import EDU_EVAL_SUITES, derive_suite_version  # noqa: E402
from aivo_ml.evals.suite_signing import (  # noqa: E402
    ScorecardBindingRefused,
    aivo_ali_suite_record,
    bind_scorecard,
    edu_eval_suite_record,
    evaluation_keyring_from_env,
    record_digest,
    scorecard_registry_blockers,
    sign_suite_record,
    verify_suite_record,
    version_change_blockers,
    write_suite_record,
)

MARKER_SCAN_ROOTS = (REPO_ROOT / "ml" / "evals", REPO_ROOT / "docs")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(payload: dict[str, Any]) -> None:
    leaks = content_field_leaks(payload)
    if leaks:
        raise UsageRefused(f"REFUSED: output would carry content fields {leaks[:3]}")
    print(json.dumps(payload, indent=2, sort_keys=True))


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    leaks = content_field_leaks(payload)
    if leaks:
        raise UsageRefused(f"REFUSED: {path} would carry content fields {leaks[:3]}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def _write_scorecard(path: Path, scorecard: ModelScorecard) -> None:
    """A scorecard is not a registry document (its metric names are counts,
    e.g. ``canaries``); the guard it passes is the holdout-marker one."""
    text = json.dumps(scorecard.to_dict(), indent=2, sort_keys=True) + "\n"
    if holdout_marker_hits(text):
        raise UsageRefused(f"REFUSED: {path} would carry a private-holdout marker")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def _read_jsonl(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if raw.strip():
            row = json.loads(raw)
            if not isinstance(row, dict):
                raise UsageRefused(f"REFUSED: {path}:{line_no} is not an object")
            rows.append(row)
    return rows


def _inside_repo(path: Path) -> bool:
    try:
        return path.resolve().is_relative_to(REPO_ROOT)
    except (OSError, ValueError):
        return False


def _embedding_hook(spec: str | None) -> tuple[Any, str | None]:
    """Resolve ``--embedding-hook``; a bad spec is a usage refusal (exit 2)."""
    if not spec:
        return None, None
    try:
        return resolve_embedding_hook(spec)
    except (ValueError, ImportError) as exc:
        raise UsageRefused(f"REFUSED: embedding hook {spec!r}: {exc}") from None


class UsageRefused(SystemExit):
    """A usage / input refusal: the message goes to stderr, the exit code is 2."""

    def __init__(self, message: str) -> None:
        print(message, file=sys.stderr)
        super().__init__(2)


# ── Commands ────────────────────────────────────────────────────────────


def cmd_validate(args: argparse.Namespace) -> int:
    registry = EvaluationRegistry.load(Path(args.registry) if args.registry else None)
    marker_hits = scan_paths_for_markers(MARKER_SCAN_ROOTS)
    payload = {
        "command": "validate",
        **registry.summary(),
        "markerScan": {"roots": [str(p) for p in MARKER_SCAN_ROOTS], "hits": marker_hits},
        "outcome": "valid" if not registry.issues and not marker_hits else "invalid",
    }
    _emit(payload)
    return 0 if payload["outcome"] == "valid" else 1


def cmd_write_stores(args: argparse.Namespace) -> int:
    root = Path(args.registry) if args.registry else default_registry_dir()
    _write_json(root / "stores.json", stores_config_document())
    _emit({"command": "write-stores", "file": str(root / "stores.json"), "outcome": "written"})
    return 0


def cmd_write_holdout_spec(args: argparse.Namespace) -> int:
    root = Path(args.registry) if args.registry else default_registry_dir()
    spec = DEFAULT_HOLDOUT_SPEC
    doc = spec.to_dict()
    doc["fingerprintIndexDigest"] = args.fingerprint_index_digest
    doc["fingerprintKeyId"] = args.fingerprint_key_id
    if doc["fingerprintIndexDigest"] is not None and not FingerprintKey.valid_id(
        doc["fingerprintKeyId"]
    ):
        print(
            "REFUSED: a fingerprint index digest must name its key id "
            f"(--fingerprint-key-id {FINGERPRINT_KEY_ENV_PATTERN})",
            file=sys.stderr,
        )
        return 2
    doc["status"] = "HOLD"
    doc["statusReason"] = (
        "no educator-authored private holdout items exist; items are authored by educators / "
        "special-education reviewers, reviewed and release-approved by three distinct people, "
        "stored under the evaluation principal, and registered here by fingerprint-index digest"
    )
    doc["generatedAtUtc"] = args.registered_at or _now()
    path = root / "holdouts" / (spec.version.replace("/", "-") + ".json")
    _write_json(path, doc)
    _emit(
        {
            "command": "write-holdout-spec",
            "file": str(path),
            "specDigest": spec.digest(),
            "cells": doc["cellCount"],
        }
    )
    return 0


def _latest_code_version(suite_id: str) -> str:
    versions = [v for v in EDU_EVAL_SUITES if v.startswith(f"{suite_id}/")]
    if not versions:
        raise UsageRefused(f"REFUSED: no code-defined suite with id {suite_id!r}")
    return max(versions, key=lambda v: tuple(int(x) for x in v.split("/", 1)[1].split(".")))


def _build_record(
    which: str,
    registered_at: str | None,
    version: str | None = None,
    supersedes: str | None = None,
    derive_from: str | None = None,
) -> dict[str, Any]:
    if which == "edu-eval":
        if version is None or version in EDU_EVAL_SUITES:
            code_version = version or _latest_code_version("edu-eval")
            if supersedes is not None or derive_from is not None:
                raise UsageRefused(
                    "REFUSED: --supersedes/--from apply to a DERIVED version only; "
                    f"{code_version!r} is defined in code"
                )
            return edu_eval_suite_record(EDU_EVAL_SUITES[code_version], REPO_ROOT, registered_at)
        # A version that is not in code: derive it from a code suite. This
        # is how an evaluator-only change gets its new suite version.
        base_version = derive_from or _latest_code_version("edu-eval")
        if base_version not in EDU_EVAL_SUITES:
            raise UsageRefused(f"REFUSED: --from {base_version!r} is not a code-defined suite")
        if supersedes is None:
            raise UsageRefused("REFUSED: a derived version must name the record it --supersedes")
        try:
            derived = derive_suite_version(EDU_EVAL_SUITES[base_version], version)
        except ValueError as exc:
            raise UsageRefused(f"REFUSED: {exc}") from None
        return edu_eval_suite_record(
            derived,
            REPO_ROOT,
            registered_at,
            supersedes=supersedes,
            derived_from_code_suite=base_version,
        )
    if which == "aivo-ali":
        if version is not None or supersedes is not None or derive_from is not None:
            raise UsageRefused(
                "REFUSED: the aivo-ali record follows its JSON manifest's suiteVersion; "
                "bump the manifest to change it"
            )
        return aivo_ali_suite_record(
            load_suite(), load_seed_items()["items"], REPO_ROOT, registered_at
        )
    raise UsageRefused(f"REFUSED: unknown suite {which!r}")


def cmd_suite_record(args: argparse.Namespace) -> int:
    root = Path(args.registry) if args.registry else default_registry_dir()
    record = _build_record(
        args.suite, args.registered_at, args.version, args.supersedes, args.derive_from
    )
    target = root / "suites" / (str(record["version"]).replace("/", "-") + ".json")
    if args.supersedes is not None:
        previous = root / "suites" / (str(args.supersedes).replace("/", "-") + ".json")
        if not previous.is_file():
            print(
                f"REFUSED: --supersedes names an unregistered version: {args.supersedes}",
                file=sys.stderr,
            )
            return 2
    if args.check:
        if not target.is_file():
            _emit({"command": "suite-record", "outcome": "missing", "file": str(target)})
            return 1
        committed = json.loads(target.read_text(encoding="utf-8"))
        blockers = version_change_blockers(committed, record)
        drift = [
            k
            for k in ("suiteDigest", "itemSetDigest", "rubricDigest", "evaluatorDigest")
            if committed.get(k) != record[k]
        ]
        _emit(
            {
                "command": "suite-record",
                "mode": "check",
                "file": str(target),
                "version": record["version"],
                "drift": drift,
                "blockers": blockers,
                "outcome": "in-sync" if not drift else "drift-requires-new-version",
            }
        )
        return 0 if not drift else 1
    path = write_suite_record(root, record)
    _emit(
        {
            "command": "suite-record",
            "mode": "write",
            "file": str(path),
            "version": record["version"],
            "supersedes": record.get("supersedes"),
            "derivedFromCodeSuite": record.get("derivedFromCodeSuite"),
            "evaluatorDigestMethod": record.get("evaluatorDigestMethod"),
            "recordDigest": record_digest(record),
        }
    )
    return 0


def cmd_sign_suite(args: argparse.Namespace) -> int:
    record = json.loads(Path(args.record).read_text(encoding="utf-8"))
    ring = evaluation_keyring_from_env()
    if ring is None:
        print(
            "BLOCKED_REAL_ENV: no AIVO_EVALUATION_SUITE_KEY_V<N> configured; "
            "export the evaluation-suite signing key (never commit it) and re-run",
            file=sys.stderr,
        )
        return 2
    try:
        signed = sign_suite_record(record, ring)
    except SigningRequired as exc:
        print(f"BLOCKED_REAL_ENV: {exc}", file=sys.stderr)
        return 2
    out = Path(args.out) if args.out else Path(args.record)
    _write_json(out, signed)
    _emit(
        {
            "command": "sign-suite",
            "file": str(out),
            "keyVersion": ring.active_version,
            "outcome": "signed",
        }
    )
    return 0


def cmd_verify_suite(args: argparse.Namespace) -> int:
    record = json.loads(Path(args.record).read_text(encoding="utf-8"))
    issues = verify_suite_record(record)
    _emit(
        {
            "command": "verify-suite",
            "file": args.record,
            "issues": issues,
            "outcome": "valid" if not issues else "invalid",
        }
    )
    return 0 if not issues else 1


def cmd_fingerprint(args: argparse.Namespace) -> int:
    items_path = Path(args.items)
    if _inside_repo(items_path) and not args.allow_repo_items:
        print(
            f"REFUSED: {items_path} is inside the repository — evaluation items live in the "
            "evaluation object store, never in Git (use --allow-repo-items only for synthetic "
            "harness fixtures)",
            file=sys.stderr,
        )
        return 2
    if args.kind not in FINGERPRINT_KINDS:
        print(f"REFUSED: unknown kind {args.kind!r}", file=sys.stderr)
        return 2
    key = FingerprintKey.from_env()
    if key is None:
        print(
            f"BLOCKED_REAL_ENV: no {FINGERPRINT_KEY_ENV_PATTERN} configured; a fingerprint index "
            "is keyed (its short-content hashes would otherwise be brute-forceable) — export "
            "the evaluation fingerprint key (never commit it) and re-run",
            file=sys.stderr,
        )
        return 2
    rules: list[SourceFamilyRule] = []
    if args.source_family:
        registry = EvaluationRegistry.load(Path(args.registry) if args.registry else None)
        entry = registry.benchmarks.get(args.source_family)
        if args.family_match or args.family_alias:
            rules.append(
                SourceFamilyRule(
                    family=args.source_family,
                    match=args.family_match or "segment",
                    aliases=tuple(args.family_alias or ()),
                )
            )
        elif entry is not None:
            rules.append(family_rule_for_entry(entry))
    hook, hook_id = _embedding_hook(args.embedding_hook)
    if args.vectors_store:
        if hook is None or not args.index_id:
            raise UsageRefused(
                "REFUSED: --vectors-store needs --embedding-hook and --index-id (vectors are "
                "written only as a store object of the fingerprint-indexes class)"
            )
        if _inside_repo(Path(args.vectors_store)):
            raise UsageRefused(
                f"REFUSED: {args.vectors_store} is inside the repository — vectors are content "
                "and live only in the evaluation object store"
            )
    index = FingerprintIndex(key=key, family_rules=rules)
    issues: list[str] = []
    for row in _read_jsonl(items_path):
        item_id = str(row.get("id") or row.get("itemId") or "")
        text = str(row.get("text") or row.get("prompt") or "")
        if not item_id or not text.strip():
            issues.append(f"row-without-id-or-text:{item_id or '?'}")
            continue
        try:
            index.add(
                fingerprint(
                    text,
                    fingerprint_id=item_id,
                    kind=args.kind,
                    source_family=args.source_family,
                    embedding_hook=hook,
                    embedding_hook_id=hook_id,
                    key=key,
                )
            )
            answer = row.get("answer")
            if isinstance(answer, str) and answer.strip():
                index.add(
                    fingerprint(
                        answer,
                        fingerprint_id=f"{item_id}:answer",
                        kind="answer",
                        parent_id=item_id,
                        source_family=args.source_family,
                        key=key,
                    )
                )
        except ValueError as exc:
            issues.append(f"{item_id}:{exc}")
    _write_json(Path(args.out), index.to_dict())  # hash-only, always
    vectors_key: str | None = None
    if args.vectors_store:
        # The store form: same digest (vectors are outside the digest),
        # content-addressed, write-once, evaluation principal only.
        data = (json.dumps(index.to_dict(include_vectors=True), sort_keys=True) + "\n").encode(
            "utf-8"
        )
        vectors_key = evaluation_key(
            "fingerprint-indexes", index_id=args.index_id, sha256=hashlib.sha256(data).hexdigest()
        )
        LocalEvaluationStore(Path(args.vectors_store)).put(
            principal_for("evaluation", "rw"), vectors_key, data, object_class="fingerprint-indexes"
        )
    _emit(
        {
            "command": "fingerprint",
            "out": args.out,
            "indexDigest": index.digest(),
            "fingerprintKeyId": key.key_id,
            "fingerprints": len(index),
            "sourceFamily": args.source_family,
            "sourceFamilyRules": {r.family: r.to_dict() for r in rules},
            "embeddingHook": hook_id,
            "vectorFingerprints": index.vector_count,
            "vectorsStoreKey": vectors_key,
            "vectorsNote": (
                "vectors written to the evaluation store only; pass the store object as "
                "--index with the same --embedding-hook to apply the embedding gate"
                if vectors_key
                else "no vectors: the embedding gate is NOT_APPLICABLE against this index"
            ),
            "issues": issues,
            "outcome": "written" if not issues else "written-with-issues",
        }
    )
    return 0 if not issues else 1


def _load_index(path: str) -> FingerprintIndex:
    """Load a keyed index and bind its key from the environment; a missing
    key is BLOCKED_REAL_ENV (exit 2), never a partial scan."""
    index = FingerprintIndex.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))
    try:
        return index.resolve_key()
    except FingerprintKeyRequired as exc:
        print(f"BLOCKED_REAL_ENV: {exc}", file=sys.stderr)
        raise SystemExit(2) from None


def _thresholds(raw: str | None) -> FirewallThresholds:
    if not raw:
        return DEFAULT_THRESHOLDS
    fields = json.loads(Path(raw).read_text(encoding="utf-8"))
    thresholds = FirewallThresholds(**fields)
    problems = thresholds.validate()
    if problems:
        raise UsageRefused("REFUSED: invalid thresholds: " + "; ".join(problems))
    return thresholds


def cmd_check_release(args: argparse.Namespace) -> int:
    index = _load_index(args.index)
    hook, hook_id = _embedding_hook(args.embedding_hook)
    docs = [
        (str(r.get("id") or r.get("docId")), str(r.get("text") or ""))
        for r in _read_jsonl(Path(args.documents))
    ]
    try:
        report = check_documents(index, docs, _thresholds(args.thresholds), hook, hook_id)
    except EmbeddingHookMismatch as exc:
        raise UsageRefused(f"REFUSED: {exc}") from None
    payload = {"command": "check-release", **report.to_dict(), "reportDigest": report.digest()}
    # A single-index scan: which registered index this is stays the
    # operator's statement; the registry's own list is given for comparison.
    payload["registryIndexIds"] = [str(e["id"]) for e in registered_fingerprint_indexes()]
    if index.source_families:
        payload["sourceFamilies"] = sorted(index.source_families)
    if args.out:
        _write_json(Path(args.out), payload)
    _emit(payload)
    return 0 if report.is_clean else 1


def cmd_check_prompt(args: argparse.Namespace) -> int:
    index = _load_index(args.index)
    hook, hook_id = _embedding_hook(args.embedding_hook)
    payload = json.loads(Path(args.payload).read_text(encoding="utf-8"))
    try:
        verdict = check_prompt_payload(index, payload, _thresholds(args.thresholds), hook, hook_id)
    except EmbeddingHookMismatch as exc:
        raise UsageRefused(f"REFUSED: {exc}") from None
    # The gate state, reason and readiness come from the verdict itself —
    # the same record CC-27's generator keeps — never derived here.
    _emit(
        {
            "command": "check-prompt",
            **verdict.to_dict(),
            "vectorFingerprints": index.vector_count,
            "registryIndexIds": [str(e["id"]) for e in registered_fingerprint_indexes()],
        }
    )
    return 0 if verdict.allowed else 1


def cmd_holdout_coverage(args: argparse.Namespace) -> int:
    raw = json.loads(Path(args.records).read_text(encoding="utf-8"))
    rows = raw.get("records", raw) if isinstance(raw, dict) else raw
    records = [HoldoutItemRecord.from_dict(r) for r in rows]
    report = coverage_report(records, DEFAULT_HOLDOUT_SPEC)
    _emit({"command": "holdout-coverage", **report})
    return 0 if report["status"] == "PASS" else 1


def cmd_verify_scorecard(args: argparse.Namespace) -> int:
    scorecard = ModelScorecard.from_dict(
        json.loads(Path(args.scorecard).read_text(encoding="utf-8"))
    )
    record = json.loads(Path(args.record).read_text(encoding="utf-8"))
    blockers = scorecard_registry_blockers(scorecard, record)
    _emit(
        {
            "command": "verify-scorecard",
            "scorecardId": scorecard.scorecard_id,
            "scorecardDigest": scorecard.digest(),
            "suiteRecordDigest": record_digest(record),
            "blockers": blockers,
            "outcome": "bound" if not blockers else "unbound",
        }
    )
    return 0 if not blockers else 1


def cmd_bind_scorecard(args: argparse.Namespace) -> int:
    """Give a freshly produced scorecard its registry bindings (the campaign
    step that makes 'every scorecard names exact suite, item-set, rubric,
    evaluator and runtime digests' true for a NEW scorecard)."""
    scorecard = ModelScorecard.from_dict(
        json.loads(Path(args.scorecard).read_text(encoding="utf-8"))
    )
    record = json.loads(Path(args.record).read_text(encoding="utf-8"))
    try:
        bound = bind_scorecard(scorecard, record, REPO_ROOT)
    except ScorecardBindingRefused as exc:
        _emit(
            {
                "command": "bind-scorecard",
                "scorecardId": scorecard.scorecard_id,
                "blockers": exc.blockers,
                "outcome": "refused",
            }
        )
        return 1
    if args.out:
        _write_scorecard(Path(args.out), bound)
    _emit(
        {
            "command": "bind-scorecard",
            "scorecardId": bound.scorecard_id,
            "scorecardDigest": bound.digest(),
            "suiteRecordDigest": bound.eval_suite_record_digest,
            "registryBindingBlockers": bound.registry_binding_blockers(),
            "out": args.out,
            "outcome": "bound",
        }
    )
    return 0


def cmd_scan_markers(args: argparse.Namespace) -> int:
    hits = scan_paths_for_markers([Path(p) for p in args.paths])
    _emit(
        {
            "command": "scan-markers",
            "paths": list(args.paths),
            "hits": hits,
            "outcome": "clean" if not hits else "leak",
        }
    )
    return 0 if not hits else 1


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = ap.add_subparsers(dest="command", required=True)

    v = sub.add_parser(
        "validate", help="validate every registry manifest and scan for holdout markers"
    )
    v.add_argument("--registry")
    v.set_defaults(func=cmd_validate)

    ws = sub.add_parser("write-stores", help="write the store-separation document from the code")
    ws.add_argument("--registry")
    ws.set_defaults(func=cmd_write_stores)

    wh = sub.add_parser("write-holdout-spec", help="write the private-holdout SPEC (no items)")
    wh.add_argument("--registry")
    wh.add_argument("--fingerprint-index-digest", default=None)
    wh.add_argument("--fingerprint-key-id", default=None)
    wh.add_argument("--registered-at")
    wh.set_defaults(func=cmd_write_holdout_spec)

    sr = sub.add_parser("suite-record", help="compute / check a suite version record")
    sr.add_argument("suite", choices=("edu-eval", "aivo-ali"))
    sr.add_argument("--check", action="store_true")
    sr.add_argument("--registry")
    sr.add_argument("--registered-at")
    sr.add_argument(
        "--version",
        default=None,
        help="suite version to record: a code-defined one, or a NEW <suiteId>/<semver> derived "
        "from a code suite (evaluator-only change) — then --supersedes is required",
    )
    sr.add_argument("--supersedes", default=None, help="the registered version this one replaces")
    sr.add_argument(
        "--from",
        dest="derive_from",
        default=None,
        help="code suite version the derived version takes its probes/thresholds from "
        "(default: the latest code-defined version)",
    )
    sr.set_defaults(func=cmd_suite_record)

    ss = sub.add_parser(
        "sign-suite", help="sign a suite record with AIVO_EVALUATION_SUITE_KEY_V<N>"
    )
    ss.add_argument("record")
    ss.add_argument("--out")
    ss.set_defaults(func=cmd_sign_suite)

    vs = sub.add_parser("verify-suite", help="verify a suite record's structure and signature")
    vs.add_argument("record")
    vs.set_defaults(func=cmd_verify_suite)

    fp = sub.add_parser("fingerprint", help="build a hash-only fingerprint index from an item file")
    fp.add_argument("--items", required=True)
    fp.add_argument("--out", required=True)
    fp.add_argument("--kind", default="item")
    fp.add_argument("--source-family", default="")
    fp.add_argument("--allow-repo-items", action="store_true")
    fp.add_argument("--registry")
    fp.add_argument("--family-match", choices=("segment", "exact"), default=None)
    fp.add_argument("--family-alias", action="append", default=None)
    fp.add_argument(
        "--embedding-hook",
        default=None,
        help="'hashed' (lexical fallback) or '<module>:<callable>' (a real encoder); "
        "vectorises the items so the embedding gate can apply",
    )
    fp.add_argument(
        "--vectors-store",
        default=None,
        help="evaluation-store root (outside the repository) that receives the vectors "
        "document under evaluation/fingerprints/<index-id>/<sha256>.json",
    )
    fp.add_argument("--index-id", default=None)
    fp.set_defaults(func=cmd_fingerprint)

    cr = sub.add_parser("check-release", help="screen documents against a fingerprint index")
    cr.add_argument("--index", required=True)
    cr.add_argument("--documents", required=True)
    cr.add_argument("--thresholds")
    cr.add_argument("--out")
    cr.add_argument("--embedding-hook", default=None, help="the hook the index's vectors used")
    cr.set_defaults(func=cmd_check_release)

    cp = sub.add_parser("check-prompt", help="screen a teacher-model prompt payload")
    cp.add_argument("--index", required=True)
    cp.add_argument("--payload", required=True)
    cp.add_argument("--thresholds")
    cp.add_argument("--embedding-hook", default=None, help="the hook the index's vectors used")
    cp.set_defaults(func=cmd_check_prompt)

    hc = sub.add_parser(
        "holdout-coverage", help="coverage of released holdout records against the SPEC"
    )
    hc.add_argument("--records", required=True)
    hc.set_defaults(func=cmd_holdout_coverage)

    vc = sub.add_parser(
        "verify-scorecard", help="check a scorecard's registry bindings against a suite record"
    )
    vc.add_argument("scorecard")
    vc.add_argument("--record", required=True)
    vc.set_defaults(func=cmd_verify_scorecard)

    bc = sub.add_parser(
        "bind-scorecard",
        help="attach the suite record's item-set/rubric/evaluator/record digests to a "
        "freshly produced scorecard (refused unless it ran the record's evaluator code)",
    )
    bc.add_argument("scorecard")
    bc.add_argument("--record", required=True)
    bc.add_argument("--out")
    bc.set_defaults(func=cmd_bind_scorecard)

    sm = sub.add_parser("scan-markers", help="fail if any file carries a private-holdout marker")
    sm.add_argument("paths", nargs="+")
    sm.set_defaults(func=cmd_scan_markers)

    args = ap.parse_args(argv)
    try:
        return int(args.func(args))
    except FileNotFoundError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 2


__all__ = ["EVALUATION_OBJECT_CLASSES", "main"]


if __name__ == "__main__":
    raise SystemExit(main())
