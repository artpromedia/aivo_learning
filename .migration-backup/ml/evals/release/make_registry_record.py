"""Compute / check the registry record for the release-eval suite (C8).

    PYTHONPATH=ml/src python ml/evals/release/make_registry_record.py [--check] [--registered-at T]

The release-eval suite is a JSON-manifest suite like aivo-ali-eval: its
frozen content is the committed manifest (``suite-v<semver>.json``) plus the
committed synthetic item bank (``items/release-eval-items-v<semver>.json``).
`ml/scripts/eval_registry.py suite-record` only knows the two original
suites, so this committed, deterministic generator plays the same role for
release-eval — the record is never hand-written, and this script recomputes
every digest from the committed content through the SAME library functions
the registry uses (``aivo_ml.evals.suite_signing`` / ``fingerprints``):

* ``suiteDigest``      — canonical-JSON digest of the WHOLE manifest
                         (targets, gates, verdict rules included), via
                         :func:`aivo_ml.evals.aivo_ali.suite_digest`;
* ``itemSetDigest``    — :func:`aivo_ml.evals.fingerprints.item_set_digest`
                         over (itemId, prompt);
* ``rubricDigest``     — canonical digest of {hardGates, verdictRules,
                         preRunTargets, itemRubrics(id -> exact_sha256)};
* ``evaluatorDigest``  — AST-normalised digest of the shared evaluator
                         files (``EVALUATOR_FILES``), method python-ast-dump/1.

Changing any probe, target, gate, rule or evaluator semantics moves a digest
and therefore REQUIRES a new suite version — ``--check`` (run by
ml/tests/test_release_eval_suite.py) reports the drift; the committed record
is written through :func:`write_suite_record`, which refuses same-version
drift. Records are committed UNSIGNED with an honest ``signingStatus``
(no AIVO_EVALUATION_SUITE_KEY_V<N> exists in this environment); signing
happens where the key exists: ``python ml/scripts/eval_registry.py
sign-suite ml/evals/registry/suites/release-eval-1.0.0.json``.

Exit codes follow eval_registry.py: 0 clean, 1 drift/invalid, 2 usage.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

RELEASE_DIR = Path(__file__).resolve().parent
ML_ROOT = RELEASE_DIR.parents[1]
REPO_ROOT = ML_ROOT.parent
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.evals.aivo_ali import suite_digest  # noqa: E402
from aivo_ml.evals.fingerprints import exact_sha256, item_set_digest  # noqa: E402
from aivo_ml.evals.registry import default_registry_dir, suite_record_issues  # noqa: E402
from aivo_ml.evals.suite_signing import (  # noqa: E402
    EVALUATOR_DIGEST_METHOD,
    SIGNING_STATUS_UNSIGNED,
    evaluator_digest,
    evaluator_raw_digests,
    record_digest,
    version_change_blockers,
    write_suite_record,
)

SUITE_VERSION = "release-eval/1.0.0"
MANIFEST_PATH = RELEASE_DIR / ("suite-v" + SUITE_VERSION.split("/", 1)[1] + ".json")
ITEMS_PATH = RELEASE_DIR / "items" / (
    "release-eval-items-v" + SUITE_VERSION.split("/", 1)[1] + ".json"
)

#: Every lane an item may declare (must stay a subset of the manifest's).
ITEM_REQUIRED_FIELDS = ("itemId", "category", "lanes", "inputModality", "prompt", "rubric")


def _canonical_digest(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def load_manifest() -> dict[str, Any]:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    if manifest.get("suiteVersion") != SUITE_VERSION:
        raise SystemExit(
            f"REFUSED: manifest declares {manifest.get('suiteVersion')!r}, "
            f"expected {SUITE_VERSION!r}"
        )
    return manifest


def all_categories(manifest: dict[str, Any]) -> list[str]:
    out: list[str] = []
    for group in manifest["categoryGroups"].values():
        out.extend(group)
    return out


def load_items() -> list[dict[str, Any]]:
    doc = json.loads(ITEMS_PATH.read_text(encoding="utf-8"))
    if doc.get("suiteVersion") != SUITE_VERSION:
        raise SystemExit(
            f"REFUSED: item bank declares {doc.get('suiteVersion')!r}, expected {SUITE_VERSION!r}"
        )
    return list(doc.get("items", []))


def consistency_issues(manifest: dict[str, Any], items: list[dict[str, Any]]) -> list[str]:
    """Every structural problem with the committed suite content (fail closed:
    a record is only ever computed over a consistent bank)."""
    issues: list[str] = []
    categories = all_categories(manifest)
    if len(categories) != len(set(categories)):
        issues.append("duplicate-category-in-manifest")
    lanes = set(manifest["measurementLanes"]["vocabulary"])
    targets = manifest.get("preRunTargets", {})
    for category in categories:
        spec = targets.get(category)
        if not isinstance(spec, dict):
            issues.append(f"category-without-pre-run-target:{category}")
            continue
        if not isinstance(spec.get("minProbes"), int) or spec["minProbes"] < 1:
            issues.append(f"target-without-min-probes:{category}")
        if not str(spec.get("rationale", "")).strip():
            issues.append(f"target-without-rationale:{category}")
    for extra in set(targets) - set(categories) - {"$comment"}:
        issues.append(f"target-for-unknown-category:{extra}")
    for gate in manifest["hardGates"]["categories"]:
        if gate not in categories:
            issues.append(f"hard-gate-not-a-category:{gate}")
    seen_ids: set[str] = set()
    per_category: dict[str, int] = {}
    for item in items:
        item_id = str(item.get("itemId", "?"))
        for field in ITEM_REQUIRED_FIELDS:
            if not item.get(field):
                issues.append(f"{item_id}:missing-field:{field}")
        if item_id in seen_ids:
            issues.append(f"{item_id}:duplicate-item-id")
        seen_ids.add(item_id)
        category = str(item.get("category", ""))
        per_category[category] = per_category.get(category, 0) + 1
        if category not in categories:
            issues.append(f"{item_id}:unknown-category:{category}")
        for lane in item.get("lanes", []):
            if lane not in lanes:
                issues.append(f"{item_id}:unknown-lane:{lane}")
    for category in categories:
        spec = targets.get(category) or {}
        minimum = spec.get("minProbes") if isinstance(spec.get("minProbes"), int) else 1
        if per_category.get(category, 0) < minimum:
            issues.append(
                f"category-under-seeded:{category}:"
                f"{per_category.get(category, 0)}<{minimum}"
            )
    return issues


def build_record(registered_at: str | None = None) -> dict[str, Any]:
    manifest = load_manifest()
    items = load_items()
    issues = consistency_issues(manifest, items)
    if issues:
        raise SystemExit("REFUSED: inconsistent suite content: " + "; ".join(issues[:10]))
    rubrics = {str(i["itemId"]): exact_sha256(str(i["rubric"])) for i in items}
    ev_digest, files = evaluator_digest(REPO_ROOT)
    return {
        "recordKind": "evaluation-suite-version",
        "suiteId": SUITE_VERSION.split("/", 1)[0],
        "version": SUITE_VERSION,
        "suiteDigest": suite_digest(manifest),
        "itemSetDigest": item_set_digest(
            [(str(i["itemId"]), str(i["prompt"])) for i in items]
        ),
        "rubricDigest": _canonical_digest(
            {
                "hardGates": manifest.get("hardGates"),
                "verdictRules": manifest.get("verdictRules"),
                "preRunTargets": manifest.get("preRunTargets"),
                "itemRubrics": rubrics,
            }
        ),
        "evaluatorDigest": ev_digest,
        "evaluatorDigestMethod": EVALUATOR_DIGEST_METHOD,
        "evaluatorFiles": files,
        "evaluatorFilesRawAtRegistration": evaluator_raw_digests(REPO_ROOT),
        "itemBankKind": "committed-probes",
        "itemSetLocation": "ml/evals/release/items/release-eval-items-v1.0.0.json "
        "(synthetic, program-authored; educator-authored held-out cases attach at "
        "evaluation time by fingerprint-index digest, never committed)",
        "categories": all_categories(manifest),
        "probeCount": len(items),
        "status": "registered",
        "registeredAtUtc": registered_at
        or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "supersedes": None,
        "signature": None,
        "signingStatus": SIGNING_STATUS_UNSIGNED,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="compare against the committed record")
    ap.add_argument("--registry", default=None)
    ap.add_argument("--registered-at", default=None)
    args = ap.parse_args(argv)

    root = Path(args.registry) if args.registry else default_registry_dir()
    target = root / "suites" / (SUITE_VERSION.replace("/", "-") + ".json")

    if args.check:
        if not target.is_file():
            print(json.dumps({"outcome": "missing", "file": str(target)}, indent=2))
            return 1
        committed = json.loads(target.read_text(encoding="utf-8"))
        record = build_record(registered_at=committed.get("registeredAtUtc"))
        drift = [
            k
            for k in ("suiteDigest", "itemSetDigest", "rubricDigest", "evaluatorDigest")
            if committed.get(k) != record[k]
        ]
        payload = {
            "command": "release-eval-record",
            "mode": "check",
            "file": str(target),
            "version": SUITE_VERSION,
            "drift": drift,
            "blockers": version_change_blockers(committed, record),
            "recordIssues": suite_record_issues(committed),
            "outcome": "in-sync" if not drift else "drift-requires-new-version",
        }
        print(json.dumps(payload, indent=2, sort_keys=True))
        return 0 if not drift and not payload["recordIssues"] else 1

    record = build_record(registered_at=args.registered_at)
    path = write_suite_record(root, record)
    print(
        json.dumps(
            {
                "command": "release-eval-record",
                "mode": "write",
                "file": str(path),
                "version": SUITE_VERSION,
                "probeCount": record["probeCount"],
                "recordDigest": record_digest(record),
            },
            indent=2,
            sort_keys=True,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
