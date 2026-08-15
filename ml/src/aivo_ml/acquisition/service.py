"""acquire() — the one path from a candidate record to a snapshot.

Fail-closed orchestration of policy + provider + cache + receipt:

  1. the policy itself must validate; the provider must be allowlisted;
     the revision must be an immutable 40-hex commit sha (``main`` is
     refused before a single byte moves);
  2. the LISTING is policed before any fetch — pickle-format weights,
     archives and double-extension tricks (``model.safetensors.zip``)
     each produce a blocker for the WHOLE acquisition (malware posture:
     a repo carrying a forbidden format is not partially trusted),
     per-file and total-size quotas are checked against declared sizes;
  3. fetches stream sha256 during write with the size guard enforced
     again on real bytes; safetensors weight files must parse
     (``safetensors.safe_open``) when the optional dep is installed;
  4. the cache manifest is written and immediately re-verified from
     bytes (the same offline check a later reuse runs);
  5. EVERY exit writes an :class:`AcquisitionReceipt` — ``completed``
     only when the verified cache exists, ``failed`` with the full issue
     list otherwise. Refusals raise :class:`AcquisitionRefused` carrying
     the receipt.

The returned snapshot document is the Python twin of
``BaseModelSnapshot`` (educore-production.ts): snapshotId, candidateId,
immutableRevision, weightsDigest, tokenizerDigest, configDigest,
modelCardDigest, licenseTextDigest, acceptableUsePolicyDigest?,
fileManifest[{path,sha256,byteSize}], capturedAt, capturedBy. Writing it
grants NOTHING: approval is a dated human decision elsewhere.

CPU-proof status (honest): the full pipeline is exercised by tests over
LocalDirProvider on CPU with no network and no model downloads.
"""
from __future__ import annotations

import fnmatch
import hashlib
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.cache import (
    CONFIG_FILENAME,
    LICENSE_FILE_PATTERNS,
    MODEL_CARD_PATTERNS,
    TOKENIZER_FILE_PATTERNS,
    WEIGHT_FILE_PATTERNS,
    build_manifest,
    snapshot_dir,
    verify_cache,
    write_manifest,
)
from aivo_ml.acquisition.policy import AcquisitionPolicy
from aivo_ml.acquisition.providers import (
    FetchFailed,
    FileTooLarge,
    Provider,
    fetch_with_retries,
    verify_safetensors_header,
)
from aivo_ml.acquisition.receipts import (
    AcquisitionReceipt,
    redact_source_url,
    write_receipt,
)

CAPTURED_BY = "ml/src/aivo_ml/acquisition/service.py"

#: (role name, matcher) — a snapshot missing any of these roles is refused.
_REQUIRED_ROLES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("weights(*.safetensors)", WEIGHT_FILE_PATTERNS),
    ("tokenizer", TOKENIZER_FILE_PATTERNS),
    ("config.json", (CONFIG_FILENAME,)),
    ("model-card(README*)", MODEL_CARD_PATTERNS),
    ("license(LICENSE*)", LICENSE_FILE_PATTERNS),
)


class AcquisitionRefused(RuntimeError):
    """Fail-closed refusal; carries the issues AND the failed receipt."""

    def __init__(self, issues: list[str], receipt: AcquisitionReceipt):
        super().__init__("acquisition refused: " + "; ".join(issues))
        self.issues = issues
        self.receipt = receipt


def _now_rfc3339() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_model_ref(model_ref: str) -> tuple[str, str | None]:
    """'hf:Org/Name[@revision]' -> ('Org/Name', revision|None)."""
    ref = model_ref.split(":", 1)[1] if ":" in model_ref else model_ref
    repo, _, revision = ref.partition("@")
    return repo, (revision or None)


def _matches_any(name: str, patterns: tuple[str, ...]) -> bool:
    base = name.rsplit("/", 1)[-1]
    return any(fnmatch.fnmatch(base, p) for p in patterns)


def acquire(
    candidate: Mapping[str, Any],
    provider: Provider,
    policy: AcquisitionPolicy,
    cache_root: Path,
    revision: str | None = None,
    now: Callable[[], str] = _now_rfc3339,
    sleep: Callable[[float], None] | None = None,
) -> tuple[dict[str, Any], AcquisitionReceipt]:
    """Acquire one candidate revision. Returns (snapshot_doc, receipt).

    Every attempt writes a receipt under ``<cache_root>/receipts/``;
    refusal raises :class:`AcquisitionRefused` with the failed receipt
    attached, success returns the BaseModelSnapshot-shaped document.
    """
    cache_root = Path(cache_root)
    started_at = now()
    candidate_id = str(candidate.get("candidateId") or "")
    provider_name = str(candidate.get("provider") or "")
    repo, ref_revision = parse_model_ref(str(candidate.get("modelRef") or ""))
    effective_revision = (
        revision
        or (str(candidate["immutableRevision"]) if candidate.get("immutableRevision") else None)
        or ref_revision
    )

    receipt = AcquisitionReceipt(
        receipt_id="acq-"
        + hashlib.sha256(f"{candidate_id}\n{repo}\n{effective_revision}\n{started_at}".encode()).hexdigest()[:16],
        candidate_id=candidate_id,
        provider=provider_name,
        repo=repo,
        revision=str(effective_revision or ""),
        policy_digest=policy.digest(),
        started_at=started_at,
        acquired_by=CAPTURED_BY,
    )

    def _fail(issues: list[str]) -> AcquisitionRefused:
        receipt.outcome = "failed"
        receipt.issues = issues
        receipt.finished_at = now()
        _persist(cache_root, receipt)
        return AcquisitionRefused(issues, receipt)

    # ── 1. Identity + policy gates, before any byte moves ─────────────
    issues = policy.validate()
    if not candidate_id.strip():
        issues.append("missing:candidateId")
    if not repo.strip() or "/" not in repo:
        issues.append(f"malformed-repo-in-modelRef:{repo!r}: expected org/name")
    issues.extend(policy.check_provider(provider_name))
    issues.extend(policy.check_revision(effective_revision))
    if issues:
        raise _fail(issues)
    assert effective_revision is not None  # check_revision guarantees it
    receipt.revision = effective_revision

    source = provider.source_url(repo, effective_revision)
    if not source.startswith("file://"):  # local dirs are the offline path
        issues.extend(policy.check_url(source))
    receipt.source_urls = [redact_source_url(source)] if redact_source_url(source) else []
    if issues:
        raise _fail(issues)

    # ── 2. Police the LISTING before any fetch ────────────────────────
    try:
        listing = provider.list_files(repo, effective_revision)
    except FetchFailed as exc:
        raise _fail([f"listing-failed:{exc}"]) from None

    acquirable: list[Any] = []
    for entry in listing:
        file_issues = policy.check_filename(entry.name)
        blockers = [i for i in file_issues if not i.startswith("file-not-allowlisted")]
        if blockers:
            issues.extend(blockers)  # forbidden format taints the whole repo
        elif not file_issues:
            acquirable.append(entry)
        # not-allowlisted files are simply not acquired
        if entry.byte_size > policy.max_file_bytes:
            issues.append(
                f"file-exceeds-max-file-bytes:{entry.name}:{entry.byte_size}>{policy.max_file_bytes}"
            )
    declared_total = sum(e.byte_size for e in acquirable)
    if declared_total > policy.max_total_bytes:
        issues.append(f"total-exceeds-max-total-bytes:{declared_total}>{policy.max_total_bytes}")
    for role, patterns in _REQUIRED_ROLES:
        if not any(_matches_any(e.name, patterns) for e in acquirable):
            issues.append(f"missing-required-file:{role}")
    if issues:
        raise _fail(issues)

    # ── 3. Fetch (streamed sha256, size guard on real bytes) ──────────
    org, _, name = repo.partition("/")
    dest_dir = snapshot_dir(cache_root, provider_name, org, name, effective_revision)
    file_rows: list[dict[str, Any]] = []
    notes: list[str] = []
    for entry in acquirable:
        try:
            result, attempts = fetch_with_retries(
                provider,
                repo,
                effective_revision,
                entry.name,
                dest_dir / entry.name,
                policy.max_file_bytes,
                max_retries=policy.max_retries,
                base_delay_seconds=policy.retry_base_delay_seconds,
                sleep=sleep,
            )
        except (FetchFailed, FileTooLarge) as exc:
            raise _fail([f"fetch-failed:{entry.name}:{exc}"]) from None
        if attempts > 1:
            receipt.retries.append({"path": entry.name, "attempts": attempts})
        file_rows.append({"path": entry.name, "sha256": result.sha256, "byteSize": result.byte_size})
        if _matches_any(entry.name, WEIGHT_FILE_PATTERNS):
            header_issues = verify_safetensors_header(dest_dir / entry.name)
            hard = [i for i in header_issues if not i.startswith("safetensors-check-not-run")]
            if hard:
                raise _fail(hard)
            notes.extend(header_issues)  # honest: check did not run

    # ── 4. Manifest + immediate offline re-verification ───────────────
    manifest = build_manifest(
        files=file_rows,
        provider=provider_name,
        revision=effective_revision,
        retrieved_at=now(),
        policy_digest=policy.digest(),
    )
    write_manifest(dest_dir, manifest)
    cache_issues = verify_cache(dest_dir, max_total_bytes=policy.max_total_bytes)
    if cache_issues:
        raise _fail([f"post-write-verification:{i}" for i in cache_issues])

    # ── 5. Snapshot document (twin of BaseModelSnapshot) + receipt ────
    digests = manifest["digests"]
    captured_at = now()
    snapshot: dict[str, Any] = {
        "snapshotId": "snap-"
        + hashlib.sha256(
            f"{candidate_id}\n{effective_revision}\n{digests['weightsDigest']}".encode()
        ).hexdigest()[:16],
        "candidateId": candidate_id,
        "immutableRevision": effective_revision,
        "weightsDigest": digests["weightsDigest"],
        "tokenizerDigest": digests["tokenizerDigest"],
        "configDigest": digests["configDigest"],
        "modelCardDigest": digests["modelCardDigest"],
        "licenseTextDigest": digests["licenseDigest"],
        "fileManifest": file_rows,
        "capturedAt": captured_at,
        "capturedBy": CAPTURED_BY,
    }
    if "aupDigest" in digests:
        snapshot["acceptableUsePolicyDigest"] = digests["aupDigest"]

    receipt.outcome = "completed"
    receipt.files = file_rows
    receipt.digests = dict(digests)
    receipt.issues = notes
    receipt.finished_at = captured_at
    _persist(cache_root, receipt)
    return snapshot, receipt


def _persist(cache_root: Path, receipt: AcquisitionReceipt) -> None:
    write_receipt(cache_root / "receipts" / f"{receipt.receipt_id}.json", receipt)
