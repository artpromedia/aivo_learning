"""The normalization pipeline (CC-25): approved raw snapshot → normalized
records, exclusions ledger, reference graph, run receipt.

Order of operations per raw object — each step fails closed and records
WHY in the exclusions ledger:

  1. **Bytes.** The object is read only if its sha256 equals the manifest's
     AND equals the ``retrievalEvidence.contentSha256`` on the source card
     it names (the card describes THESE bytes, not merely a source).
  2. **Rights.** The card chain's effective classification, registry state
     and effective rights are read from the CC-11 ledger and stamped on
     every unit — never widened. Training eligibility is the ledger's own
     ``inclusion_blockers`` verdict with the located ineligible descendants
     passed as ``excluded_source_ids``.
  3. **Parse → NFC → boilerplate.** Deterministic parser by media type;
     the NFC document text is the BEFORE text every locator addresses;
     boilerplate removal is a ledger of spans over it. Every removed span
     is PII / secret scanned BEFORE it is written: a hit keeps the span's
     digest and locator but redacts its bytes (``RemovedSpan.redacted``)
     and is recorded as an exclusion — the derived zone never re-publishes
     what the scanner found, not even in the boilerplate ledger.
  4. **Card scopes.** Every ``thirdPartyExclusions[].scope`` is DRY-RUN
     against exactly the unit candidates and assets step 5 will build;
     a scope that matches nothing is ``card_exclusion_scope_unmatched``
     (review queue + training withheld for the whole object) and can
     locate no descendant card; the live hit counts of step 5 must equal
     the dry run (invariant, planted-defect guarded).
  5. **Units.** Standards from the structured records (objective text,
     label AND notes scanned), paragraph-level instructional sections,
     exercises (answer part excluded), vocabulary pairs, citations, table
     cells (a table whose header names answers is an answer key as a
     whole), embedded assets (alt text scanned). Section headings are
     scanned and masked on every unit that carries them.
  6. **Exclusions.** Card scopes, ineligible descendant cards, licence
     markers, external passages, assessments, teacher-only, trademarks,
     PII/secrets, quality — each withholds channels; for a curriculum
     standard every quarantining finding withholds the reference graph
     too (its text would otherwise be republished on the node).
  7. **Routing.** ``route_channels``: only a decided, unblocked
     ``TRAINING_CANDIDATE`` reaches ``training``; reference-only and
     KT-policy-research sources can reach the reference graph and the
     reference-text store but never a training shard; evaluation-only,
     HOLD_RIGHTS_UNCLEAR, REJECTED, undecided or revoked reach nothing
     (quarantine only — rights are never widened, not even into the graph).
  8. **Near-dedup** across text units in canonical order.
  9. **Write** to a content-addressed derived-version directory
     (atomic; an existing derived version is REUSED only after its
     receipt validates, binds to the same id, inputs and versions, carries
     a signature that verifies against the keyring — or was written
     unsigned under the same explicit ``allow_unsigned`` posture — and
     every output re-hashes; anything else is refused), validate every
     record against its schema, sign the run receipt (fail closed without
     a key unless ``allow_unsigned``), refuse the receipt if it carries
     credential material.
"""

from __future__ import annotations

import json
import os
import re
import shutil
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, get_type_hints

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    find_credential_material,
    sign_document,
    verify_document_signature,
)
from aivo_ml.corpus.scanners import SECRET_PATTERNS, mask_excerpt
from aivo_ml.corpus.source_cards import (
    SOURCE_CARD_CLASSIFICATIONS,
    SourceCardLedger,
    derived_state,
    effective_rights,
)
from aivo_ml.receipts import SigningKeyring, keyring_from_env

from . import (
    boilerplate,
    exclusions,
    language,
    near_dedup,
    pii,
    provenance,
    quality,
    reference_graph as graph,
    segmentation,
)
from .parsers import ParseRefused, UnsupportedMediaType, parser_identities, select_parser
from .parsers.base import AssetRef, ParsedBlock, ParsedDocument
from .schemas import (
    CHANNELS,
    NORMALIZATION_SCHEMA_VERSION,
    PIPELINE_VERSION,
    TEXT_UNIT_KINDS,
    Citation,
    CrossReference,
    CurriculumStandard,
    Detector,
    EmbeddedAsset,
    Envelope,
    ExampleExercise,
    ExclusionRecord,
    InstructionalSection,
    LanguageDetection,
    LicenceDecision,
    Locator,
    NormalizationRunReceipt,
    NormalizationTrace,
    ObjectSummary,
    OcrHookRecord,
    OutputFile,
    ParserIdentity,
    QualityScore,
    RemovedSpan,
    ReviewQueueRecord,
    RunCounts,
    Vocabulary,
    canonical_json,
    digest_of,
    record_issues,
    to_json,
    unit_schema_name,
    validate_record,
)

RECEIPT_VERSION = "1.0.0"
SNAPSHOT_MANIFEST_VERSION = "1.0.0"
DEFAULT_SIGNER = "ml/scripts/normalize_snapshot.py"

#: Channel admission by effective classification. The training column is
#: the whole point of this module: ONE value, and the ledger's blockers
#: must also be empty.
TRAINING_ADMITTED: tuple[str, ...] = ("TRAINING_CANDIDATE",)
REFERENCE_TEXT_ADMITTED: tuple[str, ...] = (
    "TRAINING_CANDIDATE",
    "REFERENCE_OR_RAG_ONLY",
    "KT_POLICY_RESEARCH_CANDIDATE",
)
#: The reference graph carries objective text, notes and labels, and feeds
#: curriculum grounding (CC-12) and crosswalks (CC-26). It is therefore a
#: consumption channel and admits only classifications that grant
#: reference use: HOLD_RIGHTS_UNCLEAR (rights unclear) and REJECTED may not
#: even enter the raw zone (CC-11 download blockers), and EVALUATION_ONLY
#: text belongs to the evaluation registry (CC-22) — none of them is
#: written anywhere but quarantine.
REFERENCE_GRAPH_ADMITTED: tuple[str, ...] = (
    "TRAINING_CANDIDATE",
    "REFERENCE_OR_RAG_ONLY",
    "KT_POLICY_RESEARCH_CANDIDATE",
)
NEVER_TRAINING: tuple[str, ...] = tuple(
    c for c in SOURCE_CARD_CLASSIFICATIONS if c not in TRAINING_ADMITTED
)
DEDUP_UNIT_KINDS: tuple[str, ...] = (
    "instructional_section",
    "example_exercise",
    "vocabulary",
    "citation",
)

_SOURCE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,63}$")
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_CITATION_RE = re.compile(
    r"\bdoi\s*:|\b10\.\d{4,}/\S+|https?://|^\[\d+\]\s|^(?:see|source|references?|cite[ds]?\s+in|"
    r"bibliography|further reading)\b",
    re.IGNORECASE,
)
_EXERCISE_RE = re.compile(
    r"^(?:exercise|example|question|problem|task|activity|q)\s*\d*\s*[.:)]?\s", re.IGNORECASE
)
_EXERCISE_HEADING_RE = re.compile(
    r"\b(?:exercises?|examples?|questions?|problems?|practice|activities|tasks?)\b", re.IGNORECASE
)
_OPTION_RE = re.compile(r"^\s*\(?[A-Ha-h1-8][.)]\s+\S")
_NUMBERED_ITEM_RE = re.compile(r"^\(?\d{1,3}[.)]\s|^\(?[a-z][.)]\s|^Q\d")
_DOI_RE = re.compile(r"\b10\.\d{4,}/\S+")
_URL_RE = re.compile(r"https?://\S+")
_CODE_RE = re.compile(r"\b[A-Z]{1,6}(?:[.-][A-Za-z0-9]{1,8}){2,}\b")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── Config + snapshot manifest ───────────────────────────────────────


@dataclass(frozen=True)
class NormalizationConfig:
    max_object_bytes: int = 64 * 1024 * 1024
    max_pdf_pages: int = 2000
    min_training_quality: float = 0.55
    min_ocr_confidence: float = 0.9
    dedup_threshold: float = 0.8
    dedup_num_perm: int = 128
    dedup_shingle_size: int = 5
    language_min_confidence: float = language.DEFAULT_MIN_CONFIDENCE

    def to_dict(self) -> dict[str, Any]:
        return to_json(self)

    def digest(self) -> str:
        return digest_of(self.to_dict())

    def validate(self) -> list[str]:
        """Range issues (``config:invalid-value:…``); empty when sane."""
        issues: list[str] = []
        for key in ("max_object_bytes", "max_pdf_pages", "dedup_num_perm", "dedup_shingle_size"):
            if getattr(self, key) < 1:
                issues.append(f"config:invalid-value:{key}:must-be-at-least-1")
        for key in (
            "min_training_quality",
            "min_ocr_confidence",
            "dedup_threshold",
            "language_min_confidence",
        ):
            if not 0.0 <= getattr(self, key) <= 1.0:
                issues.append(f"config:invalid-value:{key}:must-be-within-0-and-1")
        return issues

    @classmethod
    def from_mapping(cls, raw: Any) -> NormalizationConfig:
        """Typed, range-checked overrides (the CLI's ``--config``). Refuses
        (``ValueError`` ``config:…``) an unknown key, a value of the wrong
        JSON type (``"0.8"`` for a float, ``true`` for an int) or an
        out-of-range value — BEFORE the config digest is computed, so a
        malformed override can neither mint a derived version nor fail
        later inside the pipeline. Integral JSON numbers are accepted for
        float fields and canonicalized (``1`` → ``1.0``)."""
        if not isinstance(raw, Mapping):
            raise ValueError("config:not-an-object")
        hints = get_type_hints(cls)
        unknown = sorted(str(k) for k in raw if k not in cls.__dataclass_fields__)
        if unknown:
            raise ValueError(f"config:unknown-keys:{unknown}")
        values: dict[str, Any] = {}
        for key, value in raw.items():
            expected = hints[key]
            if isinstance(value, bool) or not isinstance(
                value, int if expected is int else (int, float)
            ):
                raise ValueError(
                    f"config:invalid-type:{key}:expected:{expected.__name__}:"
                    f"got:{type(value).__name__}"
                )
            values[key] = expected(value)
        config = cls(**values)
        issues = config.validate()
        if issues:
            raise ValueError(";".join(issues))
        return config


@dataclass(frozen=True)
class RawObject:
    object_key: str
    path: str
    sha256: str
    media_type: str
    source_card_id: str
    source_card_version: str
    authority_id: str
    authority_version: str
    declared_language: str | None = None
    kind_hint: str | None = None
    parser_hints: dict[str, Any] = field(default_factory=dict)
    structurally_important: bool = False

    def to_dict(self) -> dict[str, Any]:
        return to_json(self)


class SnapshotManifestInvalid(ValueError):
    def __init__(self, issues: list[str]):
        super().__init__("snapshot manifest invalid: " + "; ".join(issues))
        self.issues = issues


@dataclass(frozen=True)
class RawSnapshotManifest:
    """What the downloader (CC-24) hands over: content-addressed objects
    bound to the source card + authority edition they were approved under."""

    snapshot_id: str
    objects: tuple[RawObject, ...]
    manifest_version: str = SNAPSHOT_MANIFEST_VERSION
    acquisition_plan_digest: str | None = None
    acquisition_receipt_digest: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "snapshotManifestVersion": self.manifest_version,
            "snapshotId": self.snapshot_id,
            "acquisitionPlanDigest": self.acquisition_plan_digest,
            "acquisitionReceiptDigest": self.acquisition_receipt_digest,
            "objects": [o.to_dict() for o in self.objects],
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.manifest_version != SNAPSHOT_MANIFEST_VERSION:
            issues.append(f"snapshotManifestVersion:unsupported:{self.manifest_version}")
        if not self.snapshot_id.strip():
            issues.append("snapshotId:required")
        if not self.objects:
            issues.append("objects:empty")
        keys: set[str] = set()
        digests: set[str] = set()
        for i, obj in enumerate(self.objects):
            where = f"objects[{i}]"
            if not obj.object_key.strip():
                issues.append(f"{where}.objectKey:required")
            if obj.object_key in keys:
                issues.append(f"{where}.objectKey:duplicate:{obj.object_key}")
            keys.add(obj.object_key)
            path = Path(obj.path)
            if path.is_absolute() or ".." in path.parts or not obj.path.strip():
                issues.append(f"{where}.path:must-be-relative-and-contained")
            if not _SHA256_RE.match(obj.sha256):
                issues.append(f"{where}.sha256:invalid")
            if obj.sha256 in digests:
                issues.append(f"{where}.sha256:duplicate-object")
            digests.add(obj.sha256)
            if not obj.media_type.strip():
                issues.append(f"{where}.mediaType:required")
            if not _SOURCE_ID_RE.match(obj.source_card_id):
                issues.append(f"{where}.sourceCardId:invalid")
            for name, value in (
                ("sourceCardVersion", obj.source_card_version),
                ("authorityId", obj.authority_id),
                ("authorityVersion", obj.authority_version),
            ):
                if not str(value).strip():
                    issues.append(f"{where}.{name}:required")
            for key in obj.parser_hints:
                if not isinstance(key, str):
                    issues.append(f"{where}.parserHints:non-string-key")
        return issues

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> RawSnapshotManifest:
        if not isinstance(raw, Mapping):
            raise SnapshotManifestInvalid(["manifest:not-an-object"])
        objects: list[RawObject] = []
        for i, item in enumerate(raw.get("objects") or []):
            if not isinstance(item, Mapping):
                raise SnapshotManifestInvalid([f"objects[{i}]:not-an-object"])
            hints = item.get("parserHints") or {}
            objects.append(
                RawObject(
                    object_key=str(item.get("objectKey", "")),
                    path=str(item.get("path", "")),
                    sha256=str(item.get("sha256", "")).lower(),
                    media_type=str(item.get("mediaType", "")),
                    source_card_id=str(item.get("sourceCardId", "")),
                    source_card_version=str(item.get("sourceCardVersion", "")),
                    authority_id=str(item.get("authorityId", "")),
                    authority_version=str(item.get("authorityVersion", "")),
                    declared_language=(
                        str(item["declaredLanguage"]) if item.get("declaredLanguage") else None
                    ),
                    kind_hint=str(item["kindHint"]) if item.get("kindHint") else None,
                    parser_hints=dict(hints) if isinstance(hints, Mapping) else {},
                    structurally_important=bool(item.get("structurallyImportant", False)),
                )
            )
        manifest = cls(
            snapshot_id=str(raw.get("snapshotId", "")),
            objects=tuple(objects),
            manifest_version=str(raw.get("snapshotManifestVersion", SNAPSHOT_MANIFEST_VERSION)),
            acquisition_plan_digest=raw.get("acquisitionPlanDigest"),
            acquisition_receipt_digest=raw.get("acquisitionReceiptDigest"),
        )
        issues = manifest.validate()
        if issues:
            raise SnapshotManifestInvalid(issues)
        return manifest

    @classmethod
    def load(cls, path: str | Path) -> RawSnapshotManifest:
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))


# ── Routing ──────────────────────────────────────────────────────────


def route_channels(unit_kind: str, licence: LicenceDecision) -> tuple[str, ...]:
    """Base channels for a unit BEFORE item-level exclusions.

    The one rule that must never bend: ``training`` requires the effective
    classification ``TRAINING_CANDIDATE`` AND ``training_eligible`` (the
    ledger's chain-aware, descendant-aware, terms-aware verdict).
    REFERENCE_OR_RAG_ONLY and KT_POLICY_RESEARCH_CANDIDATE reach reference
    storage (graph + text) only; EVALUATION_ONLY, HOLD_RIGHTS_UNCLEAR,
    REJECTED, undecided or revoked reach nothing.
    """
    channels: set[str] = set()
    cls = licence.classification
    if licence.revoked or cls is None:
        return ()
    if unit_kind == "curriculum_standard" and cls in REFERENCE_GRAPH_ADMITTED:
        channels.add("reference_graph")
    if unit_kind in TEXT_UNIT_KINDS:
        if cls in REFERENCE_TEXT_ADMITTED:
            channels.add("reference_text")
        if cls in TRAINING_ADMITTED and licence.training_eligible:
            channels.add("training")
    return tuple(c for c in CHANNELS if c in channels)


def _final_channels(base: Sequence[str], withheld: set[str]) -> tuple[str, ...]:
    kept = tuple(c for c in base if c not in withheld)
    return kept or ("quarantine",)


def _object_channels(ctx: _Context, base: Sequence[str]) -> tuple[str, ...]:
    """The routed channels minus what the OBJECT withholds from every unit
    (an unlocatable ineligible text descendant, §4 step)."""
    return tuple(c for c in base if c not in ctx.object_withheld)


SCOPE_LINK_PREFIXES: tuple[str, ...] = ("scope-link:sourceId:", "scope-link:licenceIdentifier:")


def _assert_one_to_one_scope_links(
    obj: RawObject,
    linked: Mapping[str, str],
    needing: Sequence[str],
    entries: Sequence[exclusions.ScopeEntry],
) -> None:
    """Planted-defect guard, independent of the linker: every scope link it
    returned must name an ineligible descendant that needed locating, point
    at a card scope that actually MATCHED content of this object, and no
    two descendants may share one link — one scope never vouches for two
    cards. A regression in ``exclusions.link_descendants_to_scopes`` (the
    pre-1.3.0 "every descendant sharing the licence identifier" behaviour)
    therefore refuses the whole run instead of widening rights."""
    matched = {e.scope_text for e in entries if e.matched}
    vouched: dict[str, str] = {}
    for sid, how in linked.items():
        if sid not in needing:
            raise NormalizationRefused(
                [f"invariant-violation:scope-link-for-unknown-descendant:{obj.object_key}:{sid}"]
            )
        prefix = next((p for p in SCOPE_LINK_PREFIXES if how.startswith(p)), None)
        if prefix is None:
            raise NormalizationRefused(
                [f"invariant-violation:scope-link-malformed:{obj.object_key}:{sid}:{how[:80]}"]
            )
        scope_text = how[len(prefix) :]
        if scope_text not in matched:
            raise NormalizationRefused(
                [
                    f"invariant-violation:scope-link-to-unmatched-scope:{obj.object_key}:{sid}:"
                    f"{scope_text[:80]}"
                ]
            )
        if scope_text in vouched:
            raise NormalizationRefused(
                [
                    "invariant-violation:scope-link-vouches-for-multiple-descendants:"
                    f"{obj.object_key}:{scope_text[:80]}:{vouched[scope_text]},{sid}"
                ]
            )
        vouched[scope_text] = sid


# ── Per-object processing ────────────────────────────────────────────


class NormalizationRefused(RuntimeError):
    def __init__(self, issues: list[str], receipt: dict[str, Any] | None = None):
        super().__init__("normalization refused: " + "; ".join(issues[:20]))
        self.issues = issues
        self.receipt = receipt


@dataclass
class ObjectResult:
    summary: ObjectSummary
    units: list[Any] = field(default_factory=list)
    exclusions: list[ExclusionRecord] = field(default_factory=list)
    removed_spans: list[RemovedSpan] = field(default_factory=list)
    review: list[ReviewQueueRecord] = field(default_factory=list)
    ocr_hooks: list[OcrHookRecord] = field(default_factory=list)
    assets: list[EmbeddedAsset] = field(default_factory=list)
    pii_hits: dict[str, list[pii.PiiHit]] = field(default_factory=dict)
    #: PII hits in REMOVED boilerplate spans (by span id) and in section
    #: headings (by heading block path) — redacted / masked, counted in the
    #: PII report, never written.
    span_pii_hits: dict[str, list[pii.PiiHit]] = field(default_factory=dict)
    heading_pii_hits: dict[str, list[pii.PiiHit]] = field(default_factory=dict)


@dataclass
class _Context:
    obj: RawObject
    derived_version_id: str
    config: NormalizationConfig
    now_iso: str
    licence: LicenceDecision
    parser: ParserIdentity
    trace: NormalizationTrace
    document_language: LanguageDetection
    result: ObjectResult
    training_blocked_reasons: list[str] = field(default_factory=list)
    scopes: list[tuple[exclusions.Scope, str]] = field(default_factory=list)
    kept_blocks: list[ParsedBlock] = field(default_factory=list)
    #: The document's own URL (card retrieval ``finalUrl`` / ``sourceUrl``):
    #: relative asset references are resolved against it before they are
    #: compared — exactly — with a descendant card's ``assetUrl`` or a
    #: ``url:`` scope.
    base_url: str | None = None
    #: Live hit count per parsed card scope (index into ``scopes``); must
    #: equal the dry run computed before the licence decision.
    scope_hits: list[int] = field(default_factory=list)
    #: Section headings that carried personal data → the masked text every
    #: unit publishes in its ``heading`` / ``sectionPath`` instead.
    heading_mask: dict[str, str] = field(default_factory=dict)
    #: Channels withheld from EVERY unit of this object (over and above the
    #: licence decision): an ineligible TEXT descendant card that could not
    #: be located may sit in any paragraph, so the whole object stays in
    #: quarantine until a human says where it is.
    object_withheld: tuple[str, ...] = ()


def _exclusion(
    ctx_obj: RawObject,
    dv: str,
    kind: str,
    reason: str,
    disposition: str,
    withheld: Sequence[str],
    locator: Locator | None = None,
    unit_id: str | None = None,
    unit_kind: str | None = None,
    excerpt: str = "",
    detector: Detector = exclusions.DETECTOR,
) -> ExclusionRecord:
    return ExclusionRecord(
        exclusion_id=provenance.stable_id(
            "nx", ctx_obj.sha256, kind, reason, unit_id, to_json(locator) if locator else None
        ),
        kind=kind,
        reason=reason[:1000],
        disposition=disposition,
        raw_object_sha256=ctx_obj.sha256,
        raw_object_key=ctx_obj.object_key,
        source_card_id=ctx_obj.source_card_id,
        source_card_version=ctx_obj.source_card_version,
        locator=locator,
        unit_id=unit_id,
        unit_kind=unit_kind,
        masked_excerpt=mask_excerpt(excerpt) if excerpt else "",
        detector=detector,
        withheld_channels=tuple(withheld),
        pipeline_version=PIPELINE_VERSION,
        derived_version_id=dv,
    )


def _review(
    obj: RawObject,
    dv: str,
    kind: str,
    reason: str,
    locator: Locator | None,
    detector: Detector = exclusions.DETECTOR,
) -> ReviewQueueRecord:
    return ReviewQueueRecord(
        review_id=provenance.stable_id("nr", obj.sha256, kind, reason, to_json(locator)),
        kind=kind,
        reason=reason[:1000],
        raw_object_sha256=obj.sha256,
        raw_object_key=obj.object_key,
        source_card_id=obj.source_card_id,
        source_card_version=obj.source_card_version,
        locator=locator,
        detector=detector,
        pipeline_version=PIPELINE_VERSION,
        derived_version_id=dv,
    )


def _refused_summary(obj: RawObject, issues: list[str], **over: Any) -> ObjectSummary:
    base: dict[str, Any] = {
        "raw_object_key": obj.object_key,
        "raw_object_sha256": obj.sha256,
        "media_type": obj.media_type,
        "source_card_id": obj.source_card_id,
        "source_card_version": obj.source_card_version,
        "authority_id": obj.authority_id,
        "authority_version": obj.authority_version,
        "classification": None,
        "registry_state": "awaiting_review",
        "training_eligible": False,
        "parser": None,
        "outcome": "refused",
        "issues": tuple(issues),
        "units": 0,
        "exclusions": 0,
        "removed_spans": 0,
        "excluded_source_ids": (),
        "document_before_sha256": None,
        "document_after_sha256": None,
        "language": None,
    }
    base.update(over)
    return ObjectSummary(**base)


def _licence_decision(
    ledger: SourceCardLedger,
    stored: dict[str, Any],
    now_iso: str,
    excluded_source_ids: Sequence[str],
) -> LicenceDecision:
    card = stored["card"]
    ancestors = ledger.ancestors(card)
    state = derived_state(card, now_iso, stored["registry"]["cardDigest"])
    eff = effective_rights(card, ancestors, now_iso)
    revoked = bool(eff["revoked"]) or stored["registry"]["state"] == "revoked"
    registry_state = "revoked" if revoked else state.state
    classification = None if revoked else eff["effectiveClassification"]
    blockers = ledger.inclusion_blockers(
        card["sourceId"],
        card["version"],
        now_iso,
        "generative_training",
        excluded_source_ids=list(excluded_source_ids),
    )
    licence = card.get("licence") or {}
    return LicenceDecision(
        classification=classification,
        registry_state=registry_state,
        training_eligible=classification == "TRAINING_CANDIDATE" and not blockers,
        revoked=revoked,
        licence_identifier=str(licence.get("identifier", "")),
        model_training=str(eff["modelTraining"]),
        commercial_use=str(eff["commercialUse"]),
        redistribution=str(eff["redistribution"]),
        attribution=str(eff["attribution"]),
        share_alike=str(eff["shareAlike"]),
        no_derivatives=str(eff["noDerivatives"]),
        trademark_restrictions=str(eff["trademarkRestrictions"]),
        personal_data=str(eff["personalData"]),
        child_data=str(eff["childData"]),
        attribution_text=licence.get("attributionText"),
        chain=tuple(str(c) for c in eff["chain"]),
        blockers=tuple(blockers),
    )


def _document_url(card: Mapping[str, Any]) -> str | None:
    """The URL relative asset references in this document resolve against."""
    evidence = card.get("retrievalEvidence") or {}
    for candidate in (evidence.get("finalUrl"), card.get("sourceUrl")):
        if isinstance(candidate, str) and candidate.strip():
            return candidate.strip()
    return None


def _descendant_eligible(card: dict[str, Any], now_iso: str) -> bool:
    state = derived_state(card, now_iso)
    return state.training_eligible and state.effective_classification == "TRAINING_CANDIDATE"


def process_object(
    obj: RawObject,
    snapshot_root: Path,
    ledger: SourceCardLedger,
    config: NormalizationConfig,
    now_iso: str,
    dv: str,
) -> ObjectResult:
    """One raw object → units + ledgers (never raises for object faults)."""
    # 1. bytes
    data, issues = provenance.verify_raw_object(
        snapshot_root / obj.path, obj.sha256, config.max_object_bytes
    )
    if data is None:
        kind = (
            "object_too_large"
            if any(i.startswith("object-too-large") for i in issues)
            else "raw_digest_mismatch"
        )
        result = ObjectResult(_refused_summary(obj, issues))
        result.exclusions.append(
            _exclusion(obj, dv, kind, issues[0], "dropped", exclusions.ALL_CHANNELS)
        )
        return result

    # 2. card + binding
    stored = ledger.current(obj.source_card_id, obj.source_card_version)
    if stored is None:
        reason = f"source-card-missing-or-ambiguous:{obj.source_card_id}@{obj.source_card_version}"
        result = ObjectResult(_refused_summary(obj, [reason]))
        result.exclusions.append(
            _exclusion(obj, dv, "source_card_missing", reason, "dropped", exclusions.ALL_CHANNELS)
        )
        return result
    card = stored["card"]
    evidence_sha = str((card.get("retrievalEvidence") or {}).get("contentSha256", ""))
    if evidence_sha != obj.sha256:
        reason = (
            f"card-binding-mismatch:card-retrievalEvidence.contentSha256:{evidence_sha[:16]}…"
            f":object:{obj.sha256[:16]}… (the card does not describe these bytes)"
        )
        result = ObjectResult(_refused_summary(obj, [reason]))
        result.exclusions.append(
            _exclusion(obj, dv, "card_binding_mismatch", reason, "dropped", exclusions.ALL_CHANNELS)
        )
        return result

    # 3. parse → NFC → boilerplate
    try:
        spec = select_parser(obj.media_type)
    except UnsupportedMediaType as exc:
        reason = f"unsupported-media-type:{exc}"
        result = ObjectResult(_refused_summary(obj, [reason]))
        result.exclusions.append(
            _exclusion(
                obj, dv, "unsupported_media_type", reason, "dropped", exclusions.ALL_CHANNELS
            )
        )
        return result
    hints: dict[str, Any] = {
        **dict(spec.default_hints),
        "maxPages": config.max_pdf_pages,
        **obj.parser_hints,
    }
    try:
        doc = spec.parse(data, hints)
    except ParseRefused as exc:
        reason = "parse-refused:" + ";".join(exc.issues)
        result = ObjectResult(_refused_summary(obj, exc.issues, parser=spec.identity))
        result.exclusions.append(
            _exclusion(obj, dv, "parse_refused", reason, "dropped", exclusions.ALL_CHANNELS)
        )
        return result
    before_text = provenance.assemble_document_text(doc)
    licence_identifier = str((card.get("licence") or {}).get("identifier", ""))
    bp = boilerplate.remove_boilerplate(doc.blocks, before_text, licence_identifier, doc.page_count)
    result = ObjectResult(_refused_summary(obj, []))
    removed_spans = _removed_spans(obj, dv, bp.removals, result)
    result.removed_spans = removed_spans
    trace = NormalizationTrace(
        unicode_form="NFC",
        before_sha256=provenance.text_sha256(bp.before_text),
        after_sha256=provenance.text_sha256(bp.after_text),
        removed_span_count=len(removed_spans),
        removed_spans_digest=digest_of(
            [[s.kind, s.char_start, s.char_end, s.removed_sha256] for s in removed_spans]
        ),
    )
    doc_language = language.detect_language(
        bp.after_text, obj.declared_language, config.language_min_confidence
    )

    # 4. descendants + card scopes (what must be excluded at item level)
    descendants = ledger.descendants(obj.source_card_id, obj.source_card_version)
    ineligible = [d for d in descendants if not _descendant_eligible(d, now_iso)]
    eligible_ids = {d["sourceId"] for d in descendants if _descendant_eligible(d, now_iso)}
    located: dict[str, str] = {}  # ineligible descendant id → how it was located
    asset_located: set[str] = set()  # every descendant (eligible or not) an assetUrl located
    asset_status: dict[int, tuple[str, str | None]] = {}
    base_url = _document_url(card)
    for index, asset in enumerate(doc.asset_refs):
        for d in descendants:
            if exclusions.asset_matches_card(asset, d, base_url):
                sid = str(d["sourceId"])
                asset_located.add(sid)
                if sid in eligible_ids:
                    asset_status[index] = ("card_approved", sid)
                else:
                    asset_status[index] = ("card_ineligible", sid)
                    located[sid] = f"assetUrl-match:{asset.item_path}"
    scopes: list[tuple[exclusions.Scope, str]] = []
    #: (licenceIdentifier, explicit sourceId, scope text) per parsed scope
    scope_links: list[tuple[str | None, str | None, str]] = []
    training_blocked: list[str] = []
    for i, entry in enumerate(card.get("thirdPartyExclusions") or []):
        scope_text = entry.get("scope")
        scope = exclusions.parse_scope(str(scope_text)) if scope_text else None
        label = f"thirdPartyExclusions[{i}]:{entry.get('description', '')[:80]}"
        if scope is None:
            reason = (
                f"{label}:scope-{'missing' if not scope_text else 'unparseable:' + str(scope_text)}"
            )
            training_blocked.append(reason)
            result.exclusions.append(
                _exclusion(
                    obj,
                    dv,
                    "card_exclusion_scope_unparseable",
                    reason,
                    "quarantined",
                    ("training",),
                )
            )
            result.review.append(_review(obj, dv, "card_exclusion_scope_unparseable", reason, None))
            continue
        scopes.append((scope, label))
        scope_links.append(
            (
                entry.get("licenceIdentifier") or None,
                str(entry["sourceId"]) if entry.get("sourceId") else None,
                str(scope_text),
            )
        )
    # Dry run: does each scope match at least one unit candidate or asset?
    # A scope that matches nothing cannot have excluded anything, so it
    # cannot vouch for a descendant and the object is withheld from training
    # until a human says where the third-party material is.
    expected_hits = _scope_hit_counts(scopes, doc, bp.kept_blocks, doc.asset_refs, base_url)
    for index, ((_scope, label), hits) in enumerate(zip(scopes, expected_hits, strict=True)):
        if hits:
            continue
        reason = (
            f"{label}:scope-matches-nothing:{scope_links[index][2]}: no unit candidate or "
            "asset of this object matches the scope, so the exclusion was not applied"
        )
        training_blocked.append(reason)
        result.exclusions.append(
            _exclusion(
                obj, dv, "card_exclusion_scope_unmatched", reason, "quarantined", ("training",)
            )
        )
        result.review.append(_review(obj, dv, "card_exclusion_scope_unmatched", reason, None))
    # A matched card scope may vouch for an ineligible descendant that no
    # assetUrl located — but only ONE-TO-ONE (an explicit sourceId, or a
    # licence identifier carried by exactly one such descendant and exactly
    # one matched scope). One scope never vouches for every card that
    # merely shares its licence: the extra cards stay unlocatable, which
    # withholds the whole object from training (fail closed).
    entries = [
        exclusions.ScopeEntry(index, scope_text, marker, explicit_id, expected_hits[index] > 0)
        for index, (marker, explicit_id, scope_text) in enumerate(scope_links)
    ]
    needing = [str(d["sourceId"]) for d in ineligible if str(d["sourceId"]) not in located]
    linked, unlinked = exclusions.link_descendants_to_scopes(
        descendants, needing, asset_located, entries
    )
    _assert_one_to_one_scope_links(obj, linked, needing, entries)
    located.update(linked)
    object_withheld: set[str] = set()
    for d in ineligible:
        sid = str(d["sourceId"])
        if sid not in located:
            # An unlocated EMBEDDED-ASSET card withholds training only: assets
            # never reach a text channel, so the text channels are safe. An
            # unlocated TEXT card (page_or_item / document / collection) may
            # be any paragraph of this object — nothing leaves quarantine.
            is_asset = d.get("level") == "embedded_asset"
            withheld = ("training",) if is_asset else exclusions.ALL_CHANNELS
            reason = (
                f"descendant-card-ineligible-and-unlocatable:{sid}@{d.get('version')}:"
                f"{unlinked.get(sid, 'no-scope-link')}: no assetUrl matches an asset reference "
                "and no matched thirdPartyExclusions scope names it (sourceId) or links to it "
                "one-to-one by licenceIdentifier"
                + (
                    ""
                    if is_asset
                    else "; a text descendant may be any paragraph, so every "
                    "channel is withheld for the whole object"
                )
            )
            training_blocked.append(reason)
            object_withheld.update(withheld)
            result.exclusions.append(
                _exclusion(obj, dv, "descendant_card_unlocatable", reason, "quarantined", withheld)
            )
            result.review.append(_review(obj, dv, "descendant_card_unlocatable", reason, None))

    licence = _licence_decision(ledger, stored, now_iso, sorted(located))
    if training_blocked:
        licence = replace(
            licence,
            training_eligible=False,
            blockers=(
                *licence.blockers,
                *[f"normalization:{r[:120]}" for r in training_blocked],
            ),
        )
    ctx = _Context(
        obj,
        dv,
        config,
        now_iso,
        licence,
        spec.identity,
        trace,
        doc_language,
        result,
        training_blocked,
        scopes,
        bp.kept_blocks,
        base_url,
        [0] * len(scopes),
        object_withheld=tuple(c for c in CHANNELS if c in object_withheld),
    )

    # object-level channel verdicts, recorded once so the ledger explains the routing
    if licence.revoked or licence.classification is None:
        result.exclusions.append(
            _exclusion(
                obj,
                dv,
                "undecided_or_revoked",
                f"registry-state:{licence.registry_state}:effective-classification:"
                f"{licence.classification}",
                "quarantined",
                exclusions.ALL_CHANNELS,
            )
        )
    elif not licence.training_eligible:
        result.exclusions.append(
            _exclusion(
                obj,
                dv,
                "licence_decision_forbids_training",
                f"classification:{licence.classification}:blockers:"
                + (";".join(licence.blockers) or "none"),
                "quarantined",
                ("training",),
            )
        )
        if licence.classification == "EVALUATION_ONLY":
            result.exclusions.append(
                _exclusion(
                    obj,
                    dv,
                    "evaluation_only_text_withheld",
                    "EVALUATION_ONLY text belongs to the evaluation registry (CC-22), not to "
                    "reference text or training",
                    "quarantined",
                    ("training", "reference_text"),
                )
            )
        elif licence.classification not in REFERENCE_TEXT_ADMITTED:
            result.exclusions.append(
                _exclusion(
                    obj,
                    dv,
                    "licence_decision_forbids_reference_text",
                    f"classification:{licence.classification}",
                    "quarantined",
                    ("reference_text",),
                )
            )
        if licence.classification not in REFERENCE_GRAPH_ADMITTED:
            result.exclusions.append(
                _exclusion(
                    obj,
                    dv,
                    "licence_decision_forbids_reference_graph",
                    f"classification:{licence.classification}:"
                    + (
                        "EVALUATION_ONLY standards belong to the evaluation registry (CC-22)"
                        if licence.classification == "EVALUATION_ONLY"
                        else "rights unclear or rejected — nothing leaves quarantine, "
                        "not even graph nodes (CC-11 download blockers forbid the raw zone too)"
                    ),
                    "quarantined",
                    ("reference_graph",),
                )
            )

    # 5. OCR hooks
    for need in doc.ocr_needs:
        result.ocr_hooks.append(
            OcrHookRecord(
                raw_object_sha256=obj.sha256,
                raw_object_key=obj.object_key,
                source_card_id=obj.source_card_id,
                source_card_version=obj.source_card_version,
                page=need.page,
                detector="none",
                detector_version=None,
                confidence=None,
                disposition="review_queue",
                structurally_important=obj.structurally_important,
                reason=need.reason,
            )
        )
        result.review.append(
            _review(
                obj,
                dv,
                "ocr_required",
                f"page:{need.page}:{need.reason}",
                Locator(need.page, f"page:{need.page}", 0, 0),
                Detector("ocr-hook", "1.0.0"),
            )
        )
        result.exclusions.append(
            _exclusion(
                obj,
                dv,
                "ocr_required",
                f"page:{need.page}:{need.reason}",
                "review_queue",
                exclusions.ALL_CHANNELS,
                Locator(need.page, f"page:{need.page}", 0, 0),
            )
        )
    for warning in doc.warnings:
        result.review.append(
            _review(
                obj,
                dv,
                "parse_warning",
                warning,
                None,
                Detector(spec.identity.name, spec.identity.version),
            )
        )
    if doc_language.mismatch:
        result.review.append(
            _review(
                obj,
                dv,
                "language_mismatch",
                f"declared:{doc_language.declared}:detected:{doc_language.detected}:"
                f"confidence:{doc_language.confidence}",
                None,
                language.DETECTOR,
            )
        )

    # 6. units
    _build_units(ctx, doc, bp.kept_blocks)
    _build_assets(ctx, doc.asset_refs, asset_status)
    if ctx.scope_hits != expected_hits:
        # planted-defect guard: the licence decision above relied on the
        # dry run; if unit construction saw different scope matches, the
        # decision may be wrong — refuse the whole run rather than write it
        raise NormalizationRefused(
            [
                "invariant-violation:card-scope-hit-count-divergence:"
                f"{obj.object_key}:dry-run:{expected_hits}:live:{ctx.scope_hits}"
            ]
        )

    result.summary = ObjectSummary(
        raw_object_key=obj.object_key,
        raw_object_sha256=obj.sha256,
        media_type=obj.media_type,
        source_card_id=obj.source_card_id,
        source_card_version=obj.source_card_version,
        authority_id=obj.authority_id,
        authority_version=obj.authority_version,
        classification=licence.classification,
        registry_state=licence.registry_state,
        training_eligible=licence.training_eligible,
        parser=spec.identity,
        outcome="normalized",
        issues=tuple(training_blocked),
        units=len(result.units),
        exclusions=len(result.exclusions),
        removed_spans=len(result.removed_spans),
        excluded_source_ids=tuple(sorted(located)),
        document_before_sha256=trace.before_sha256,
        document_after_sha256=trace.after_sha256,
        language=doc_language,
    )
    return result


def _secret_matches(text: str) -> list[tuple[str, str]]:
    """``(pattern name, matched text)`` for every house secret pattern."""
    out: list[tuple[str, str]] = []
    for name, pattern in SECRET_PATTERNS:
        match = pattern.search(text)
        if match:
            out.append((name, match.group(0)))
    return out


def _removed_spans(
    obj: RawObject, dv: str, removals: Sequence[boilerplate.Removal], result: ObjectResult
) -> list[RemovedSpan]:
    """The reversible boilerplate ledger — with every span PII / secret
    scanned first. A hit keeps the span's locator and digest (the exact raw
    bytes stay addressable and verifiable) but blanks ``removed_text`` and
    records the exclusion, so the ledger never re-publishes an address, a
    number or a key that happened to sit in a footer or a project header."""
    spans: list[RemovedSpan] = []
    for r in removals:
        span_id = provenance.stable_id("ns", obj.sha256, r.char_start, r.char_end, r.kind)
        locator = Locator(r.page, r.item_path, r.char_start, r.char_end)
        hits = pii.scan_text(r.text)
        secrets = _secret_matches(r.text)
        if hits:
            patterns = sorted({h.pattern for h in hits})
            result.span_pii_hits[span_id] = hits
            result.exclusions.append(
                _exclusion(
                    obj,
                    dv,
                    "personal_data",
                    "pii-patterns:" + ",".join(patterns) + f":in-removed-span:{r.kind}",
                    "dropped",
                    exclusions.ALL_CHANNELS,
                    locator,
                    detector=pii.DETECTOR,
                )
            )
            if any(h.indirect for h in hits):
                indirect = [p for p in patterns if p in pii.INDIRECT_PATTERN_NAMES]
                result.review.append(
                    _review(
                        obj,
                        dv,
                        "indirect_identifier_pattern",
                        "indirect-identifier-pattern:" + ",".join(indirect) + ":in-removed-span",
                        locator,
                        pii.DETECTOR,
                    )
                )
        for name, matched in secrets:
            result.exclusions.append(
                _exclusion(
                    obj,
                    dv,
                    "secret_material",
                    f"secret-pattern:{name}:in-removed-span:{r.kind}",
                    "dropped",
                    exclusions.ALL_CHANNELS,
                    locator,
                    excerpt=matched,
                    detector=pii.DETECTOR,
                )
            )
        redacted = bool(hits or secrets)
        spans.append(
            RemovedSpan(
                span_id=span_id,
                kind=r.kind,
                detector=boilerplate.DETECTOR,
                raw_object_sha256=obj.sha256,
                raw_object_key=obj.object_key,
                source_card_id=obj.source_card_id,
                source_card_version=obj.source_card_version,
                page=r.page,
                item_path=r.item_path,
                char_start=r.char_start,
                char_end=r.char_end,
                removed_sha256=provenance.text_sha256(r.text),
                removed_text="" if redacted else r.text,
                redacted=redacted,
                pipeline_version=PIPELINE_VERSION,
                derived_version_id=dv,
            )
        )
    return spans


def _scope_hit_counts(
    scopes: Sequence[tuple[exclusions.Scope, str]],
    doc: ParsedDocument,
    blocks: Sequence[ParsedBlock],
    assets: Sequence[AssetRef],
    base_url: str | None,
) -> list[int]:
    """How many unit candidates + assets each card scope matches — computed
    over EXACTLY the candidates ``_build_units`` / ``_build_assets`` will
    emit (same generators, same arguments), before the licence decision."""
    hits = [0] * len(scopes)
    for page, item_path, section_path, heading, code in _text_targets(doc, blocks):
        for index, (scope, _label) in enumerate(scopes):
            if exclusions.scope_matches_text(scope, page, item_path, section_path, heading, code):
                hits[index] += 1
    per_page: dict[int | None, int] = {}
    for asset in assets:
        per_page[asset.page] = per_page.get(asset.page, 0) + 1
        for index, (scope, _label) in enumerate(scopes):
            if exclusions.scope_matches_asset(scope, asset, per_page[asset.page], base_url):
                hits[index] += 1
    return hits


def _text_targets(
    doc: ParsedDocument, blocks: Sequence[ParsedBlock]
) -> list[tuple[int | None, str, tuple[str, ...], str | None, str | None]]:
    """``(page, item_path, section_path, heading, code)`` for every text unit
    candidate, in the order and with the arguments the emitters use."""
    targets: list[tuple[int | None, str, tuple[str, ...], str | None, str | None]] = []
    by_path = {b.item_path: b for b in blocks}
    for record in doc.structured_records:
        block = by_path.get(record.text_item_path or "")
        if block is not None:
            targets.append((block.page, block.item_path, (), None, record.code))
    for candidate in _prose_candidates(doc, blocks):
        block = candidate.block
        targets.append(
            (block.page, block.item_path, candidate.section.path, candidate.section.heading, None)
        )
    return targets


# ── Unit construction ────────────────────────────────────────────────


#: Below this unit-level confidence a disagreement with the document-level
#: detection is noise (a one-line unit has too few stopwords to outvote a
#: whole document); the document verdict is used instead.
_UNIT_LANGUAGE_OVERRIDE_CONFIDENCE = 0.3


def _unit_language(ctx: _Context, text: str) -> LanguageDetection:
    detected = language.detect_language(
        text, ctx.obj.declared_language, ctx.config.language_min_confidence
    )
    document = ctx.document_language
    if document.detected.startswith("und"):
        return detected
    if detected.detected.startswith("und") or (
        detected.detected != document.detected
        and detected.confidence < _UNIT_LANGUAGE_OVERRIDE_CONFIDENCE
    ):
        return document
    return detected


def _envelope(
    ctx: _Context,
    unit_kind: str,
    locator: Locator,
    content: str,
    lang: LanguageDetection,
    score: QualityScore,
    channels: tuple[str, ...],
) -> Envelope:
    content_sha = provenance.text_sha256(content)
    return Envelope(
        unit_id=provenance.unit_id(unit_kind, ctx.obj.sha256, locator, content_sha),
        unit_kind=unit_kind,
        schema_version=NORMALIZATION_SCHEMA_VERSION,
        pipeline_version=PIPELINE_VERSION,
        derived_version_id=ctx.derived_version_id,
        raw_object_sha256=ctx.obj.sha256,
        raw_object_key=ctx.obj.object_key,
        source_card_id=ctx.obj.source_card_id,
        source_card_version=ctx.obj.source_card_version,
        authority_id=ctx.obj.authority_id,
        authority_version=ctx.obj.authority_version,
        locator=locator,
        language=lang,
        licence=ctx.licence,
        parser=ctx.parser,
        normalization=ctx.trace,
        quality=score,
        content_sha256=content_sha,
        channels=channels,
        redacted=False,
    )


def _text_unit_findings(
    ctx: _Context,
    unit_kind: str,
    text: str,
    locator: Locator,
    heading: str | None,
    section_path: Sequence[str],
    quoted: bool,
    code: str | None,
    score: QualityScore,
    extra: Sequence[exclusions.Finding] = (),
    scan_text: str | None = None,
) -> tuple[set[str], list[ExclusionRecord], list[ReviewQueueRecord], list[pii.PiiHit]]:
    """Every exclusion for one text unit → (withheld channels, records).

    ``scan_text`` (default: the unit text) is what the detectors read — a
    curriculum standard passes its objective text PLUS label and notes,
    because all three are published on its graph node."""
    withheld: set[str] = set()
    reviews: list[ReviewQueueRecord] = []
    obj, dv = ctx.obj, ctx.derived_version_id
    scanned = text if scan_text is None else scan_text
    findings = [
        *extra,
        *exclusions.text_findings(
            scanned,
            heading,
            section_path,
            quoted,
            ctx.licence.licence_identifier,
            ctx.licence.trademark_restrictions,
            unit_kind=unit_kind,
        ),
    ]
    for index, (scope, label) in enumerate(ctx.scopes):
        if exclusions.scope_matches_text(
            scope, locator.page, locator.item_path, section_path, heading, code
        ):
            ctx.scope_hits[index] += 1
            findings.append(
                exclusions.Finding(
                    "card_third_party_exclusion",
                    f"card-scope:{label}",
                    "quarantined",
                    text,
                    exclusions.ALL_CHANNELS,
                )
            )
    hits = pii.scan_text(scanned)
    if hits:
        patterns = sorted({h.pattern for h in hits})
        findings.append(
            exclusions.Finding(
                "personal_data",
                "pii-patterns:" + ",".join(patterns),
                "quarantined",
                "",
                exclusions.ALL_CHANNELS,
            )
        )
        if any(h.indirect for h in hits):
            indirect = [p for p in patterns if p in pii.INDIRECT_PATTERN_NAMES]
            reviews.append(
                _review(
                    obj,
                    dv,
                    "indirect_identifier_pattern",
                    "indirect-identifier-pattern:" + ",".join(indirect),
                    locator,
                    pii.DETECTOR,
                )
            )
    for name, matched in _secret_matches(scanned):
        findings.append(
            exclusions.Finding(
                "secret_material",
                f"secret-pattern:{name}",
                "quarantined",
                matched,
                exclusions.ALL_CHANNELS,
            )
        )
    if score.score < ctx.config.min_training_quality:
        findings.append(
            exclusions.Finding(
                "low_quality",
                f"quality:{score.score}<{ctx.config.min_training_quality}:" + ",".join(score.flags),
                "quarantined",
                "",
                exclusions.ALL_CHANNELS,
            )
        )
        if ctx.obj.structurally_important or unit_kind == "curriculum_standard":
            reviews.append(
                _review(
                    obj,
                    dv,
                    "structurally_important_low_quality",
                    f"quality:{score.score}:" + ",".join(score.flags),
                    locator,
                    quality.DETECTOR,
                )
            )
    for finding in findings:
        withheld.update(finding.withheld)
    return withheld, findings_to_records(ctx, findings, locator, unit_kind), reviews, hits


def findings_to_records(
    ctx: _Context, findings: Sequence[exclusions.Finding], locator: Locator, unit_kind: str
) -> list[ExclusionRecord]:
    return [
        _exclusion(
            ctx.obj,
            ctx.derived_version_id,
            f.kind,
            f.reason,
            f.disposition,
            f.withheld,
            locator,
            None,
            unit_kind,
            f.excerpt,
            detector=pii.DETECTOR
            if f.kind in ("personal_data", "secret_material")
            else quality.DETECTOR
            if f.kind == "low_quality"
            else exclusions.DETECTOR,
        )
        for f in findings
    ]


def _attach_unit_id(records: list[ExclusionRecord], unit_id: str) -> list[ExclusionRecord]:
    return [replace(r, unit_id=unit_id) for r in records]


@dataclass(frozen=True)
class _Candidate:
    """One prose unit candidate: the block, its section and its kind
    (``vocabulary`` carries the consumed definition block)."""

    section: segmentation.Section
    block: ParsedBlock
    kind: str
    definition: ParsedBlock | None = None


def _prose_candidates(doc: ParsedDocument, blocks: Sequence[ParsedBlock]) -> list[_Candidate]:
    """Every prose unit candidate in document order — the ONE enumeration
    both the scope dry run and the emitters consume."""
    standard_paths = {r.text_item_path for r in doc.structured_records if r.text_item_path}
    notes_paths = {f"{r.item_path}/notes" for r in doc.structured_records} | {
        f"{r.item_path}/col:{c}" for r in doc.structured_records for c in ("notes",)
    }
    out: list[_Candidate] = []
    consumed: set[int] = set()
    for section in segmentation.segment_sections(blocks):
        indices = list(section.block_indices)
        for position, index in enumerate(indices):
            if index in consumed:
                continue
            block = blocks[index]
            if block.item_path in standard_paths or block.item_path in notes_paths:
                continue
            if block.kind == "term" and position + 1 < len(indices):
                candidate = blocks[indices[position + 1]]
                if candidate.kind == "definition":
                    consumed.add(indices[position + 1])
                    out.append(_Candidate(section, block, "vocabulary", candidate))
                    continue
            if not block.text.strip():
                continue
            out.append(_Candidate(section, block, _classify_block(block, section.heading)))
    return out


def _table_findings(blocks: Sequence[ParsedBlock]) -> dict[str, tuple[exclusions.Finding, ...]]:
    """Findings that apply to EVERY cell of a table, keyed by table path: a
    table whose header row (``th`` cells or row 1) names answers /
    solutions / marks is an answer key as a whole."""
    tables: dict[str, list[ParsedBlock]] = {}
    for block in blocks:
        table = block.attrs.get("table")
        if block.kind == "table_cell" and table:
            tables.setdefault(table, []).append(block)
    out: dict[str, tuple[exclusions.Finding, ...]] = {}
    for path, cells in tables.items():
        headers = [
            c.text for c in cells if c.attrs.get("header") == "1" or c.attrs.get("row") == "1"
        ]
        keyword = exclusions.table_header_is_assessment(headers)
        if keyword:
            out[path] = (
                exclusions.Finding(
                    "assessment_or_answer_key",
                    f"table-header-matches-assessment:{keyword[:40]}",
                    "quarantined",
                    keyword,
                    exclusions.TEXT_CHANNELS,
                ),
            )
    return out


_SINGLE_TOKEN_CELL = exclusions.Finding(
    "low_quality",
    "table-cell-single-token:a bare cell value is not instructional text",
    "quarantined",
    "",
    exclusions.ALL_CHANNELS,
)


def _cell_findings(
    block: ParsedBlock, table_findings: Mapping[str, tuple[exclusions.Finding, ...]]
) -> tuple[exclusions.Finding, ...]:
    if block.kind != "table_cell":
        return ()
    extra = list(table_findings.get(block.attrs.get("table", ""), ()))
    if len(block.text.split()) == 1:
        extra.append(_SINGLE_TOKEN_CELL)
    return tuple(extra)


def _mask_headings(ctx: _Context, blocks: Sequence[ParsedBlock]) -> None:
    """Scan every heading block; a heading carrying personal data or secret
    material is recorded (locator, masked) and replaced by ``[redacted]`` in
    the ``heading`` / ``sectionPath`` every unit under it publishes."""
    for block in blocks:
        if block.kind != "heading":
            continue
        text = block.text.strip()
        hits = pii.scan_text(text)
        secrets = _secret_matches(text)
        if not hits and not secrets:
            continue
        locator = provenance.block_locator(block)
        ctx.heading_mask[text] = "[redacted]"
        if hits:
            patterns = sorted({h.pattern for h in hits})
            ctx.result.heading_pii_hits[block.item_path] = hits
            ctx.result.exclusions.append(
                _exclusion(
                    ctx.obj,
                    ctx.derived_version_id,
                    "personal_data",
                    "pii-patterns:" + ",".join(patterns) + ":in-section-heading",
                    "dropped",
                    exclusions.ALL_CHANNELS,
                    locator,
                    detector=pii.DETECTOR,
                )
            )
        for name, matched in secrets:
            ctx.result.exclusions.append(
                _exclusion(
                    ctx.obj,
                    ctx.derived_version_id,
                    "secret_material",
                    f"secret-pattern:{name}:in-section-heading",
                    "dropped",
                    exclusions.ALL_CHANNELS,
                    locator,
                    excerpt=matched,
                    detector=pii.DETECTOR,
                )
            )


def _display_section(
    ctx: _Context, section: segmentation.Section
) -> tuple[str | None, tuple[str, ...]]:
    """``(heading, section path)`` as a unit may PUBLISH them: masked where
    the heading carried personal data (scope matching uses the originals)."""
    mask = ctx.heading_mask
    heading = mask.get(section.heading, section.heading) if section.heading else None
    return heading, tuple(mask.get(h, h) for h in section.path)


def _build_units(ctx: _Context, doc: ParsedDocument, blocks: list[ParsedBlock]) -> None:
    result = ctx.result
    by_path = {b.item_path: (i, b) for i, b in enumerate(blocks)}
    _mask_headings(ctx, blocks)
    table_findings = _table_findings(blocks)

    # -- curriculum standards ------------------------------------------
    for record in doc.structured_records:
        hit = by_path.get(record.text_item_path or "")
        if hit is None:
            result.review.append(
                _review(
                    ctx.obj,
                    ctx.derived_version_id,
                    "parse_warning",
                    f"standard-text-block-removed-or-missing:{record.item_path}",
                    None,
                )
            )
            continue
        _, block = hit
        locator = provenance.block_locator(block)
        text = block.text
        score = quality.score_text(text)
        base = _object_channels(ctx, route_channels("curriculum_standard", ctx.licence))
        # label and notes are published on the graph node with the objective
        # text, so the detectors read all three
        scanned = "\n".join(part for part in (text, _nfc(record.label), _nfc(record.notes)) if part)
        withheld, records, reviews, hits = _text_unit_findings(
            ctx,
            "curriculum_standard",
            text,
            locator,
            None,
            (),
            False,
            record.code,
            score,
            scan_text=scanned,
        )
        channels = _final_channels(base, withheld)
        lang = _unit_language(ctx, text)
        env = _envelope(ctx, "curriculum_standard", locator, text, lang, score, channels)
        unit = CurriculumStandard(
            envelope=env,
            code=record.code,
            label=_nfc(record.label),
            hierarchy_path=tuple(record.hierarchy_path or (record.code,)),
            parent_code=record.parent_code,
            grade_or_phase=_nfc(record.grade),
            subject_or_domain=_nfc(record.subject),
            strand=_nfc(record.strand),
            objective_text=text,
            notes=_nfc(record.notes),
            effective_from=record.effective_from,
            effective_until=record.effective_until,
            cross_references=tuple(
                CrossReference(
                    str(r["targetCode"]),
                    r.get("targetAuthorityId"),
                    str(r.get("relation") or "official"),
                    r.get("note"),
                )
                for r in record.cross_references
            ),
        )
        result.units.append(unit)
        result.exclusions.extend(_attach_unit_id(records, env.unit_id))
        result.review.extend(reviews)
        if hits:
            result.pii_hits[env.unit_id] = hits

    # -- prose: sections, exercises, vocabulary, citations, table cells ---
    for candidate in _prose_candidates(doc, blocks):
        section, block = candidate.section, candidate.block
        extra = _cell_findings(block, table_findings)
        if candidate.kind == "vocabulary" and candidate.definition is not None:
            _emit_vocabulary(ctx, section, block, candidate.definition)
        elif candidate.kind == "citation":
            _emit_citation(ctx, section, block, extra)
        elif candidate.kind == "example_exercise":
            _emit_exercise(ctx, section, block, extra)
        else:
            _emit_section(ctx, section, block, extra)


def _nfc(value: str | None) -> str | None:
    if value is None:
        return None
    import unicodedata

    return unicodedata.normalize("NFC", value)


def _classify_block(block: ParsedBlock, heading: str | None) -> str:
    text = block.text.strip()
    if (
        len(text) <= 300
        and _CITATION_RE.search(text)
        and (
            _URL_RE.search(text)
            or _DOI_RE.search(text)
            or text.lower().startswith(("see ", "source", "reference"))
        )
    ):
        return "citation"
    if _EXERCISE_RE.match(text):
        return "example_exercise"
    # Under an exercises/practice heading only NUMBERED paragraphs and
    # list items are exercises; captions and prose stay instructional.
    if (
        heading
        and _EXERCISE_HEADING_RE.search(heading)
        and block.kind in ("paragraph", "list_item")
        and _NUMBERED_ITEM_RE.match(text)
    ):
        return "example_exercise"
    return "instructional_section"


def _emit_common(
    ctx: _Context,
    unit_kind: str,
    text: str,
    locator: Locator,
    heading: str | None,
    section_path: tuple[str, ...],
    quoted: bool,
    extra: Sequence[exclusions.Finding] = (),
) -> tuple[Envelope, list[ExclusionRecord], list[ReviewQueueRecord], list[pii.PiiHit]]:
    score = quality.score_text(text)
    base = _object_channels(ctx, route_channels(unit_kind, ctx.licence))
    withheld, records, reviews, hits = _text_unit_findings(
        ctx, unit_kind, text, locator, heading, section_path, quoted, None, score, extra
    )
    channels = _final_channels(base, withheld)
    lang = _unit_language(ctx, text)
    env = _envelope(ctx, unit_kind, locator, text, lang, score, channels)
    return env, _attach_unit_id(records, env.unit_id), reviews, hits


def _finish(
    ctx: _Context,
    unit: Any,
    env: Envelope,
    records: list[ExclusionRecord],
    reviews: list[ReviewQueueRecord],
    hits: list[pii.PiiHit],
) -> None:
    ctx.result.units.append(unit)
    ctx.result.exclusions.extend(records)
    ctx.result.review.extend(reviews)
    if hits:
        ctx.result.pii_hits[env.unit_id] = hits


def _emit_section(
    ctx: _Context,
    section: segmentation.Section,
    block: ParsedBlock,
    extra: Sequence[exclusions.Finding] = (),
) -> None:
    text = block.text.strip()
    locator = provenance.block_locator(block)
    env, records, reviews, hits = _emit_common(
        ctx,
        "instructional_section",
        text,
        locator,
        section.heading,
        section.path,
        block.attrs.get("quoted") == "1",
        extra,
    )
    heading, path = _display_section(ctx, section)
    unit = InstructionalSection(
        envelope=env,
        document_title=None,
        section_path=path,
        section_index=section.index,
        heading=heading,
        text=text,
        sentences=tuple(segmentation.split_sentences(text)),
    )
    _finish(ctx, unit, env, records, reviews, hits)


_HAS_LETTER_RE = re.compile(r"[^\W\d_]")


def _emit_exercise(
    ctx: _Context,
    section: segmentation.Section,
    block: ParsedBlock,
    extra: Sequence[exclusions.Finding] = (),
) -> None:
    text = block.text.strip()
    lowered = text.lower()
    exercise_kind = (
        "example"
        if lowered.startswith("example")
        else "question"
        if lowered.startswith(("question", "q"))
        else "exercise"
    )
    stem, answer, answer_at = exclusions.split_answer_key(
        text, worked_example=exercise_kind == "example"
    )
    locator = provenance.block_locator(block)
    if answer is not None and not _HAS_LETTER_RE.search(stem):
        # "1. The answer is five." — nothing but a marker survives as a stem:
        # the WHOLE block is an answer key and is quarantined as one unit.
        _emit_section(
            ctx,
            section,
            block,
            extra=(
                *extra,
                exclusions.Finding(
                    "assessment_or_answer_key",
                    "answer-key-block-without-a-stem",
                    "quarantined",
                    text,
                    exclusions.TEXT_CHANNELS,
                ),
            ),
        )
        return
    lines = stem.split("\n")
    options = tuple(ln.strip() for ln in lines if _OPTION_RE.match(ln))
    env, records, reviews, hits = _emit_common(
        ctx,
        "example_exercise",
        stem,
        locator,
        section.heading,
        section.path,
        block.attrs.get("quoted") == "1",
        extra,
    )
    if answer is not None and answer_at is not None:
        # exact span of the dropped answer in the before-text: the block's
        # leading whitespace (stripped above) shifts the split offset
        lead = len(block.text) - len(block.text.lstrip())
        offset = block.char_start + lead + answer_at
        records.append(
            _exclusion(
                ctx.obj,
                ctx.derived_version_id,
                "assessment_or_answer_key",
                "answer-key-part-of-exercise-dropped",
                "dropped",
                exclusions.TEXT_CHANNELS,
                Locator(block.page, block.item_path, offset, offset + len(answer)),
                env.unit_id,
                "example_exercise",
                answer,
            )
        )
    unit = ExampleExercise(
        envelope=env,
        exercise_kind=exercise_kind,
        section_path=_display_section(ctx, section)[1],
        stem=stem,
        options=options,
        has_excluded_answer_key=answer is not None,
    )
    _finish(ctx, unit, env, records, reviews, hits)


def _emit_vocabulary(
    ctx: _Context, section: segmentation.Section, term: ParsedBlock, definition: ParsedBlock
) -> None:
    text = f"{term.text.strip()}: {definition.text.strip()}"
    locator = Locator(term.page, term.item_path, term.char_start, definition.char_end)
    env, records, reviews, hits = _emit_common(
        ctx, "vocabulary", text, locator, section.heading, section.path, False
    )
    unit = Vocabulary(
        envelope=env,
        section_path=_display_section(ctx, section)[1],
        term=term.text.strip(),
        definition=definition.text.strip(),
    )
    _finish(ctx, unit, env, records, reviews, hits)


def _emit_citation(
    ctx: _Context,
    section: segmentation.Section,
    block: ParsedBlock,
    extra: Sequence[exclusions.Finding] = (),
) -> None:
    text = block.text.strip()
    locator = provenance.block_locator(block)
    doi = _DOI_RE.search(text)
    url = _URL_RE.search(text)
    links = block.attrs.get("links", "")
    if doi:
        target_kind, target = "doi", doi.group(0)
    elif url:
        from .parsers.base import safe_reference

        target_kind, target = "url", safe_reference(url.group(0))
    elif links:
        target_kind, target = "url", links.split(" ")[0]
    elif _CODE_RE.search(text):
        target_kind, target = "standard_code", _CODE_RE.search(text).group(0)  # type: ignore[union-attr]
    else:
        target_kind, target = "unknown", ""
    env, records, reviews, hits = _emit_common(
        ctx,
        "citation",
        text,
        locator,
        section.heading,
        section.path,
        block.attrs.get("quoted") == "1",
        extra,
    )
    unit = Citation(
        envelope=env,
        section_path=_display_section(ctx, section)[1],
        citation_text=text,
        target_kind=target_kind,
        target=target,
    )
    _finish(ctx, unit, env, records, reviews, hits)


def _build_assets(
    ctx: _Context, assets: Sequence[AssetRef], status: dict[int, tuple[str, str | None]]
) -> None:
    per_page: dict[int | None, int] = {}
    for index, asset in enumerate(assets):
        per_page[asset.page] = per_page.get(asset.page, 0) + 1
        figure_index = per_page[asset.page]
        licence_status, matched = status.get(index, ("unresolved", None))
        locator = Locator(asset.page, asset.item_path, 0, 0)
        reason = f"{asset.kind}-reference:{licence_status}"
        for scope_index, (scope, label) in enumerate(ctx.scopes):
            if exclusions.scope_matches_asset(scope, asset, figure_index, ctx.base_url):
                ctx.scope_hits[scope_index] += 1
                licence_status = "card_excluded"
                reason = f"card-scope:{label}"
        alt_hits = pii.scan_text(asset.alt_text)
        alt_secrets = _secret_matches(asset.alt_text)
        kind_map = {
            "image": "embedded_image",
            "logo": "logo",
            "video": "embedded_video",
            "audio": "embedded_audio",
            "object": "embedded_object",
            "svg": "embedded_image",
        }
        channels: tuple[str, ...] = (
            ("reference_text",)
            if licence_status == "card_approved"
            and ctx.licence.classification in REFERENCE_TEXT_ADMITTED
            and "reference_text" not in ctx.object_withheld
            and not alt_hits
            and not alt_secrets
            else ("quarantine",)
        )
        content = f"{asset.kind}|{asset.reference}|{asset.alt_text}"
        env = _envelope(
            ctx,
            "embedded_asset",
            locator,
            content,
            ctx.document_language,
            QualityScore(1.0, (), quality.QUALITY_SCORER_VERSION),
            channels,
        )
        unit = EmbeddedAsset(
            envelope=env,
            asset_kind=asset.kind,
            reference=asset.reference,
            alt_text=asset.alt_text,
            licence_status=licence_status,
            matched_card_id=matched,
        )
        ctx.result.assets.append(unit)
        if alt_hits:
            patterns = sorted({h.pattern for h in alt_hits})
            ctx.result.pii_hits[env.unit_id] = alt_hits
            ctx.result.exclusions.append(
                _exclusion(
                    ctx.obj,
                    ctx.derived_version_id,
                    "personal_data",
                    "pii-patterns:" + ",".join(patterns) + ":in-asset-alt-text",
                    "quarantined",
                    exclusions.ALL_CHANNELS,
                    locator,
                    env.unit_id,
                    "embedded_asset",
                    detector=pii.DETECTOR,
                )
            )
        for name, matched in alt_secrets:
            ctx.result.exclusions.append(
                _exclusion(
                    ctx.obj,
                    ctx.derived_version_id,
                    "secret_material",
                    f"secret-pattern:{name}:in-asset-alt-text",
                    "quarantined",
                    exclusions.ALL_CHANNELS,
                    locator,
                    env.unit_id,
                    "embedded_asset",
                    matched,
                    detector=pii.DETECTOR,
                )
            )
        if licence_status != "card_approved":
            ctx.result.exclusions.append(
                _exclusion(
                    ctx.obj,
                    ctx.derived_version_id,
                    "descendant_card_ineligible"
                    if licence_status == "card_ineligible"
                    else "card_third_party_exclusion"
                    if licence_status == "card_excluded"
                    else kind_map[asset.kind],
                    reason + (f":card:{matched}" if matched else ""),
                    "quarantined",
                    exclusions.ALL_CHANNELS,
                    locator,
                    env.unit_id,
                    "embedded_asset",
                    asset.reference,
                )
            )


# ── Run ──────────────────────────────────────────────────────────────


@dataclass
class NormalizationRun:
    run_dir: Path
    derived_version_id: str
    receipt: dict[str, Any]
    reused: bool


DETECTORS: tuple[Detector, ...] = (
    boilerplate.DETECTOR,
    exclusions.DETECTOR,
    pii.DETECTOR,
    near_dedup.DETECTOR,
    language.DETECTOR,
    quality.DETECTOR,
    segmentation.DETECTOR,
    Detector("reference-graph", graph.REFERENCE_GRAPH_VERSION),
    Detector("ocr-hook", "1.0.0"),
)

OUTPUT_PATHS: dict[str, str] = {
    "training": "training/units.jsonl",
    "reference_text": "reference/text/units.jsonl",
    "reference_graph_nodes": "reference/graph/nodes.jsonl",
    "reference_graph_edges": "reference/graph/edges.jsonl",
    "quarantine": "quarantine/units.jsonl",
    "exclusions": "ledgers/exclusions.jsonl",
    "removed_spans": "ledgers/removed-spans.jsonl",
    "review_queue": "ledgers/review-queue.jsonl",
    "ocr_hooks": "ledgers/ocr-hooks.jsonl",
    "embedded_assets": "ledgers/embedded-assets.jsonl",
    "dedup_report": "ledgers/dedup-report.json",
    "pii_report": "ledgers/pii-report.json",
    "quality_report": "ledgers/quality-report.json",
}


def compute_derived_version_id(
    manifest: RawSnapshotManifest, ledger: SourceCardLedger, config: NormalizationConfig
) -> str:
    return provenance.derived_version_id(
        PIPELINE_VERSION,
        NORMALIZATION_SCHEMA_VERSION,
        parser_identities(),
        DETECTORS,
        config.digest(),
        manifest.digest(),
        ledger.digest(),
    )


def normalize_snapshot(
    snapshot_root: str | Path,
    manifest: RawSnapshotManifest,
    ledger: SourceCardLedger,
    out_root: str | Path,
    config: NormalizationConfig | None = None,
    now_iso: str | None = None,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
    signer: str = DEFAULT_SIGNER,
) -> NormalizationRun:
    """Run the pipeline over a snapshot; write one derived version.

    Idempotent: the derived-version id is a function of inputs and
    versions, so re-running lands on the same directory — reused when its
    bytes verify, refused when they differ. Raises
    :class:`NormalizationRefused` for run-level faults (invalid manifest,
    immutability violation, signing unavailable without ``allow_unsigned``,
    credential material in the receipt); object-level faults are recorded
    in the ledgers and make the run outcome ``refused`` without losing the
    objects that normalized cleanly.
    """
    cfg = config or NormalizationConfig()
    started = now_iso or _now()
    issues = manifest.validate()
    if issues:
        raise NormalizationRefused([f"snapshot-manifest:{i}" for i in issues])
    root = Path(snapshot_root)
    out = Path(out_root)
    dv = compute_derived_version_id(manifest, ledger, cfg)
    run_dir = out / dv
    receipt_path = run_dir / "run-receipt.json"
    if receipt_path.exists():
        try:
            existing = json.loads(receipt_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise NormalizationRefused(
                [f"derived-version-exists-with-invalid-receipt:{dv}:invalid-json:{exc.msg}"]
            ) from None
        problems = verify_existing_run(
            run_dir, existing, dv, manifest, ledger, cfg, keyring, allow_unsigned
        )
        if problems:
            raise NormalizationRefused(problems)
        return NormalizationRun(run_dir, dv, existing, reused=True)
    if run_dir.exists():
        raise NormalizationRefused([f"derived-version-directory-exists-without-receipt:{dv}"])

    results: list[ObjectResult] = []
    for obj in sorted(manifest.objects, key=lambda o: (o.sha256, o.object_key)):
        results.append(process_object(obj, root, ledger, cfg, started, dv))

    # near-dedup across text units (canonical order = processing order)
    candidates: list[tuple[str, str]] = []
    unit_index: dict[str, tuple[ObjectResult, int]] = {}
    for result in results:
        for i, unit in enumerate(result.units):
            env: Envelope = unit.envelope
            if env.unit_kind in DEDUP_UNIT_KINDS and set(env.channels) & {
                "training",
                "reference_text",
            }:
                candidates.append((env.unit_id, _unit_text(unit)))
                unit_index[env.unit_id] = (result, i)
    report = near_dedup.dedup_units(
        candidates, cfg.dedup_threshold, cfg.dedup_num_perm, cfg.dedup_shingle_size
    )
    duplicates = near_dedup.duplicate_map(report)
    for dup_id, info in duplicates.items():
        result, i = unit_index[dup_id]
        unit = result.units[i]
        env = unit.envelope
        channels = _final_channels(env.channels, {"training", "reference_text"})
        result.units[i] = replace(unit, envelope=replace(env, channels=channels))
        result.exclusions.append(
            _exclusion(
                _obj_of(result),
                dv,
                "near_duplicate",
                f"{info.kind}-duplicate-of:{info.kept_id}:similarity:{info.similarity}",
                "dropped",
                ("training", "reference_text"),
                env.locator,
                env.unit_id,
                env.unit_kind,
                detector=near_dedup.DETECTOR,
            )
        )

    # reference graph from admitted standards
    standards = [
        u
        for r in results
        for u in r.units
        if isinstance(u, CurriculumStandard) and "reference_graph" in u.envelope.channels
    ]
    # planted-defect guard: the graph is a consumption channel — nothing
    # outside REFERENCE_GRAPH_ADMITTED may become a node
    withholding_units = {
        e.unit_id for r in results for e in r.exclusions if e.unit_id and e.withheld_channels
    }
    for standard in standards:
        if standard.envelope.licence.classification not in REFERENCE_GRAPH_ADMITTED:
            raise NormalizationRefused(
                [
                    "invariant-violation:non-admitted-standard-routed-to-reference-graph:"
                    f"{standard.envelope.unit_id}"
                ]
            )
        # planted-defect guard: an item-level exclusion on a standard must
        # have withheld the graph too — a node republishes the text
        if standard.envelope.unit_id in withholding_units:
            raise NormalizationRefused(
                [
                    "invariant-violation:excluded-standard-routed-to-reference-graph:"
                    f"{standard.envelope.unit_id}"
                ]
            )
    nodes, edges, graph_issues = graph.build_graph(standards, dv)
    for issue in graph_issues:
        code, _, unit_ref = issue.rpartition(":")
        holder = next((r for r in results for u in r.units if u.envelope.unit_id == unit_ref), None)
        if holder is not None:
            holder.review.append(
                _review(
                    _obj_of(holder),
                    dv,
                    "duplicate_standard_code",
                    code,
                    None,
                    Detector("reference-graph", graph.REFERENCE_GRAPH_VERSION),
                )
            )

    # serialize (units that carried personal data / secrets are REDACTED first:
    # the derived zone never re-publishes what the scanner found)
    redact_ids = {
        e.unit_id
        for r in results
        for e in r.exclusions
        if e.kind in REDACTING_EXCLUSION_KINDS and e.unit_id
    }
    channel_records: dict[str, list[dict[str, Any]]] = {name: [] for name in OUTPUT_PATHS}
    for result in results:
        for raw_unit in [*result.units, *result.assets]:
            unit = _redact(raw_unit) if raw_unit.envelope.unit_id in redact_ids else raw_unit
            record = to_json(unit)
            validate_record(unit_schema_name(record), record)
            channels = unit.envelope.channels
            if "training" in channels:
                channel_records["training"].append(record)
            if "reference_text" in channels:
                channel_records["reference_text"].append(record)
            if channels == ("quarantine",):
                channel_records["quarantine"].append(record)
            if isinstance(unit, EmbeddedAsset):
                channel_records["embedded_assets"].append(record)
        ledger_rows: list[tuple[str, Sequence[Any], str]] = [
            ("exclusions", result.exclusions, "ExclusionRecord"),
            ("removed_spans", result.removed_spans, "RemovedSpan"),
            ("review_queue", result.review, "ReviewQueueRecord"),
            ("ocr_hooks", result.ocr_hooks, "OcrHookRecord"),
        ]
        for name, ledger_records, schema in ledger_rows:
            for row in ledger_records:
                record = to_json(row)
                validate_record(schema, record)
                channel_records[name].append(record)
    for node in nodes:
        record = to_json(node)
        validate_record("ReferenceGraphNode", record)
        channel_records["reference_graph_nodes"].append(record)
    for edge in edges:
        record = to_json(edge)
        validate_record("ReferenceGraphEdge", record)
        channel_records["reference_graph_edges"].append(record)
    # planted-defect guard: nothing outside TRAINING_ADMITTED in the training channel
    for record in channel_records["training"]:
        lic = record["envelope"]["licence"]
        if lic["classification"] not in TRAINING_ADMITTED or not lic["trainingEligible"]:
            raise NormalizationRefused(
                [
                    f"invariant-violation:non-training-unit-routed-to-training:{record['envelope']['unitId']}"
                ]
            )

    pii_all: dict[str, list[pii.PiiHit]] = {}
    span_pii_all: dict[str, list[pii.PiiHit]] = {}
    heading_pii_all: dict[str, list[pii.PiiHit]] = {}
    for result in results:
        pii_all.update(result.pii_hits)
        span_pii_all.update(result.span_pii_hits)
        heading_pii_all.update(result.heading_pii_hits)
    reports: dict[str, Any] = {
        "dedup_report": report.to_dict(),
        "pii_report": pii.summarize(pii_all, span_pii_all, heading_pii_all),
        "quality_report": _quality_report(results, cfg),
    }

    texts: dict[str, str] = {}
    outputs: list[OutputFile] = []
    for name, rel in OUTPUT_PATHS.items():
        if name in reports:
            text = json.dumps(reports[name], indent=2, sort_keys=True, ensure_ascii=False) + "\n"
            count = 1
        else:
            out_rows = channel_records[name]
            text = "".join(canonical_json(r) + "\n" for r in out_rows)
            count = len(out_rows)
        texts[rel] = text
        outputs.append(OutputFile(name, rel, provenance.text_sha256(text), count))

    run_issues = [
        f"object-refused:{r.summary.raw_object_key}:{';'.join(r.summary.issues)}"
        for r in results
        if r.summary.outcome == "refused"
    ]
    counts = RunCounts(
        objects=len(results),
        objects_refused=sum(1 for r in results if r.summary.outcome == "refused"),
        units=sum(len(r.units) for r in results),
        training=len(channel_records["training"]),
        reference_text=len(channel_records["reference_text"]),
        reference_graph_nodes=len(nodes),
        reference_graph_edges=len(edges),
        quarantine=len(channel_records["quarantine"]),
        exclusions=len(channel_records["exclusions"]),
        removed_spans=len(channel_records["removed_spans"]),
        review_queue=len(channel_records["review_queue"]),
        ocr_hooks=len(channel_records["ocr_hooks"]),
        exact_duplicates=report.exact_duplicates,
        near_duplicates=report.near_duplicates,
    )
    receipt = NormalizationRunReceipt(
        receipt_version=RECEIPT_VERSION,
        pipeline_version=PIPELINE_VERSION,
        schema_version=NORMALIZATION_SCHEMA_VERSION,
        derived_version_id=dv,
        snapshot_id=manifest.snapshot_id,
        snapshot_manifest_digest=manifest.digest(),
        acquisition_plan_digest=manifest.acquisition_plan_digest,
        acquisition_receipt_digest=manifest.acquisition_receipt_digest,
        source_card_ledger_digest=ledger.digest(),
        config_digest=cfg.digest(),
        parser_versions=parser_identities(),
        detector_versions=DETECTORS,
        started_at=started,
        finished_at=now_iso or _now(),
        outcome="refused" if run_issues else "completed",
        issues=tuple(run_issues),
        counts=counts,
        outputs=tuple(outputs),
        objects=tuple(r.summary for r in results),
        dedup_report_digest=report.digest(),
        normalized_by=signer,
        unsigned_allowed=allow_unsigned,
        signature=None,
    )
    payload = to_json(receipt)
    try:
        payload["signature"] = sign_document(
            {k: v for k, v in payload.items() if k != "signature"}, signer, keyring, started
        )
    except SigningRequired as exc:
        if not allow_unsigned:
            raise NormalizationRefused([f"signing-unavailable:{exc}"], payload) from None
    validate_record("NormalizationRunReceipt", payload)
    leaks = find_credential_material(payload)
    if leaks:
        raise NormalizationRefused([f"credential-material-in-receipt:{p}" for p in leaks], payload)

    # Only now does anything touch disk: a refused run leaves nothing behind.
    staging = out / f".{dv}.staging-{os.getpid()}"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    try:
        for rel, text in texts.items():
            target = staging / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text, encoding="utf-8")
        (staging / "run-receipt.json").write_text(
            json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        if run_dir.exists():
            raise NormalizationRefused(
                [f"derived-version-directory-appeared-during-run:{dv}"], payload
            )
        os.replace(staging, run_dir)
    finally:
        if staging.exists():
            shutil.rmtree(staging, ignore_errors=True)
    return NormalizationRun(run_dir, dv, payload, reused=False)


def verify_existing_run(
    run_dir: Path,
    existing: Any,
    dv: str,
    manifest: RawSnapshotManifest,
    ledger: SourceCardLedger,
    config: NormalizationConfig,
    keyring: SigningKeyring | None,
    allow_unsigned: bool,
) -> list[str]:
    """Why a derived version already on disk under ``dv`` may NOT be reused
    (empty = reuse it). A receipt is trusted only after, in this order:
    it validates against the receipt schema; its ``derivedVersionId``,
    pipeline / schema versions and the three input digests equal what THIS
    run computed; its signature verifies against the keyring (no keyring
    ⇒ ``derived-version-exists-unverifiable``, never a silent pass; no
    signature ⇒ accepted only when the receipt says ``unsignedAllowed``
    AND this run is itself ``allow_unsigned``); and every output file
    re-hashes to the signed ``outputs[]`` digest. Hand-editing the receipt
    together with an output therefore breaks the signature, not the reuse.
    """
    if not isinstance(existing, dict):
        return [f"derived-version-exists-with-invalid-receipt:{dv}:not-an-object"]
    invalid = record_issues("NormalizationRunReceipt", existing)
    if invalid:
        return [f"derived-version-exists-with-invalid-receipt:{dv}:{i}" for i in invalid[:10]]
    issues: list[str] = []
    bindings: tuple[tuple[str, str], ...] = (
        ("derivedVersionId", dv),
        ("pipelineVersion", PIPELINE_VERSION),
        ("schemaVersion", NORMALIZATION_SCHEMA_VERSION),
        ("snapshotManifestDigest", manifest.digest()),
        ("sourceCardLedgerDigest", ledger.digest()),
        ("configDigest", config.digest()),
    )
    for key, expected in bindings:
        if existing.get(key) != expected:
            issues.append(f"derived-version-exists-with-different-{key}:{dv}")
    if issues:
        return issues
    signature = existing.get("signature")
    if signature is None:
        if not (allow_unsigned and existing.get("unsignedAllowed") is True):
            issues.append(
                f"derived-version-exists-unsigned:{dv}: an unsigned derived version is reused "
                "only by a run that is itself allow_unsigned and only when its receipt records "
                "unsignedAllowed"
            )
    else:
        ring = keyring if keyring is not None else keyring_from_env()
        if ring is None:
            issues.append(
                f"derived-version-exists-unverifiable:{dv}: no AIVO_TRAINING_RECEIPT_KEY_V<N> "
                "keyring to verify the existing receipt signature"
            )
        else:
            payload = {k: v for k, v in existing.items() if k != "signature"}
            issues.extend(
                f"derived-version-exists-with-invalid-signature:{dv}:{i}"
                for i in verify_document_signature(payload, signature, ring)
            )
    if issues:
        return issues
    mismatches = provenance.verify_outputs(run_dir, existing)
    if mismatches:
        return [f"derived-version-exists-with-different-bytes:{dv}", *mismatches]
    return []


REDACTING_EXCLUSION_KINDS: tuple[str, ...] = ("personal_data", "secret_material")


def _redact(unit: Any) -> Any:
    """Blank every text field; keep envelope, locator and content digest."""
    env = replace(unit.envelope, redacted=True)
    if isinstance(unit, InstructionalSection):
        return replace(unit, envelope=env, text="", sentences=())
    if isinstance(unit, ExampleExercise):
        return replace(unit, envelope=env, stem="", options=())
    if isinstance(unit, Vocabulary):
        return replace(unit, envelope=env, term="[redacted]", definition="")
    if isinstance(unit, Citation):
        return replace(unit, envelope=env, citation_text="", target="")
    if isinstance(unit, CurriculumStandard):
        return replace(unit, envelope=env, objective_text="", notes=None, label=None)
    if isinstance(unit, EmbeddedAsset):
        return replace(unit, envelope=env, alt_text="")
    return replace(unit, envelope=env)


def _obj_of(result: ObjectResult) -> RawObject:
    s = result.summary
    return RawObject(
        s.raw_object_key,
        "",
        s.raw_object_sha256,
        s.media_type,
        s.source_card_id,
        s.source_card_version,
        s.authority_id,
        s.authority_version,
    )


def _unit_text(unit: Any) -> str:
    if isinstance(unit, InstructionalSection):
        return unit.text
    if isinstance(unit, ExampleExercise):
        return unit.stem
    if isinstance(unit, Vocabulary):
        return f"{unit.term}: {unit.definition}"
    if isinstance(unit, Citation):
        return unit.citation_text
    if isinstance(unit, CurriculumStandard):
        return unit.objective_text
    return ""


def _quality_report(results: Sequence[ObjectResult], cfg: NormalizationConfig) -> dict[str, Any]:
    scores: list[float] = []
    flags: dict[str, int] = {}
    below = 0
    for result in results:
        for unit in result.units:
            score: QualityScore = unit.envelope.quality
            scores.append(score.score)
            if score.score < cfg.min_training_quality:
                below += 1
            for flag in score.flags:
                flags[flag] = flags.get(flag, 0) + 1
    return {
        "scorer": {"name": quality.DETECTOR.name, "version": quality.DETECTOR.version},
        "minTrainingQuality": cfg.min_training_quality,
        "units": len(scores),
        "belowThreshold": below,
        "meanScore": round(sum(scores) / len(scores), 4) if scores else None,
        "minScore": min(scores) if scores else None,
        "flags": dict(sorted(flags.items())),
    }
