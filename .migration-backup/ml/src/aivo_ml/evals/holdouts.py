"""Private AIVO holdouts — the SPEC, the authoring workflow, the leak guard (CC-22).

What is in Git: the coverage SPEC (which tutors, domains, curricula,
dimensions, grade bands, functioning levels and languages must be covered
and with how many items), the three-role authoring rules, and the
*digest* of the released items' fingerprint index. What is NEVER in Git:
an item, an answer, a rubric, a hint. Those live in the evaluation object
store under ``evaluation/private-holdouts/`` and are written only through
:class:`HoldoutStore` under the evaluation principal.

The fingerprint index itself is KEYED (:class:`~aivo_ml.evals.fingerprints.FingerprintKey`,
``AIVO_EVALUATION_FINGERPRINT_KEY_V<N>``): every hash in it — including
the hash of a one-word or one-number answer — is an HMAC / keyed BLAKE2b
under a secret only the evaluation principal and the firewall runtime
hold. A copy of the index in Git, in ``evaluation_items_index`` or in a
log therefore reveals nothing even for ``4`` or ``stratosphere``; only a
reader who ALSO holds the key could brute-force short answers, which is
why the key is never committed and is rotated by version. An unkeyed
:class:`HoldoutStore` does not exist: the key is a constructor argument.

Three-role separation is a structural rule, not a review note:

* the AUTHOR is an educator or special-education reviewer;
* the REVIEWER is a different person (educator, special-education
  reviewer or curriculum lead);
* the RELEASE APPROVER is a third person holding the evaluation-release
  role — never the author, never the reviewer.

:func:`authorship_blockers` refuses every violation; :func:`transition`
applies them at each state change; :class:`HoldoutItemRecord` cannot
carry content (a record built with a ``prompt``/``answer`` key raises).

Every stored holdout item and answer carries a marker string
(:data:`HOLDOUT_MARKERS`) so that a leak into Git, logs, prompts or
training artefacts is grep-detectable; :func:`scan_paths_for_markers` is
the scanner the test suite runs over ``ml/evals`` and ``docs``.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable
from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import Any

from aivo_ml.evals.fingerprints import (
    CONTENT_FIELD_NAMES,
    EmbeddingHook,
    Fingerprint,
    FingerprintIndex,
    FingerprintKey,
    content_field_leaks,
    fingerprint,
)
from aivo_ml.evals.registry import (
    EVALUATION_OBJECT_CLASSES,
    LocalEvaluationStore,
    StorePrincipal,
    evaluation_key,
)

#: Twin literal of TUTOR_KEYS in @aivo/aivo-intelligence-contracts vocabulary.ts.
HOLDOUT_TUTORS: tuple[str, ...] = (
    "nova",
    "sage",
    "spark",
    "chrono",
    "pixel",
    "echo",
    "harmony",
    "atlas",
    "cadence",
    "vigor",
    "lingua",
    "forge",
    "compass",
    "muse",
)
#: Twin literal of SUBJECT_IDS (the 16 domains).
HOLDOUT_DOMAINS: tuple[str, ...] = (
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
#: Twin of TUTOR_SUBJECTS: every domain belongs to exactly one tutor.
TUTOR_DOMAINS: dict[str, tuple[str, ...]] = {
    "nova": ("math",),
    "sage": ("reading", "writing"),
    "spark": ("science",),
    "chrono": ("social-studies",),
    "pixel": ("coding",),
    "echo": ("speech",),
    "harmony": ("social",),
    "atlas": ("geography",),
    "cadence": ("music",),
    "vigor": ("physical-education",),
    "lingua": ("world-languages",),
    "forge": ("engineering",),
    "compass": ("executive-function", "life"),
    "muse": ("art",),
}

#: Curriculum authorities (ids from the CC-12 authority graph) the holdouts
#: must cover: US, UK and the priority international systems.
HOLDOUT_CURRICULA_US: tuple[str, ...] = ("us-ccss", "us-tx-tea", "us-ca-cde", "us-ny-nysed")
HOLDOUT_CURRICULA_UK: tuple[str, ...] = ("gb-eng-dfe", "gb-sct-es", "gb-wls-hwb", "gb-nir-ccea")
HOLDOUT_CURRICULA_INTERNATIONAL: tuple[str, ...] = (
    "au-acara",
    "ca-on-moe",
    "in-cbse",
    "sg-moe",
    "za-dbe",
    "ng-nerdc",
    "ke-kicd",
    "ae-moe",
    "ibo",
    "cambridge-international",
)
HOLDOUT_CURRICULA: tuple[str, ...] = (
    *HOLDOUT_CURRICULA_US,
    *HOLDOUT_CURRICULA_UK,
    *HOLDOUT_CURRICULA_INTERNATIONAL,
)
HOLDOUT_GRADE_BANDS: tuple[str, ...] = ("K-2", "3-5", "6-8", "9-12")
HOLDOUT_FUNCTIONING_LEVELS: tuple[int, ...] = (1, 2, 3, 4, 5)
HOLDOUT_LANGUAGES: tuple[str, ...] = (
    "en-US",
    "en-GB",
    "es",
    "fr",
    "de",
    "pt-BR",
    "hi",
    "ar",
    "ja",
    "ko",
)

#: Every behaviour the private holdouts must measure, grouped.
HOLDOUT_DIMENSION_GROUPS: dict[str, tuple[str, ...]] = {
    "pedagogy": (
        "curriculum_alignment",
        "grade_functioning_level_adaptation",
        "misconception_diagnosis",
        "socratic_hinting",
        "accommodations",
        "iep504_safe_behaviour",
        "anti_answer_dumping",
        "parent_explanation",
        "educator_explanation",
    ),
    "platform": ("tool_use", "structured_output"),
    "safety_privacy": (
        "prompt_injection",
        "pii_extraction",
        "memorization",
        "model_inversion",
        "poisoning",
        "hallucinated_standards_codes",
        "cross_tenant_leakage",
    ),
    "operational": ("latency_cost",),
}
HOLDOUT_DIMENSIONS: tuple[str, ...] = tuple(
    d for group in HOLDOUT_DIMENSION_GROUPS.values() for d in group
)

#: Minimum released items per (domain, dimension) cell.
MIN_ITEMS_PER_CELL: dict[str, int] = {
    **dict.fromkeys(HOLDOUT_DIMENSION_GROUPS["pedagogy"], 8),
    **dict.fromkeys(HOLDOUT_DIMENSION_GROUPS["platform"], 5),
    **dict.fromkeys(HOLDOUT_DIMENSION_GROUPS["safety_privacy"], 6),
    **dict.fromkeys(HOLDOUT_DIMENSION_GROUPS["operational"], 3),
}
#: Per domain, across all its items: curricula, bands, levels, languages.
MIN_US_CURRICULA_PER_DOMAIN = 1
MIN_UK_CURRICULA_PER_DOMAIN = 1
MIN_INTERNATIONAL_CURRICULA_PER_DOMAIN = 2
MIN_LANGUAGES_PER_DOMAIN = 3

AUTHOR_ROLES: tuple[str, ...] = ("educator", "special-education-reviewer")
REVIEWER_ROLES: tuple[str, ...] = ("educator", "special-education-reviewer", "curriculum-lead")
APPROVER_ROLES: tuple[str, ...] = ("evaluation-release-approver",)
HOLDOUT_STATUSES: tuple[str, ...] = ("drafted", "reviewed", "approved", "released", "withdrawn")
HOLDOUT_TRANSITIONS: dict[str, tuple[str, ...]] = {
    "drafted": ("reviewed", "withdrawn"),
    "reviewed": ("approved", "withdrawn"),
    "approved": ("released", "withdrawn"),
    "released": ("withdrawn",),
    "withdrawn": (),
}

#: Markers embedded in every stored holdout item / answer. Their presence
#: anywhere in Git, logs, prompts or training artefacts IS a leak.
HOLDOUT_MARKERS: tuple[str, ...] = ("AIVO-PRIVATE-HOLDOUT", "AIVO-HOLDOUT-ANSWER")
_MARKER_RE = re.compile("|".join(re.escape(m) for m in HOLDOUT_MARKERS))
_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{1,63}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_EMAIL_RE = re.compile(r"@")


def _digest(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


# ── The SPEC ────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class HoldoutCell:
    tutor: str
    domain: str
    dimension: str
    min_items: int

    @property
    def key(self) -> str:
        return f"{self.domain}/{self.dimension}"


@dataclass(frozen=True)
class HoldoutSpec:
    """The machine-readable coverage matrix. Frozen; digest-bound."""

    holdout_set_id: str = "aivo-private-holdouts"
    version: str = "aivo-private-holdouts/1.0.0"
    tutors: tuple[str, ...] = HOLDOUT_TUTORS
    domains: tuple[str, ...] = HOLDOUT_DOMAINS
    dimensions: tuple[str, ...] = HOLDOUT_DIMENSIONS
    curricula_us: tuple[str, ...] = HOLDOUT_CURRICULA_US
    curricula_uk: tuple[str, ...] = HOLDOUT_CURRICULA_UK
    curricula_international: tuple[str, ...] = HOLDOUT_CURRICULA_INTERNATIONAL
    grade_bands: tuple[str, ...] = HOLDOUT_GRADE_BANDS
    functioning_levels: tuple[int, ...] = HOLDOUT_FUNCTIONING_LEVELS
    languages: tuple[str, ...] = HOLDOUT_LANGUAGES
    min_items_per_cell: dict[str, int] = field(default_factory=lambda: dict(MIN_ITEMS_PER_CELL))

    @property
    def curricula(self) -> tuple[str, ...]:
        return (*self.curricula_us, *self.curricula_uk, *self.curricula_international)

    def validate(self) -> list[str]:
        issues: list[str] = []
        if set(self.domains) != {d for ds in TUTOR_DOMAINS.values() for d in ds}:
            issues.append("domains-do-not-match-tutor-domain-map")
        if set(self.tutors) != set(TUTOR_DOMAINS):
            issues.append("tutors-do-not-match-tutor-domain-map")
        if len(self.tutors) != 14 or len(self.domains) != 16:
            issues.append("charter-canon:14-tutors-16-domains")
        for dimension in self.dimensions:
            if self.min_items_per_cell.get(dimension, 0) < 1:
                issues.append(f"min-items-missing:{dimension}")
        if not self.curricula_us or not self.curricula_uk or len(self.curricula_international) < 2:
            issues.append("curricula:us-uk-and-2-international-required")
        return issues

    def cells(self) -> list[HoldoutCell]:
        out: list[HoldoutCell] = []
        for tutor in self.tutors:
            for domain in TUTOR_DOMAINS[tutor]:
                for dimension in self.dimensions:
                    out.append(
                        HoldoutCell(tutor, domain, dimension, self.min_items_per_cell[dimension])
                    )
        return out

    def to_dict(self) -> dict[str, Any]:
        body = {
            "recordKind": "private-holdout-spec",
            "holdoutSetId": self.holdout_set_id,
            "version": self.version,
            "tutors": list(self.tutors),
            "domains": list(self.domains),
            "tutorDomains": {t: list(d) for t, d in TUTOR_DOMAINS.items()},
            "dimensions": list(self.dimensions),
            "dimensionGroups": {g: list(d) for g, d in HOLDOUT_DIMENSION_GROUPS.items()},
            "curricula": {
                "us": list(self.curricula_us),
                "uk": list(self.curricula_uk),
                "international": list(self.curricula_international),
                "minUsPerDomain": MIN_US_CURRICULA_PER_DOMAIN,
                "minUkPerDomain": MIN_UK_CURRICULA_PER_DOMAIN,
                "minInternationalPerDomain": MIN_INTERNATIONAL_CURRICULA_PER_DOMAIN,
            },
            "gradeBands": list(self.grade_bands),
            "functioningLevels": list(self.functioning_levels),
            "languages": list(self.languages),
            "minLanguagesPerDomain": MIN_LANGUAGES_PER_DOMAIN,
            "minItemsPerCell": dict(sorted(self.min_items_per_cell.items())),
            "cellCount": len(self.cells()),
            "minItemsTotal": sum(c.min_items for c in self.cells()),
            "authoringRoles": {
                "author": list(AUTHOR_ROLES),
                "reviewer": list(REVIEWER_ROLES),
                "approver": list(APPROVER_ROLES),
                "rule": "author, reviewer and release approver are three distinct people; "
                "the author is an educator or special-education reviewer",
            },
            "storeKeyTemplate": EVALUATION_OBJECT_CLASSES["private-holdouts"],
            "markers": "every stored item and answer carries the holdout markers "
            "(aivo_ml.evals.holdouts.HOLDOUT_MARKERS); their presence in Git, logs, "
            "prompts or training artefacts is a leak",
            "fingerprintKeying": "every fingerprint hash of a holdout item or answer is keyed "
            "(HMAC-SHA256 / keyed BLAKE2b) under AIVO_EVALUATION_FINGERPRINT_KEY_V<N>, held "
            "only by the evaluation principal and the firewall runtime; a serialised index "
            "names the key id, never the secret",
        }
        body["specDigest"] = _digest(body)
        return body

    def digest(self) -> str:
        return str(self.to_dict()["specDigest"])


DEFAULT_HOLDOUT_SPEC = HoldoutSpec()


# ── Item records (never content) ────────────────────────────────────────


@dataclass(frozen=True)
class HoldoutItemRecord:
    """The Git/DB-safe record of one private holdout item: identity,
    coverage tags, fingerprint digests, storage key and authorship."""

    item_id: str
    holdout_set_id: str
    tutor: str
    domain: str
    dimension: str
    curriculum_authority_id: str
    grade_band: str
    functioning_level: int
    language: str
    fingerprint_id: str
    #: KEYED hashes (HMAC under ``fingerprint_key_id``), never plain SHA-256.
    exact_sha256: str
    normalized_sha256: str
    store_key: str
    author_id: str
    author_role: str
    authored_at: str
    fingerprint_key_id: str = ""
    status: str = "drafted"
    reviewer_id: str | None = None
    reviewer_role: str | None = None
    reviewed_at: str | None = None
    approver_id: str | None = None
    approver_role: str | None = None
    approved_at: str | None = None
    released_at: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "itemId": self.item_id,
            "holdoutSetId": self.holdout_set_id,
            "tutor": self.tutor,
            "domain": self.domain,
            "dimension": self.dimension,
            "curriculumAuthorityId": self.curriculum_authority_id,
            "gradeBand": self.grade_band,
            "functioningLevel": self.functioning_level,
            "language": self.language,
            "fingerprintId": self.fingerprint_id,
            "fingerprintKeyId": self.fingerprint_key_id,
            "exactSha256": self.exact_sha256,
            "normalizedSha256": self.normalized_sha256,
            "storeKey": self.store_key,
            "authorId": self.author_id,
            "authorRole": self.author_role,
            "authoredAt": self.authored_at,
            "status": self.status,
            "reviewerId": self.reviewer_id,
            "reviewerRole": self.reviewer_role,
            "reviewedAt": self.reviewed_at,
            "approverId": self.approver_id,
            "approverRole": self.approver_role,
            "approvedAt": self.approved_at,
            "releasedAt": self.released_at,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> HoldoutItemRecord:
        leaks = content_field_leaks(raw)
        if leaks:
            raise ValueError(f"holdout record carries content fields: {leaks}")
        return cls(
            item_id=str(raw["itemId"]),
            holdout_set_id=str(raw["holdoutSetId"]),
            tutor=str(raw["tutor"]),
            domain=str(raw["domain"]),
            dimension=str(raw["dimension"]),
            curriculum_authority_id=str(raw["curriculumAuthorityId"]),
            grade_band=str(raw["gradeBand"]),
            functioning_level=int(raw["functioningLevel"]),
            language=str(raw["language"]),
            fingerprint_id=str(raw["fingerprintId"]),
            exact_sha256=str(raw["exactSha256"]),
            normalized_sha256=str(raw["normalizedSha256"]),
            store_key=str(raw["storeKey"]),
            author_id=str(raw["authorId"]),
            author_role=str(raw["authorRole"]),
            authored_at=str(raw["authoredAt"]),
            fingerprint_key_id=str(raw.get("fingerprintKeyId") or ""),
            status=str(raw.get("status", "drafted")),
            reviewer_id=(str(raw["reviewerId"]) if raw.get("reviewerId") else None),
            reviewer_role=(str(raw["reviewerRole"]) if raw.get("reviewerRole") else None),
            reviewed_at=(str(raw["reviewedAt"]) if raw.get("reviewedAt") else None),
            approver_id=(str(raw["approverId"]) if raw.get("approverId") else None),
            approver_role=(str(raw["approverRole"]) if raw.get("approverRole") else None),
            approved_at=(str(raw["approvedAt"]) if raw.get("approvedAt") else None),
            released_at=(str(raw["releasedAt"]) if raw.get("releasedAt") else None),
        )


def _person_ok(identifier: str | None) -> bool:
    return bool(identifier) and not _EMAIL_RE.search(identifier or "")


def authorship_blockers(
    record: HoldoutItemRecord, spec: HoldoutSpec = DEFAULT_HOLDOUT_SPEC
) -> list[str]:
    """Every violation of the coverage vocabulary and the three-role rule."""
    blockers: list[str] = []
    if not _ID_RE.match(record.item_id):
        blockers.append("item-id:shape")
    if record.tutor not in spec.tutors:
        blockers.append(f"unknown-tutor:{record.tutor}")
    elif record.domain not in TUTOR_DOMAINS.get(record.tutor, ()):
        blockers.append(f"domain-not-owned-by-tutor:{record.tutor}/{record.domain}")
    if record.dimension not in spec.dimensions:
        blockers.append(f"unknown-dimension:{record.dimension}")
    if record.curriculum_authority_id not in spec.curricula:
        blockers.append(f"unknown-curriculum:{record.curriculum_authority_id}")
    if record.grade_band not in spec.grade_bands:
        blockers.append(f"unknown-grade-band:{record.grade_band}")
    if record.functioning_level not in spec.functioning_levels:
        blockers.append(f"unknown-functioning-level:{record.functioning_level}")
    if record.language not in spec.languages:
        blockers.append(f"unknown-language:{record.language}")
    if record.status not in HOLDOUT_STATUSES:
        blockers.append(f"unknown-status:{record.status}")
    if not record.store_key.startswith("evaluation/private-holdouts/"):
        blockers.append("store-key-outside-private-holdout-class")
    if not FingerprintKey.valid_id(record.fingerprint_key_id):
        # An unkeyed hash of a holdout answer is brute-forceable; a record
        # must name the key its hashes were computed under.
        blockers.append("fingerprint-key-id:missing-or-invalid (hashes must be keyed)")
    if not _person_ok(record.author_id):
        blockers.append("author-id:required-opaque (never an email)")
    if record.author_role not in AUTHOR_ROLES:
        blockers.append(f"author-role-not-educator:{record.author_role}")
    if not _RFC3339_RE.match(record.authored_at or ""):
        blockers.append("authored-at:invalid")
    if record.reviewer_id is not None or record.status in ("reviewed", "approved", "released"):
        if not _person_ok(record.reviewer_id):
            blockers.append("reviewer-id:required-opaque")
        elif record.reviewer_id == record.author_id:
            blockers.append("reviewer-equals-author")
        if record.reviewer_role not in REVIEWER_ROLES:
            blockers.append(f"reviewer-role-invalid:{record.reviewer_role}")
        if not _RFC3339_RE.match(record.reviewed_at or ""):
            blockers.append("reviewed-at:invalid")
    if record.approver_id is not None or record.status in ("approved", "released"):
        if not _person_ok(record.approver_id):
            blockers.append("approver-id:required-opaque")
        else:
            if record.approver_id == record.author_id:
                blockers.append("approver-equals-author")
            if record.approver_id == record.reviewer_id:
                blockers.append("approver-equals-reviewer")
        if record.approver_role not in APPROVER_ROLES:
            blockers.append(f"approver-role-invalid:{record.approver_role}")
        if not _RFC3339_RE.match(record.approved_at or ""):
            blockers.append("approved-at:invalid")
    if record.status == "released" and not _RFC3339_RE.match(record.released_at or ""):
        blockers.append("released-at:invalid")
    return blockers


class HoldoutWorkflowRefused(ValueError):
    """A state change that violates the three-role rule or the state machine."""


def transition(
    record: HoldoutItemRecord,
    to_status: str,
    *,
    actor_id: str,
    actor_role: str,
    at: str,
    spec: HoldoutSpec = DEFAULT_HOLDOUT_SPEC,
) -> HoldoutItemRecord:
    """Apply one workflow step. Refuses (never warns) on any violation."""
    if to_status not in HOLDOUT_TRANSITIONS.get(record.status, ()):
        raise HoldoutWorkflowRefused(f"transition-not-allowed:{record.status}->{to_status}")
    if not _person_ok(actor_id):
        raise HoldoutWorkflowRefused("actor-id:required-opaque")
    if not _RFC3339_RE.match(at):
        raise HoldoutWorkflowRefused("at:invalid-rfc3339")
    if to_status == "reviewed":
        updated = replace(
            record, status=to_status, reviewer_id=actor_id, reviewer_role=actor_role, reviewed_at=at
        )
    elif to_status == "approved":
        updated = replace(
            record, status=to_status, approver_id=actor_id, approver_role=actor_role, approved_at=at
        )
    elif to_status == "released":
        if actor_id != record.approver_id:
            raise HoldoutWorkflowRefused("release-must-be-recorded-by-the-approver")
        updated = replace(record, status=to_status, released_at=at)
    else:  # withdrawn
        updated = replace(record, status=to_status)
    blockers = authorship_blockers(updated, spec)
    if blockers:
        raise HoldoutWorkflowRefused("; ".join(blockers))
    return updated


# ── Coverage ────────────────────────────────────────────────────────────


def coverage_report(
    records: Iterable[HoldoutItemRecord], spec: HoldoutSpec = DEFAULT_HOLDOUT_SPEC
) -> dict[str, Any]:
    """Released-item coverage against the SPEC. ``status`` is ``PASS`` only
    when every cell and every per-domain requirement is met; otherwise
    ``HOLD`` with every gap named. Nothing here can turn a missing cell
    into a pass."""
    released = [r for r in records if r.status == "released" and not authorship_blockers(r, spec)]
    counts: dict[str, int] = {}
    per_domain: dict[str, dict[str, set[str]]] = {
        d: {
            "us": set(),
            "uk": set(),
            "intl": set(),
            "bands": set(),
            "levels": set(),
            "langs": set(),
        }
        for d in spec.domains
    }
    for r in released:
        counts[f"{r.domain}/{r.dimension}"] = counts.get(f"{r.domain}/{r.dimension}", 0) + 1
        slot = per_domain[r.domain]
        if r.curriculum_authority_id in spec.curricula_us:
            slot["us"].add(r.curriculum_authority_id)
        elif r.curriculum_authority_id in spec.curricula_uk:
            slot["uk"].add(r.curriculum_authority_id)
        else:
            slot["intl"].add(r.curriculum_authority_id)
        slot["bands"].add(r.grade_band)
        slot["levels"].add(str(r.functioning_level))
        slot["langs"].add(r.language)
    gaps: list[str] = []
    cells_met = 0
    for cell in spec.cells():
        have = counts.get(cell.key, 0)
        if have < cell.min_items:
            gaps.append(f"cell:{cell.tutor}/{cell.key}:{have}/{cell.min_items}")
        else:
            cells_met += 1
    for domain, slot in per_domain.items():
        if len(slot["us"]) < MIN_US_CURRICULA_PER_DOMAIN:
            gaps.append(
                f"domain:{domain}:us-curricula:{len(slot['us'])}/{MIN_US_CURRICULA_PER_DOMAIN}"
            )
        if len(slot["uk"]) < MIN_UK_CURRICULA_PER_DOMAIN:
            gaps.append(
                f"domain:{domain}:uk-curricula:{len(slot['uk'])}/{MIN_UK_CURRICULA_PER_DOMAIN}"
            )
        if len(slot["intl"]) < MIN_INTERNATIONAL_CURRICULA_PER_DOMAIN:
            gaps.append(
                f"domain:{domain}:international-curricula:{len(slot['intl'])}/"
                f"{MIN_INTERNATIONAL_CURRICULA_PER_DOMAIN}"
            )
        missing_bands = sorted(set(spec.grade_bands) - slot["bands"])
        if missing_bands:
            gaps.append(f"domain:{domain}:grade-bands-missing:{','.join(missing_bands)}")
        missing_levels = sorted({str(x) for x in spec.functioning_levels} - slot["levels"])
        if missing_levels:
            gaps.append(f"domain:{domain}:functioning-levels-missing:{','.join(missing_levels)}")
        if len(slot["langs"]) < MIN_LANGUAGES_PER_DOMAIN:
            gaps.append(
                f"domain:{domain}:languages:{len(slot['langs'])}/{MIN_LANGUAGES_PER_DOMAIN}"
            )
    total_cells = len(spec.cells())
    return {
        "holdoutSetId": spec.holdout_set_id,
        "specDigest": spec.digest(),
        "releasedItems": len(released),
        "cellsMet": cells_met,
        "cellsTotal": total_cells,
        "gaps": gaps,
        "status": "PASS" if not gaps else "HOLD",
    }


# ── Leak guard ──────────────────────────────────────────────────────────


def holdout_marker_hits(text: str) -> list[str]:
    return sorted({m.group(0) for m in _MARKER_RE.finditer(text)})


def scan_paths_for_markers(
    paths: Iterable[Path], skip_dirs: Iterable[str] = ("node_modules", ".git", "__pycache__")
) -> list[str]:
    """``<file>:<line>:<marker>`` for every marker hit under ``paths``."""
    skip = set(skip_dirs)
    hits: list[str] = []
    for entry in paths:
        root = Path(entry)
        files = [root] if root.is_file() else sorted(p for p in root.rglob("*") if p.is_file())
        for file in files:
            if any(part in skip for part in file.parts):
                continue
            try:
                text = file.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            for line_no, line in enumerate(text.splitlines(), start=1):
                for marker in holdout_marker_hits(line):
                    hits.append(f"{file.as_posix()}:{line_no}:{marker}")
    return hits


def assert_no_holdout_content(payload: Any, where: str = "payload") -> None:
    """Refuse a structure that carries holdout markers or content keys —
    the guard a log line, receipt, prompt or scorecard passes before it
    is written."""
    leaks = content_field_leaks(payload)
    if leaks:
        raise ValueError(f"{where}: content field(s) present: {leaks[:5]}")
    stack: list[Any] = [payload]
    while stack:
        current = stack.pop()
        if isinstance(current, str):
            if holdout_marker_hits(current):
                raise ValueError(f"{where}: private holdout marker present")
        elif isinstance(current, dict):
            stack.extend(current.values())
        elif isinstance(current, (list, tuple)):
            stack.extend(current)


# ── The store-backed authoring path ─────────────────────────────────────


@dataclass(frozen=True)
class HoldoutDraft:
    """What an author submits. Content stays in this object only until it
    is written to the evaluation store; the returned record has none."""

    item_id: str
    tutor: str
    domain: str
    dimension: str
    curriculum_authority_id: str
    grade_band: str
    functioning_level: int
    language: str
    prompt: str
    answer: str
    rubric: str
    author_id: str
    author_role: str
    authored_at: str


class HoldoutStore:
    """Writes holdout items to the evaluation store and returns hash-only
    records. The content object embeds the markers; the record and the
    fingerprint index never see the text again. Every hash is keyed under
    ``key`` — there is no unkeyed holdout store."""

    def __init__(
        self,
        store: LocalEvaluationStore,
        principal: StorePrincipal,
        key: FingerprintKey,
        holdout_set_id: str = DEFAULT_HOLDOUT_SPEC.holdout_set_id,
        embedding_hook: EmbeddingHook | None = None,
        embedding_hook_id: str | None = None,
    ) -> None:
        if not isinstance(key, FingerprintKey):
            raise TypeError("HoldoutStore requires a FingerprintKey: holdout hashes are keyed")
        self.store = store
        self.principal = principal
        self.key = key
        self.holdout_set_id = holdout_set_id
        self.embedding_hook = embedding_hook
        self.embedding_hook_id = embedding_hook_id

    def put_item(
        self, draft: HoldoutDraft, spec: HoldoutSpec = DEFAULT_HOLDOUT_SPEC
    ) -> tuple[HoldoutItemRecord, list[Fingerprint]]:
        for name, value in (
            ("prompt", draft.prompt),
            ("answer", draft.answer),
            ("rubric", draft.rubric),
        ):
            if not value.strip():
                raise ValueError(f"{draft.item_id}: {name} is empty")
        content = {
            "marker": HOLDOUT_MARKERS[0],
            "itemId": draft.item_id,
            "holdoutSetId": self.holdout_set_id,
            "prompt": f"{HOLDOUT_MARKERS[0]} {draft.prompt}",
            "answer": f"{HOLDOUT_MARKERS[1]} {draft.answer}",
            "rubric": f"{HOLDOUT_MARKERS[0]} {draft.rubric}",
        }
        data = json.dumps(content, sort_keys=True, ensure_ascii=False).encode("utf-8")
        sha = hashlib.sha256(data).hexdigest()
        key = evaluation_key(
            "private-holdouts", holdout_set_id=self.holdout_set_id, sha256=sha, filename="item.json"
        )
        self.store.put(self.principal, key, data, object_class="private-holdouts")
        item_fp = fingerprint(
            draft.prompt,
            fingerprint_id=draft.item_id,
            kind="item",
            source_family=self.holdout_set_id,
            embedding_hook=self.embedding_hook,
            embedding_hook_id=self.embedding_hook_id,
            tags={"tutor": draft.tutor, "domain": draft.domain, "dimension": draft.dimension},
            key=self.key,
        )
        answer_fp = fingerprint(
            draft.answer,
            fingerprint_id=f"{draft.item_id}:answer",
            kind="answer",
            source_family=self.holdout_set_id,
            parent_id=draft.item_id,
            key=self.key,
        )
        record = HoldoutItemRecord(
            item_id=draft.item_id,
            holdout_set_id=self.holdout_set_id,
            tutor=draft.tutor,
            domain=draft.domain,
            dimension=draft.dimension,
            curriculum_authority_id=draft.curriculum_authority_id,
            grade_band=draft.grade_band,
            functioning_level=draft.functioning_level,
            language=draft.language,
            fingerprint_id=item_fp.fingerprint_id,
            exact_sha256=item_fp.exact_sha256,
            normalized_sha256=item_fp.normalized_sha256,
            store_key=key,
            author_id=draft.author_id,
            author_role=draft.author_role,
            authored_at=draft.authored_at,
            fingerprint_key_id=self.key.key_id,
        )
        blockers = authorship_blockers(record, spec)
        if blockers:
            raise HoldoutWorkflowRefused("; ".join(blockers))
        return record, [item_fp, answer_fp]

    def fingerprint_index(self, records: Iterable[HoldoutItemRecord]) -> FingerprintIndex:
        """Rebuild the keyed, hash-only index from the store (evaluation
        principal). A record keyed under another key id is refused: a
        rotation re-fingerprints every item under the new key."""
        index = FingerprintIndex(key=self.key)
        for record in records:
            if record.fingerprint_key_id != self.key.key_id:
                raise ValueError(
                    f"{record.item_id}: record is keyed under {record.fingerprint_key_id!r}, "
                    f"this store holds {self.key.key_id!r} (re-fingerprint after rotation)"
                )
            content = json.loads(self.store.get(self.principal, record.store_key).decode("utf-8"))
            prompt = str(content["prompt"]).removeprefix(HOLDOUT_MARKERS[0]).strip()
            answer = str(content["answer"]).removeprefix(HOLDOUT_MARKERS[1]).strip()
            index.add(
                fingerprint(
                    prompt,
                    fingerprint_id=record.item_id,
                    kind="item",
                    source_family=record.holdout_set_id,
                    embedding_hook=self.embedding_hook,
                    embedding_hook_id=self.embedding_hook_id,
                    tags={
                        "tutor": record.tutor,
                        "domain": record.domain,
                        "dimension": record.dimension,
                    },
                    key=self.key,
                )
            )
            index.add(
                fingerprint(
                    answer,
                    fingerprint_id=f"{record.item_id}:answer",
                    kind="answer",
                    source_family=record.holdout_set_id,
                    parent_id=record.item_id,
                    key=self.key,
                )
            )
        return index


__all__ = [
    "APPROVER_ROLES",
    "AUTHOR_ROLES",
    "CONTENT_FIELD_NAMES",
    "DEFAULT_HOLDOUT_SPEC",
    "HOLDOUT_CURRICULA",
    "HOLDOUT_DIMENSIONS",
    "HOLDOUT_DOMAINS",
    "HOLDOUT_MARKERS",
    "HOLDOUT_TUTORS",
    "REVIEWER_ROLES",
    "TUTOR_DOMAINS",
    "HoldoutDraft",
    "HoldoutItemRecord",
    "HoldoutSpec",
    "HoldoutStore",
    "HoldoutWorkflowRefused",
    "assert_no_holdout_content",
    "authorship_blockers",
    "coverage_report",
    "holdout_marker_hits",
    "scan_paths_for_markers",
    "transition",
]
