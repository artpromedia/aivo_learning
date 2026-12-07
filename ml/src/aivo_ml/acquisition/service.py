"""acquire() — the one path from a candidate record to a snapshot.

Fail-closed orchestration of policy + provider + inspection + cache +
SBOM + receipt (Prompt 02 hardened pipeline):

  1. the policy itself must validate; the provider must be allowlisted;
     the revision must be an immutable full 40-hex commit sha (``main``,
     tags and short shas are refused before a single byte moves);
  2. the LISTING is policed before any fetch — unsafe paths (absolute,
     ``..``, backslash), pickle-format weights, archives, executable
     scripts/shared libraries and double-extension tricks each produce a
     blocker for the WHOLE acquisition (malware posture: a repo carrying
     a forbidden format is not partially trusted); file-count, per-file
     and total-size quotas are checked against declared sizes;
  3. fetches stream sha256 during write with the size guard enforced
     again on real bytes; symlinks/special files refused at source and
     destination; safetensors weight files MUST parse — inability to run
     the validation is a BLOCKER, never a warning;
  4. every staged JSON document must parse under the size ceiling, and
     config/tokenizer/processor/generation metadata must be free of
     remote-code requirements (auto_map, trust_remote_code,
     custom_pipelines) — refusal otherwise;
  5. the cache manifest (with upstream LFS identities) and SBOM are
     written and the cache is immediately re-verified FROM BYTES (the
     same offline check a later reuse runs — every hash is recomputed
     after copying);
  6. the snapshot document is assembled with the full immutable identity
     (provider, modelRef, immutableRevision, upstreamCommit, digests for
     weights/tokenizer/processor/config/model-card/license/notice, the
     file-manifest digest, the SBOM digest, the policy digest, capture
     time, acquiring build SHA and container digest) at approvalState
     ``metadata_unverified`` — NOTHING in this package can assign
     ``approved_for_adaptation`` (see approvals.py);
  7. the receipt AND the snapshot manifest are SIGNED with the shared
     HMAC keyring; no key configured fails closed unless the caller
     explicitly allows unsigned output (recorded in the receipt);
  8. the approved snapshot directory is frozen READ-ONLY;
  9. EVERY exit writes an :class:`AcquisitionReceipt` — ``completed``
     only when the verified cache exists; refusals persist the receipt
     and the refusal reasons while DELETING any staged payload bytes
     (evidence is kept, prohibited payloads are not).
"""

from __future__ import annotations

import fnmatch
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from collections.abc import Callable, Iterable, Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.approvals import verify_ladder
from aivo_ml.acquisition.cache import (
    CONFIG_FILENAME,
    LICENSE_FILE_PATTERNS,
    MODEL_CARD_PATTERNS,
    SBOM_FILENAME,
    TOKENIZER_FILE_PATTERNS,
    WEIGHT_FILE_PATTERNS,
    build_manifest,
    freeze_snapshot,
    manifest_digest,
    read_manifest,
    snapshot_dir,
    verify_cache,
    write_manifest,
)
from aivo_ml.acquisition.inspection import inspect_snapshot_metadata
from aivo_ml.acquisition.policy import (
    MODEL_CARD_LICENSE_DECLARATION_ALLOWLIST,
    REDUNDANT_WEIGHT_PATTERNS,
    AcquisitionPolicy,
)
from aivo_ml.acquisition.providers import (
    FetchFailed,
    FileTooLarge,
    Provider,
    SpecialFileRefused,
    fetch_with_retries,
    verify_safetensors_file,
)
from aivo_ml.acquisition.receipts import (
    AcquisitionReceipt,
    SigningRequired,
    redact_source_url,
    write_receipt,
)
from aivo_ml.acquisition.sbom import build_sbom, sbom_digest
from aivo_ml.acquisition.video_layout import (
    VIDEO_ARTIFACTS,
    classify_video_listing,
    video_layout_for_record,
)
from aivo_ml.acquisition.weights_validation import (
    WeightsLimits,
    validate_video_snapshot,
    verify_snapshot_approval,
)
from aivo_ml.receipts import SigningKeyring

CAPTURED_BY = "ml/src/aivo_ml/acquisition/service.py"

#: (role name, matcher) — a snapshot missing any of these roles is refused.
_REQUIRED_ROLES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("weights(*.safetensors)", WEIGHT_FILE_PATTERNS),
    ("tokenizer", TOKENIZER_FILE_PATTERNS),
    ("config.json", (CONFIG_FILENAME,)),
    ("model-card(README*)", MODEL_CARD_PATTERNS),
)

#: The license role resolves in TWO steps rather than one pattern: a
#: standalone ``LICENSE*`` file when the repository ships one, else an
#: allowlisted SPDX identifier declared in the model card's YAML front
#: matter (fetched and frozen BEFORE any weight byte moves). Repositories
#: like mistralai's 2512 series ship no LICENSE file at all; refusing them
#: outright was wrong, but trusting hub metadata would be worse — the
#: declaration must live in the frozen snapshot itself.


def _front_matter_license(model_card_text: str) -> str | None:
    """The `license:` key of the card's leading YAML front matter, or None."""
    lines = model_card_text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None
    for line in lines[1:]:
        if line.strip() == "---":
            return None
        key, sep, value = line.partition(":")
        if sep and key.strip().lower() == "license":
            return value.strip().strip("\"'").lower() or None
    return None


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


#: Written into the archive by the repository-upload workflow (`git archive
#: --add-file`); a checkout never carries it, so git remains authoritative there.
REVISION_FILE = Path(__file__).resolve().parents[3] / "REVISION"
_COMMIT_RE = re.compile(r"^[0-9a-f]{40}$")


def acquiring_build_sha() -> str:
    """The git commit of the acquiring code: ``git rev-parse HEAD`` on a
    checkout, the archive's ``REVISION`` file on a Pod, or 'unknown' honestly."""
    try:
        out = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607 — git resolved from PATH by design
            check=False,
            capture_output=True,
            text=True,
            timeout=10,
            cwd=Path(__file__).resolve().parent,
        )
        sha = out.stdout.strip()
        if out.returncode == 0 and _COMMIT_RE.match(sha):
            return sha
    except (OSError, subprocess.TimeoutExpired):
        pass
    try:
        pinned = REVISION_FILE.read_text(encoding="utf-8").strip()
    except OSError:
        return "unknown"
    return pinned if _COMMIT_RE.match(pinned) else "unknown"


def acquiring_container_digest() -> str:
    """The acquiring container image digest from the runtime env, or an
    honest 'not-recorded' for a bare-host run — never invented."""
    return os.environ.get("AIVO_RUNTIME_IMAGE_DIGEST", "").strip() or "not-recorded:bare-host-run"


def acquire(
    candidate: Mapping[str, Any],
    provider: Provider,
    policy: AcquisitionPolicy,
    cache_root: Path,
    revision: str | None = None,
    now: Callable[[], str] = _now_rfc3339,
    sleep: Callable[[float], None] | None = None,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
    freeze: bool = True,
    registry_record: Mapping[str, Any] | None = None,
    operator: str | None = None,
    registry_issues: Iterable[str] = (),
    prior_snapshot: Mapping[str, Any] | None = None,
    base_snapshot: Mapping[str, Any] | None = None,
) -> tuple[dict[str, Any], AcquisitionReceipt]:
    """Acquire one candidate revision. Returns (snapshot_doc, receipt).

    Every attempt writes a receipt under ``<cache_root>/receipts/``;
    refusal raises :class:`AcquisitionRefused` with the failed receipt
    attached (staged payload bytes are deleted, refusal reasons kept);
    success returns the snapshot document at ``metadata_unverified``.

    CC-29: ``registry_record`` is the candidate's canonical registry record
    (``ml/acquisition-candidates/<slug>.json``) when one exists. A record
    at ``approvalState: rejected`` refuses the acquisition BEFORE any byte
    moves — a rejected candidate is never re-acquired through this or any
    other path — and a revision that is not the record's pinned revision
    is refused likewise. ``operator`` (the human who ran the acquisition)
    is recorded as ``acquiredByOperator`` inside the signed snapshot so the
    ladder can refuse that person's own approval (self-approval).
    ``registry_issues`` are the refusals the caller's registry resolution
    produced (:func:`candidate_registry.resolve_registry_record`: a rejected
    record reached through ANOTHER slug / revision / repository spelling, or
    no record at all); ``prior_snapshot`` is an existing
    ``ml/approvals/<slug>/00-snapshot.json`` whose ladder is recomputed —
    a signed rejection rung there refuses the re-acquisition too. Every
    one of these is checked BEFORE a listing is requested.
    """
    cache_root = Path(cache_root)
    started_at = now()
    # The portfolio records (specVersion 2) identify a candidate by
    # `candidateSlug`; the acquisition receipt and snapshot manifest have
    # always emitted `candidateId`. Those are the same identity under two
    # names, and the split meant a committed candidate record could never
    # actually be acquired. Accept either on input — `candidateId` wins
    # when both are present — and keep emitting `candidateId`, which is
    # the signed field downstream verifiers read.
    candidate_id = str(candidate.get("candidateId") or candidate.get("candidateSlug") or "")
    provider_name = str(candidate.get("provider") or "")
    model_ref = str(candidate.get("modelRef") or "")
    repo, ref_revision = parse_model_ref(model_ref)
    effective_revision = (
        revision
        or (str(candidate["immutableRevision"]) if candidate.get("immutableRevision") else None)
        or ref_revision
    )

    receipt = AcquisitionReceipt(
        receipt_id="acq-"
        + hashlib.sha256(
            f"{candidate_id}\n{repo}\n{effective_revision}\n{started_at}".encode()
        ).hexdigest()[:16],
        candidate_id=candidate_id,
        provider=provider_name,
        repo=repo,
        revision=str(effective_revision or ""),
        policy_digest=policy.digest(),
        started_at=started_at,
        acquired_by=CAPTURED_BY,
        unsigned_allowed=allow_unsigned,
    )

    dest_dir: Path | None = None
    publish_dir: Path | None = None
    layout = video_layout_for_record(registry_record)
    registry_slug = str(registry_record.get("candidateSlug") or "") if registry_record else ""
    dependency: dict[str, Any] | None = None

    def _fail(issues: list[str]) -> AcquisitionRefused:
        receipt.outcome = "failed"
        receipt.issues = issues
        receipt.finished_at = now()
        # Refusal evidence is preserved; PROHIBITED PAYLOAD BYTES are not.
        if dest_dir is not None and dest_dir.exists():
            shutil.rmtree(dest_dir, ignore_errors=True)
        _persist(cache_root, receipt)
        return AcquisitionRefused(issues, receipt)

    # ── 1. Identity + policy gates, before any byte moves ─────────────
    issues = policy.validate()
    if not candidate_id.strip():
        issues.append(
            "missing:candidateId: the record carries neither candidateId nor candidateSlug"
        )
    if not repo.strip() or "/" not in repo:
        issues.append(f"malformed-repo-in-modelRef:{repo!r}: expected org/name")
    issues.extend(policy.check_provider(provider_name))
    issues.extend(policy.check_revision(effective_revision))
    if registry_record is not None:
        if registry_record.get("approvalState") == "rejected":
            issues.append(
                f"candidate-rejected:{candidate_id}: the canonical registry records a "
                "signed rejection — a rejected candidate is never acquired again"
            )
        pinned = registry_record.get("revision")
        if pinned and effective_revision and pinned != effective_revision:
            issues.append(
                f"revision-not-the-registry-pin:{effective_revision}!={pinned}: acquisition "
                "fetches only the revision the registry record pins"
            )
        if registry_record.get("modelRef") and registry_record.get("modelRef") != model_ref:
            issues.append("modelRef-differs-from-registry-record")
    if registry_slug in VIDEO_ARTIFACTS and layout is None:
        issues.append("unrecognized-canonical-video-artifact")
    if layout is not None:
        pinned_block = (registry_record or {}).get("upstreamRecheck")
        if candidate_id != registry_slug:
            issues.append(f"video-artifact-requires-canonical-slug:{registry_slug}")
        if (registry_record or {}).get("revision") != effective_revision:
            issues.append("video-artifact-requires-pinned-registry-revision")
        if (
            not isinstance(pinned_block, Mapping)
            or pinned_block.get("pinnedRevision") != effective_revision
            or pinned_block.get("weightFilesDigestPinned") is not True
        ):
            issues.append("video-artifact-requires-metadata-only-recheck")
        if layout.base_slug:
            dependency, base_issues = _verify_video_base(
                layout.base_slug, base_snapshot, cache_root, keyring
            )
            issues.extend(base_issues)
    for problem in registry_issues:
        if problem not in issues:
            issues.append(str(problem))
    if prior_snapshot is not None:
        ladder = verify_ladder(prior_snapshot, keyring)
        if ladder.rejected:
            issues.append(
                f"candidate-rejected-by-ladder:{candidate_id}: the existing snapshot document "
                "carries a signed rejection rung — terminal; never re-acquired"
            )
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
    except (FetchFailed, SpecialFileRefused) as exc:
        raise _fail([f"listing-failed:{exc}"]) from None

    if len(listing) > policy.max_file_count:
        raise _fail([f"file-count-exceeds-limit:{len(listing)}>{policy.max_file_count}"])

    acquirable: list[Any] = []
    skipped: list[str] = []
    pinned_rows: dict[str, Mapping[str, Any]] = {}
    if layout is not None:
        block = (registry_record or {})["upstreamRecheck"]
        rows = block.get("fileManifestPinned")
        if not isinstance(rows, list):
            raise _fail(["video-artifact-requires-pinned-file-manifest"])
        pinned_rows = {
            row["path"]: row
            for row in rows
            if isinstance(row, Mapping) and isinstance(row.get("path"), str)
        }
        if len(pinned_rows) != len(rows):
            raise _fail(["video-artifact-invalid-pinned-file-manifest"])
    listed_paths: set[str] = set()
    for entry in listing:
        if layout is not None:
            if entry.name in listed_paths:
                issues.append(f"duplicate-video-listing-path:{entry.name}")
                continue
            listed_paths.add(entry.name)
            disposition, blockers = classify_video_listing(layout, entry.name, policy)
            issues.extend(blockers)
            if blockers:
                continue
            if disposition != "acquirable":
                skipped.append(entry.name)
                continue
            pinned_row = pinned_rows.get(entry.name, {})
            if pinned_row.get("byteSize") != entry.byte_size:
                issues.append(f"video-listing-size-not-pinned:{entry.name}")
            if entry.byte_size > policy.max_file_bytes:
                issues.append(f"file-exceeds-max-file-bytes:{entry.name}:{entry.byte_size}")
            if entry.name.endswith(".safetensors") and (
                not re.fullmatch(r"[0-9a-f]{64}", entry.lfs_oid or "")
                or pinned_row.get("digestSource") != "lfs-pointer"
                or pinned_row.get("sha256") != entry.lfs_oid
            ):
                issues.append(f"video-weight-missing-pinned-lfs-sha256:{entry.name}")
            acquirable.append(entry)
            continue
        file_issues = policy.check_filename(entry.name)
        blockers = [i for i in file_issues if not i.startswith("file-not-allowlisted")]
        if blockers:
            issues.extend(blockers)  # forbidden format/path taints the whole repo
        elif file_issues:
            skipped.append(entry.name)  # not-allowlisted: recorded, not acquired
        else:
            acquirable.append(entry)
        if entry.byte_size > policy.max_file_bytes:
            issues.append(
                f"file-exceeds-max-file-bytes:{entry.name}:{entry.byte_size}>{policy.max_file_bytes}"
            )
    # Redundant full-weight duplicates (consolidated.safetensors beside the
    # sharded HF weights): acquiring both doubles the transfer and the
    # immutable cache for zero verification value. Skipped with a note; a
    # repo whose ONLY weights are consolidated still acquires them.
    redundant = [e for e in acquirable if _matches_any(e.name, REDUNDANT_WEIGHT_PATTERNS)]
    if redundant and any(
        _matches_any(e.name, WEIGHT_FILE_PATTERNS)
        and not _matches_any(e.name, REDUNDANT_WEIGHT_PATTERNS)
        for e in acquirable
    ):
        acquirable = [e for e in acquirable if e not in redundant]
        redundant_names = [e.name for e in redundant]
    else:
        redundant_names = []

    declared_total = sum(e.byte_size for e in acquirable)
    if declared_total > policy.max_total_bytes:
        issues.append(f"total-exceeds-max-total-bytes:{declared_total}>{policy.max_total_bytes}")
    if layout is None:
        for role, patterns in _REQUIRED_ROLES:
            if not any(_matches_any(e.name, patterns) for e in acquirable):
                issues.append(f"missing-required-file:{role}")
    else:
        acquired_paths = {entry.name for entry in acquirable}
        issues.extend(layout.missing_file_issues(acquired_paths))
        if not any(_matches_any(name, MODEL_CARD_PATTERNS) for name in acquired_paths):
            issues.append("missing-required-file:model-card(README*)")
        if acquired_paths != {
            name
            for name, row in pinned_rows.items()
            if row.get("policyDisposition") == "acquirable"
        }:
            issues.append("video-listing-differs-from-pinned-file-set")
    if issues:
        raise _fail(issues)

    # License role, step 1: a standalone LICENSE* file in the listing.
    license_declaration: dict[str, Any] | None = None
    if not any(_matches_any(e.name, LICENSE_FILE_PATTERNS) for e in acquirable):
        # Step 2: the frozen model card's front-matter declaration. The card
        # is fetched NOW (it is kilobytes) so the decision precedes any
        # weight byte and rests on snapshot content, never hub metadata.
        card_entry = next(
            (e for e in acquirable if _matches_any(e.name, MODEL_CARD_PATTERNS)), None
        )
        if card_entry is None:
            issues.append("missing-required-file:license(LICENSE*)")
        else:
            with tempfile.TemporaryDirectory(prefix="aivo-card-probe-") as probe_dir:
                probe_dest = Path(probe_dir) / card_entry.name
                try:
                    fetch_with_retries(
                        provider,
                        repo,
                        effective_revision,
                        card_entry.name,
                        probe_dest,
                        policy.max_file_bytes,
                        max_retries=policy.max_retries,
                        base_delay_seconds=policy.retry_base_delay_seconds,
                        sleep=sleep,
                    )
                except (FetchFailed, FileTooLarge, SpecialFileRefused) as exc:
                    issues.append(f"license-unresolvable:model-card-fetch-failed:{exc}")
                    card_text = None
                else:
                    card_text = probe_dest.read_text(encoding="utf-8", errors="replace")
            if card_text is not None:
                declared = _front_matter_license(card_text)
                if declared is None:
                    issues.append(
                        "license-unresolvable: no LICENSE* file and the model card "
                        "front matter declares no license"
                    )
                elif declared not in MODEL_CARD_LICENSE_DECLARATION_ALLOWLIST:
                    issues.append(
                        f"license-declaration-not-allowlisted:{declared!r}: only "
                        f"{', '.join(MODEL_CARD_LICENSE_DECLARATION_ALLOWLIST)} may "
                        "satisfy the license role by declaration"
                    )
                else:
                    license_declaration = {
                        "identifier": declared,
                        "source": f"{card_entry.name}:front-matter",
                        "note": (
                            "No standalone LICENSE file ships in this repository. "
                            "The declaration above is read from the FROZEN model "
                            "card in this snapshot; legal review covers the "
                            "canonical SPDX text of the declared license plus the "
                            "frozen card."
                        ),
                    }
    if issues:
        raise _fail(issues)

    # ── 3. Fetch (streamed sha256, size + special-file guards) ────────
    org, _, name = repo.partition("/")
    dest_dir = snapshot_dir(cache_root, provider_name, org, name, effective_revision)
    if layout is not None:
        if layout.adapter_path:
            dest_dir = dest_dir.parent / registry_slug / effective_revision
        publish_dir = dest_dir
        if publish_dir.exists() or publish_dir.is_symlink():
            dest_dir = None
            raise _fail(["video-snapshot-already-present: run verify against the existing mirror"])
        publish_dir.parent.mkdir(parents=True, exist_ok=True)
        dest_dir = Path(tempfile.mkdtemp(prefix=".video-intake-", dir=publish_dir.parent))
        # Inspect configuration and the pipeline class before moving any weight bytes.
        acquirable.sort(key=lambda entry: (entry.name.endswith(".safetensors"), entry.name))
    file_rows: list[dict[str, Any]] = []
    notes: list[str] = [f"not-acquired:not-allowlisted:{p}" for p in skipped]
    notes += [f"not-acquired:redundant-consolidated:{p}" for p in redundant_names]
    video_metadata_verified = False
    for entry in acquirable:
        if (
            layout is not None
            and entry.name.endswith(".safetensors")
            and not video_metadata_verified
        ):
            _, _, findings = validate_video_snapshot(
                dest_dir,
                layout,
                WeightsLimits.from_policy(policy),
                headers_only=True,
                metadata_only=True,
            )
            if findings:
                raise _fail(findings)
            video_metadata_verified = True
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
        except (FetchFailed, FileTooLarge, SpecialFileRefused) as exc:
            raise _fail([f"fetch-failed:{entry.name}:{exc}"]) from None
        if attempts > 1:
            receipt.retries.append({"path": entry.name, "attempts": attempts})
        row: dict[str, Any] = {
            "path": entry.name,
            "sha256": result.sha256,
            "byteSize": result.byte_size,
        }
        if entry.lfs_oid:
            row["lfsOid"] = entry.lfs_oid
        if layout is not None:
            pin = pinned_rows[entry.name].get("sha256")
            if result.byte_size != entry.byte_size or (pin is not None and result.sha256 != pin):
                raise _fail([f"video-file-differs-from-pinned-metadata:{entry.name}"])
        file_rows.append(row)
        if _matches_any(entry.name, WEIGHT_FILE_PATTERNS):
            # MANDATORY safetensors validation: an unavailable validator is
            # a blocker (Prompt 02), never a note.
            header_issues = verify_safetensors_file(dest_dir / entry.name)
            if header_issues:
                raise _fail(header_issues)

    # ── 4. Metadata inspection (JSON + remote-code gates) ─────────────
    if layout is not None:
        _, _, meta_issues = validate_video_snapshot(
            dest_dir, layout, WeightsLimits.from_policy(policy), headers_only=True
        )
    else:
        meta_issues = inspect_snapshot_metadata(dest_dir, policy.max_json_bytes)
    if meta_issues:
        raise _fail(meta_issues)

    # ── 5. Manifest + SBOM + immediate offline re-verification ────────
    captured_at = now()
    manifest = build_manifest(
        files=file_rows,
        provider=provider_name,
        revision=effective_revision,
        retrieved_at=captured_at,
        policy_digest=policy.digest(),
    )
    if layout is not None:
        manifest["videoArtifact"] = registry_slug
    write_manifest(dest_dir, manifest)
    sbom = build_sbom(file_rows, repo, effective_revision, captured_at)
    (dest_dir / SBOM_FILENAME).write_text(
        json.dumps(sbom, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    cache_issues = verify_cache(dest_dir, max_total_bytes=policy.max_total_bytes)
    if cache_issues:
        raise _fail([f"post-write-verification:{i}" for i in cache_issues])

    # ── 6. Snapshot document (full immutable identity) ────────────────
    digests = manifest["digests"]
    snapshot: dict[str, Any] = {
        "snapshotId": "snap-"
        + hashlib.sha256(
            f"{candidate_id}\n{effective_revision}\n{digests['weightsDigest']}".encode()
        ).hexdigest()[:16],
        "candidateId": candidate_id,
        "provider": provider_name,
        "modelRef": model_ref,
        "immutableRevision": effective_revision,
        "upstreamCommit": effective_revision,
        "weightsDigest": digests["weightsDigest"],
        "tokenizerDigest": digests["tokenizerDigest"],
        "processorDigest": digests["processorDigest"],
        "configDigest": digests["configDigest"],
        "modelCardDigest": digests["modelCardDigest"],
        "licenseTextDigest": digests["licenseDigest"],
        "licenseDeclaration": license_declaration,
        "noticeDigest": digests["noticeDigest"],
        "fileManifestDigest": manifest_digest(manifest),
        "sbomDigest": sbom_digest(sbom),
        "policyDigest": policy.digest(),
        "fileManifest": file_rows,
        "capturedAt": captured_at,
        "capturedBy": CAPTURED_BY,
        "capturedByCommit": acquiring_build_sha(),
        "containerDigest": acquiring_container_digest(),
        # Acquisition NEVER grants approval; the ladder starts at the
        # bottom and only signed human ApprovalRecords advance it.
        "approvalState": "metadata_unverified",
    }
    if layout is not None:
        snapshot["videoArtifact"] = registry_slug
    if dependency is not None:
        snapshot["dependentOn"] = dependency
    if operator and operator.strip():
        # CC-29: the operator who ran the acquisition may never approve it.
        snapshot["acquiredByOperator"] = operator.strip()
    if "aupDigest" in digests:
        snapshot["acceptableUsePolicyDigest"] = digests["aupDigest"]

    # ── 7. Sign receipt + snapshot manifest (fail closed) ─────────────
    receipt.outcome = "completed"
    receipt.files = file_rows
    receipt.digests = dict(digests)
    receipt.issues = notes
    receipt.finished_at = captured_at
    try:
        receipt.sign(CAPTURED_BY, keyring)
        from aivo_ml.acquisition.receipts import sign_document

        snapshot["signature"] = sign_document(
            {k: v for k, v in snapshot.items() if k != "signature"}, CAPTURED_BY, keyring
        )
    except SigningRequired:
        if not allow_unsigned:
            receipt.signature = None
            raise _fail(
                [
                    "signing-unavailable: no AIVO_TRAINING_RECEIPT_KEY_V<N> configured "
                    "and unsigned output was not permitted"
                ]
            ) from None
        notes.append("unsigned-output-allowed-by-caller")
        receipt.issues = notes

    if publish_dir is not None:
        try:
            dest_dir.rename(publish_dir)
        except OSError as exc:
            receipt.signature = None
            raise _fail([f"video-snapshot-publish-failed:{type(exc).__name__}"]) from None
        dest_dir = publish_dir
    _persist(cache_root, receipt)

    # ── 8. Freeze the approved mirror read-only ───────────────────────
    if freeze:
        freeze_snapshot(dest_dir)
    return snapshot, receipt


def _verify_video_base(
    base_slug: str,
    snapshot: Mapping[str, Any] | None,
    cache_root: Path,
    keyring: SigningKeyring | None,
) -> tuple[dict[str, Any] | None, list[str]]:
    """Tie an adapter to one signed acquisition in the same quarantine mirror."""
    if snapshot is None:
        return None, [f"video-adapter-base-snapshot-required:{base_slug}"]
    base_layout = VIDEO_ARTIFACTS[base_slug]
    if (
        snapshot.get("candidateId") != base_slug
        or snapshot.get("videoArtifact") != base_slug
        or snapshot.get("modelRef") != f"hf:{base_layout.repo}"
    ):
        return None, [f"video-adapter-base-snapshot-mismatch:{base_slug}"]
    revision = str(snapshot.get("immutableRevision") or "")
    weights_digest = str(snapshot.get("weightsDigest") or "")
    file_manifest_digest = str(snapshot.get("fileManifestDigest") or "")
    if not re.fullmatch(r"[0-9a-f]{40}", revision) or not all(
        re.fullmatch(r"sha256:[0-9a-f]{64}", value)
        for value in (weights_digest, file_manifest_digest)
    ):
        return None, ["video-adapter-base-snapshot-invalid-pins"]
    ladder = verify_ladder(snapshot, keyring)
    if ladder.rejected:
        return None, ["video-adapter-base-snapshot-rejected"]
    _, issues = verify_snapshot_approval(
        dict(snapshot),
        weights_digest=weights_digest,
        manifest_digest_value=file_manifest_digest,
        required_state="metadata_unverified",
        keyring=keyring,
    )
    if issues:
        return None, [f"video-adapter-base-snapshot:{issue}" for issue in issues]
    org, _, name = base_layout.repo.partition("/")
    base_dir = snapshot_dir(cache_root, "huggingface", org, name, revision)
    try:
        manifest = read_manifest(base_dir)
    except (OSError, ValueError):
        return None, ["video-adapter-base-cache-missing"]
    if manifest_digest(manifest) != file_manifest_digest:
        return None, ["video-adapter-base-cache-manifest-mismatch"]
    return {
        "candidateId": base_slug,
        "snapshotId": snapshot["snapshotId"],
        "immutableRevision": revision,
        "weightsDigest": weights_digest,
        "fileManifestDigest": file_manifest_digest,
    }, []


def _persist(cache_root: Path, receipt: AcquisitionReceipt) -> None:
    write_receipt(cache_root / "receipts" / f"{receipt.receipt_id}.json", receipt)
