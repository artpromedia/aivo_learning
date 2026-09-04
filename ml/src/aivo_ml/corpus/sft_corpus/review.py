"""Educator review ledger and the release-candidate manifest (CC-27).

Review is a HUMAN act recorded as an append-only, signed ledger row that
binds to the exact content digest of the item reviewed. Nothing here can
approve anything by itself:

* :func:`record_decision` refuses an unknown role, an empty reviewer
  reference, a decision on an item whose digest does not match, and an
  unsigned row (no keyring) unless explicitly allowed for local dev — the
  keyring is always the caller's explicit argument; an ambient
  ``AIVO_TRAINING_RECEIPT_KEY_V<N>`` is never picked up by this module, so a
  library caller cannot sign or verify with a key it did not mean to use;
* :func:`apply_reviews` DISCARDS whatever reviewer block an item arrives with
  (a pre-stamped approval is reset to pending) and stamps ``reviewer`` only
  from ledger rows whose signature verifies AND whose ``exampleDigest``
  equals the item's current content digest — a changed item silently loses
  its approval;
* :func:`release_candidates` never takes an approved block at face value: an
  item is a candidate only when its safety/privacy verdicts pass AND the
  ledger holds a verified, digest-bound ``approved`` row whose digest is the
  block's ``decisionDigest`` (:func:`release_candidate_issues` names every
  reason otherwise); :func:`build_release_candidate_manifest` refuses to
  describe anything else as releasable and lists every blocker (rights basis
  not attested, pending or rejected items, coverage HOLD);
* :func:`corpus_manifest_for_release` projects the approved items into the
  corpus manifest + rights ledger the dataset-release gate
  (``aivo_ml.corpus.release_gates.release_dataset``, owned by CC-22/CC-28)
  consumes — the manifest itself is released there, not here — refuses any
  item that fails the same row-backed check, and ENFORCES the build
  manifest's own ``releaseBlockers``: the caller passes them explicitly, every
  one must be empty or waived by a named person with a recorded reason
  (:func:`apply_waivers`), and the blockers that can never be waived (rights
  basis, no approved items, safety / privacy findings, the contamination
  firewall not having run) refuse outright.
"""

from __future__ import annotations

import hashlib
import json
from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import SigningRequired, sign_document, verify_document_signature
from aivo_ml.corpus.manifest import CorpusManifest, CorpusShard, CorpusSource
from aivo_ml.corpus.rights import RightsLedger, SourceRights
from aivo_ml.corpus.sft_corpus.balance import CoverageReport
from aivo_ml.corpus.sft_corpus.example_contract import (
    AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION,
    REVIEWER_ROLES,
    canonical_line,
    digest_of,
    example_digest,
)
from aivo_ml.corpus.sft_corpus.seeds import ATTESTATION_REFERENCE, SeedBundle, seed_digest
from aivo_ml.corpus.sft_corpus.verification import example_text
from aivo_ml.receipts import SigningKeyring

DATASET_NAME = "aivo-pedagogy-sft"
SOURCE_ID = "aivo.sft.pedagogy.v1"
LEDGER_FILENAME = "SFT_REVIEW_LEDGER.jsonl"
DECISIONS: tuple[str, ...] = ("approved", "rejected")
#: Release blockers no waiver can remove: the rights basis, having nothing
#: approved, safety / privacy findings, and a contamination pass that did not
#: run (fixture-only or absent evaluation content is never "clean").
NON_WAIVABLE_BLOCKER_PREFIXES: tuple[str, ...] = (
    "rights-basis:",
    "no-approved-items",
    "verification:safety:",
    "verification:privacy:",
    "contamination-firewall:",
    "contamination-ngram:",
)


class ReviewRefused(ValueError):
    """A review decision that cannot be recorded, with every reason."""

    def __init__(self, issues: Sequence[str]):
        super().__init__("review refused: " + "; ".join(issues))
        self.issues = list(issues)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def decision_payload(
    example: Mapping[str, Any],
    decision: str,
    reviewer_role: str,
    reviewer_ref: str,
    reviewed_at: str,
    notes: str | None,
) -> dict[str, Any]:
    return {
        "exampleId": str(example["exampleId"]),
        "exampleDigest": example_digest(example),
        "decision": decision,
        "reviewerRole": reviewer_role,
        "reviewerRef": reviewer_ref,
        "reviewedAt": reviewed_at,
        "notes": notes,
    }


def record_decision(
    ledger_path: Path,
    example: Mapping[str, Any],
    decision: str,
    reviewer_role: str,
    reviewer_ref: str,
    notes: str | None = None,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
    now: str | None = None,
) -> dict[str, Any]:
    """Append ONE signed decision row. Returns the row written."""
    issues: list[str] = []
    if decision not in DECISIONS:
        issues.append(f"decision-unknown:{decision}")
    if reviewer_role not in REVIEWER_ROLES:
        issues.append(f"reviewer-role-not-accepted:{reviewer_role}")
    if not reviewer_ref.strip():
        issues.append("reviewer-ref-empty: decisions are attributable or they are nothing")
    verdicts = example.get("verdicts") or {}
    if decision == "approved" and (
        verdicts.get("safety") != "pass" or verdicts.get("privacy") != "pass"
    ):
        issues.append("cannot-approve-unverified-item: safety and privacy verdicts must be pass")
    if issues:
        raise ReviewRefused(issues)
    payload = decision_payload(example, decision, reviewer_role, reviewer_ref, now or _now(), notes)
    signature: dict[str, Any] | None
    if keyring is None:
        # Never fall back to the process environment: a library caller that
        # passes no keyring gets no signature, not an ambient key's signature.
        if not allow_unsigned:
            raise ReviewRefused(
                [
                    "signing-unavailable: no keyring supplied (pass keyring=keyring_from_env() "
                    "explicitly) and unsigned review not permitted"
                ]
            )
        signature = None
    else:
        try:
            signature = sign_document(
                payload, f"reviewer:{reviewer_role}", keyring, signed_at=payload["reviewedAt"]
            )
        except SigningRequired as exc:
            raise ReviewRefused([f"signing-unavailable: {exc}"]) from None
    row = {**payload, "signature": signature}
    ledger_path.parent.mkdir(parents=True, exist_ok=True)
    with ledger_path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(row, sort_keys=True) + "\n")
    return row


def load_ledger(ledger_path: Path) -> list[dict[str, Any]]:
    if not ledger_path.exists():
        return []
    rows: list[dict[str, Any]] = []
    for raw in ledger_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if line:
            rows.append(json.loads(line))
    return rows


def pending_reviewer_block() -> dict[str, Any]:
    """The only reviewer block automation may write."""
    return {
        "state": "pending",
        "role": None,
        "reviewedAt": None,
        "reviewerRef": None,
        "notes": None,
        "decisionDigest": None,
    }


def _row_payload(row: Mapping[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in row.items() if k != "signature"}


def _row_problems(
    row: Mapping[str, Any],
    digest: str,
    keyring: SigningKeyring | None,
    accept_unsigned: bool,
) -> list[str]:
    problems: list[str] = []
    if row.get("exampleDigest") != digest:
        problems.append("digest-mismatch")
    if row.get("reviewerRole") not in REVIEWER_ROLES:
        problems.append("role-not-accepted")
    if row.get("decision") not in DECISIONS:
        problems.append("decision-unknown")
    if not str(row.get("reviewerRef") or "").strip():
        problems.append("reviewer-ref-empty")
    signature = row.get("signature")
    if isinstance(signature, dict):
        if keyring is None:
            # No ambient-key fallback: without an explicit keyring a signed
            # row is unverifiable, and an unverifiable row never counts.
            problems.append("signature-unverifiable: no keyring supplied")
        else:
            problems.extend(verify_document_signature(_row_payload(row), signature, keyring))
    elif not accept_unsigned:
        problems.append("unsigned")
    return problems


def _rows_by_example(rows: Iterable[Mapping[str, Any]]) -> dict[str, list[Mapping[str, Any]]]:
    by_example: dict[str, list[Mapping[str, Any]]] = {}
    for row in rows:
        by_example.setdefault(str(row.get("exampleId")), []).append(row)
    return by_example


def latest_verified_decision(
    example: Mapping[str, Any],
    rows: Sequence[Mapping[str, Any]],
    keyring: SigningKeyring | None = None,
    accept_unsigned: bool = False,
) -> tuple[Mapping[str, Any] | None, list[dict[str, Any]]]:
    """The LATEST ledger row for this item that verifies — signature against
    the keyring, ``exampleDigest`` equal to the item's CURRENT content digest,
    accepted role, known decision, attributable reviewer — plus every row
    ignored with its reasons. Ledger order is decision order."""
    ex_id = str(example.get("exampleId"))
    digest = example_digest(example)
    applied: Mapping[str, Any] | None = None
    ignored: list[dict[str, Any]] = []
    for row in rows:
        if str(row.get("exampleId")) != ex_id:
            continue
        problems = _row_problems(row, digest, keyring, accept_unsigned)
        if problems:
            ignored.append(
                {"exampleId": ex_id, "reviewedAt": row.get("reviewedAt"), "reasons": problems}
            )
            continue
        applied = row
    return applied, ignored


def reviewer_block_from_row(row: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "state": str(row["decision"]),
        "role": str(row["reviewerRole"]),
        "reviewedAt": str(row["reviewedAt"]),
        "reviewerRef": str(row["reviewerRef"]),
        "notes": row.get("notes"),
        "decisionDigest": digest_of(_row_payload(row)),
    }


def apply_reviews(
    examples: Iterable[Mapping[str, Any]],
    rows: Sequence[Mapping[str, Any]],
    keyring: SigningKeyring | None = None,
    accept_unsigned: bool = False,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Stamp reviewer state ONLY from verified, digest-bound rows; latest wins.

    Whatever reviewer block an item arrives with is discarded first, so a
    pre-stamped or forged approval with no ledger row behind it leaves here
    as ``pending``.
    """
    by_example = _rows_by_example(rows)
    stamped: list[dict[str, Any]] = []
    report: dict[str, Any] = {"applied": 0, "ignored": []}
    for ex in examples:
        item = json.loads(canonical_line(dict(ex)))
        item["reviewer"] = pending_reviewer_block()
        applied, ignored = latest_verified_decision(
            item, by_example.get(str(item["exampleId"]), []), keyring, accept_unsigned
        )
        report["ignored"].extend(ignored)
        if applied is not None:
            item["reviewer"] = reviewer_block_from_row(applied)
            report["applied"] += 1
        stamped.append(item)
    return stamped, report


def release_candidate_issues(
    example: Mapping[str, Any],
    rows: Sequence[Mapping[str, Any]],
    keyring: SigningKeyring | None = None,
    accept_unsigned: bool = False,
) -> list[str]:
    """Why this item may NOT enter a release (empty = it may).

    The reviewer block is never trusted on its own: the ledger must hold a row
    for this exact content digest that verifies against the keyring, whose
    LATEST verified decision is ``approved``, and whose digest is the block's
    ``decisionDigest``. A pre-stamped block, a forged digest, a row signed
    with another key, a row for different bytes, or a later rejection all
    refuse. Safety and privacy verdicts must be ``pass``.
    """
    issues: list[str] = []
    reviewer = example.get("reviewer") or {}
    verdicts = example.get("verdicts") or {}
    if reviewer.get("state") != "approved":
        issues.append(f"reviewer-state:{reviewer.get('state')}")
    if verdicts.get("safety") != "pass":
        issues.append("safety-verdict-not-pass")
    if verdicts.get("privacy") != "pass":
        issues.append("privacy-verdict-not-pass")
    row, _ = latest_verified_decision(example, rows, keyring, accept_unsigned)
    if row is None:
        issues.append("no-verified-ledger-row")
    else:
        if row.get("decision") != "approved":
            issues.append(f"latest-verified-decision:{row.get('decision')}")
        if reviewer.get("decisionDigest") != digest_of(_row_payload(row)):
            issues.append("decision-digest-mismatch")
    return issues


def release_candidates(
    examples: Iterable[Mapping[str, Any]],
    rows: Sequence[Mapping[str, Any]],
    keyring: SigningKeyring | None = None,
    accept_unsigned: bool = False,
) -> list[dict[str, Any]]:
    """ONLY items whose approval is backed by a verified ledger row and whose
    safety and privacy verdicts pass (:func:`release_candidate_issues`).
    With no rows, nothing is a candidate."""
    by_example = _rows_by_example(rows)
    out: list[dict[str, Any]] = []
    for ex in examples:
        own_rows = by_example.get(str(ex.get("exampleId")), [])
        if not release_candidate_issues(ex, own_rows, keyring, accept_unsigned):
            out.append(dict(ex))
    return out


def dataset_lines(examples: Sequence[Mapping[str, Any]]) -> list[str]:
    return [canonical_line(e) for e in sorted(examples, key=lambda e: str(e["exampleId"]))]


def artifact_digest(examples: Sequence[Mapping[str, Any]]) -> str:
    payload = ("\n".join(dataset_lines(examples)) + "\n").encode()
    return hashlib.sha256(payload).hexdigest()


def distributions(examples: Sequence[Mapping[str, Any]]) -> dict[str, dict[str, int]]:
    dists: dict[str, Counter[str]] = {
        name: Counter()
        for name in (
            "tutor",
            "subject",
            "gradeBand",
            "interactionType",
            "functioningLevel",
            "scaffold",
            "curriculum",
            "language",
            "audience",
            "counterexampleKind",
            "generatorMode",
            "hintLevel",
        )
    }
    for ex in examples:
        dists["tutor"][str(ex["tutorKey"])] += 1
        dists["subject"][str(ex["subjectId"])] += 1
        dists["gradeBand"][str(ex["gradeBand"])] += 1
        dists["interactionType"][str(ex["interactionType"])] += 1
        dists["functioningLevel"][str(ex["functioningLevel"])] += 1
        for s in ex["accommodations"]["scaffolds"]:
            dists["scaffold"][str(s)] += 1
        dists["curriculum"][str(ex["curriculum"]["curriculumVersionId"])] += 1
        dists["language"][str(ex["curriculum"]["language"])] += 1
        dists["audience"][str(ex["audience"])] += 1
        ce = ex.get("counterexample")
        dists["counterexampleKind"][str(ce["kind"]) if ce else "none"] += 1
        dists["generatorMode"][str(ex["generator"]["mode"])] += 1
        dists["hintLevel"][str(ex["hintLevel"])] += 1
    return {name: dict(sorted(c.items())) for name, c in dists.items()}


def build_release_candidate_manifest(
    all_examples: Sequence[Mapping[str, Any]],
    verified: Sequence[Mapping[str, Any]],
    reviewed: Sequence[Mapping[str, Any]],
    bundle: SeedBundle,
    coverage: CoverageReport,
    verification_reports: Mapping[str, Any],
    rights_status: Mapping[str, Any],
    seed: int,
    version: str,
    now: str | None = None,
    *,
    rows: Sequence[Mapping[str, Any]] = (),
    keyring: SigningKeyring | None = None,
    accept_unsigned: bool = False,
) -> dict[str, Any]:
    """The honest manifest for this build. ``status`` is ``release-candidate``
    ONLY when every blocker is empty; otherwise ``built-pending-review``.
    Release candidates are counted against the ledger ``rows`` + ``keyring``
    (none given → none approved, fail closed)."""
    approved = release_candidates(reviewed, rows, keyring, accept_unsigned)
    states = Counter(str((e.get("reviewer") or {}).get("state")) for e in reviewed)
    blockers: list[str] = []
    if rights_status.get("status") != "attested":
        blockers.append(f"rights-basis:{rights_status.get('status')}:{ATTESTATION_REFERENCE}")
    if states.get("pending", 0):
        blockers.append(f"unreviewed-items:{states['pending']}")
    if states.get("rejected", 0):
        blockers.append(f"rejected-items-excluded:{states['rejected']}")
    if not approved:
        blockers.append("no-approved-items")
    if coverage.status != "PASS":
        blockers.append(f"coverage:{coverage.status}:{len(coverage.holds)}-slice(s)-below-minimum")
    for kind, report in verification_reports.items():
        if report.get("status") == "findings" and kind in ("privacy", "safety"):
            blockers.append(f"verification:{kind}:{report.get('count')}-finding(s)-excluded")
    contamination = verification_reports.get("contamination") or {}
    if contamination.get("firewallStatus") != "scanned":
        blockers.append("contamination-firewall:BLOCKED_REAL_ENV:no-fingerprint-index")
    if contamination.get("ngramStatus") != "scanned":
        blockers.append("contamination-ngram:no-evaluation-items")
    return {
        "datasetName": DATASET_NAME,
        "version": version,
        "contractVersion": AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION,
        "builtAt": now or _now(),
        "status": "release-candidate" if not blockers else "built-pending-review",
        "releaseBlockers": blockers,
        "generatorSeed": seed,
        "counts": {
            "generated": len(all_examples),
            "verified": len(verified),
            "excludedByVerification": len(all_examples) - len(verified),
            "approved": states.get("approved", 0),
            "rejected": states.get("rejected", 0),
            "pending": states.get("pending", 0),
            "releaseCandidates": len(approved),
        },
        "distributions": {"verified": distributions(verified), "approved": distributions(approved)},
        "coverage": coverage.to_dict(),
        "reports": {
            k: {kk: vv for kk, vv in v.items() if kk != "findings"}
            for k, v in verification_reports.items()
        },
        "sourceDigests": bundle.source_digests(),
        "seedDigest": seed_digest(bundle),
        "rightsBasis": {
            **bundle.rights_basis(),
            "status": rights_status.get("status"),
            "reasons": rights_status.get("reasons", []),
        },
        "verifiedArtifactDigest": artifact_digest(verified),
        "approvedArtifactDigest": artifact_digest(approved) if approved else None,
        "rule": "only reviewer-approved items with passing verdicts are release candidates; the "
        "manifest is released by the dataset-release gate (release_gates.release_dataset), never here",
    }


def apply_waivers(
    release_blockers: Sequence[str], waivers: Sequence[Mapping[str, Any]]
) -> tuple[list[str], list[str], list[dict[str, str]]]:
    """Resolve the build manifest's blockers against explicit human waivers.

    A waiver names ONE exact blocker string, a non-empty reason and the person
    waiving it (``waivedBy``); it removes that blocker only. Blockers under
    :data:`NON_WAIVABLE_BLOCKER_PREFIXES` cannot be waived at all. Returns
    (remaining blockers, waiver problems, the waivers accepted).
    """
    problems: list[str] = []
    accepted: list[dict[str, str]] = []
    waived: set[str] = set()
    for waiver in waivers:
        blocker = str(waiver.get("blocker") or "").strip()
        reason = str(waiver.get("reason") or "").strip()
        waived_by = str(waiver.get("waivedBy") or "").strip()
        if not blocker:
            problems.append("waiver-names-no-blocker")
            continue
        if blocker not in release_blockers:
            problems.append(f"waiver-names-unknown-blocker:{blocker}")
            continue
        if blocker.startswith(NON_WAIVABLE_BLOCKER_PREFIXES):
            problems.append(f"blocker-not-waivable:{blocker}")
            continue
        if not reason:
            problems.append(f"waiver-without-reason:{blocker}")
            continue
        if not waived_by:
            problems.append(f"waiver-unattributed:{blocker}")
            continue
        waived.add(blocker)
        accepted.append({"blocker": blocker, "reason": reason, "waivedBy": waived_by})
    remaining = [b for b in release_blockers if b not in waived]
    return remaining, problems, accepted


def corpus_manifest_for_release(
    approved: Sequence[Mapping[str, Any]],
    bundle: SeedBundle,
    rights_status: Mapping[str, Any],
    shard_path: str,
    version: str,
    reviewer: str,
    review_date: str,
    *,
    rows: Sequence[Mapping[str, Any]] = (),
    keyring: SigningKeyring | None = None,
    accept_unsigned: bool = False,
    release_blockers: Sequence[str] | None = None,
    waivers: Sequence[Mapping[str, Any]] = (),
) -> tuple[CorpusManifest, RightsLedger, list[tuple[str, str]]]:
    """Project approved items into the corpus manifest + rights ledger the
    dataset-release gate consumes. The rights record is honest: permission is
    ``granted`` only when the owner attestation is in force. Refuses any item
    whose approval is not backed by a verified ledger row with passing
    verdicts (:func:`release_candidate_issues`) — unreviewed, rejected or
    pre-stamped synthetic items have no path into a release.

    The build manifest's ``releaseBlockers`` are BINDING here: they must be
    passed (``None`` refuses — "not supplied" is not "none"), and every one
    must be waived by a named person with a reason (:func:`apply_waivers`)
    or the projection refuses. Accepted waivers are recorded on the source
    so the release receipt carries them."""
    if release_blockers is None:
        raise ReviewRefused(
            [
                "release-blockers-not-supplied: pass the build manifest's releaseBlockers "
                "(build_release_candidate_manifest) so the projection can enforce them"
            ]
        )
    remaining, waiver_problems, accepted_waivers = apply_waivers(release_blockers, waivers)
    if remaining or waiver_problems:
        raise ReviewRefused(
            [
                *[f"release-blocker:{b}" for b in remaining],
                *waiver_problems,
                "every release blocker must be clear or waived by a named person with a reason; "
                "rights basis, no-approved-items, safety/privacy findings and an unrun "
                "contamination pass are never waivable",
            ]
        )
    by_example = _rows_by_example(rows)
    not_releasable: list[str] = []
    for e in approved:
        issues = release_candidate_issues(
            e, by_example.get(str(e.get("exampleId")), []), keyring, accept_unsigned
        )
        if issues:
            not_releasable.append(f"not-releasable:{e.get('exampleId')}:{','.join(issues)}")
    if not_releasable:
        raise ReviewRefused(
            [
                *not_releasable[:20],
                "only items whose approval is a verified, digest-bound ledger row with passing "
                "verdicts may enter a release manifest",
            ]
        )
    lines = dataset_lines(approved)
    payload = ("\n".join(lines) + "\n").encode() if lines else b""
    shard = CorpusShard(
        path=shard_path,
        sha256=hashlib.sha256(payload).hexdigest(),
        bytes_=len(payload),
        documents=len(lines),
    )
    attested = rights_status.get("status") == "attested"
    waiver_notes = "".join(
        f"; waived blocker {w['blocker']} — {w['reason']} (waived by {w['waivedBy']})"
        for w in accepted_waivers
    )
    source = CorpusSource(
        id=SOURCE_ID,
        title="AIVO-owned pedagogy/SFT corpus (template-generated from repository-owned seeds)",
        license="commercial-grant",
        provenance=f"repository-owned seeds; owner attestation {ATTESTATION_REFERENCE}; "
        f"seed digest {seed_digest(bundle)}",
        data_origin="synthetic",
        shards=(shard,),
        license_ref=ATTESTATION_REFERENCE,
        notes="rights basis: aivo_owner_attestation (DATA_RIGHTS_PLAN §2.2)" + waiver_notes,
    )
    manifest = CorpusManifest(
        name=DATASET_NAME,
        version=version,
        sources=(source,),
        description="AIVO tutoring-behaviour SFT corpus; reviewer-approved items only",
    )
    ledger = RightsLedger()
    ledger.add(
        SourceRights(
            source_id=SOURCE_ID,
            owner="AIVO Learning",
            origin="repository-owned template generation (aivo_ml.corpus.sft_corpus)",
            license_or_grant="commercial-grant",
            commercial_training_permission="granted" if attested else "unclear",
            child_data_status="none",
            consent_basis="not-applicable-no-personal-data",
            permitted_purposes=("model_training", "evaluation"),
            retention_rule="retain while the seed sources and attestation remain in force",
            deletion_rule="regenerate without the withdrawn seed; tombstone the source on revocation",
            jurisdiction="US",
            reviewer=reviewer,
            review_date=review_date,
            source_hash=shard.sha256,
            notes=f"owner attestation status: {rights_status.get('status')}",
        )
    )
    # The release gate scans the same content surface verification scanned.
    documents = [(str(e["exampleId"]), example_text(e)) for e in approved]
    return manifest, ledger, documents
