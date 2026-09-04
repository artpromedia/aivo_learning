"""Versioned normalized-record schemas (CC-25).

Every normalized unit — curriculum standard, instructional section,
example/exercise, vocabulary entry, citation, embedded asset — carries the
same provenance ENVELOPE: raw-object digest + object key, source-card id +
version, authority id + version, page/locator, language detection, the
licence decision inherited from the source-card chain (never widened
here), parser name + version, pipeline version, before/after
normalization hashes and the derived-version id. The envelope is what
makes "which approved bytes produced this record, and where in them" an
answerable question from the record alone.

The JSON Schemas are GENERATED from the dataclasses below, restricted to
the Draft-7 subset that the fail-closed evaluator in
``aivo_ml.corpus.source_cards.schema_issues`` implements (it refuses any
keyword it does not know, so the generator never emits one). They are
committed under ``schemas/`` next to this module; ``test_normalize_schemas``
refuses drift between generator and committed files, and the pipeline
validates every record against its schema before writing it.

Stdlib-only.
"""

from __future__ import annotations

import dataclasses
import hashlib
import json
import re
import types
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Union, get_args, get_origin, get_type_hints

from aivo_ml.corpus.source_cards import (
    SOURCE_CARD_CLASSIFICATIONS,
    SOURCE_CARD_STATES,
    schema_issues,
)

# ── Versions ─────────────────────────────────────────────────────────

#: Bumped when a record's meaning or shape changes. Part of every record.
#: 1.2.0 — ``RemovedSpan.redacted`` (a removed boilerplate span that
#: carried personal data or secret material keeps its digest but not its
#: bytes), exclusion / review kind ``card_exclusion_scope_unmatched``.
NORMALIZATION_SCHEMA_VERSION = "1.2.0"
#: Bumped when the pipeline's behaviour changes in a way that should
#: produce a NEW derived version from the same inputs.
#: 1.2.0 — removed spans, asset alt text and section headings are PII /
#: secret scanned; item-level findings withhold the reference graph for
#: standards (label and notes scanned too); a card scope that matches no
#: unit or asset blocks training and locates no descendant; table-form
#: answer keys; nested blockquote passages.
#: 1.3.0 — a descendant card is linked to a card scope only one-to-one
#: (never "every descendant sharing the scope's licence identifier"); an
#: existing derived version is reused only after its receipt validates,
#: binds to the same inputs and versions, carries a verifiable signature
#: (or was written unsigned under the same explicit posture) and its
#: outputs re-hash; config overrides are typed and range-checked.
PIPELINE_VERSION = "1.3.0"

# ── Closed vocabularies ──────────────────────────────────────────────

UNIT_KINDS: tuple[str, ...] = (
    "curriculum_standard",
    "instructional_section",
    "example_exercise",
    "vocabulary",
    "citation",
    "embedded_asset",
)
#: Unit kinds whose payload is TEXT and may therefore reach a text channel.
TEXT_UNIT_KINDS: tuple[str, ...] = (
    "curriculum_standard",
    "instructional_section",
    "example_exercise",
    "vocabulary",
    "citation",
)
CHANNELS: tuple[str, ...] = ("training", "reference_text", "reference_graph", "quarantine")
DISPOSITIONS: tuple[str, ...] = ("dropped", "quarantined", "review_queue", "noted")
EXCLUSION_KINDS: tuple[str, ...] = (
    "embedded_image",
    "embedded_video",
    "embedded_audio",
    "embedded_object",
    "logo",
    "trademark",
    "external_passage",
    "assessment_or_answer_key",
    "teacher_only",
    "personal_data",
    "secret_material",
    "separately_licensed_component",
    "card_third_party_exclusion",
    "card_exclusion_scope_unparseable",
    "card_exclusion_scope_unmatched",
    "descendant_card_ineligible",
    "descendant_card_unlocatable",
    "raw_digest_mismatch",
    "card_binding_mismatch",
    "source_card_missing",
    "unsupported_media_type",
    "parse_refused",
    "object_too_large",
    "low_quality",
    "near_duplicate",
    "licence_decision_forbids_training",
    "licence_decision_forbids_reference_text",
    "licence_decision_forbids_reference_graph",
    "evaluation_only_text_withheld",
    "undecided_or_revoked",
    "ocr_required",
)
REMOVED_SPAN_KINDS: tuple[str, ...] = (
    "navigation",
    "cookie_banner",
    "site_chrome",
    "licence_boilerplate",
    "project_boilerplate",
    "running_header",
    "running_footer",
    "page_number",
    "ocr_noise",
    "scraper_artifact",
)
OCR_DISPOSITIONS: tuple[str, ...] = ("not_run", "accepted", "review_queue")
REVIEW_KINDS: tuple[str, ...] = (
    "ocr_required",
    "ocr_low_confidence",
    "structurally_important_low_quality",
    "indirect_identifier_pattern",
    "language_mismatch",
    "descendant_card_unlocatable",
    "card_exclusion_scope_unparseable",
    "card_exclusion_scope_unmatched",
    "duplicate_standard_code",
    "parse_warning",
)
ASSET_KINDS: tuple[str, ...] = ("image", "video", "audio", "object", "logo", "svg")
ASSET_LICENCE_STATUSES: tuple[str, ...] = (
    "card_approved",
    "card_excluded",
    "card_ineligible",
    "unresolved",
)
GRAPH_NODE_KINDS: tuple[str, ...] = ("standard",)
GRAPH_EDGE_KINDS: tuple[str, ...] = ("parent_of", "cross_reference")
RUN_OUTCOMES: tuple[str, ...] = ("completed", "refused")
EXERCISE_KINDS: tuple[str, ...] = ("exercise", "example", "question")
CITATION_TARGET_KINDS: tuple[str, ...] = ("url", "doi", "standard_code", "unknown")

_SHA256_PATTERN = "^[0-9a-f]{64}$"
_DIGEST_PATTERN = "^sha256:[0-9a-f]{64}$"
_UNIT_ID_PATTERN = "^nu-[0-9a-f]{24}$"
_DERIVED_VERSION_PATTERN = "^dv-[0-9a-f]{32}$"
_RFC3339_PATTERN = r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
_SEMVER_PATTERN = r"^\d+\.\d+\.\d+"


def _enum(values: tuple[str, ...], nullable: bool = False) -> dict[str, Any]:
    return {"enum": tuple(values) + ((None,) if nullable else ())}


def _pattern(pattern: str) -> dict[str, Any]:
    return {"pattern": pattern}


# ── Envelope ─────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Locator:
    """Where in the raw object a unit came from.

    ``char_start``/``char_end`` are offsets into the parser's NFC document
    text (``ParsedDocument`` blocks joined by two newlines) BEFORE
    boilerplate removal, so a locator stays valid whatever was removed
    afterwards; ``item_path`` is the parser's structural address (JSON
    pointer, XPath-like path, ``row:N``, HTML element path, ``line:N-M``,
    ``page:N/...``).
    """

    page: int | None = field(metadata={"minimum": 1})
    item_path: str
    char_start: int = field(metadata={"minimum": 0})
    char_end: int = field(metadata={"minimum": 0})


@dataclass(frozen=True)
class LanguageDetection:
    declared: str | None
    detected: str
    script: str
    method: str
    confidence: float = field(metadata={"minimum": 0, "maximum": 1})
    mismatch: bool


@dataclass(frozen=True)
class LicenceDecision:
    """The card chain's decision, restated on the unit. Never widened."""

    classification: str | None = field(metadata=_enum(SOURCE_CARD_CLASSIFICATIONS, nullable=True))
    registry_state: str = field(metadata=_enum(SOURCE_CARD_STATES))
    training_eligible: bool
    revoked: bool
    licence_identifier: str
    model_training: str
    commercial_use: str
    redistribution: str
    attribution: str
    share_alike: str
    no_derivatives: str
    trademark_restrictions: str
    personal_data: str
    child_data: str
    attribution_text: str | None
    chain: tuple[str, ...]
    blockers: tuple[str, ...]


@dataclass(frozen=True)
class ParserIdentity:
    name: str
    version: str


@dataclass(frozen=True)
class NormalizationTrace:
    unicode_form: str = field(metadata=_enum(("NFC",)))
    before_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    after_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    removed_span_count: int = field(metadata={"minimum": 0})
    removed_spans_digest: str = field(metadata=_pattern(_DIGEST_PATTERN))


@dataclass(frozen=True)
class QualityScore:
    score: float = field(metadata={"minimum": 0, "maximum": 1})
    flags: tuple[str, ...]
    scorer_version: str


@dataclass(frozen=True)
class Envelope:
    """Provenance every normalized unit carries."""

    unit_id: str = field(metadata=_pattern(_UNIT_ID_PATTERN))
    unit_kind: str = field(metadata=_enum(UNIT_KINDS))
    schema_version: str = field(metadata=_pattern(_SEMVER_PATTERN))
    pipeline_version: str = field(metadata=_pattern(_SEMVER_PATTERN))
    derived_version_id: str = field(metadata=_pattern(_DERIVED_VERSION_PATTERN))
    raw_object_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    raw_object_key: str = field(metadata={"minLength": 1})
    source_card_id: str = field(metadata={"minLength": 3})
    source_card_version: str = field(metadata={"minLength": 1})
    authority_id: str = field(metadata={"minLength": 1})
    authority_version: str = field(metadata={"minLength": 1})
    locator: Locator
    language: LanguageDetection
    licence: LicenceDecision
    parser: ParserIdentity
    normalization: NormalizationTrace
    quality: QualityScore
    content_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    channels: tuple[str, ...] = field(metadata={"items": _enum(CHANNELS), "minItems": 1})
    #: True when the text fields were blanked before writing because the
    #: unit carried personal data or secret material; the locator still
    #: names the raw bytes for a reviewer.
    redacted: bool


# ── Units ────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class CrossReference:
    """An OFFICIAL cross-reference stated by the source. Never generated."""

    target_code: str = field(metadata={"minLength": 1})
    target_authority_id: str | None
    relation: str
    note: str | None


@dataclass(frozen=True)
class CurriculumStandard:
    envelope: Envelope
    code: str = field(metadata={"minLength": 1})
    label: str | None
    hierarchy_path: tuple[str, ...] = field(metadata={"minItems": 1})
    parent_code: str | None
    grade_or_phase: str | None
    subject_or_domain: str | None
    strand: str | None
    objective_text: str
    notes: str | None
    effective_from: str | None
    effective_until: str | None
    cross_references: tuple[CrossReference, ...]


@dataclass(frozen=True)
class Sentence:
    text: str
    char_start: int = field(metadata={"minimum": 0})
    char_end: int = field(metadata={"minimum": 0})


@dataclass(frozen=True)
class InstructionalSection:
    envelope: Envelope
    document_title: str | None
    section_path: tuple[str, ...]
    section_index: int = field(metadata={"minimum": 0})
    heading: str | None
    text: str
    sentences: tuple[Sentence, ...]


@dataclass(frozen=True)
class ExampleExercise:
    envelope: Envelope
    exercise_kind: str = field(metadata=_enum(EXERCISE_KINDS))
    section_path: tuple[str, ...]
    stem: str
    options: tuple[str, ...]
    has_excluded_answer_key: bool


@dataclass(frozen=True)
class Vocabulary:
    envelope: Envelope
    section_path: tuple[str, ...]
    term: str = field(metadata={"minLength": 1})
    definition: str


@dataclass(frozen=True)
class Citation:
    envelope: Envelope
    section_path: tuple[str, ...]
    citation_text: str
    target_kind: str = field(metadata=_enum(CITATION_TARGET_KINDS))
    target: str


@dataclass(frozen=True)
class EmbeddedAsset:
    envelope: Envelope
    asset_kind: str = field(metadata=_enum(ASSET_KINDS))
    #: scheme://host/path only — query strings and fragments are dropped at
    #: parse time so a signed URL can never be recorded.
    reference: str
    alt_text: str
    licence_status: str = field(metadata=_enum(ASSET_LICENCE_STATUSES))
    matched_card_id: str | None


# ── Ledgers ──────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Detector:
    name: str
    version: str


@dataclass(frozen=True)
class ExclusionRecord:
    exclusion_id: str = field(metadata=_pattern("^nx-[0-9a-f]{24}$"))
    kind: str = field(metadata=_enum(EXCLUSION_KINDS))
    reason: str = field(metadata={"minLength": 1})
    disposition: str = field(metadata=_enum(DISPOSITIONS))
    raw_object_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    raw_object_key: str
    source_card_id: str
    source_card_version: str
    locator: Locator | None
    unit_id: str | None
    unit_kind: str | None = field(metadata=_enum(UNIT_KINDS, nullable=True))
    #: Masked (``mask_excerpt``) — an exclusion record must not re-publish
    #: what it excluded.
    masked_excerpt: str = field(metadata={"maxLength": 40})
    detector: Detector
    withheld_channels: tuple[str, ...] = field(metadata={"items": _enum(CHANNELS)})
    pipeline_version: str
    derived_version_id: str = field(metadata=_pattern(_DERIVED_VERSION_PATTERN))


@dataclass(frozen=True)
class RemovedSpan:
    """One reversible boilerplate removal (offsets in the BEFORE text)."""

    span_id: str = field(metadata=_pattern("^ns-[0-9a-f]{24}$"))
    kind: str = field(metadata=_enum(REMOVED_SPAN_KINDS))
    detector: Detector
    raw_object_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    raw_object_key: str
    source_card_id: str
    source_card_version: str
    page: int | None
    item_path: str
    char_start: int = field(metadata={"minimum": 0})
    char_end: int = field(metadata={"minimum": 0})
    removed_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    #: Kept so the before-text is reconstructible byte for byte
    #: (``boilerplate.restore``). Derived-zone data, never a training input.
    #: EMPTY when ``redacted`` — the span carried personal data or secret
    #: material and the derived zone must not re-publish it; the locator and
    #: ``removed_sha256`` still name the exact raw bytes, so a reviewer with
    #: raw-zone access can re-derive (and verify) the span, but
    #: ``boilerplate.restore`` is unavailable from the ledger alone.
    removed_text: str
    redacted: bool
    pipeline_version: str
    derived_version_id: str = field(metadata=_pattern(_DERIVED_VERSION_PATTERN))


@dataclass(frozen=True)
class OcrHookRecord:
    """The OCR hook interface. No OCR engine ships here: a page that needs
    one is recorded with ``detector="none"`` and routed to the review
    queue; a future engine fills detector/version/confidence and the
    pipeline routes anything below ``min_ocr_confidence`` the same way."""

    raw_object_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    raw_object_key: str
    source_card_id: str
    source_card_version: str
    page: int | None
    detector: str
    detector_version: str | None
    confidence: float | None
    disposition: str = field(metadata=_enum(OCR_DISPOSITIONS))
    structurally_important: bool
    reason: str


@dataclass(frozen=True)
class ReviewQueueRecord:
    review_id: str = field(metadata=_pattern("^nr-[0-9a-f]{24}$"))
    kind: str = field(metadata=_enum(REVIEW_KINDS))
    reason: str
    raw_object_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    raw_object_key: str
    source_card_id: str
    source_card_version: str
    locator: Locator | None
    detector: Detector
    pipeline_version: str
    derived_version_id: str = field(metadata=_pattern(_DERIVED_VERSION_PATTERN))


@dataclass(frozen=True)
class ReferenceGraphNode:
    node_id: str = field(metadata={"minLength": 1})
    node_kind: str = field(metadata=_enum(GRAPH_NODE_KINDS))
    authority_id: str
    authority_version: str
    code: str
    label: str | None
    hierarchy_path: tuple[str, ...]
    grade_or_phase: str | None
    subject_or_domain: str | None
    strand: str | None
    objective_text: str
    notes: str | None
    effective_from: str | None
    effective_until: str | None
    unit_id: str = field(metadata=_pattern(_UNIT_ID_PATTERN))
    source_card_id: str
    source_card_version: str
    raw_object_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    locator: Locator
    licence_classification: str | None = field(
        metadata=_enum(SOURCE_CARD_CLASSIFICATIONS, nullable=True)
    )
    language: str
    pipeline_version: str
    derived_version_id: str = field(metadata=_pattern(_DERIVED_VERSION_PATTERN))


@dataclass(frozen=True)
class ReferenceGraphEdge:
    edge_id: str = field(metadata=_pattern("^ne-[0-9a-f]{24}$"))
    edge_kind: str = field(metadata=_enum(GRAPH_EDGE_KINDS))
    from_node_id: str
    to_node_id: str
    #: Always true: edges are stated by the source, never inferred.
    official: bool
    relation: str
    note: str | None
    evidence_unit_id: str = field(metadata=_pattern(_UNIT_ID_PATTERN))
    derived_version_id: str = field(metadata=_pattern(_DERIVED_VERSION_PATTERN))


# ── Run receipt ──────────────────────────────────────────────────────


@dataclass(frozen=True)
class OutputFile:
    name: str
    path: str
    sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    records: int = field(metadata={"minimum": 0})


@dataclass(frozen=True)
class ObjectSummary:
    raw_object_key: str
    raw_object_sha256: str = field(metadata=_pattern(_SHA256_PATTERN))
    media_type: str
    source_card_id: str
    source_card_version: str
    authority_id: str
    authority_version: str
    classification: str | None = field(metadata=_enum(SOURCE_CARD_CLASSIFICATIONS, nullable=True))
    registry_state: str
    training_eligible: bool
    parser: ParserIdentity | None
    outcome: str = field(metadata=_enum(("normalized", "refused")))
    issues: tuple[str, ...]
    units: int = field(metadata={"minimum": 0})
    exclusions: int = field(metadata={"minimum": 0})
    removed_spans: int = field(metadata={"minimum": 0})
    excluded_source_ids: tuple[str, ...]
    document_before_sha256: str | None
    document_after_sha256: str | None
    language: LanguageDetection | None


@dataclass(frozen=True)
class RunCounts:
    objects: int
    objects_refused: int
    units: int
    training: int
    reference_text: int
    reference_graph_nodes: int
    reference_graph_edges: int
    quarantine: int
    exclusions: int
    removed_spans: int
    review_queue: int
    ocr_hooks: int
    exact_duplicates: int
    near_duplicates: int


@dataclass(frozen=True)
class NormalizationRunReceipt:
    receipt_version: str
    pipeline_version: str
    schema_version: str
    derived_version_id: str = field(metadata=_pattern(_DERIVED_VERSION_PATTERN))
    snapshot_id: str
    snapshot_manifest_digest: str = field(metadata=_pattern(_DIGEST_PATTERN))
    acquisition_plan_digest: str | None
    acquisition_receipt_digest: str | None
    source_card_ledger_digest: str = field(metadata=_pattern(_DIGEST_PATTERN))
    config_digest: str = field(metadata=_pattern(_DIGEST_PATTERN))
    parser_versions: tuple[ParserIdentity, ...]
    detector_versions: tuple[Detector, ...]
    started_at: str = field(metadata=_pattern(_RFC3339_PATTERN))
    finished_at: str = field(metadata=_pattern(_RFC3339_PATTERN))
    outcome: str = field(metadata=_enum(RUN_OUTCOMES))
    issues: tuple[str, ...]
    counts: RunCounts
    outputs: tuple[OutputFile, ...]
    objects: tuple[ObjectSummary, ...]
    dedup_report_digest: str = field(metadata=_pattern(_DIGEST_PATTERN))
    normalized_by: str
    unsigned_allowed: bool
    signature: dict[str, Any] | None


# ── Serialization ────────────────────────────────────────────────────

_CAMEL_RE = re.compile(r"_([a-z0-9])")


def camel(name: str) -> str:
    return _CAMEL_RE.sub(lambda m: m.group(1).upper(), name)


def to_json(value: Any) -> Any:
    """Dataclass → JSON-able dict with camelCase keys (recursively)."""
    if dataclasses.is_dataclass(value) and not isinstance(value, type):
        return {camel(f.name): to_json(getattr(value, f.name)) for f in dataclasses.fields(value)}
    if isinstance(value, (list, tuple)):
        return [to_json(v) for v in value]
    if isinstance(value, dict):
        return {str(k): to_json(v) for k, v in value.items()}
    return value


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


# ── JSON Schema generation (Draft-7 subset) ──────────────────────────

ROOT_SCHEMAS: dict[str, type] = {
    "CurriculumStandard": CurriculumStandard,
    "InstructionalSection": InstructionalSection,
    "ExampleExercise": ExampleExercise,
    "Vocabulary": Vocabulary,
    "Citation": Citation,
    "EmbeddedAsset": EmbeddedAsset,
    "ExclusionRecord": ExclusionRecord,
    "RemovedSpan": RemovedSpan,
    "OcrHookRecord": OcrHookRecord,
    "ReviewQueueRecord": ReviewQueueRecord,
    "ReferenceGraphNode": ReferenceGraphNode,
    "ReferenceGraphEdge": ReferenceGraphEdge,
    "NormalizationRunReceipt": NormalizationRunReceipt,
}

UNIT_KIND_TO_SCHEMA: dict[str, str] = {
    "curriculum_standard": "CurriculumStandard",
    "instructional_section": "InstructionalSection",
    "example_exercise": "ExampleExercise",
    "vocabulary": "Vocabulary",
    "citation": "Citation",
    "embedded_asset": "EmbeddedAsset",
}

SCHEMA_DIR = Path(__file__).resolve().parent / "schemas"

_SIMPLE: dict[Any, str] = {str: "string", int: "integer", float: "number", bool: "boolean"}


def _type_schema(tp: Any, definitions: dict[str, Any]) -> dict[str, Any]:
    if tp is Any:
        return {}
    if tp is type(None):
        return {"type": "null"}
    if tp in _SIMPLE:
        return {"type": _SIMPLE[tp]}
    origin = get_origin(tp)
    args = get_args(tp)
    if origin is Union or origin is types.UnionType:
        branches = [_type_schema(a, definitions) for a in args]
        if all(set(b) == {"type"} and isinstance(b["type"], str) for b in branches):
            return {"type": [b["type"] for b in branches]}
        return {"anyOf": branches}
    if origin in (tuple, list):
        item = args[0] if args else Any
        return {"type": "array", "items": _type_schema(item, definitions)}
    if origin is dict:
        return {"type": "object", "additionalProperties": _type_schema(args[1], definitions)}
    if dataclasses.is_dataclass(tp) and isinstance(tp, type):
        name = tp.__name__
        if name not in definitions:
            definitions[name] = {}  # placeholder breaks recursion
            definitions[name] = _dataclass_schema(tp, definitions)
        return {"$ref": f"#/definitions/{name}"}
    raise TypeError(f"unsupported annotation for schema generation: {tp!r}")


def _dataclass_schema(cls: type, definitions: dict[str, Any]) -> dict[str, Any]:
    hints = get_type_hints(cls)
    properties: dict[str, Any] = {}
    for f in dataclasses.fields(cls):
        prop = _type_schema(hints[f.name], definitions)
        meta = dict(f.metadata)
        if "enum" in meta:
            values = list(meta.pop("enum"))
            if "anyOf" in prop:
                prop = {"type": [b["type"] for b in prop["anyOf"]]}
            prop["enum"] = values
        if "items" in meta:
            prop["items"] = {**prop.get("items", {}), **_materialize(meta.pop("items"))}
        prop.update(meta)
        properties[camel(f.name)] = prop
    return {
        "type": "object",
        "properties": properties,
        "required": [camel(f.name) for f in dataclasses.fields(cls)],
        "additionalProperties": False,
    }


def _materialize(meta: dict[str, Any]) -> dict[str, Any]:
    out = dict(meta)
    if "enum" in out:
        out["enum"] = list(out["enum"])
    return out


def generate_schema(name: str) -> dict[str, Any]:
    """The JSON Schema document for one root record type."""
    cls = ROOT_SCHEMAS[name]
    definitions: dict[str, Any] = {}
    body = _dataclass_schema(cls, definitions)
    doc: dict[str, Any] = {
        "$schema": "http://json-schema.org/draft-07/schema#",
        "$id": f"aivo:normalize:{name}:{NORMALIZATION_SCHEMA_VERSION}",
        "contractVersion": NORMALIZATION_SCHEMA_VERSION,
        "description": f"AIVO normalized-record schema {name} (CC-25), generated from "
        "aivo_ml.corpus.normalize.schemas; do not edit by hand.",
        **body,
    }
    if definitions:
        doc["definitions"] = dict(sorted(definitions.items()))
    return doc


def generate_all_schemas() -> dict[str, dict[str, Any]]:
    return {name: generate_schema(name) for name in ROOT_SCHEMAS}


def schema_file_text(doc: dict[str, Any]) -> str:
    return json.dumps(doc, indent=2, sort_keys=True) + "\n"


def write_schemas(out_dir: str | Path | None = None) -> list[Path]:
    target = Path(out_dir) if out_dir is not None else SCHEMA_DIR
    target.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for name, doc in generate_all_schemas().items():
        path = target / f"{name}.schema.json"
        path.write_text(schema_file_text(doc), encoding="utf-8")
        written.append(path)
    return written


def committed_schema_drift(schema_dir: str | Path | None = None) -> list[str]:
    """Issue list: every committed schema file that differs from the generator."""
    target = Path(schema_dir) if schema_dir is not None else SCHEMA_DIR
    issues: list[str] = []
    for name, doc in generate_all_schemas().items():
        path = target / f"{name}.schema.json"
        if not path.exists():
            issues.append(f"{path.name}:missing")
            continue
        if path.read_text(encoding="utf-8") != schema_file_text(doc):
            issues.append(f"{path.name}:drift")
    return issues


_SCHEMA_CACHE: dict[str, dict[str, Any]] = {}


def load_schema(name: str) -> dict[str, Any]:
    """The generated schema (in-process; identical to the committed file)."""
    if name not in _SCHEMA_CACHE:
        _SCHEMA_CACHE[name] = generate_schema(name)
    return _SCHEMA_CACHE[name]


def record_issues(name: str, record: dict[str, Any]) -> list[str]:
    """Every violation of the named schema by a serialized record."""
    return schema_issues(load_schema(name), record)


def validate_record(name: str, record: dict[str, Any]) -> None:
    issues = record_issues(name, record)
    if issues:
        raise ValueError(f"{name} record invalid: " + "; ".join(issues[:10]))


def unit_schema_name(record: dict[str, Any]) -> str:
    kind = str((record.get("envelope") or {}).get("unitKind"))
    if kind not in UNIT_KIND_TO_SCHEMA:
        raise ValueError(f"unknown unit kind {kind!r}")
    return UNIT_KIND_TO_SCHEMA[kind]
