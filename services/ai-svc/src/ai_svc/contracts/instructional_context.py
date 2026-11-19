"""Python twin of the ``SubjectInstructionalContext`` wire contract
(@aivo/aivo-intelligence-contracts src/instructional-context.ts, generated
schemas/SubjectInstructionalContext.schema.json).

ai-svc computes NO grade in Python (four-area Discovery P04, contract §2.5):
the TypeScript resolver in @aivo/pedagogy produces the context and its
fingerprint; this service receives it on the request body, validates it, and
derives the readability level, routing band and prompt block from it. This
module restates the wire shape as pydantic models (``extra="forbid"``,
camelCase, band Literals so a fractional band is rejected structurally) plus
the cross-field rules a structural schema cannot express, so
tests/test_instructional_context_contract_parity.py can pin every golden
``cases[].context`` accepted and every ``rejectCases[].context`` rejected with
exactly its ``rule`` — the ADR 0042 twin pattern, with the shared golden
corpus as the reference.

Field names are the wire JSON exactly (no alias layer). The vocabularies are
explicit tuples so the parity test can diff them against the generated schema
enums.
"""
from __future__ import annotations

import hashlib
import json
import re
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

# ---------------------------------------------------------------------------
# Closed vocabularies — restated from the TypeScript source of truth.
# ---------------------------------------------------------------------------

CONTRACT_VERSION = "instructional-context/1"

OPERATIONAL_GRADE_BANDS: tuple[str, ...] = (
    "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12",
)

INSTRUCTIONAL_ACADEMIC_STATES: tuple[str, ...] = (
    "measured", "provisional", "legacy_uncalibrated", "not_assessed", "not_applicable",
)

MEASUREMENT_CLAIM_KINDS: tuple[str, ...] = (
    "point", "range", "policy_band", "legacy_uncalibrated", "unmeasured",
)

EVIDENCE_SUFFICIENCY_LEVELS: tuple[str, ...] = (
    "sufficient", "provisional", "insufficient", "not_assessed",
)

DELIVERY_BAND_SOURCES: tuple[str, ...] = (
    "subject_placement", "ela_evidenced_minimum", "aggregate_policy",
    "enrolled_grade_policy", "none",
)

NON_ACADEMIC_CONTEXT_STATES: tuple[str, ...] = ("evidenced", "reported", "not_assessed")

ACCESS_PLAN_RESPONSE_MODES: tuple[str, ...] = (
    "typing", "speech", "touch", "switch", "eye_gaze", "aac", "partner_assisted",
)

ACCESS_SUPPORT_LEVELS: tuple[str, ...] = ("none", "light", "moderate", "high")
ACCESS_STEP_SIZES: tuple[str, ...] = ("micro", "small", "standard")
ACCESS_HINT_POLICIES: tuple[str, ...] = ("immediate", "after_first_error", "on_request")
ACCESS_BREAK_POLICIES: tuple[str, ...] = ("frequent", "standard", "minimal")
ACCESS_SCAFFOLD_TIERS: tuple[str, ...] = ("high", "moderate", "light", "independent")

DISCOVERY_AREA_KEYS: tuple[str, ...] = ("math", "ela", "speech", "sel")
ELA_SUBDOMAIN_KEYS: tuple[str, ...] = ("reading", "writing")
DISCOVERY_SECTION_KEYS: tuple[str, ...] = ("math", "ela.reading", "ela.writing", "speech", "sel")

INSTRUCTIONAL_CONTEXT_ISSUE_CODES: tuple[str, ...] = (
    "revision_pin_mismatch",
    "subject_area_mismatch",
    "subject_request_mismatch",
    "academic_on_non_academic_area",
    "academic_missing_on_academic_area",
    "academic_state_inconsistent",
    "delivery_band_source_mismatch",
    "access_plan_mismatch",
    "non_academic_section_fabricated",
    "missing_evidence_not_canonical",
    "missing_evidence_inconsistent",
    "fingerprint_mismatch",
)

# ---------------------------------------------------------------------------
# Subject vocabulary — restated from vocabulary.ts + discovery.ts so the twin
# can enforce subject_request_mismatch (a recognized request must resolve to
# exactly the context's subject/area/subdomain).
# ---------------------------------------------------------------------------

_SUBJECT_IDS: frozenset[str] = frozenset({
    "math", "reading", "writing", "science", "social-studies", "coding", "speech",
    "social", "geography", "music", "physical-education", "world-languages",
    "engineering", "executive-function", "life", "art",
})

_LEGACY_SUBJECT_ALIASES: dict[str, str] = {
    "ela": "reading",
    "english": "reading",
    "sel": "social",
    "social_studies": "social-studies",
    "life-skills": "life",
    "life_skills": "life",
    "executive_function": "executive-function",
    "pe_health": "physical-education",
    "pe": "physical-education",
    "world_languages": "world-languages",
    "stem_engineering": "engineering",
    "creative_arts": "art",
    "mathematics": "math",
    # The stored Sage umbrella label (vocabulary.ts LEGACY_SUBJECT_ALIASES).
    # `resolve_discovery_subject` still reads it as the ELA umbrella first;
    # this entry keeps `_canonicalize_subject` identical to the TypeScript
    # `canonicalizeSubject`, which the teaching-contract twin depends on.
    "reading & writing": "reading",
    "reading and writing": "reading",
}

_ELA_UMBRELLA_SPELLINGS: frozenset[str] = frozenset({
    "ela", "english", "english language arts", "language arts", "reading & writing",
})

_DISCOVERY_SUBJECT_SPELLINGS: dict[str, str] = {
    "social emotional": "social",
    "social emotional learning": "social",
    "speech & language": "speech",
    "speech & language therapy": "speech",
    "speech language": "speech",
    "speech language therapy": "speech",
    "history & social studies": "social-studies",
}

_AREA_BY_SUBJECT: dict[str, dict[str, str | None]] = {
    "math": {"area": "math", "subdomain": None},
    "reading": {"area": "ela", "subdomain": "reading"},
    "writing": {"area": "ela", "subdomain": "writing"},
    "speech": {"area": "speech", "subdomain": None},
    "social": {"area": "sel", "subdomain": None},
}


def _canonicalize_subject(raw: str | None) -> str | None:
    if raw is None:
        return None
    trimmed = raw.strip().lower()
    if not trimmed:
        return None
    if trimmed in _SUBJECT_IDS:
        return trimmed
    return _LEGACY_SUBJECT_ALIASES.get(trimmed) or _LEGACY_SUBJECT_ALIASES.get(
        re.sub(r"-+", "_", trimmed)
    )


def _normalize_spelling(raw: str) -> str:
    text = raw.strip().lower()
    text = re.sub(r"[_-]+", " ", text)
    text = re.sub(r"\s+and\s+", " & ", text)
    return re.sub(r"\s+", " ", text)


def resolve_discovery_subject(subject: str | None) -> dict[str, Any]:
    """Python port of contracts ``resolveDiscoverySubject`` (pinned by the
    golden ``subjectResolutions``)."""
    unrecognized = {"recognized": False, "canonical": None, "umbrella": False,
                    "area": None, "subdomain": None}
    if subject is None:
        return unrecognized
    normalized = _normalize_spelling(subject)
    if not normalized:
        return unrecognized
    if normalized in _ELA_UMBRELLA_SPELLINGS:
        return {"recognized": True, "canonical": None, "umbrella": True,
                "area": "ela", "subdomain": None}
    canonical = (
        _DISCOVERY_SUBJECT_SPELLINGS.get(normalized)
        or _canonicalize_subject(subject)
        or _canonicalize_subject(normalized.replace(" ", "-"))
    )
    if canonical is None:
        return unrecognized
    assignment = _AREA_BY_SUBJECT.get(canonical)
    return {
        "recognized": True,
        "canonical": canonical,
        "umbrella": False,
        "area": assignment["area"] if assignment else None,
        "subdomain": assignment["subdomain"] if assignment else None,
    }


# ---------------------------------------------------------------------------
# Fingerprint — identical bytes to the TypeScript resolver.
# ---------------------------------------------------------------------------

def compute_fingerprint(context: dict[str, Any]) -> str:
    """``sha256:<hex>`` over canonical JSON of the context WITHOUT
    ``fingerprint`` (sorted keys, no whitespace, UTF-8, non-ASCII unescaped,
    integral numbers as ints) — the exact TypeScript formula."""
    body = {k: v for k, v in context.items() if k != "fingerprint"}
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------------------
# Pydantic models — extra="forbid", band Literals reject fractional bands.
# ---------------------------------------------------------------------------

GradeBand = Literal["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class InstructionalClassObjective(_Model):
    enrolledGrade: GradeBand | None
    targetCurriculumGrade: GradeBand | None
    curriculumFramework: str | None


class InstructionalAcademicContext(_Model):
    state: Literal["measured", "provisional", "legacy_uncalibrated", "not_assessed", "not_applicable"]
    independentBand: GradeBand | None
    supportedBand: GradeBand | None
    instructionalBand: GradeBand | None
    claimKind: Literal["point", "range", "policy_band", "legacy_uncalibrated", "unmeasured"] | None
    assessedAt: str | None
    sufficiency: Literal["sufficient", "provisional", "insufficient", "not_assessed"] | None


class InstructionalOperationalContext(_Model):
    deliveryBand: GradeBand | None
    deliveryBandSource: Literal[
        "subject_placement", "ela_evidenced_minimum", "aggregate_policy",
        "enrolled_grade_policy", "none",
    ]
    readingDemandBand: GradeBand | None
    languageComplexity: GradeBand | None
    policyVersion: str


class InstructionalAccessPlan(_Model):
    languageComplexity: GradeBand
    readingDemand: GradeBand
    visualSupport: Literal["none", "light", "moderate", "high"]
    audioSupport: bool
    responseMode: Literal["typing", "speech", "touch", "switch", "eye_gaze", "aac", "partner_assisted"]
    choiceCount: int
    stepSize: Literal["micro", "small", "standard"]
    examplesRequired: int
    hintPolicy: Literal["immediate", "after_first_error", "on_request"]
    promptHierarchy: list[str]
    breakPolicy: Literal["frequent", "standard", "minimal"]
    estimatedSessionLengthMinutes: int
    scaffoldLevel: Literal["high", "moderate", "light", "independent"]


class InstructionalAccessContext(_Model):
    supports: list[str]
    responseModes: list[Literal["typing", "speech", "touch", "switch", "eye_gaze", "aac", "partner_assisted"]]
    audioSupport: bool
    accessPlan: InstructionalAccessPlan | None


class InstructionalCommunication(_Model):
    state: Literal["evidenced", "reported", "not_assessed"]
    accessMode: str | None
    supports: list[str]


class InstructionalSel(_Model):
    state: Literal["evidenced", "reported", "not_assessed"]
    supports: list[str]
    strengths: list[str]


class SubjectInstructionalContext(_Model):
    contractVersion: Literal["instructional-context/1"]
    fingerprint: str
    governedProfileRevisionId: str | None
    profileVersion: int | None
    subjectRequested: str
    subjectCanonical: str | None
    area: Literal["math", "ela", "speech", "sel"] | None
    subdomain: Literal["reading", "writing"] | None
    classObjective: InstructionalClassObjective
    academic: InstructionalAcademicContext
    operational: InstructionalOperationalContext
    access: InstructionalAccessContext
    communication: InstructionalCommunication
    sel: InstructionalSel
    missingEvidence: list[Literal["math", "ela.reading", "ela.writing", "speech", "sel"]]


# ---------------------------------------------------------------------------
# Cross-field rules — port of instructionalContextIssues (instructional-context.ts).
# ---------------------------------------------------------------------------

_EVIDENCED_ACADEMIC_STATES = frozenset({"measured", "provisional", "legacy_uncalibrated"})
_AREA_SUBJECT = {"math": "math", "speech": "speech", "sel": "social"}
_DISCOVERY_SUBJECTS = frozenset({"math", "reading", "writing", "speech", "social"})


def _academic_section_of(ctx: dict[str, Any]) -> str | None:
    if ctx["area"] == "math":
        return "math"
    if ctx["area"] == "ela" and ctx["subdomain"] is not None:
        return f"ela.{ctx['subdomain']}"
    return None


def _band_index(band: str | None) -> int:
    return OPERATIONAL_GRADE_BANDS.index(band) if band in OPERATIONAL_GRADE_BANDS else -1


def instructional_context_issues(ctx: dict[str, Any]) -> list[dict[str, str]]:
    """Every cross-field rule of the context, as ``{code, path, detail}`` — the
    port of the TypeScript ``instructionalContextIssues``. Empty for a valid
    context. Assumes a structurally valid dict (parse with the pydantic model
    first for shape/enum/type)."""
    issues: list[dict[str, str]] = []

    def add(code: str, path: str, detail: str) -> None:
        issues.append({"code": code, "path": path, "detail": detail})

    if (ctx["governedProfileRevisionId"] is None) != (ctx["profileVersion"] is None):
        add("revision_pin_mismatch", "profileVersion",
            "revision id and profile version are both set or both null")

    area = ctx["area"]
    subdomain = ctx["subdomain"]
    canonical = ctx["subjectCanonical"]

    if subdomain is not None:
        if area != "ela" or canonical != subdomain:
            add("subject_area_mismatch", "subdomain",
                "a subdomain belongs to the ela area and IS the canonical subject")
    elif area == "ela":
        if canonical is not None:
            add("subject_area_mismatch", "subjectCanonical",
                "an ELA umbrella context has no single canonical subject")
    elif area is not None:
        if canonical != _AREA_SUBJECT.get(area):
            add("subject_area_mismatch", "subjectCanonical",
                f"area {area} is subject {_AREA_SUBJECT.get(area)}")
    elif canonical is not None and canonical in _DISCOVERY_SUBJECTS:
        add("subject_area_mismatch", "area",
            f"subject {canonical} belongs to a Discovery area")

    requested = resolve_discovery_subject(ctx["subjectRequested"])
    if requested["recognized"] and (
        canonical != requested["canonical"]
        or area != requested["area"]
        or subdomain != requested["subdomain"]
    ):
        add(
            "subject_request_mismatch",
            "subjectRequested",
            f"the request resolves to subject {requested['canonical'] or 'none (ELA umbrella)'}, "
            f"area {requested['area'] or 'none'}, subdomain {requested['subdomain'] or 'none'}",
        )

    a = ctx["academic"]
    bands = [a["independentBand"], a["supportedBand"], a["instructionalBand"]]
    academic_area = area in ("math", "ela")
    if not academic_area:
        if (a["state"] != "not_applicable" or any(b is not None for b in bands)
                or a["claimKind"] is not None or a["sufficiency"] is not None
                or a["assessedAt"] is not None):
            add("academic_on_non_academic_area", "academic",
                "only Math/ELA contexts carry an academic block")
    elif a["state"] == "not_applicable":
        add("academic_missing_on_academic_area", "academic.state",
            "a Math/ELA context is never not_applicable")
    else:
        all_bands = all(b is not None for b in bands)
        no_bands = all(b is None for b in bands)
        state = a["state"]
        if state == "measured":
            ok = all_bands and a["sufficiency"] == "sufficient" and a["claimKind"] in ("point", "range", "policy_band")
        elif state == "provisional":
            ok = all_bands and a["sufficiency"] == "provisional" and a["claimKind"] in ("range", "policy_band")
        elif state == "legacy_uncalibrated":
            ok = all_bands and a["sufficiency"] is None and a["claimKind"] == "legacy_uncalibrated"
        elif state == "not_assessed":
            ok = no_bands and a["claimKind"] == "unmeasured" and a["sufficiency"] in ("not_assessed", "insufficient")
        else:
            ok = False
        if not ok:
            add("academic_state_inconsistent", "academic",
                f"fields do not match academic state {state}")

    o = ctx["operational"]
    evidenced = a["state"] in _EVIDENCED_ACADEMIC_STATES
    if (o["deliveryBand"] is None) != (o["deliveryBandSource"] == "none"):
        add("delivery_band_source_mismatch", "operational.deliveryBandSource",
            "a delivery band has a source; none has no band")
    elif o["deliveryBandSource"] == "subject_placement" and (not evidenced or _academic_section_of(ctx) is None):
        add("delivery_band_source_mismatch", "operational.deliveryBandSource",
            "subject_placement needs this subject's own evidenced placement")
    elif o["deliveryBandSource"] == "ela_evidenced_minimum" and not (area == "ela" and subdomain is None and evidenced):
        add("delivery_band_source_mismatch", "operational.deliveryBandSource",
            "ela_evidenced_minimum is only for an evidenced ELA umbrella")

    access = ctx["access"]
    plan = access["accessPlan"]
    if len(set(access["responseModes"])) != len(access["responseModes"]):
        add("access_plan_mismatch", "access.responseModes", "response modes are unique")
    if plan is not None and (
        plan["readingDemand"] != o["readingDemandBand"]
        or plan["languageComplexity"] != o["languageComplexity"]
        or plan["audioSupport"] != access["audioSupport"]
        or plan["responseMode"] not in access["responseModes"]
    ):
        add("access_plan_mismatch", "access.accessPlan",
            "the access plan restates operational/access facts exactly")

    comm = ctx["communication"]
    if comm["state"] == "not_assessed" and (comm["accessMode"] is not None or len(comm["supports"]) > 0):
        add("non_academic_section_fabricated", "communication",
            "a not_assessed communication section is empty")
    sel = ctx["sel"]
    if sel["state"] == "not_assessed" and (len(sel["supports"]) > 0 or len(sel["strengths"]) > 0):
        add("non_academic_section_fabricated", "sel", "a not_assessed SEL section is empty")

    missing = ctx["missingEvidence"]
    canonical_order = [s for s in DISCOVERY_SECTION_KEYS if s in missing]
    if len(missing) != len(canonical_order) or any(s != canonical_order[i] for i, s in enumerate(missing)):
        add("missing_evidence_not_canonical", "missingEvidence",
            "unique Discovery section keys in DISCOVERY_SECTION_KEYS order")
    section = _academic_section_of(ctx)
    if section is not None:
        if a["state"] == "not_assessed" and section not in missing:
            add("missing_evidence_inconsistent", "missingEvidence",
                f"{section} is not assessed but not listed as missing")
        if a["state"] in ("measured", "provisional") and section in missing:
            add("missing_evidence_inconsistent", "missingEvidence",
                f"{section} has evidence but is listed as missing")
    for key, state in (("speech", comm["state"]), ("sel", sel["state"])):
        if state == "not_assessed" and key not in missing:
            add("missing_evidence_inconsistent", "missingEvidence",
                f"{key} is not assessed but not listed as missing")
        if state == "evidenced" and key in missing:
            add("missing_evidence_inconsistent", "missingEvidence",
                f"{key} is evidenced but listed as missing")

    if ctx["fingerprint"] != compute_fingerprint(ctx):
        add("fingerprint_mismatch", "fingerprint",
            "fingerprint must be the canonical digest of the context")
    return issues


def parse_context(raw: Any) -> SubjectInstructionalContext:
    """Structural validation only (shape, enums, types) — raises
    ``pydantic.ValidationError`` on a structural violation. Cross-field rules
    are ``instructional_context_issues``."""
    return SubjectInstructionalContext.model_validate(raw)
