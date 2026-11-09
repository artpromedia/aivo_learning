"""Bundle SBOM, vulnerability and provenance records (CC-35).

Three records ride inside every runtime bundle, each honest about what
produced it:

* **SBOM** — when ``syft`` is installed the bundle directory is scanned
  into a CycloneDX document and the record says ``fullSbom: true``. When
  it is not, the deterministic per-file inventory of
  :mod:`aivo_ml.acquisition.sbom` is written instead and is LABELLED
  ``aivo-file-inventory (not-a-full-SBOM)`` — the record carries the exact
  operator command that produces the real one. An inventory never claims
  to be a software bill of materials.
* **Vulnerability record** — when ``grype`` is installed the SBOM is
  scanned and the findings are recorded; otherwise the record is
  ``BLOCKED_REAL_ENV`` with the operator command. Readiness treats an
  unscanned bundle as blocked, never as clean.
* **Provenance** — an in-toto Statement (SLSA provenance v1 predicate)
  whose subjects are the bundle's artifact files and whose materials are
  the signed training receipt, the qualification scorecard, the base
  snapshot, the tokenizer, the builder code SHA and the container digest.
  Signed with the receipt keyring when one is held; unsigned provenance is
  recorded as such (``signatureStatus: BLOCKED_REAL_ENV``).

Stdlib-only; external tools are invoked by absolute path with a bounded
timeout and their absence is recorded, never guessed.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import SigningRequired, sign_document
from aivo_ml.acquisition.sbom import build_sbom as build_file_inventory
from aivo_ml.receipts import SigningKeyring

SYFT_BINARY = "syft"
GRYPE_BINARY = "grype"
SBOM_KIND_FULL = "cyclonedx-syft"
SBOM_KIND_INVENTORY = "aivo-file-inventory (not-a-full-SBOM)"
VULNERABILITY_KIND = "bundle-vulnerability-record/1"
PROVENANCE_STATEMENT_TYPE = "https://in-toto.io/Statement/v1"
PROVENANCE_PREDICATE_TYPE = "https://slsa.dev/provenance/v1"
BUNDLE_BUILD_TYPE = "https://aivo.learning/build-types/runtime-bundle/2"
TOOL_TIMEOUT_SECONDS = 300
#: grype severities that FAIL a bundle when a scanner is present.
FAILING_SEVERITIES: tuple[str, ...] = ("Critical", "High")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()


def tool_version(binary: str) -> str | None:
    """``<tool> version`` output (first line), or None when not installed."""
    path = shutil.which(binary)
    if path is None:
        return None
    try:
        proc = subprocess.run(  # noqa: S603 — absolute path resolved above; fixed argv
            [path, "version"],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    line = (proc.stdout or proc.stderr).strip().splitlines()
    return line[0][:120] if line else "unknown"


def build_bundle_sbom(
    bundle_dir: Path,
    files: list[dict[str, Any]],
    model_id: str,
    model_version: str,
    generated_at: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """``(sbom_document, tool_record)``. A full SBOM only when ``syft`` ran
    cleanly; every other path is the labelled file inventory."""
    syft = shutil.which(SYFT_BINARY)
    failure: str | None = None
    if syft is not None:
        try:
            proc = subprocess.run(  # noqa: S603 — absolute path; fixed argv; bounded
                [syft, f"dir:{bundle_dir}", "-o", "cyclonedx-json", "-q"],
                capture_output=True,
                text=True,
                timeout=TOOL_TIMEOUT_SECONDS,
                check=False,
            )
            if proc.returncode == 0:
                document = json.loads(proc.stdout)
                if isinstance(document, dict) and document.get("bomFormat") == "CycloneDX":
                    document["aivoSbomKind"] = SBOM_KIND_FULL
                    document["notAFullSbom"] = False
                    return document, {
                        "name": SYFT_BINARY,
                        "version": tool_version(SYFT_BINARY),
                        "kind": SBOM_KIND_FULL,
                        "fullSbom": True,
                    }
                failure = "syft-output-not-cyclonedx"
            else:
                failure = f"syft-exit-{proc.returncode}"
        except (OSError, subprocess.TimeoutExpired, ValueError) as exc:
            failure = f"syft-{type(exc).__name__}"
    inventory = build_file_inventory(files, model_id, model_version, generated_at)
    inventory["aivoSbomKind"] = SBOM_KIND_INVENTORY
    inventory["notAFullSbom"] = True
    inventory["metadata"]["tools"] = [{"name": "aivo_ml.bundle.sbom", "version": "1"}]
    record: dict[str, Any] = {
        "name": "aivo_ml.bundle.sbom",
        "version": "1",
        "kind": SBOM_KIND_INVENTORY,
        "fullSbom": False,
        "syftAvailable": syft is not None,
        "operatorCommand": f"syft dir:{bundle_dir} -o cyclonedx-json > {bundle_dir}/sbom.json",
    }
    if failure is not None:
        record["syftFailure"] = failure
    return inventory, record


def vulnerability_record(sbom_path: Path, generated_at: str) -> dict[str, Any]:
    """Scan the SBOM with ``grype`` when installed; otherwise an explicit
    ``BLOCKED_REAL_ENV`` record with the operator command."""
    bundle_dir = Path(sbom_path).parent
    grype = shutil.which(GRYPE_BINARY)
    base: dict[str, Any] = {"kind": VULNERABILITY_KIND, "generatedAt": generated_at}
    command = f"grype sbom:{sbom_path} -o json --fail-on high > {bundle_dir}/vulnerability.json"
    if grype is None:
        return {
            **base,
            "status": "BLOCKED_REAL_ENV",
            "scanner": None,
            "operatorCommand": command,
            "note": (
                "no vulnerability scanner is installed in this environment; readiness "
                "treats an unscanned bundle as BLOCKED_REAL_ENV, never as clean"
            ),
        }
    try:
        proc = subprocess.run(  # noqa: S603 — absolute path; fixed argv; bounded
            [grype, f"sbom:{sbom_path}", "-o", "json", "-q"],
            capture_output=True,
            text=True,
            timeout=TOOL_TIMEOUT_SECONDS,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        return {
            **base,
            "status": "BLOCKED_REAL_ENV",
            "scanner": {"name": GRYPE_BINARY, "version": tool_version(GRYPE_BINARY)},
            "operatorCommand": command,
            "note": f"scanner did not complete: {type(exc).__name__}",
        }
    if proc.returncode != 0:
        return {
            **base,
            "status": "FAIL",
            "scanner": {"name": GRYPE_BINARY, "version": tool_version(GRYPE_BINARY)},
            "note": f"grype exited {proc.returncode}",
        }
    try:
        report = json.loads(proc.stdout)
    except ValueError:
        return {
            **base,
            "status": "FAIL",
            "scanner": {"name": GRYPE_BINARY, "version": tool_version(GRYPE_BINARY)},
            "note": "grype output was not JSON",
        }
    matches = report.get("matches") if isinstance(report, dict) else None
    findings = [
        {
            "id": str((m.get("vulnerability") or {}).get("id")),
            "severity": str((m.get("vulnerability") or {}).get("severity")),
            "package": str((m.get("artifact") or {}).get("name")),
        }
        for m in (matches or [])
        if isinstance(m, dict)
    ]
    failing = [f for f in findings if f["severity"] in FAILING_SEVERITIES]
    return {
        **base,
        "status": "FAIL" if failing else "PASS",
        "scanner": {"name": GRYPE_BINARY, "version": tool_version(GRYPE_BINARY)},
        "findings": findings,
        "failingSeverities": list(FAILING_SEVERITIES),
    }


def provenance_statement(
    *,
    subjects: list[dict[str, str]],
    materials: list[dict[str, Any]],
    builder_id: str,
    invocation_id: str,
    started_on: str,
    finished_on: str,
    code_sha: str,
    container_digest: str,
    export_mode: str,
    keyring: SigningKeyring | None = None,
) -> dict[str, Any]:
    """An in-toto Statement with a SLSA provenance v1 predicate over the
    bundle's artifact files. Signed when a keyring is held; otherwise the
    statement records ``signatureStatus: BLOCKED_REAL_ENV``."""
    statement: dict[str, Any] = {
        "_type": PROVENANCE_STATEMENT_TYPE,
        "subject": [
            {"name": s["name"], "digest": {"sha256": s["sha256"]}}
            for s in sorted(subjects, key=lambda s: s["name"])
        ],
        "predicateType": PROVENANCE_PREDICATE_TYPE,
        "predicate": {
            "buildDefinition": {
                "buildType": BUNDLE_BUILD_TYPE,
                "externalParameters": {"exportMode": export_mode},
                "internalParameters": {"codeSha": code_sha, "containerDigest": container_digest},
                "resolvedDependencies": sorted(materials, key=lambda m: str(m.get("name"))),
            },
            "runDetails": {
                "builder": {"id": builder_id},
                "metadata": {
                    "invocationId": invocation_id,
                    "startedOn": started_on,
                    "finishedOn": finished_on,
                },
            },
        },
    }
    try:
        statement["signature"] = sign_document(dict(statement), builder_id, keyring)
        statement["signatureStatus"] = "PASS"
    except SigningRequired:
        statement["signature"] = None
        statement["signatureStatus"] = "BLOCKED_REAL_ENV"
        statement["operatorCommand"] = (
            "export AIVO_TRAINING_RECEIPT_KEY_V<N>=… && "
            "python ml/scripts/export_bundle.py build … (re-run on a host holding the key)"
        )
    return statement


__all__ = [
    "BUNDLE_BUILD_TYPE",
    "FAILING_SEVERITIES",
    "SBOM_KIND_FULL",
    "SBOM_KIND_INVENTORY",
    "VULNERABILITY_KIND",
    "build_bundle_sbom",
    "digest_of",
    "provenance_statement",
    "tool_version",
    "vulnerability_record",
]
