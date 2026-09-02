"""Decision options, bounded first-wave budgets and the CC-24 plan draft (CC-23).

The seven EXPLICIT decisions a reviewer can record for one exact
``(source, version)`` and what each permits — a model family AND a purpose,
never a blanket grant:

  ``reference_rag``        REFERENCE_OR_RAG_ONLY → ``reference_retrieval``
  ``generative_training``  TRAINING_CANDIDATE    → ``model_training`` (aivo-educore)
  ``embedding_pairs``      TRAINING_CANDIDATE    → ``model_training`` (aivo-embed / aivo-rerank)
  ``kt_policy_research``   KT_POLICY_RESEARCH_CANDIDATE → ``kt_policy_research`` (aivo-kt / aivo-policy)
  ``evaluation_only``      EVALUATION_ONLY       → ``evaluation`` (evaluation store only)
  ``hold``                 HOLD_RIGHTS_UNCLEAR   → nothing may be fetched
  ``rejection``            REJECTED              → nothing may be fetched

:func:`refused_uses` answers "may family F use this source for purpose P?"
from the option alone — broader uses are refused by construction.

The first wave is a SELECTION, not a crawl: only ``document`` /
``page_or_item`` cards (or a ``collection`` card that itself names a bulk
asset) whose asset bytes were fingerprinted at discovery
(``retrievalEvidence.finalUrl`` == the asset URL, so the plan can pin
``expectedSha256`` = ``contentSha256``), whose proposed option is fetchable
and whose ancestor chain the ledger does not propose to hold or reject enter
the plan. A collection landing page is never corpus bytes; an embedded
asset is fetched with its document, never on its own. Every budget number
carries its estimation basis; the plan document is validated with the
CC-24 evaluator and is structurally complete except for the approvals and
signature only humans can add.
"""

from __future__ import annotations

import hashlib
import math
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlsplit

from aivo_ml.acquisition.connectors import connector_for
from aivo_ml.acquisition.plan_verification import (
    ACQUISITION_PLAN_VERSION,
    plan_digest,
    validate_plan_document,
)
from aivo_ml.corpus.decision_ledger.dedup import canonical_host, canonical_url
from aivo_ml.corpus.rights import (
    EVALUATION_PURPOSE,
    KT_POLICY_PURPOSE,
    REFERENCE_PURPOSE,
    TRAINING_PURPOSE,
)
from aivo_ml.corpus.source_cards import card_digest

PLAN_ENVELOPE_VERSION = "1.0.0"
PLAN_STATUS_NOT_APPROVED = "NOT_APPROVED"
PLAN_STATUS_APPROVED = "APPROVED"
PLAN_STATUSES: tuple[str, ...] = (PLAN_STATUS_NOT_APPROVED, PLAN_STATUS_APPROVED)
DEFAULT_VALIDITY_DAYS = 90
#: A first wave is small by design: the useful-first-corpus rule, not volume.
FIRST_WAVE_MAX_TOTAL_BYTES = 256 * 1024 * 1024
FIRST_WAVE_MAX_ENTRIES = 500
#: Share of first-wave documents reserved (deterministically, by document
#: digest, at release time — CC-28 evaluation family) and never shard-ed
#: into training. Recorded on the plan and in coverage-budget.csv.
HELD_OUT_SHARE = 0.2
#: Model families the program names (docs/aivo-model-program/MODEL_FAMILY_PLAN.md).
MODEL_FAMILIES: tuple[str, ...] = (
    "aivo-educore",
    "aivo-embed",
    "aivo-rerank",
    "aivo-kt",
    "aivo-policy",
    "aivo-safety",
    "aivo-formative",
)
GRADE_BANDS: tuple[str, ...] = ("K-2", "3-5", "6-8", "9-12")
DOMAINS: tuple[str, ...] = (
    "math",
    "reading",
    "writing",
    "science",
    "social-studies",
    "coding",
    "speech",
    "social",
    "geography",
    "music",
    "physical-education",
    "world-languages",
    "engineering",
    "executive-function",
    "life",
    "art",
)
_LANG_RE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$")


@dataclass(frozen=True)
class DecisionOption:
    key: str
    label: str
    card_classification: str
    plan_purpose: str | None
    model_families: tuple[str, ...]
    permitted_uses: tuple[str, ...]
    refused_uses: tuple[str, ...]

    @property
    def fetchable(self) -> bool:
        return self.plan_purpose is not None

    def to_dict(self) -> dict[str, Any]:
        return {
            "option": self.key,
            "label": self.label,
            "cardClassification": self.card_classification,
            "planPurpose": self.plan_purpose,
            "modelFamilies": list(self.model_families),
            "permittedUses": list(self.permitted_uses),
            "refusedUses": list(self.refused_uses),
            "fetchable": self.fetchable,
        }


DECISION_OPTIONS: dict[str, DecisionOption] = {
    "reference_rag": DecisionOption(
        "reference_rag",
        "Reference / RAG grounding only",
        "REFERENCE_OR_RAG_ONLY",
        REFERENCE_PURPOSE,
        ("aivo-educore", "aivo-embed", "aivo-rerank"),
        (
            "retrieval-grounding-at-inference",
            "standards-code-and-citation-lookup",
            "curriculum-sync-reference",
        ),
        (
            "generative-training",
            "embedding-pair-training",
            "kt-policy-research",
            "evaluation-item-authoring",
        ),
    ),
    "generative_training": DecisionOption(
        "generative_training",
        "Generative training (aivo-educore)",
        "TRAINING_CANDIDATE",
        TRAINING_PURPOSE,
        ("aivo-educore",),
        (
            "pretraining-or-sft-shards",
            "synthetic-seed-generation-under-cc-27",
            "retrieval-grounding-at-inference",
        ),
        (
            "kt-policy-research",
            "learner-or-tenant-specific-weights",
            "hosted-provider-egress",
            "evaluation-set-authoring",
            "embedding-pair-training-without-its-own-decision",
        ),
    ),
    "embedding_pairs": DecisionOption(
        "embedding_pairs",
        "Embedding / reranker pairs (aivo-embed, aivo-rerank)",
        "TRAINING_CANDIDATE",
        TRAINING_PURPOSE,
        ("aivo-embed", "aivo-rerank"),
        ("embedding-pair-construction", "reranker-training", "retrieval-grounding-at-inference"),
        (
            "generative-training-of-aivo-educore",
            "kt-policy-research",
            "learner-or-tenant-specific-weights",
            "evaluation-set-authoring",
        ),
    ),
    "kt_policy_research": DecisionOption(
        "kt_policy_research",
        "Knowledge-tracing / adaptive-policy research (offline, shadow)",
        "KT_POLICY_RESEARCH_CANDIDATE",
        KT_POLICY_PURPOSE,
        ("aivo-kt", "aivo-policy"),
        ("knowledge-tracing-estimator-research", "shadow-policy-research-offline"),
        (
            "generative-training",
            "embedding-pair-training",
            "production-decision-authority",
            "learner-or-tenant-specific-weights",
        ),
    ),
    "evaluation_only": DecisionOption(
        "evaluation_only",
        "Evaluation only (evaluation store, contamination index)",
        "EVALUATION_ONLY",
        EVALUATION_PURPOSE,
        ("aivo-educore", "aivo-embed", "aivo-rerank", "aivo-kt", "aivo-policy", "aivo-safety"),
        ("evaluation-suite-items-in-the-evaluation-store", "keyed-contamination-fingerprint-index"),
        ("any-training-purpose", "prompt-or-retrieval-content", "training-shard"),
    ),
    "hold": DecisionOption(
        "hold",
        "HOLD — rights unclear; nothing may be fetched",
        "HOLD_RIGHTS_UNCLEAR",
        None,
        (),
        (),
        ("every-download-and-use-until-a-new-evidence-revision-is-reviewed",),
    ),
    "rejection": DecisionOption(
        "rejection",
        "REJECTED — nothing may be fetched",
        "REJECTED",
        None,
        (),
        (),
        ("every-download-and-use",),
    ),
}
OPTION_FOR_CLASSIFICATION: dict[str, str] = {
    "TRAINING_CANDIDATE": "generative_training",
    "REFERENCE_OR_RAG_ONLY": "reference_rag",
    "KT_POLICY_RESEARCH_CANDIDATE": "kt_policy_research",
    "EVALUATION_ONLY": "evaluation_only",
    "HOLD_RIGHTS_UNCLEAR": "hold",
    "REJECTED": "rejection",
}
#: Options the CORPUS downloader serves in a first wave. KT/policy data
#: arrives through the AIVO-owned extraction contract (KT_POLICY_DATA_CONTRACT)
#: and evaluation material through the evaluation store principal (CC-22).
CORPUS_DOWNLOADER_OPTIONS: tuple[str, ...] = (
    "generative_training",
    "embedding_pairs",
    "reference_rag",
)


def option_for_classification(classification: str) -> DecisionOption:
    try:
        return DECISION_OPTIONS[OPTION_FOR_CLASSIFICATION[classification]]
    except KeyError:
        raise ValueError(f"no decision option for classification {classification!r}") from None


def refused_uses(option_key: str, purpose: str, model_family: str) -> list[str]:
    """Why ``model_family`` may NOT use a source decided ``option_key`` for
    ``purpose``. Empty = permitted. Unknown option / purpose / family: refused."""
    option = DECISION_OPTIONS.get(option_key)
    if option is None:
        return [f"unknown-decision-option:{option_key}"]
    issues: list[str] = []
    if option.plan_purpose is None:
        issues.append(f"option-permits-nothing:{option_key}")
    elif purpose != option.plan_purpose:
        issues.append(f"purpose-not-permitted:{purpose}:option-permits:{option.plan_purpose}")
    if model_family not in MODEL_FAMILIES:
        issues.append(f"unknown-model-family:{model_family}")
    elif model_family not in option.model_families:
        issues.append(
            f"model-family-not-permitted:{model_family}:option-permits:{','.join(option.model_families) or 'none'}"
        )
    return issues


# ── Budgets ───────────────────────────────────────────────────────────

#: Requests per minute by canonical host, with the documented basis.
HOST_RATE_LIMITS: dict[str, tuple[int, str]] = {
    "gutenberg.org": (
        20,
        "≤ 1 request / 3 s (CC-13 discovery profile; PG robot_access policy asks for a 2-s wait) — single worker",
    ),
    "dumps.wikimedia.org": (
        10,
        "one dump file per project per wave, single connection (WMF User-Agent policy)",
    ),
    "wikipedia.org": (30, "single worker, descriptive User-Agent (WMF User-Agent policy)"),
    "wikibooks.org": (30, "single worker, descriptive User-Agent (WMF User-Agent policy)"),
}
DEFAULT_RATE_LIMIT: tuple[int, str] = (
    20,
    "default ≤ 1 request / 3 s, single worker (no host-specific policy on file)",
)
TERMS_PAGE_HEADROOM_BYTES = 262_144
MAX_REQUESTS_PER_ENTRY = 6  # asset + 2 retries, terms page + 2 retries


def rate_limit_for(url: str) -> tuple[int, str]:
    host = canonical_host(url)
    for suffix, limit in HOST_RATE_LIMITS.items():
        if host == suffix or host.endswith("." + suffix):
            return limit
    return DEFAULT_RATE_LIMIT


def bytes_budget(content_length: int) -> tuple[int, str]:
    """Entry byte budget from the MEASURED asset size plus a bounded headroom
    for the licence/terms page fetch."""
    length = max(int(content_length), 1)
    headroom = max(TERMS_PAGE_HEADROOM_BYTES, math.ceil(length * 0.25))
    return length + headroom, (
        f"card retrievalEvidence.contentLength = {length} B (MEASURED at discovery) + "
        f"headroom {headroom} B for the licence-page terms check (max(256 KiB, 25 %))"
    )


def _path_prefix(url: str) -> str:
    path = urlsplit(url).path or "/"
    if path.endswith("/"):
        return path
    head, _, _tail = path.rpartition("/")
    return (head or "") + "/"


def _bare_media_type(value: Any) -> str:
    text = str(value or "").split(";", 1)[0].strip().lower()
    return text if re.match(r"^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$", text) else ""


def _slug(value: str) -> str:
    out = re.sub(r"[^a-z0-9._:-]+", "-", value.lower()).strip("-")
    return out[:60] or "x"


# ── First-wave selection ──────────────────────────────────────────────


@dataclass(frozen=True)
class Candidate:
    """One ledger row + card considered for the first wave."""

    source_id: str
    version: str
    card: Mapping[str, Any]
    option: str
    mission: str
    descendants: int
    duplicate_of: str | None
    shared_asset_canonical: bool
    contamination_hit: bool
    coverage: Mapping[str, Any] = field(default_factory=dict)
    #: ``sourceId@version:classification`` of the nearest ancestor the ledger
    #: proposes to HOLD / REJECT — the entry cannot be first-wave until that
    #: ancestor is decided (the CC-11 raw-zone gate blocks it anyway).
    ancestor_held: str | None = None
    #: ``sourceId@version`` of a held source this card is (possibly) a retry of.
    retry_of: tuple[str, ...] = ()


@dataclass(frozen=True)
class Deferral:
    source_id: str
    version: str
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return {"sourceId": self.source_id, "version": self.version, "reason": self.reason}


#: Hierarchy levels whose ``assetUrl`` is corpus bytes of their own.
PINNABLE_LEVELS: tuple[str, ...] = ("document", "page_or_item")


def pinned_asset(card: Mapping[str, Any], descendants: int) -> tuple[str | None, bool, str]:
    """``(asset URL, pinned, reason)`` — the URL the plan would fetch and whether
    the card's ``contentSha256`` fingerprints THAT URL's bytes.

    Only a ``document`` / ``page_or_item`` card's explicit ``assetUrl`` — or
    a ``collection`` card that itself names a bulk asset (a dump file) — can
    be pinned. A collection landing page (its ``sourceUrl``) is navigation,
    never corpus bytes, however few descendants it has; an embedded asset is
    fetched with its document.
    """
    ev = card.get("retrievalEvidence") or {}
    final = canonical_url(str(ev.get("finalUrl") or ""))
    asset = str(card.get("assetUrl") or "")
    level = str(card.get("level"))
    if asset and level in PINNABLE_LEVELS:
        return asset, canonical_url(asset) == final, "assetUrl"
    if asset and level == "collection":
        return asset, canonical_url(asset) == final, "collection-bulk-asset:assetUrl"
    if level == "embedded_asset":
        return (
            None,
            False,
            "embedded-asset-fetched-with-its-document: never a corpus entry of its own",
        )
    if level == "collection":
        return (
            None,
            False,
            f"collection-landing-page-not-corpus-bytes: card the document ({descendants} descendant card(s) on record)",
        )
    return (
        None,
        False,
        "no asset URL: re-issue the card with the asset's own URL before it can be pinned",
    )


def select_first_wave(
    candidates: Iterable[Candidate], require_pinned: bool = True
) -> tuple[list[tuple[Candidate, str]], list[Deferral]]:
    """Split candidates into ``(included with asset URL)`` and deferrals with
    the exact reason. Deterministic: sorted by ``(sourceId, version)``."""
    included: list[tuple[Candidate, str]] = []
    deferred: list[Deferral] = []
    for c in sorted(candidates, key=lambda x: (x.source_id, x.version)):
        if c.option not in CORPUS_DOWNLOADER_OPTIONS:
            deferred.append(
                Deferral(
                    c.source_id, c.version, f"option-not-served-by-corpus-downloader:{c.option}"
                )
            )
            continue
        if c.contamination_hit:
            deferred.append(
                Deferral(c.source_id, c.version, "contamination-screen-hit:evaluation-family")
            )
            continue
        if c.retry_of:
            deferred.append(
                Deferral(
                    c.source_id,
                    c.version,
                    "retry-of-held-source:" + ",".join(c.retry_of) + " — the held twin governs",
                )
            )
            continue
        if c.ancestor_held:
            deferred.append(
                Deferral(
                    c.source_id,
                    c.version,
                    f"ancestor-proposed-held:{c.ancestor_held} — decide the ancestor first",
                )
            )
            continue
        if c.duplicate_of:
            deferred.append(Deferral(c.source_id, c.version, f"duplicate-of:{c.duplicate_of}"))
            continue
        if not c.shared_asset_canonical:
            deferred.append(
                Deferral(c.source_id, c.version, "shared-asset:fetched-once-by-canonical-member")
            )
            continue
        url, pinned, how = pinned_asset(c.card, c.descendants)
        if url is None:
            deferred.append(Deferral(c.source_id, c.version, how))
            continue
        ev = c.card.get("retrievalEvidence") or {}
        if not pinned and require_pinned:
            deferred.append(
                Deferral(
                    c.source_id,
                    c.version,
                    "asset-bytes-not-fingerprinted-at-discovery (finalUrl != asset URL): re-issue the card "
                    "with the asset's own contentSha256 before it can be pinned",
                )
            )
            continue
        if int(ev.get("contentLength") or 0) <= 0:
            deferred.append(Deferral(c.source_id, c.version, "contentLength-not-measured"))
            continue
        if len(included) >= FIRST_WAVE_MAX_ENTRIES:
            deferred.append(
                Deferral(c.source_id, c.version, f"first-wave-cap:{FIRST_WAVE_MAX_ENTRIES}-entries")
            )
            continue
        included.append((c, url))
    return included, deferred


def build_entry(
    candidate: Candidate, asset_url: str, expected_exclusions: Iterable[str] = ()
) -> dict[str, Any]:
    """One CC-24 plan entry, every field derived from the card + option."""
    card = candidate.card
    option = DECISION_OPTIONS[candidate.option]
    if option.plan_purpose is None:
        raise ValueError(f"option {candidate.option!r} is not fetchable")
    ev = card.get("retrievalEvidence") or {}
    lic = card.get("licence") or {}
    content_length = int(ev.get("contentLength") or 0)
    max_bytes, bytes_basis = bytes_budget(content_length)
    rate, rate_basis = rate_limit_for(asset_url)
    asset_parts = urlsplit(asset_url)
    hosts = [asset_parts.hostname or ""]
    prefixes = [_path_prefix(asset_url)]
    content_types = [
        ct for ct in (_bare_media_type(ev.get("mediaType")), "text/plain", "text/html") if ct
    ]
    terms_url = str(lic.get("url") or "")
    terms_sha = str((lic.get("snapshot") or {}).get("sha256") or "").lower()
    entry: dict[str, Any] = {
        "entryId": _slug(f"e-{candidate.source_id}"),
        "sourceCardId": candidate.source_id,
        "sourceCardVersion": candidate.version,
        "sourceCardDigest": card_digest(dict(card)),
        "licenceSnapshotSha256": terms_sha,
        "purpose": option.plan_purpose,
        "modelFamilies": list(option.model_families),
        "authorityId": candidate.source_id,
        "authorityVersion": candidate.version,
        "connector": {
            "kind": "http_bulk",
            "version": connector_for("http_bulk").version,
            "config": {
                "objects": [
                    {
                        "objectRef": _slug(candidate.source_id),
                        "url": asset_url,
                        "mediaType": _bare_media_type(ev.get("mediaType")) or "text/plain",
                        "kindHint": "text",
                        "declaredLanguage": str(card.get("language") or "und"),
                        "structurallyImportant": False,
                        **(
                            {"expectedSha256": str(ev.get("contentSha256")).lower()}
                            if canonical_url(asset_url)
                            == canonical_url(str(ev.get("finalUrl") or ""))
                            else {}
                        ),
                    }
                ]
            },
        },
        "network": {
            "allowedSchemes": ["https"],
            "allowedHosts": hosts,
            "allowedPathPrefixes": prefixes,
            "allowedMethods": ["GET"],
            "allowedContentTypes": list(dict.fromkeys(content_types)),
            "maxRedirects": 3,
            "connectTimeoutSeconds": 10,
            "readTimeoutSeconds": 60,
            "totalTimeoutSeconds": 600,
        },
        "budgets": {
            "maxDocuments": 1,
            "maxBytes": max_bytes,
            "maxObjectBytes": max_bytes,
            "maxRequests": MAX_REQUESTS_PER_ENTRY,
            "rateLimitPerMinute": rate,
            "concurrency": 1,
            "maxRetries": 2,
        },
        "archiveBounds": {
            "maxDecompressedBytes": max_bytes,
            "maxRatio": 10.0,
            "maxMembers": 1,
            "maxNestingDepth": 0,
        },
        "stopConditions": {
            "maxFailures": 2,
            "maxConsecutiveFailures": 2,
            "stopOnChecksumMismatch": True,
            "stopOnTermsChange": True,
        },
        "expectedExclusions": sorted(dict.fromkeys(str(x) for x in expected_exclusions)),
        "notes": (
            f"bytes: {bytes_basis}; rate: {rate_basis}; option: {option.key} → purpose "
            f"{option.plan_purpose} for {', '.join(option.model_families)}; prerequisites: signed two-person "
            f"decision on {candidate.source_id}@{candidate.version}"
            + (
                f" and on its ancestor chain ({card.get('parentSourceId')}@{card.get('parentVersion')})"
                if card.get("parentSourceId")
                else ""
            )
            + "; every fetch passes raw_zone_download_blockers + entry_card_blockers at run time"
        )[:2000],
    }
    robots = str((lic.get("robotsOrApiTerms") or {}).get("snapshotSha256") or "").lower()
    if re.match(r"^[0-9a-f]{64}$", robots):
        entry["robotsSnapshotSha256"] = robots
    if terms_url.startswith("https://") and re.match(r"^[0-9a-f]{64}$", terms_sha):
        terms_parts = urlsplit(terms_url)
        terms_host = terms_parts.hostname or ""
        if terms_host and terms_host not in hosts:
            hosts.append(terms_host)
        prefix = _path_prefix(terms_url)
        if prefix not in prefixes:
            prefixes.append(prefix)
        entry["termsCheck"] = {"url": terms_url, "expectedSha256": terms_sha}
    return entry


def plan_totals(entries: Iterable[Mapping[str, Any]]) -> dict[str, int]:
    total_bytes = total_docs = total_requests = 0
    for e in entries:
        b = e["budgets"]
        total_bytes += int(b["maxBytes"])
        total_docs += int(b["maxDocuments"])
        total_requests += int(b["maxRequests"])
    return {
        "maxTotalBytes": max(total_bytes, 1),
        "maxTotalDocuments": max(total_docs, 1),
        "maxTotalRequests": max(total_requests, 1),
    }


def build_plan_draft(
    entries: list[dict[str, Any]],
    ledger_digest: str,
    now_iso: str,
    issued_by: str,
    plan_id: str,
    validity_days: int = DEFAULT_VALIDITY_DAYS,
    notes: str = "",
) -> dict[str, Any]:
    """A CC-24 schema-valid plan WITHOUT approvals or signature. Refuses an
    unbounded wave (total bytes over the first-wave cap) and an empty one."""
    if not entries:
        raise ValueError("a plan needs at least one entry; nothing is fetchable in this wave")
    totals = plan_totals(entries)
    if totals["maxTotalBytes"] > FIRST_WAVE_MAX_TOTAL_BYTES:
        raise ValueError(
            f"first wave exceeds the bounded cap: {totals['maxTotalBytes']} > {FIRST_WAVE_MAX_TOTAL_BYTES} bytes"
        )
    issued = datetime.fromisoformat(now_iso.replace("Z", "+00:00")).astimezone(UTC)
    until = issued + timedelta(days=validity_days)
    doc: dict[str, Any] = {
        "planVersion": ACQUISITION_PLAN_VERSION,
        "planId": plan_id,
        "issuedAtUtc": issued.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "validUntilUtc": until.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "issuedBy": issued_by,
        "sourceDecisionLedgerDigest": ledger_digest,
        "budgets": totals,
        "approvals": [],
        "entries": entries,
    }
    if notes:
        doc["notes"] = notes[:4000]
    return doc


def draft_structural_issues(doc: Mapping[str, Any]) -> list[str]:
    """CC-24 structural validation of a DRAFT: everything except the
    ``approvals:*`` issues a draft carries by definition (``approvals:empty``,
    ``approvals:training-acquisition-needs-…``) — exactly what humans add."""
    return [i for i in validate_plan_document(dict(doc)) if not i.startswith("approvals:")]


def plan_envelope(
    plan: Mapping[str, Any],
    *,
    status: str,
    status_reason: str,
    generated_at: str,
    base_sha: str,
    consolidator: str,
    registry_digest: str,
    required_roles: Iterable[str],
    distinct_rights_reviewers: int,
    slots: Iterable[str],
    deferred: Iterable[Deferral],
    entry_gate: Mapping[str, Any],
    pinned_digest: str | None = None,
) -> dict[str, Any]:
    if status not in PLAN_STATUSES:
        raise ValueError(f"unknown plan status {status!r}")
    return {
        "envelopeVersion": PLAN_ENVELOPE_VERSION,
        "kind": "acquisition-plan-envelope",
        "status": status,
        "statusReason": status_reason,
        "generatedAtUtc": generated_at,
        "baseSha": base_sha,
        "consolidator": consolidator,
        "planPayloadDigest": plan_digest(plan),
        "pinnedDigest": pinned_digest,
        "sourceDecisionLedgerDigest": plan.get("sourceDecisionLedgerDigest"),
        "registryDigest": registry_digest,
        "requiredApprovalRoles": list(required_roles),
        "distinctRightsReviewersRequired": distinct_rights_reviewers,
        "signatureSlots": list(slots),
        "structuralIssues": validate_plan_document(dict(plan)),
        "entryGate": dict(entry_gate),
        "deferred": [d.to_dict() for d in deferred],
        "heldOutShare": HELD_OUT_SHARE,
        "plan": dict(plan),
    }


def unwrap_plan(doc: Mapping[str, Any]) -> dict[str, Any]:
    """The plan document inside an envelope, or the document itself."""
    if doc.get("kind") == "acquisition-plan-envelope" and isinstance(doc.get("plan"), Mapping):
        return dict(doc["plan"])
    return dict(doc)


# ── Coverage ──────────────────────────────────────────────────────────

_GRADE_TOKEN_RE = re.compile(
    r"(?i)\b(?:grade|grades|year|years|class|classes|g)?\s*(K|kindergarten|prep|foundation|\d{1,2})\b"
)
_RANGE_RE = re.compile(r"(?i)(K|prep|foundation|\d{1,2})\s*(?:-|\u2013|\u2014|to)\s*(K|\d{1,2})")


def _grade_number(token: str) -> int | None:
    t = token.strip().lower()
    if t in ("k", "kindergarten", "prep", "foundation"):
        return 0
    if t.isdigit():
        n = int(t)
        return n if 0 <= n <= 13 else None
    return None


def grade_bands_from_text(text: str) -> list[str]:
    """K-12 bands overlapping the grades named in free text (``"K-8"``,
    ``"Years 3-7"``, ``"9-12"``). Empty when no grade is named."""
    lows: list[int] = []
    highs: list[int] = []
    for a, b in _RANGE_RE.findall(str(text or "")):
        lo, hi = _grade_number(a), _grade_number(b)
        if lo is not None and hi is not None and lo <= hi:
            lows.append(lo)
            highs.append(hi)
    if not lows:
        singles = [
            n
            for n in (_grade_number(t) for t in _GRADE_TOKEN_RE.findall(str(text or "")))
            if n is not None
        ]
        if not singles:
            return []
        lows, highs = [min(singles)], [max(singles)]
    lo, hi = min(lows), max(highs)
    bands: list[str] = []
    for band, (b_lo, b_hi) in zip(GRADE_BANDS, ((0, 2), (3, 5), (6, 8), (9, 12)), strict=True):
        if lo <= b_hi and hi >= b_lo:
            bands.append(band)
    return bands


_DOMAIN_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("math", ("math", "mathematics", "matemát", "numeracy", "arithmetic", "algebra", "geometry")),
    (
        "reading",
        (
            "reading",
            "literature",
            "literacy",
            "english language arts",
            "ela",
            "stories",
            "fairy",
            "lengua",
            "leitura",
        ),
    ),
    ("writing", ("writing", "composition", "escrit", "redação")),
    ("science", ("science", "physics", "chemistry", "biology", "ciencia", "ciência", "natural")),
    (
        "social-studies",
        (
            "social studies",
            "history",
            "civics",
            "government",
            "constitution",
            "histor",
            "citizenship",
        ),
    ),
    ("geography", ("geograph",)),
    ("coding", ("coding", "computer", "computing", "informat", "programming")),
    ("music", ("music",)),
    ("art", ("art", "arts", "visual")),
    ("physical-education", ("physical education", "pe", "health", "pe-health", "sport")),
    (
        "world-languages",
        (
            "world language",
            "foreign language",
            "french",
            "german",
            "spanish",
            "japanese",
            "korean",
            "arabic",
            "language learning",
            "languages",
        ),
    ),
    ("social", ("sel", "social-emotional", "social emotional", "wellbeing")),
    ("life", ("life skills", "life-skills", "financial literacy", "career")),
    ("engineering", ("engineering", "technology", "design and technology")),
    ("speech", ("speech", "oral", "speaking")),
    ("executive-function", ("executive function", "executive-function", "study skills")),
)


def domains_from_text(text: str) -> list[str]:
    """AIVO domains named by subject words in free text (``"math"``,
    ``"literature (German)"`` → reading, …). Empty when none match."""
    folded = str(text or "").casefold()
    if not folded.strip():
        return []
    tokens = set(re.findall(r"[a-z][a-z-]+", folded))
    out: list[str] = []
    for domain, words in _DOMAIN_KEYWORDS:
        for w in words:
            hit = (w in tokens) if (" " not in w and len(w) <= 3) else (w in folded)
            if hit:
                out.append(domain)
                break
    return out


COVERAGE_COLUMNS: tuple[str, ...] = (
    "sourceId",
    "version",
    "mission",
    "wave",
    "proposedOption",
    "cardClassification",
    "planPurpose",
    "modelFamilies",
    "level",
    "language",
    "jurisdiction",
    "gradeBands",
    "domains",
    "coverageBasis",
    "maxDocuments",
    "maxBytes",
    "maxObjectBytes",
    "maxRequests",
    "rateLimitPerMinute",
    "concurrency",
    "bytesBasis",
    "rateBasis",
    "expectedExclusions",
    "stopConditions",
    "prerequisiteDecisions",
    "heldOutShare",
    "discoveryEstimate",
    "reason",
)


def coverage_row(
    candidate: Candidate,
    entry: Mapping[str, Any] | None,
    wave: str,
    reason: str,
    discovery_estimate: str,
) -> dict[str, Any]:
    card = candidate.card
    option = DECISION_OPTIONS[candidate.option]
    cov = candidate.coverage
    budgets = dict(entry["budgets"]) if entry else {}
    stop = dict(entry.get("stopConditions") or {}) if entry else {}
    ev = card.get("retrievalEvidence") or {}
    bytes_basis = bytes_budget(int(ev.get("contentLength") or 0))[1] if entry else ""
    rate_basis = (
        rate_limit_for(str(entry["connector"]["config"]["objects"][0]["url"]))[1] if entry else ""
    )
    prereq = [f"{candidate.source_id}@{candidate.version}"]
    if card.get("parentSourceId"):
        prereq.append(f"{card.get('parentSourceId')}@{card.get('parentVersion')}")
    return {
        "sourceId": candidate.source_id,
        "version": candidate.version,
        "mission": candidate.mission,
        "wave": wave,
        "proposedOption": option.key,
        "cardClassification": option.card_classification,
        "planPurpose": option.plan_purpose or "",
        "modelFamilies": ";".join(option.model_families),
        "level": card.get("level"),
        "language": card.get("language"),
        "jurisdiction": "/".join(str(j) for j in card.get("jurisdictionPath") or []),
        "gradeBands": ";".join(cov.get("gradeBands") or []) or "UNASSIGNED",
        "domains": ";".join(cov.get("domains") or []) or "UNASSIGNED",
        "coverageBasis": cov.get("basis")
        or "no grade/subject evidence in the discovery bundle — curriculum reviewer places it",
        "maxDocuments": budgets.get("maxDocuments", ""),
        "maxBytes": budgets.get("maxBytes", ""),
        "maxObjectBytes": budgets.get("maxObjectBytes", ""),
        "maxRequests": budgets.get("maxRequests", ""),
        "rateLimitPerMinute": budgets.get("rateLimitPerMinute", ""),
        "concurrency": budgets.get("concurrency", ""),
        "bytesBasis": bytes_basis,
        "rateBasis": rate_basis,
        "expectedExclusions": ";".join(entry.get("expectedExclusions") or []) if entry else "",
        "stopConditions": ";".join(f"{k}={v}" for k, v in sorted(stop.items())),
        "prerequisiteDecisions": ";".join(prereq),
        "heldOutShare": HELD_OUT_SHARE if entry else "",
        "discoveryEstimate": discovery_estimate,
        "reason": reason,
    }


def coverage_summary_rows(rows: Iterable[Mapping[str, Any]]) -> list[dict[str, Any]]:
    """Aggregate rows: bytes and entries per grade band, domain, language and
    jurisdiction over the FIRST WAVE, with explicit GAP rows for the bands
    and domains the wave does not touch."""
    first = [r for r in rows if r.get("wave") == "first"]
    out: list[dict[str, Any]] = []

    def agg(kind: str, key: str, vocabulary: Iterable[str] | None) -> None:
        totals: dict[str, tuple[int, int]] = {}
        for r in first:
            values = [v for v in str(r.get(key) or "").split(";") if v]
            for v in values:
                n, b = totals.get(v, (0, 0))
                totals[v] = (n + 1, b + int(r.get("maxBytes") or 0))
        names = list(vocabulary) if vocabulary is not None else sorted(totals)
        for name in names:
            n, b = totals.get(name, (0, 0))
            out.append(
                {
                    "sourceId": f"summary:{kind}:{name}",
                    "wave": "summary",
                    "gradeBands": name if kind == "gradeBand" else "",
                    "domains": name if kind == "domain" else "",
                    "language": name if kind == "language" else "",
                    "jurisdiction": name if kind == "jurisdiction" else "",
                    "maxDocuments": n,
                    "maxBytes": b,
                    "coverageBasis": "sum over first-wave rows (entries, bytes)",
                    "reason": "GAP — no first-wave source; needs a licensed source or authority grant"
                    if n == 0
                    else f"{n} entries, {b} bytes budgeted",
                }
            )

    agg("gradeBand", "gradeBands", GRADE_BANDS)
    agg("domain", "domains", DOMAINS)
    agg("language", "language", None)
    agg("jurisdiction", "jurisdiction", None)
    out.append(
        {
            "sourceId": "policy:held-out-share",
            "wave": "policy",
            "heldOutShare": HELD_OUT_SHARE,
            "coverageBasis": (
                f"{int(HELD_OUT_SHARE * 100)} % of first-wave documents per grade band and domain are reserved at release time "
                "(deterministic by document digest; CC-28 evaluation family) and never enter a training shard; "
                "private educator-authored holdouts (CC-22) are separate"
            ),
            "reason": "held-out material for valid evaluation",
        }
    )
    return out


def coverage_digest(rows: Iterable[Mapping[str, Any]]) -> str:
    payload = "\n".join("\x1f".join(str(r.get(c, "")) for c in COVERAGE_COLUMNS) for r in rows)
    return "sha256:" + hashlib.sha256(payload.encode("utf-8")).hexdigest()
