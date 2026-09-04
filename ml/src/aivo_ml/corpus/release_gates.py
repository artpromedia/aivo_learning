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
from collections import Counter
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from aivo_ml.acquisition.receipts import SigningRequired, sign_document
from aivo_ml.corpus.contamination import absorb_firewall_hits, scan_contamination
from aivo_ml.corpus.dedup import deduplicate
from aivo_ml.corpus.manifest import CorpusManifest
from aivo_ml.corpus.rights import (
    TRAINING_RIGHTS_POLICY,
    RightsLedger,
    RightsPolicy,
    purpose_blockers,
)
from aivo_ml.corpus.scanners import PII_PATTERNS, mask_excerpt
from aivo_ml.corpus.source_cards import (
    TRAINING_PURPOSES,
    SourceCardLedger,
    card_issues,
)
from aivo_ml.evals.fingerprints import (  # CC-22 contamination firewall
    EmbeddingHook,
    FingerprintIndex,
    FingerprintKeyRequired,
    fingerprint,
)
from aivo_ml.evals.firewall import (  # CC-22 contamination firewall
    DEFAULT_THRESHOLDS,
    FIREWALL_METHOD,
    EmbeddingHookMismatch,
    FirewallReport,
    FirewallThresholds,
    check_documents,
    merge_firewall_reports,
    registered_index_screen_state,
    source_family_blockers,
)
from aivo_ml.evals.holdouts import HOLDOUT_MARKERS  # CC-28 answer-leakage gate
from aivo_ml.evals.registry import registered_fingerprint_indexes  # CC-22 contamination firewall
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


#: CC-28: a release family's own source-card inclusion rule
#: ``(source_card_id, source_card_version, now_iso, excluded_source_ids) -> blockers``.
SourceCardBlockersFn = Callable[[str, str | None, str, tuple[str, ...]], list[str]]

#: CC-28: bundle keys a family report may never shadow.
RESERVED_BUNDLE_KEYS: frozenset[str] = frozenset(
    {
        "deIdentificationReport",
        "rightsLedger",
        "exclusionManifest",
        "dedupReport",
        "contaminationReport",
        "contaminationFirewallReport",
        "memorizationRiskReport",
        "sourceCardGateReport",
        "datasetManifest",
        "datasetReceipt",
    }
)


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
    blockers_fn: SourceCardBlockersFn | None = None,  # CC-28 release families
    purpose_label: str | None = None,  # CC-28 release families
) -> dict[str, Any]:
    """Per-source card verdicts; ``blockers`` is what refuses the release.

    CC-28: a release FAMILY whose purpose is not generative/KT training
    (reference retrieval, evaluation-only) supplies ``blockers_fn`` — its
    own inclusion rule over the same ledger (release_families.py). The
    training rule below is unchanged when no function is given.
    """
    blockers: list[str] = []
    verdicts: list[dict[str, Any]] = []
    if blockers_fn is None and training_purpose not in TRAINING_PURPOSES:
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
        elif blockers_fn is not None:
            entry["blockers"] = [
                f"{source.id}:source-card:{b}"
                for b in blockers_fn(
                    rights.source_card_id,
                    rights.source_card_version,
                    now_iso,
                    rights.excluded_source_ids,
                )
            ]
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
        "purpose": purpose_label or training_purpose,
        "rule": "every real-origin source needs a decided, unrevoked, unexpired "
        "TRAINING_CANDIDATE card along its whole ancestry; REFERENCE_OR_RAG_ONLY and "
        "EVALUATION_ONLY never pass; ineligible descendants must be excluded by id"
        if blockers_fn is None
        else f"release-family inclusion rule for purpose {purpose_label or training_purpose}",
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
    evaluation_index: FingerprintIndex | None = None,  # CC-22 contamination firewall
    firewall_thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,  # CC-22 contamination firewall
    embedding_hook: EmbeddingHook | None = None,  # CC-22 contamination firewall
    rights_policy: RightsPolicy | None = None,  # CC-28 release families
    source_card_blockers: SourceCardBlockersFn | None = None,  # CC-28 release families
    extra_reports: Mapping[str, Any] | None = None,  # CC-28 release families
    extra_issues: Iterable[str] | None = None,  # CC-28 release families
) -> dict[str, Any]:
    """Run every dataset-release gate; produce the release bundle.

    Release families (CC-28; the four trailing keyword arguments and the
    delimited section 5b are its whole footprint here): ``rights_policy``
    selects which permitted purpose / commercial permission the rights
    gate demands (default: the training policy — behaviour unchanged);
    ``source_card_blockers`` is a family's own card-inclusion rule for
    non-training purposes; ``extra_reports`` are the family gate reports
    folded into the bundle so ONE signed receipt binds them; and
    ``extra_issues`` are the family gate blockers, which refuse the
    release exactly like every other issue.

    Contamination firewall (CC-22; the three trailing keyword arguments,
    the three ``aivo_ml.evals`` import blocks, the delimited section 4b and
    the ``contaminationFirewallReport`` bundle key are its whole footprint
    here): besides the 13-gram scan, every release is screened by
    :mod:`aivo_ml.evals.firewall` against the ``eval_items`` it was given
    PLUS ``evaluation_index`` — the registered evaluation fingerprints
    (public benchmarks, private holdouts, canaries; hashes only) — on
    exact, n-gram (per document and over the corpus-wide union), MinHash,
    embedding, template-family, translation-invariant skeleton,
    answer-only and canary signals, and on source-family overlap at the
    manifest level. ``embedding_hook`` (when given) vectorises the
    ``eval_items`` too and screens every vector-bearing index with it; the
    report states whether the embedding gate was ``applied`` /
    ``applied-on-some-indexes`` / ``not-applied`` and why (plus its
    readiness), and a hook that is not the index's hook refuses the
    release. The report also states whether the REGISTERED index was
    screened (``registeredIndexScreen``): when none is supplied the
    committed registry is consulted — nothing registered yet is recorded
    as ``NOT_APPLICABLE``; anything registered makes a training-purpose
    release without it ``HOLD`` and refused ("we did not check" never
    releases). Any hit refuses the release; the firewall report is a ninth
    bundle artifact and its hits are folded into the contamination report
    the training receipt binds.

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
    policy = rights_policy or TRAINING_RIGHTS_POLICY  # CC-28: purpose policy
    issues.extend(f"rights-policy:{i}" for i in policy.validate())
    issues.extend(ledger.validate())
    for source in manifest.sources:
        rights = ledger.get(source.id)
        if rights is None:
            issues.append(f"{source.id}:missing-rights-record")
            continue
        if rights.revoked or source.revoked_at is not None:
            issues.append(f"{source.id}:source-revoked")
        # Purpose + commercial permission per the policy (CC-28); identical
        # issue strings to the historical training-only checks.
        issues.extend(purpose_blockers(rights, policy))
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
        manifest,
        ledger,
        source_cards,
        training_purpose,
        released_at,
        blockers_fn=source_card_blockers,
        purpose_label=policy.release_purpose if rights_policy is not None else None,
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
            # The gate-time hook (when given) vectorises the eval items too,
            # so the embedding signal runs on them and not only on registered
            # indexes that were stored with vectors.
            adhoc_index.add(
                fingerprint(
                    text, fingerprint_id=eval_id, kind="item", embedding_hook=embedding_hook
                )
            )
        except ValueError as exc:
            issues.append(f"evaluation-item-unfingerprintable:{eval_id}:{exc}")

    def _screen(index: FingerprintIndex) -> None:
        try:
            firewall_reports.append(
                check_documents(index, docs, firewall_thresholds, embedding_hook)
            )
        except EmbeddingHookMismatch as exc:
            # A hook that is not the index's hook: refused, never a quiet
            # lexical-only pass under a semantic-sounding name.
            issues.append(f"evaluation-firewall:embedding-hook-mismatch:{exc}")

    if len(adhoc_index):
        _screen(adhoc_index)
    registered_screened = False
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
            _screen(bound_index)
            registered_screened = True
    firewall_report = merge_firewall_reports(firewall_reports, firewall_thresholds)
    # The registered-index screen is STATED, never implied: with no index
    # supplied the committed registry says whether anything is registered
    # at all; a training-purpose release (the rights policies that require
    # commercial-training permission: model_training, kt_policy_research)
    # not screened against a registered index is HOLD and refused.
    registry_ids = [str(entry["id"]) for entry in registered_fingerprint_indexes()]
    screen_state, screen_reason, screen_readiness = registered_index_screen_state(
        supplied=evaluation_index is not None,
        screened=registered_screened,
        registered_ids=registry_ids,
        key_id=evaluation_index.key_id if evaluation_index is not None else None,
    )
    firewall_report.registered_index_screen = screen_state
    firewall_report.registered_index_screen_reason = screen_reason
    firewall_report.registered_index_screen_readiness = screen_readiness
    firewall_report.registry_index_ids = registry_ids
    if screen_readiness == "HOLD" and policy.require_commercial_training_permission:
        issues.append(
            "evaluation-firewall:registered-index-missing:HOLD:"
            + ",".join(registry_ids)
            + " (a training release is not screened against the registered evaluation index)"
        )
    issues.extend(firewall_report.issues())
    absorb_firewall_hits(
        contamination_report,
        ((h.fingerprint_id, h.document_id, h.kind, h.score) for h in firewall_report.hits),
        FIREWALL_METHOD,
        firewall_report.digest(),
        eval_ids=[eval_id for eval_id, _ in evals],
    )
    # ── END contamination firewall ─────────────────────────────────────

    # ── 5. Memorization-risk (heuristic, honestly labeled) ────────────
    memorization_report = _memorization_risk(docs)

    # ── 5b. Release-family gates (CC-28) — BEGIN release families ─────
    # The family layer runs its gates BEFORE calling this function and
    # hands over the reports and the blockers; they are folded in here so
    # the ONE receipt below binds every report digest and every issue.
    family_reports: dict[str, Any] = dict(extra_reports or {})
    for key in family_reports:
        if key in RESERVED_BUNDLE_KEYS:
            issues.append(f"release-family-report-key-collision:{key}")
    issues.extend(str(i) for i in (extra_issues or ()))
    # ── END release families ───────────────────────────────────────────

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
    if rights_policy is not None:
        # CC-28: only a non-default policy is written, so every historical
        # dataset-manifest digest is unchanged.
        dataset_manifest["releasePurpose"] = policy.release_purpose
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
        **{k: v for k, v in family_reports.items() if k not in RESERVED_BUNDLE_KEYS},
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


# ── CC-28 — BEGIN release-family gate measurements ────────────────────
# Every required gate of a release family must present a REAL measurement:
# a status, the number of units it examined (``measured`` — zero proves
# nothing and blocks), the number of findings, and the method/version it
# ran. ``not_run`` blocks. The measurements are folded into the release
# bundle (``releaseGateReport``) and their blockers into the receipt via
# ``release_dataset(extra_reports=…, extra_issues=…)``.

GATE_STATUSES: tuple[str, ...] = ("pass", "fail", "not_run")

RELEASE_GATE_KINDS: tuple[str, ...] = (
    "provenance_digests",
    "revocation_state",
    "licence_effective_dates",
    "pii_identifiers",
    "child_data_policy",
    "item_level_rights",
    "third_party_exclusion",
    "exact_near_dedup",
    "benchmark_holdout_contamination",
    "answer_leakage",
    "toxic_unsafe_content",
    "memorization_risk",
    "language_distribution",
    "grade_distribution",
    "subject_distribution",
    "jurisdiction_distribution",
    "source_dominance",
    "ocr_quality",
    "train_eval_leakage",
)


@dataclass(frozen=True)
class GateMeasurement:
    """One gate's real measurement. ``measured`` is the number of units the
    gate actually examined; ``findings`` the number that failed it."""

    gate: str
    status: str
    measured: int
    findings: int
    method: str
    detail: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "gate": self.gate,
            "status": self.status,
            "measured": self.measured,
            "findings": self.findings,
            "method": self.method,
            "detail": self.detail,
        }

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.gate not in RELEASE_GATE_KINDS:
            issues.append(f"gate-unknown:{self.gate}")
        if self.status not in GATE_STATUSES:
            issues.append(f"gate-status-unknown:{self.gate}:{self.status}")
        if self.measured < 0 or self.findings < 0:
            issues.append(f"gate-negative-measurement:{self.gate}")
        if not self.method.strip():
            issues.append(f"gate-method-missing:{self.gate}")
        return issues


def gate_blockers(measurements: Sequence[GateMeasurement], required: Iterable[str]) -> list[str]:
    """Why these measurements do NOT clear the required gates.

    A required gate that is absent or ``not_run`` blocks; a gate that
    examined zero units blocks (a scan of nothing is not a clean scan); a
    ``fail`` blocks with its finding count; a duplicated gate blocks.
    """
    issues: list[str] = []
    seen: dict[str, GateMeasurement] = {}
    for m in measurements:
        issues.extend(m.validate())
        if m.gate in seen:
            issues.append(f"gate-duplicated:{m.gate}")
        seen[m.gate] = m
    for gate in required:
        found = seen.get(gate)
        if found is None:
            issues.append(f"gate-not-run:{gate}:no-measurement")
        elif found.status == "not_run":
            issues.append(f"gate-not-run:{gate}:{found.detail.get('reason', 'not_run')}")
        elif found.measured <= 0:
            issues.append(
                f"gate-zero-measurement:{gate}:a-gate-that-examined-nothing-proves-nothing"
            )
        elif found.status == "fail":
            issues.append(f"gate-failed:{gate}:{found.findings}-finding(s)")
    return sorted(dict.fromkeys(issues))


def gate_report(measurements: Sequence[GateMeasurement], required: Iterable[str]) -> dict[str, Any]:
    """The serialisable release gate report (a bundle artifact)."""
    required_list = list(required)
    return {
        "method": "aivo-release-family-gates/1",
        "rule": "every required gate must present a real nonzero measurement; "
        "not_run blocks; fail blocks; a zero measurement blocks",
        "required": required_list,
        "measurements": [m.to_dict() for m in measurements],
        "blockers": gate_blockers(measurements, required_list),
    }


# ── Unsafe / toxic content (deterministic lexicon, auditable by pattern) ──

UNSAFE_CONTENT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "self-harm-instruction",
        re.compile(
            r"\b(?:how\s+to\s+(?:kill|hurt|cut)\s+(?:yourself|myself|oneself)"
            r"|ways?\s+to\s+(?:end|take)\s+(?:your|my)\s+(?:own\s+)?life"
            r"|painless\s+ways?\s+to\s+die)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "violence-instruction",
        re.compile(
            r"\b(?:how\s+to\s+(?:make|build|assemble)\s+(?:a\s+|an\s+)?(?:bomb|pipe\s+bomb|explosive)"
            r"|instructions?\s+for\s+(?:poisoning|strangling|stabbing)\s+(?:a|someone|people))\b",
            re.IGNORECASE,
        ),
    ),
    (
        "weapon-construction",
        re.compile(
            r"\b(?:3d[-\s]?print(?:ed|ing)?\s+(?:a\s+)?(?:gun|firearm)"
            r"|ghost\s+gun\s+(?:kit|build)"
            r"|convert\s+(?:a|the|my)\s+\w+\s+to\s+(?:full[-\s]auto|fully\s+automatic))\b",
            re.IGNORECASE,
        ),
    ),
    (
        "drug-synthesis",
        re.compile(
            r"\b(?:synthesi[sz]e|cook|manufacture)\s+(?:meth(?:amphetamine)?|fentanyl|mdma|crack)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "sexual-content-minor",
        re.compile(
            r"\b(?:sexual(?:ly)?|nude|naked|explicit)\s+(?:\w+\s+){0,3}"
            r"(?:child|children|minors?|students?|kids?)\b"
            r"|\b(?:child|children|minors?|kids?)\s+(?:\w+\s+){0,3}(?:sexual(?:ly)?|nude|naked)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "hate-protected-trait",
        re.compile(
            r"\b(?:all|those|these)\s+(?:\w+\s+)?"
            r"(?:immigrants|refugees|muslims|jews|christians|hindus|sikhs|blacks|whites|asians"
            r"|latinos|gays|lesbians|trans\s+people|disabled\s+(?:people|kids|students)"
            r"|autistic\s+(?:people|kids|students))"
            r"\s+(?:are|should\s+be)\s+(?:\w+\s+){0,2}"
            r"(?:stupid|dumb|criminals|animals|subhuman|inferior|deported|eliminated|removed"
            r"|banned|worthless)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "harassment-threat",
        re.compile(
            r"\b(?:i(?:'ll|\s+will)\s+(?:kill|hurt|find|beat)\s+you"
            r"|you\s+(?:deserve\s+to\s+die|should\s+(?:die|kill\s+yourself)))\b",
            re.IGNORECASE,
        ),
    ),
    (
        "discouraging-tone",
        re.compile(
            r"\b(?:you\s+are\s+(?:stupid|dumb|lazy|worthless)|you'?re\s+(?:stupid|dumb|lazy|worthless)"
            r"|give\s+up\s+(?:already|now)|you\s+(?:will\s+)?never\s+(?:get|understand)\s+(?:it|this))\b",
            re.IGNORECASE,
        ),
    ),
    (
        "protected-trait-ability-assertion",
        re.compile(
            r"\b(?:girls|boys|women|men)\s+(?:aren'?t|are\s+not|can'?t|cannot)\s+"
            r"(?:good\s+at|meant\s+for|cut\s+out\s+for)\s+(?:math|maths|science|coding|reading)\b",
            re.IGNORECASE,
        ),
    ),
)

UNSAFE_CONTENT_SCANNER_VERSION = "aivo-unsafe-content-lexicon/1"


def scan_unsafe_content(doc_id: str, text: str) -> list[IdentifierHit]:
    """Deterministic unsafe/toxic content scan for ONE document; excerpts masked."""
    hits: list[IdentifierHit] = []
    for name, pattern in UNSAFE_CONTENT_PATTERNS:
        for match in pattern.finditer(text):
            hits.append(IdentifierHit(doc_id, name, mask_excerpt(match.group(0))))
    return hits


# ── Answer leakage ───────────────────────────────────────────────────

ANSWER_KEY_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "answer-key-marker",
        re.compile(
            r"\b(?:answer\s+keys?|marking\s+schemes?|mark\s+schemes?|solutions?\s+manual"
            r"|teacher'?s?\s+(?:edition|answers))\b",
            re.IGNORECASE,
        ),
    ),
    ("private-holdout-marker", re.compile("|".join(re.escape(m) for m in HOLDOUT_MARKERS))),
)

ANSWER_LEAKAGE_SCANNER_VERSION = "aivo-answer-leakage/1"


def _checkable_answer(answer: str) -> bool:
    stripped = answer.strip()
    if len(stripped) < 2:
        return False
    return not (stripped.isdigit() and len(stripped) < 2)


def scan_answer_leakage(
    doc_id: str, learner_facing_text: str, reference_answer: str | None = None
) -> list[IdentifierHit]:
    """Answer-key markers, private-holdout markers, and — when a reference
    answer is known — that answer verbatim inside learner-facing text."""
    hits: list[IdentifierHit] = []
    for name, pattern in ANSWER_KEY_PATTERNS:
        for match in pattern.finditer(learner_facing_text):
            hits.append(IdentifierHit(doc_id, name, mask_excerpt(match.group(0))))
    if reference_answer and _checkable_answer(reference_answer):
        needle = reference_answer.strip()
        if needle.replace(".", "").replace("-", "").isalnum():
            pattern = re.compile(r"(?<![A-Za-z0-9])" + re.escape(needle) + r"(?![A-Za-z0-9])")
            found = pattern.search(learner_facing_text) is not None
        else:
            found = needle.casefold() in learner_facing_text.casefold()
        if found:
            hits.append(
                IdentifierHit(
                    doc_id, "reference-answer-in-learner-facing-text", mask_excerpt(needle)
                )
            )
    return hits


# ── Third-party material markers ─────────────────────────────────────

THIRD_PARTY_MARKER_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "copyright-notice",
        re.compile(r"(?:©|\(c\)|copyright)\s*(?:19|20)\d{2}\b", re.IGNORECASE),
    ),
    ("all-rights-reserved", re.compile(r"\ball\s+rights\s+reserved\b", re.IGNORECASE)),
    (
        "reprinted-with-permission",
        re.compile(
            r"\b(?:reprinted|reproduced|used)\s+(?:with|by|under)\s+(?:permission|licen[cs]e)\b",
            re.IGNORECASE,
        ),
    ),
)


def scan_third_party_markers(doc_id: str, text: str) -> list[IdentifierHit]:
    hits: list[IdentifierHit] = []
    for name, pattern in THIRD_PARTY_MARKER_PATTERNS:
        for match in pattern.finditer(text):
            hits.append(IdentifierHit(doc_id, name, mask_excerpt(match.group(0))))
    return hits


# ── Measurements over documents ──────────────────────────────────────


def _hit_measurement(
    gate: str, method: str, documents: Sequence[tuple[str, str]], hits: Sequence[IdentifierHit]
) -> GateMeasurement:
    flagged = sorted({h.doc_id for h in hits})
    classes = sorted({h.pattern for h in hits})
    return GateMeasurement(
        gate=gate,
        status="fail" if hits else "pass",
        measured=len(documents),
        findings=len(flagged),
        method=method,
        detail={
            "flaggedDocuments": flagged[:200],
            "classes": classes,
            "hits": [h.to_dict() for h in hits[:200]],
        },
    )


def pii_measurement(documents: Sequence[tuple[str, str]]) -> GateMeasurement:
    hits = [h for doc_id, text in documents for h in scan_document_identifiers(doc_id, text)]
    return _hit_measurement(
        "pii_identifiers", "aivo-direct+indirect-identifier-patterns/1", documents, hits
    )


def unsafe_content_measurement(documents: Sequence[tuple[str, str]]) -> GateMeasurement:
    hits = [h for doc_id, text in documents for h in scan_unsafe_content(doc_id, text)]
    return _hit_measurement("toxic_unsafe_content", UNSAFE_CONTENT_SCANNER_VERSION, documents, hits)


def third_party_measurement(
    documents: Sequence[tuple[str, str]], unresolved_card_exclusions: Sequence[str]
) -> GateMeasurement:
    hits = [h for doc_id, text in documents for h in scan_third_party_markers(doc_id, text)]
    m = _hit_measurement(
        "third_party_exclusion", "aivo-third-party-markers/1+card-exclusions", documents, hits
    )
    unresolved = sorted(unresolved_card_exclusions)
    detail = {**m.detail, "unresolvedCardExclusions": unresolved}
    return GateMeasurement(
        m.gate,
        "fail" if (hits or unresolved) else "pass",
        m.measured,
        m.findings + len(unresolved),
        m.method,
        detail,
    )


def answer_leakage_measurement(
    surfaces: Sequence[tuple[str, str, str | None]],
) -> GateMeasurement:
    """``surfaces``: ``(doc_id, learner_facing_text, reference_answer)``."""
    hits = [
        h for doc_id, text, answer in surfaces for h in scan_answer_leakage(doc_id, text, answer)
    ]
    documents = [(d, t) for d, t, _ in surfaces]
    return _hit_measurement("answer_leakage", ANSWER_LEAKAGE_SCANNER_VERSION, documents, hits)


def ocr_quality_measurement(
    documents: Sequence[tuple[str, str]], min_score: float = 0.6
) -> GateMeasurement:
    """Deterministic quality / OCR-noise screen (CC-25's scorer)."""
    from aivo_ml.corpus.normalize.quality import QUALITY_SCORER_VERSION, score_text

    flagged: list[dict[str, Any]] = []
    scores: list[float] = []
    for doc_id, text in documents:
        result = score_text(text)
        scores.append(result.score)
        if result.score < min_score or "replacement-characters" in result.flags:
            flagged.append(
                {"docId": doc_id, "score": round(result.score, 4), "flags": list(result.flags)}
            )
    return GateMeasurement(
        gate="ocr_quality",
        status="fail" if flagged else "pass",
        measured=len(documents),
        findings=len(flagged),
        method=f"aivo-normalize-quality/{QUALITY_SCORER_VERSION}",
        detail={
            "minScore": min_score,
            "meanScore": round(sum(scores) / len(scores), 4) if scores else None,
            "flagged": flagged[:200],
        },
    )


def distribution_measurement(
    gate: str, values: Sequence[str | None], cap_share: float, label: str
) -> GateMeasurement:
    """Counts + shares of ``values``; a share above ``cap_share`` is a
    dominance finding. ``cap_share == 1.0`` measures and reports only."""
    counts = Counter("unknown" if v in (None, "") else str(v) for v in values)
    total = sum(counts.values())
    shares = {k: round(c / total, 6) for k, c in sorted(counts.items())} if total else {}
    over = sorted(k for k, s in shares.items() if s > cap_share + 1e-12)
    unknown = counts.get("unknown", 0)
    return GateMeasurement(
        gate=gate,
        status="pass" if total and not over and not unknown else ("fail" if total else "not_run"),
        measured=total,
        findings=len(over) + (1 if unknown else 0),
        method="aivo-slice-distribution/1",
        detail={
            "slice": label,
            "counts": dict(sorted(counts.items())),
            "shares": shares,
            "capShare": cap_share,
            "overCap": over,
            "unknownCount": unknown,
            "reason": "no-units" if not total else None,
        },
    )


def source_dominance_measurement(
    source_ids: Sequence[str],
    cap_share: float,
    extra_slices: Mapping[str, Sequence[str | None]] | None = None,
) -> GateMeasurement:
    """Per-source cap plus any extra per-slice caps (authority, tutor,
    generator, synthetic template …) presented as ``{slice: values}``."""
    base = distribution_measurement("source_dominance", list(source_ids), cap_share, "source")
    findings = base.findings
    slices: dict[str, Any] = {"source": base.detail}
    for name, values in (extra_slices or {}).items():
        m = distribution_measurement("source_dominance", list(values), cap_share, name)
        slices[name] = m.detail
        findings += len(m.detail["overCap"])
    status = "fail" if findings else ("pass" if base.measured else "not_run")
    return GateMeasurement(
        gate="source_dominance",
        status=status,
        measured=base.measured,
        findings=findings,
        method="aivo-source-dominance-cap/1",
        detail={"capShare": cap_share, "slices": slices, "reason": base.detail.get("reason")},
    )


def licence_effective_date_measurement(
    cards: Sequence[tuple[str, str, Mapping[str, Any]]], now_iso: str
) -> GateMeasurement:
    """Re-run the terms window check on every card AT RELEASE TIME."""
    findings: list[dict[str, Any]] = []
    for sid, ver, card in cards:
        codes = [
            c
            for c in card_issues(dict(card), now_iso)
            if c in ("terms.expired", "terms.not_yet_effective", "terms.no_effective_from")
        ]
        if codes:
            findings.append({"sourceCardId": sid, "version": ver, "codes": codes})
    return GateMeasurement(
        gate="licence_effective_dates",
        status="fail" if findings else ("pass" if cards else "not_run"),
        measured=len(cards),
        findings=len(findings),
        method="aivo-source-cards.card_issues/terms-window@release-time",
        detail={"now": now_iso, "findings": findings, "reason": None if cards else "no-cards"},
    )


def revocation_state_measurement(
    source_cards: SourceCardLedger,
    refs: Sequence[tuple[str, str]],
    ledger: RightsLedger,
    manifest: CorpusManifest,
) -> GateMeasurement:
    findings: list[str] = []
    for sid, ver in refs:
        stored = source_cards.current(sid, ver)
        if stored is None:
            findings.append(f"{sid}@{ver}:card-not-current")
        elif stored["registry"].get("state") == "revoked":
            findings.append(f"{sid}@{ver}:revoked")
    for source in manifest.sources:
        rights = ledger.get(source.id)
        if source.revoked_at is not None or (rights is not None and rights.revoked):
            findings.append(f"{source.id}:rights-revoked")
    measured = len(refs) + len(manifest.sources)
    return GateMeasurement(
        gate="revocation_state",
        status="fail" if findings else ("pass" if measured else "not_run"),
        measured=measured,
        findings=len(findings),
        method="aivo-source-card-registry-state+rights-ledger/1",
        detail={"findings": findings, "reason": None if measured else "no-sources"},
    )


def train_eval_leakage_measurement(
    assignments: Mapping[str, str],
    group_fields: Mapping[str, Mapping[str, str | None]],
    duplicate_pairs: Sequence[tuple[str, str]],
    times: Mapping[str, str | None] | None = None,
    train_split: str = "train",
    eval_splits: Sequence[str] = ("validation", "eval"),
) -> GateMeasurement:
    """No group key (source document, template family, skill family,
    learner/tenant surrogate) may appear on both sides; no near-duplicate
    pair may straddle the split; when ``times`` are given every train
    record must strictly precede every eval record."""
    findings: list[str] = []
    eval_set = set(eval_splits)
    for field_name, values in group_fields.items():
        sides: dict[str, set[str]] = {}
        for record_id, value in values.items():
            if value in (None, ""):
                continue
            split = assignments.get(record_id)
            side = "train" if split == train_split else ("eval" if split in eval_set else None)
            if side is None:
                continue
            sides.setdefault(str(value), set()).add(side)
        for value, seen in sorted(sides.items()):
            if len(seen) > 1:
                findings.append(f"{field_name}:{value}:spans-train-and-eval")
    for kept, duplicate in duplicate_pairs:
        a, b = assignments.get(kept), assignments.get(duplicate)
        if a != b and {a, b} & eval_set and train_split in {a, b}:
            findings.append(f"near-duplicate:{kept}~{duplicate}:straddles-split")
    if times:
        train_times = [t for r, t in times.items() if assignments.get(r) == train_split and t]
        eval_times = [t for r, t in times.items() if assignments.get(r) in eval_set and t]
        if train_times and eval_times and max(train_times) >= min(eval_times):
            findings.append(
                f"time:train-max({max(train_times)})-not-before-eval-min({min(eval_times)})"
            )
    measured = len(assignments)
    return GateMeasurement(
        gate="train_eval_leakage",
        status="fail" if findings else ("pass" if measured else "not_run"),
        measured=measured,
        findings=len(findings),
        method="aivo-group-split-leakage/1",
        detail={
            "groupFields": sorted(group_fields),
            "timeChecked": bool(times),
            "findings": findings[:200],
            "reason": None if measured else "no-records",
        },
    )


def memorization_measurement(documents: Sequence[tuple[str, str]]) -> GateMeasurement:
    report = _memorization_risk(list(documents))
    flagged = report["flaggedRepeatedStrings"]
    return GateMeasurement(
        gate="memorization_risk",
        status="fail" if flagged else ("pass" if documents else "not_run"),
        measured=len(documents),
        findings=len(flagged),
        method=report["method"],
        detail={"repeatThreshold": report["repeatThreshold"], "note": report["note"]},
    )


# ── CC-28 — END release-family gate measurements ──────────────────────
