#!/usr/bin/env python3
"""Validate Omni-Edu-9B and Omni-Edu-27B acquisition readiness gates (WS3).

Modes:
  --validate-schema   Verify both candidate JSONs carry the required schema,
                      structured acquisitionChecklist gates, and honest
                      openItems without fabricated SHAs/digests. Exits 0 if
                      structurally valid, 1 on schema/integrity violations.
  --strict            Promotion readiness mode. Exits 0 ONLY when every
                      acquisition gate is closed (pinned 40-char sourceRevision,
                      reviewed license with digest, offline safetensors
                      digests, 4-reviewer ladder complete, and WS9 base-model
                      lineage audit recorded). Exits 1 while any gate is open.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
CANDIDATES_DIR = REPO_ROOT / "ml" / "model-stack-candidates"
OMNI_EDU_FILES = ("omni-edu-9b.json", "omni-edu-27b.json")

REQUIRED_CHECKLIST_GATES: tuple[str, ...] = (
    "sourceRevisionPinning",
    "weightLicenseAndLegalReview",
    "offlineSafetensorsVerification",
    "fourReviewerLadder",
    "baseModelLineageAudit",
)

REQUIRED_LADDER_RUNGS: tuple[str, ...] = (
    "01-security",
    "02-legal",
    "03-educational",
    "04-release",
)

_SHA40_RE = re.compile(r"^[0-9a-f]{40}$")
_SHA256_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_ZERO_SHA256 = "sha256:" + "0" * 64


def validate_candidate(path: Path) -> dict[str, Any]:
    """Validate one Omni-Edu candidate JSON and return schema errors + open gates."""
    schema_errors: list[str] = []
    open_gates: list[dict[str, Any]] = []

    if not path.is_file():
        return {
            "file": str(path),
            "schemaValid": False,
            "promotionReady": False,
            "schemaErrors": [f"missing-file:{path}"],
            "openGates": [],
        }

    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {
            "file": str(path),
            "schemaValid": False,
            "promotionReady": False,
            "schemaErrors": [f"json-parse-error:{exc}"],
            "openGates": [],
        }

    if doc.get("schema") != "aivo.model-stack-candidate/1":
        schema_errors.append(f"unexpected-schema:{doc.get('schema')!r}")

    modalities = doc.get("modalities") or {}
    if modalities.get("speechRoute") != "separate_owned_asr_tts":
        schema_errors.append("speechRoute-must-be-separate_owned_asr_tts")

    checklist = doc.get("acquisitionChecklist")
    if not isinstance(checklist, dict):
        schema_errors.append("missing-acquisitionChecklist")
        checklist = {}

    for gate in REQUIRED_CHECKLIST_GATES:
        entry = checklist.get(gate)
        if not isinstance(entry, dict):
            schema_errors.append(f"missing-checklist-gate:{gate}")
            continue
        status = str(entry.get("status") or "").strip().lower()
        if status not in {"open", "closed", "passed"}:
            schema_errors.append(f"invalid-gate-status:{gate}:{status!r}")
        if not str(entry.get("owner") or "").strip():
            schema_errors.append(f"missing-gate-owner:{gate}")
        if status == "open":
            open_gates.append(
                {
                    "gate": gate,
                    "owner": entry.get("owner"),
                    "requiredEvidence": entry.get("requiredEvidence"),
                }
            )

    open_items = doc.get("openItems")
    if not isinstance(open_items, list):
        schema_errors.append("missing-openItems-list")
    else:
        item_gates = {str(i.get("gate") or "") for i in open_items if isinstance(i, dict)}
        for gate_info in open_gates:
            if gate_info["gate"] not in item_gates:
                schema_errors.append(f"open-gate-missing-from-openItems:{gate_info['gate']}")

    # Promotion-level checks (tracked as open gates unless closed with real evidence).
    rev = doc.get("sourceRevision")
    if rev is None:
        if not any(g["gate"] == "sourceRevisionPinning" for g in open_gates):
            open_gates.append({"gate": "sourceRevisionPinning", "reason": "sourceRevision is null"})
    elif not isinstance(rev, str) or not _SHA40_RE.match(rev):
        schema_errors.append(f"invalid-sourceRevision:{rev!r}")

    license_rec = doc.get("weightLicenseRecord") or {}
    license_digest = license_rec.get("licenseTextDigest")
    if license_digest is not None:
        if not isinstance(license_digest, str) or not _SHA256_RE.match(license_digest) or license_digest == _ZERO_SHA256:
            schema_errors.append(f"invalid-licenseTextDigest:{license_digest!r}")
    if not license_rec.get("reviewed") or not license_digest:
        if not any(g["gate"] == "weightLicenseAndLegalReview" for g in open_gates):
            open_gates.append(
                {"gate": "weightLicenseAndLegalReview", "reason": "license unreviewed or digest missing"}
            )

    bf16_artifact = next(
        (
            a
            for a in (doc.get("artifacts") or [])
            if isinstance(a, dict)
            and a.get("artifactFormat") == "safetensors"
            and a.get("precision") == "bf16"
        ),
        None,
    )
    if bf16_artifact is None:
        schema_errors.append("missing-bf16-safetensors-artifact")
    else:
        missing_digests = []
        for field in (
            "weightsDigest",
            "tokenizerDigest",
            "chatTemplateDigest",
            "processorDigest",
            "runtimeImageDigest",
        ):
            val = bf16_artifact.get(field)
            if val is None:
                missing_digests.append(field)
            elif not isinstance(val, str) or not _SHA256_RE.match(val) or val == _ZERO_SHA256:
                schema_errors.append(f"invalid-bf16-digest:{field}:{val!r}")
        if missing_digests and not any(g["gate"] == "offlineSafetensorsVerification" for g in open_gates):
            open_gates.append(
                {
                    "gate": "offlineSafetensorsVerification",
                    "reason": f"unpinned bf16 digests: {', '.join(missing_digests)}",
                }
            )

    ladder = checklist.get("fourReviewerLadder") if isinstance(checklist, dict) else None
    if isinstance(ladder, dict):
        completed = set(ladder.get("completedRungs") or [])
        if set(REQUIRED_LADDER_RUNGS) - completed:
            if not any(g["gate"] == "fourReviewerLadder" for g in open_gates):
                open_gates.append(
                    {
                        "gate": "fourReviewerLadder",
                        "reason": f"missing rungs: {sorted(set(REQUIRED_LADDER_RUNGS) - completed)}",
                    }
                )

    lineage = checklist.get("baseModelLineageAudit") if isinstance(checklist, dict) else None
    if isinstance(lineage, dict):
        if lineage.get("derivedFromQwen") is None:
            if not any(g["gate"] == "baseModelLineageAudit" for g in open_gates):
                open_gates.append(
                    {"gate": "baseModelLineageAudit", "reason": "derivedFromQwen is null"}
                )

    return {
        "file": path.name,
        "candidateSlug": doc.get("candidateSlug"),
        "modelRef": doc.get("modelRef"),
        "admissionClass": doc.get("admissionClass"),
        "schemaValid": not schema_errors,
        "promotionReady": not schema_errors and not open_gates,
        "schemaErrors": schema_errors,
        "openGates": open_gates,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify Omni-Edu candidate acquisition gates.")
    parser.add_argument(
        "--candidates-dir",
        type=Path,
        default=CANDIDATES_DIR,
        help="Directory containing omni-edu-9b.json and omni-edu-27b.json",
    )
    parser.add_argument(
        "--validate-schema",
        action="store_true",
        help="Exit 0 when candidate JSON schema and open-item tracking are valid (even if live gates remain open).",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Promotion gate mode: exit non-zero if any acquisition gate remains open.",
    )
    args = parser.parse_args(argv)

    results = [validate_candidate(args.candidates_dir / name) for name in OMNI_EDU_FILES]
    all_schema_valid = all(r["schemaValid"] for r in results)
    all_promotion_ready = all(r["promotionReady"] for r in results)

    report = {
        "schema": "aivo.omni-edu-acquisition-report/1",
        "mode": "strict" if args.strict else ("validate-schema" if args.validate_schema else "report"),
        "allSchemaValid": all_schema_valid,
        "allPromotionReady": all_promotion_ready,
        "candidates": results,
    }
    print(json.dumps(report, indent=2))

    if not all_schema_valid:
        return 1
    if args.strict and not all_promotion_ready:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
