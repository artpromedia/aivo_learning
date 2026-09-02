"""Fail-closed dataset-release gates (Prompt 02, Workstream 2).

The ONE path from (corpus manifest + rights ledger + documents) to a
releasable training dataset. EXTENDS the existing corpus system: the
manifest stays the corpus of record, dedup.py and contamination.py do the
similarity work, scanners.py provides the base PII patterns — this module
adds the learner-specific identifier classes, the rights gates, and the
eight-artifact release bundle:

    de-identification report · rights ledger · exclusion manifest ·
    deduplication report · contamination report · memorization-risk
    report · dataset manifest · dataset receipt (signed)

Every gate FAILS CLOSED. A release with any blocking issue raises
:class:`DatasetReleaseRefused` and still writes the failure receipt; only
a clean run produces a releasable manifest. A pseudonymous learner ID
alone does NOT make a record de-identified (the ``pseudonymized_only``
rights flag blocks release like any other identifier).

All fixtures in tests are SYNTHETIC. No real learner content may enter
this module's tests or committed artifacts.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from aivo_ml.acquisition.receipts import SigningRequired, sign_document
from aivo_ml.corpus.contamination import absorb_firewall_hits, scan_contamination
from aivo_ml.corpus.dedup import deduplicate
from aivo_ml.corpus.manifest import CorpusManifest
from aivo_ml.corpus.rights import TRAINING_PURPOSE, RightsLedger
from aivo_ml.corpus.scanners import PII_PATTERNS, mask_excerpt
from aivo_ml.corpus.source_cards import TRAINING_PURPOSES, SourceCardLedger
from aivo_ml.evals.fingerprints import (
    EmbeddingHook,
    FingerprintIndex,
    FingerprintKeyRequired,
    fingerprint,
)
from aivo_ml.evals.firewall import (
    DEFAULT_THRESHOLDS,
    FirewallReport,
    FirewallThresholds,
    check_documents,
    merge_firewall_reports,
    source_family_blockers,
)
from aivo_ml.receipts import SigningKeyring

#: Learner-specific identifier classes, beyond the base PII patterns.
#: Deterministic regexes proven by synthetic fixtures.
LEARNER_IDENTIFIER_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("learner-pin", re.compile(r"\b(?:learner\s+)?PIN\s*[:#]?\s*\d{4,8}\b", re.IGNORECASE)),
    (
        "student-id",
        re.compile(
            r"\b(?:student|learner)\s*(?:id|number|#)\s*[:#]?\s*[A-Za-z0-9-]{4,}\b", re.IGNORECASE
        ),
    ),
    (
        "district-id",
        re.compile(r"\bdistrict\s*(?:id|number|#)\s*[:#]?\s*[A-Za-z0-9-]{3,}\b", re.IGNORECASE),
    ),
    (
        "iep-document-id",
        re.compile(r"\bIEP[-\s#]*(?:doc(?:ument)?[-\s#]*)?\d{3,}\b", re.IGNORECASE),
    ),
    (
        "diagnosis-identifiable",
        re.compile(
            r"\b(?:diagnosed\s+with|diagnosis\s*[:of]|has\s+been\s+diagnosed)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "care-team-communication",
        re.compile(
            r"\b(?:dear\s+(?:parent|guardian|mr\.?|mrs\.?|ms\.?)|parent[-\s]teacher\s+conference"
            r"|care\s+team\s+meeting|spoke\s+with\s+(?:mom|dad|guardian))\b",
            re.IGNORECASE,
        ),
    ),
    (
        "learner-name-honorific",
        re.compile(r"\b(?:Mr|Mrs|Ms|Miss|Dr)\.?\s+[A-Z][a-z]+\b"),
    ),
)

#: Behavioral-history phrasing that indicates EXACT per-event histories.
_EXACT_BEHAVIOR_RE = re.compile(
    r"\b(?:at\s+\d{1,2}:\d{2}\s*(?:am|pm)?\s*(?:he|she|they)\b|tantrum\s+log|behavior\s+incident\s+#\d+)",
    re.IGNORECASE,
)

#: Media payloads: base64-ish blobs and media file references are refused
#: in a TEXT training dataset (raw photographs / voice recordings).
_MEDIA_REF_RE = re.compile(
    r"\b\S+\.(?:jpe?g|png|gif|bmp|heic|wav|mp3|m4a|ogg|flac|webm|mp4)\b"
    r"|data:(?:image|audio)/[a-z0-9.+-]+;base64,",
    re.IGNORECASE,
)

MEMORIZATION_REPEAT_THRESHOLD = 8


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _digest(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()


def doc_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


class DatasetReleaseRefused(RuntimeError):
    """Fail-closed refusal; carries the issues and the failure bundle."""

    def __init__(self, issues: list[str], bundle: dict[str, Any]):
        super().__init__("dataset release refused: " + "; ".join(issues[:20]))
        self.issues = issues
        self.bundle = bundle


@dataclass(frozen=True)
class IdentifierHit:
    doc_id: str
    pattern: str
    masked_excerpt: str

    def to_dict(self) -> dict[str, str]:
        return {"docId": self.doc_id, "pattern": self.pattern, "maskedExcerpt": self.masked_excerpt}


def scan_document_identifiers(doc_id: str, text: str) -> list[IdentifierHit]:
    """Direct + indirect identifier scan for ONE document. The excerpt is
    always masked — a de-identification report must not re-leak."""
    hits: list[IdentifierHit] = []
    for name, pattern in (*PII_PATTERNS, *LEARNER_IDENTIFIER_PATTERNS):
        for match in pattern.finditer(text):
            hits.append(IdentifierHit(doc_id, name, mask_excerpt(match.group(0))))
    for match in _EXACT_BEHAVIOR_RE.finditer(text):
        hits.append(IdentifierHit(doc_id, "exact-behavioral-history", mask_excerpt(match.group(0))))
    for match in _MEDIA_REF_RE.finditer(text):
        hits.append(IdentifierHit(doc_id, "raw-media-reference", mask_excerpt(match.group(0))))
    return hits


def _memorization_risk(documents: list[tuple[str, str]]) -> dict[str, Any]:
    """HEURISTIC memorization-risk report (honestly labeled as such):
    long verbatim strings repeated across many documents are the easiest
    memorization targets; unique high-entropy strings in single documents
    are the easiest extraction targets."""
    line_counts: dict[str, int] = {}
    for _, text in documents:
        for line in {ln.strip() for ln in text.splitlines() if len(ln.strip()) >= 40}:
            line_counts[line] = line_counts.get(line, 0) + 1
    repeated = [
        {"maskedExcerpt": mask_excerpt(line), "documents": count}
        for line, count in sorted(line_counts.items(), key=lambda kv: -kv[1])
        if count >= MEMORIZATION_REPEAT_THRESHOLD
    ]
    return {
        "method": "heuristic:repeated-long-lines",
        "repeatThreshold": MEMORIZATION_REPEAT_THRESHOLD,
        "flaggedRepeatedStrings": repeated[:100],
        "note": "A heuristic screen, not a proof of non-memorization; the "
        "membership-inference and extraction eval categories measure the "
        "trained artifact directly.",
    }


def _source_card_gate(
    manifest: CorpusManifest,
    ledger: RightsLedger,
    source_cards: SourceCardLedger | None,
    training_purpose: str,
    now_iso: str,
) -> dict[str, Any]:
    """Per-source card verdicts; ``blockers`` is what refuses the release."""
    blockers: list[str] = []
    verdicts: list[dict[str, Any]] = []
    if training_purpose not in TRAINING_PURPOSES:
        blockers.append(f"training-purpose-unknown:{training_purpose}")
    real_sources = [s for s in manifest.sources if s.data_origin == "real"]
    if real_sources and source_cards is None:
        blockers.append(
            "source-card-ledger-missing: real-origin sources cannot be released "
            "without their training-source cards"
        )
    for source in manifest.sources:
        rights = ledger.get(source.id)
        entry: dict[str, Any] = {
            "sourceId": source.id,
            "dataOrigin": source.data_origin,
            "sourceCardId": rights.source_card_id if rights else None,
            "sourceCardVersion": rights.source_card_version if rights else None,
            "blockers": [],
        }
        if source.data_origin != "real":
            entry["verdict"] = "not-card-governed:synthetic-origin (provenance.py governs)"
            verdicts.append(entry)
            continue
        if rights is None or rights.source_card_id is None:
            entry["blockers"] = [f"{source.id}:source-card-missing"]
        elif source_cards is None:
            entry["blockers"] = [f"{source.id}:source-card-ledger-missing"]
        else:
            entry["blockers"] = [
                f"{source.id}:source-card:{b}"
                for b in source_cards.inclusion_blockers(
                    rights.source_card_id,
                    rights.source_card_version,
                    now_iso,
                    training_purpose
                    if training_purpose in TRAINING_PURPOSES
                    else "generative_training",
                    excluded_source_ids=rights.excluded_source_ids,
                )
            ]
        entry["verdict"] = "eligible" if not entry["blockers"] else "blocked"
        blockers.extend(entry["blockers"])
        verdicts.append(entry)
    return {
        "purpose": training_purpose,
        "rule": "every real-origin source needs a decided, unrevoked, unexpired "
        "TRAINING_CANDIDATE card along its whole ancestry; REFERENCE_OR_RAG_ONLY and "
        "EVALUATION_ONLY never pass; ineligible descendants must be excluded by id",
        "ledgerDigest": source_cards.digest() if source_cards is not None else None,
        "verdicts": verdicts,
        "blockers": sorted(blockers),
    }


def release_dataset(
    manifest: CorpusManifest,
    ledger: RightsLedger,
    documents: Iterable[tuple[str, str]],
    eval_items: Iterable[tuple[str, str]],
    dataset_name: str,
    dataset_version: str,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
    now: str | None = None,
    source_cards: SourceCardLedger | None = None,
    training_purpose: str = "generative_training",
    evaluation_index: FingerprintIndex | None = None,
    firewall_thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
    embedding_hook: EmbeddingHook | None = None,
) -> dict[str, Any]:
    """Run every dataset-release gate; produce the release bundle.

    Contamination firewall (CC-22): besides the 13-gram scan, every
    release is screened by :mod:`aivo_ml.evals.firewall` against the
    ``eval_items`` it was given PLUS ``evaluation_index`` — the registered
    evaluation fingerprints (public benchmarks, private holdouts, canaries;
    hashes only) — on exact, n-gram, MinHash, embedding (when a hook or
    stored vectors exist), template-family, translation-invariant skeleton,
    answer-only and canary signals, and on source-family overlap at the
    manifest level. Any hit refuses the release; the firewall report is a
    ninth bundle artifact and its hits are folded into the contamination
    report the training receipt binds.

    Fail-closed: ANY blocking issue raises :class:`DatasetReleaseRefused`
    carrying the failure bundle (reports + issues, receipt outcome
    ``refused``). A clean run returns the bundle with a signed receipt.

    Source-card gate (CC-11): every REAL-origin manifest source must rest
    on a decided, unrevoked, unexpired TRAINING_CANDIDATE card along its
    whole ancestry in ``source_cards`` (``kt_policy_research`` purpose also
    admits KT_POLICY_RESEARCH_CANDIDATE); REFERENCE_OR_RAG_ONLY and
    EVALUATION_ONLY never pass; an ineligible descendant must be excluded
    by id on the rights record. A real-origin source without a card, or a
    real-origin manifest without a ledger, is refused. Synthetic sources
    stay governed by provenance.py.
    """
    released_at = now or _now()
    docs = list(documents)
    evals = list(eval_items)
    issues: list[str] = []

    # ── 1. Manifest gates (license allowlist, tombstones — existing) ──
    issues.extend(manifest.validate())

    # ── 2. Rights gates (fail closed per source) ──────────────────────
    issues.extend(ledger.validate())
    for source in manifest.sources:
        rights = ledger.get(source.id)
        if rights is None:
            issues.append(f"{source.id}:missing-rights-record")
            continue
        if rights.revoked or source.revoked_at is not None:
            issues.append(f"{source.id}:source-revoked")
        if rights.commercial_training_permission != "granted":
            issues.append(
                f"{source.id}:commercial-training-permission-not-granted:"
                f"{rights.commercial_training_permission}"
            )
        if TRAINING_PURPOSE not in rights.permitted_purposes:
            issues.append(f"{source.id}:purpose-not-permitted:{TRAINING_PURPOSE}")
        if rights.child_data_status != "none" and rights.consent_basis not in (
            "verified-parental-consent",
            "school-authorization",
        ):
            issues.append(
                f"{source.id}:child-data-without-authorization-basis:"
                f"{rights.child_data_status}/{rights.consent_basis}"
            )
        if rights.pseudonymized_only:
            issues.append(
                f"{source.id}:pseudonymous-id-is-not-deidentified: a pseudonymous "
                "learner ID alone does not make the record de-identified"
            )
        if rights.contains_raw_photographs:
            issues.append(f"{source.id}:raw-photographs-present")
        if rights.contains_raw_voice_recordings:
            issues.append(f"{source.id}:raw-voice-recordings-present")
        if rights.behavioral_history_granularity == "exact":
            issues.append(f"{source.id}:exact-behavioral-history-present")
        if rights.copyrighted_textbook_review == "unreviewed":
            issues.append(f"{source.id}:unreviewed-copyrighted-textbook-content")
        if rights.unresolved_deletion_requests > 0:
            issues.append(
                f"{source.id}:unresolved-deletion-requests:{rights.unresolved_deletion_requests}"
            )

    # ── 2b. Source-card gate (CC-11): rights decision before inclusion ─
    source_card_report = _source_card_gate(
        manifest, ledger, source_cards, training_purpose, released_at
    )
    issues.extend(source_card_report["blockers"])

    # ── 3. De-identification scan (direct + indirect identifiers) ─────
    all_hits: list[IdentifierHit] = []
    excluded: dict[str, list[str]] = {}
    for doc_id, text in docs:
        hits = scan_document_identifiers(doc_id, text)
        if hits:
            all_hits.extend(hits)
            excluded[doc_id] = sorted({h.pattern for h in hits})
    if all_hits:
        # Fail closed on ANY identifier: exclusion is recorded, and the
        # release as attempted is refused — a re-release must present a
        # document set that scans clean.
        issues.append(
            f"identifiers-present:{len(excluded)}-document(s) carry direct or "
            "indirect identifiers; see deIdentificationReport"
        )

    deid_report = {
        "scannedDocuments": len(docs),
        "documentsWithIdentifiers": len(excluded),
        "identifierClassesFound": sorted({h.pattern for h in all_hits}),
        "hits": [h.to_dict() for h in all_hits[:500]],
        "rule": "direct AND indirect identifiers block release; a pseudonymous "
        "learner ID alone is not de-identification",
    }

    # ── 4. Dedup + contamination (existing machinery) ─────────────────
    dedup_report = deduplicate(docs)
    contamination_report = scan_contamination(docs, evals)
    if contamination_report.contaminated_document_ids:
        issues.append(
            f"evaluation-contamination:{len(contamination_report.contaminated_document_ids)}-document(s) "
            "overlap the held-out eval set (test-answer leakage)"
        )

    # ── 4b. Contamination firewall (CC-22) — BEGIN contamination firewall ──
    # Two screens over the same documents, one report: the eval items handed
    # to this release (an in-memory index that is never serialised) and the
    # registered evaluation index, which is KEYED — its fingerprint key
    # comes from the environment; without it the release is refused
    # (BLOCKED_REAL_ENV), never screened partially. Reports; the issues
    # raised here refuse the release.
    firewall_reports: list[FirewallReport] = []
    adhoc_index = FingerprintIndex()
    for eval_id, text in evals:
        try:
            adhoc_index.add(fingerprint(text, fingerprint_id=eval_id, kind="item"))
        except ValueError as exc:
            issues.append(f"evaluation-item-unfingerprintable:{eval_id}:{exc}")
    if len(adhoc_index):
        firewall_reports.append(
            check_documents(adhoc_index, docs, firewall_thresholds, embedding_hook)
        )
    if evaluation_index is not None:
        issues.extend(
            source_family_blockers(
                evaluation_index,
                [*(s.id for s in manifest.sources), *(s.provenance for s in manifest.sources)],
            )
        )
        try:
            bound_index = evaluation_index.resolve_key()
        except FingerprintKeyRequired:
            issues.append(
                f"evaluation-firewall:fingerprint-key-unavailable:{evaluation_index.key_id}:"
                "BLOCKED_REAL_ENV (the registered evaluation index cannot be screened)"
            )
        else:
            firewall_reports.append(
                check_documents(bound_index, docs, firewall_thresholds, embedding_hook)
            )
    firewall_report = merge_firewall_reports(firewall_reports, firewall_thresholds)
    issues.extend(firewall_report.issues())
    absorb_firewall_hits(
        contamination_report,
        ((h.fingerprint_id, h.document_id, h.kind, h.score) for h in firewall_report.hits),
        "aivo-contamination-firewall/2",
        firewall_report.digest(),
        eval_ids=[eval_id for eval_id, _ in evals],
    )
    # ── END contamination firewall ─────────────────────────────────────

    # ── 5. Memorization-risk (heuristic, honestly labeled) ────────────
    memorization_report = _memorization_risk(docs)

    # ── 6. Assemble the bundle ────────────────────────────────────────
    exclusion_manifest = {
        "excluded": [
            {"docId": doc_id, "docHash": doc_hash(dict(docs)[doc_id]), "reasons": reasons}
            for doc_id, reasons in sorted(excluded.items())
        ],
    }
    dataset_manifest = {
        "datasetName": dataset_name,
        "datasetVersion": dataset_version,
        "corpusName": manifest.name,
        "corpusVersion": manifest.version,
        "dataOrigin": manifest.data_origin(),
        "sourceIds": [s.id for s in manifest.sources],
        "documentCount": len(docs),
        "documentHashes": sorted(doc_hash(text) for _, text in docs),
        "rightsLedgerDigest": ledger.digest(),
        "releasedAt": released_at,
    }
    bundle: dict[str, Any] = {
        "deIdentificationReport": deid_report,
        "rightsLedger": ledger.to_dict(),
        "exclusionManifest": exclusion_manifest,
        "dedupReport": dedup_report.to_dict(),
        "contaminationReport": contamination_report.to_dict(),
        # CC-22 contamination firewall report (ninth artifact; hashes/ids only).
        "contaminationFirewallReport": firewall_report.to_dict(),
        "memorizationRiskReport": memorization_report,
        "sourceCardGateReport": source_card_report,
        "datasetManifest": dataset_manifest,
    }

    receipt_payload = {
        "datasetName": dataset_name,
        "datasetVersion": dataset_version,
        "releasedAt": released_at,
        "outcome": "refused" if issues else "released",
        "issues": sorted(issues),
        "artifactDigests": {name: _digest(doc) for name, doc in sorted(bundle.items())},
        "datasetManifestDigest": _digest(dataset_manifest),
    }
    try:
        signature = sign_document(receipt_payload, "aivo_ml.corpus.release_gates", keyring)
    except SigningRequired:
        if not allow_unsigned:
            issues.append(
                "signing-unavailable: no AIVO_TRAINING_RECEIPT_KEY_V<N> configured "
                "and unsigned release was not permitted"
            )
            receipt_payload["outcome"] = "refused"
            receipt_payload["issues"] = sorted(issues)
            signature = None
        else:
            signature = None
    bundle["datasetReceipt"] = {**receipt_payload, "signature": signature}

    if issues:
        raise DatasetReleaseRefused(sorted(issues), bundle)
    return bundle
