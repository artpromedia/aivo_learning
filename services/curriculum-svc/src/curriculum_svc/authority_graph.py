"""
The versioned curriculum authority graph (CC-12).

Reader for ``data/curriculum_authorities.json`` — the artifact compiled by
``scripts/build_authority_graph.py`` from its source tables. This module is
the single in-process source of truth for:

* **authorities** — stable ``authorityId`` slugs with a type, an ISO-3166
  ``jurisdictionPath`` (``["US", "US-TX"]``, ``["GB", "GB-ENG"]``), a parent,
  a framework family, languages, a grade scheme, evidenced subjects (or an
  explicit ``not_evidenced``), and immutable EDITION rows
  (``versionId`` pins with effective dates and a forward ``supersedes`` link;
  ``supersededBy`` is DERIVED here so an old edition row is never rewritten
  when a new one is added);
* **jurisdiction defaults** — which countries / subdivisions have exactly one
  governing authority, and which require an explicit selection;
* **aliases** — the OLD country-level registry codes (``US``, ``GB``,
  ``CA_INT`` …) and what each one lossily collapsed.

A row here means ``registered`` and nothing more. Whether an authority has
seeded, crosswalked, grounded, training-eligible or certified curriculum is
computed from the served catalogue by :mod:`curriculum_svc.coverage`; this
module deliberately has no notion of content.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from datetime import date
from functools import lru_cache
from importlib import resources
from typing import Any

_ARTIFACT = "curriculum_authorities.json"

AUTHORITY_TYPES: tuple[str, ...] = (
    "national",
    "federal_context",
    "constituent_nation",
    "state",
    "province",
    "territory",
    "land",
    "emirate",
    "board",
    "district",
    "consortium",
    "coordination",
    "regulator",
    "school_framework",
    "homeschool",
    "platform",
)

COVERAGE_STATES: tuple[str, ...] = (
    "registered",
    "source_discovered",
    "reference_ingested",
    "crosswalked",
    "content_grounded",
    "training_eligible",
    "certified",
)


#: ``subjectsEvidence`` value that MUST accompany an empty subject list.
SUBJECTS_NOT_EVIDENCED = "not_evidenced"


class AuthorityGraphError(ValueError):
    """The artifact is structurally invalid (dangling reference, duplicate id, …)."""


class UnknownAuthorityError(LookupError):
    """No authority with that id exists in the graph."""


class UnknownAuthorityVersionError(LookupError):
    """No edition with that version id exists in the graph."""


@dataclass(frozen=True)
class AuthorityEdition:
    """One immutable edition/version row of an authority's framework."""

    version_id: str
    authority_id: str
    edition: str
    effective_from: date | None
    effective_to: date | None
    supersedes_version_id: str | None
    languages: tuple[str, ...]
    grade_scheme_id: str | None
    source_card_ids: tuple[str, ...]
    evidence: str
    #: Platform subject ids this edition is evidenced to cover (may be empty:
    #: the owning authority's ``subjects_evidence`` says why).
    subjects: tuple[str, ...] = ()
    #: Derived at load time from OTHER rows' ``supersedes`` links; never stored.
    superseded_by_version_id: str | None = None

    def is_effective_on(self, on: date) -> bool:
        if self.effective_from is not None and on < self.effective_from:
            return False
        return not (self.effective_to is not None and on >= self.effective_to)

    def record_digest(self) -> str:
        """Content digest of the STORED edition fields (excludes the derived
        ``superseded_by`` link) — the proof that adding a successor never
        mutates a predecessor."""
        payload = {
            "versionId": self.version_id,
            "authorityId": self.authority_id,
            "edition": self.edition,
            "effectiveFrom": self.effective_from.isoformat() if self.effective_from else None,
            "effectiveTo": self.effective_to.isoformat() if self.effective_to else None,
            "supersedesVersionId": self.supersedes_version_id,
            "languages": list(self.languages),
            "gradeSchemeId": self.grade_scheme_id,
            "subjects": list(self.subjects),
            "sourceCardIds": list(self.source_card_ids),
            "evidence": self.evidence,
        }
        return (
            "sha256:"
            + hashlib.sha256(
                json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
            ).hexdigest()
        )


@dataclass(frozen=True)
class Authority:
    authority_id: str
    display_name: str
    authority_type: str
    jurisdiction_path: tuple[str, ...]
    parent_authority_id: str | None
    framework_family_id: str | None
    framework_family_name: str | None
    legacy_framework_code: str | None
    languages: tuple[str, ...]
    grade_scheme_id: str | None
    editions: tuple[AuthorityEdition, ...]
    sync_source_ids: tuple[str, ...]
    source_card_ids: tuple[str, ...]
    notes: str
    selectable: bool
    #: Platform subject ids the framework is EVIDENCED to cover, and the
    #: evidence. ``()`` + ``"not_evidenced"`` is the honest default — a
    #: subject list is never inferred from the jurisdiction or the framework
    #: name. The snapshot compiler refuses served content for a subject the
    #: owning authority does not declare.
    subjects: tuple[str, ...] = ()
    subjects_evidence: str = SUBJECTS_NOT_EVIDENCED

    @property
    def country(self) -> str | None:
        return self.jurisdiction_path[0] if self.jurisdiction_path else None

    @property
    def subdivision(self) -> str | None:
        return self.jurisdiction_path[1] if len(self.jurisdiction_path) > 1 else None

    def edition(self, version_id: str) -> AuthorityEdition | None:
        return next((e for e in self.editions if e.version_id == version_id), None)


@dataclass(frozen=True)
class FrameworkFamily:
    family_id: str
    display_name: str
    legacy_framework_code: str | None
    owner_authority_id: str


@dataclass(frozen=True)
class CountryEntry:
    code: str
    name: str
    default_authority_id: str | None
    selection_required_reason: str | None


@dataclass(frozen=True)
class SubdivisionEntry:
    code: str
    country: str
    name: str
    aliases: tuple[str, ...]
    default_authority_id: str | None


@dataclass(frozen=True)
class AuthorityAlias:
    """A legacy country-level registry code and what it maps to now."""

    alias: str
    alias_kind: str
    iso_country: str
    default_authority_id: str | None
    candidate_authority_ids: tuple[str, ...]
    lossy: bool
    loss_reason: str | None
    legacy_framework_name: str
    legacy_framework_code: str
    legacy_grade_scheme: str


def _key(label: str | None) -> str:
    """Case-, space- and hyphen-insensitive key for region/subdivision names."""
    if label is None:
        return ""
    return "".join(ch for ch in label.strip().lower() if ch not in {" ", "-", "_", "\t"})


@dataclass(frozen=True)
class AuthorityGraph:
    schema_version: int
    graph_version: str
    generated_at: str
    authorities: dict[str, Authority]
    families: dict[str, FrameworkFamily]
    countries: dict[str, CountryEntry]
    subdivisions: dict[str, SubdivisionEntry]
    aliases: dict[str, AuthorityAlias]
    unmapped_grade_scheme_ids: tuple[str, ...]
    _versions: dict[str, AuthorityEdition] = field(default_factory=dict, repr=False)
    _family_by_legacy_code: dict[str, FrameworkFamily] = field(default_factory=dict, repr=False)
    _subdivision_by_key: dict[tuple[str, str], SubdivisionEntry] = field(
        default_factory=dict, repr=False
    )

    # ── lookups ───────────────────────────────────────────────────────

    def authority(self, authority_id: str | None) -> Authority:
        found = self.authorities.get((authority_id or "").strip())
        if found is None:
            raise UnknownAuthorityError(f"unknown authority '{authority_id}'")
        return found

    def get_authority(self, authority_id: str | None) -> Authority | None:
        return self.authorities.get((authority_id or "").strip())

    def version(self, version_id: str | None) -> AuthorityEdition:
        found = self._versions.get((version_id or "").strip())
        if found is None:
            raise UnknownAuthorityVersionError(f"unknown authority version '{version_id}'")
        return found

    def get_version(self, version_id: str | None) -> AuthorityEdition | None:
        return self._versions.get((version_id or "").strip())

    def all_versions(self) -> tuple[AuthorityEdition, ...]:
        return tuple(self._versions[k] for k in sorted(self._versions))

    def family_for_legacy_code(self, legacy_code: str | None) -> FrameworkFamily | None:
        return self._family_by_legacy_code.get((legacy_code or "").strip().upper())

    def alias(self, code: str | None) -> AuthorityAlias | None:
        return self.aliases.get((code or "").strip().upper())

    def country(self, code: str | None) -> CountryEntry | None:
        return self.countries.get((code or "").strip().upper())

    def subdivision(self, code: str | None) -> SubdivisionEntry | None:
        return self.subdivisions.get((code or "").strip().upper())

    def subdivision_for_region(self, country: str, region: str | None) -> SubdivisionEntry | None:
        """Resolve a free-text region ("England", "TX", "Abu Dhabi", "GB-ENG")
        to a declared subdivision. Exact (normalized) match only — an
        unrecognised region is NEVER guessed."""
        if not region:
            return None
        c = country.strip().upper()
        direct = self.subdivisions.get(region.strip().upper())
        if direct is not None and direct.country == c:
            return direct
        return self._subdivision_by_key.get((c, _key(region)))

    def children(self, authority_id: str) -> tuple[Authority, ...]:
        return tuple(
            a
            for a in sorted(self.authorities.values(), key=lambda a: a.authority_id)
            if a.parent_authority_id == authority_id
        )

    def authorities_in_country(
        self, country: str, selectable_only: bool = True
    ) -> tuple[Authority, ...]:
        c = country.strip().upper()
        return tuple(
            a
            for a in sorted(self.authorities.values(), key=lambda a: a.authority_id)
            if a.country == c and (a.selectable or not selectable_only)
        )

    def authorities_at_path(self, path: tuple[str, ...]) -> tuple[Authority, ...]:
        return tuple(
            a
            for a in sorted(self.authorities.values(), key=lambda a: a.authority_id)
            if a.jurisdiction_path == tuple(path)
        )

    def school_frameworks(self) -> tuple[Authority, ...]:
        return tuple(
            a
            for a in sorted(self.authorities.values(), key=lambda a: a.authority_id)
            if a.authority_type == "school_framework" and a.selectable
        )

    def edition_effective_on(
        self, authority: Authority, on: date
    ) -> tuple[AuthorityEdition | None, str | None]:
        """The single edition effective on ``on``.

        Returns ``(edition, None)`` when exactly one edition applies, or
        ``(None, reason)`` — ``no_edition_effective`` when none does,
        ``edition_ambiguous`` when more than one does. An undated edition
        (no ``effectiveFrom``) is effective at every date; a graph may only
        carry one undated edition per authority, so ambiguity means the
        table itself needs a date, never that the resolver should guess.
        """
        effective = [e for e in authority.editions if e.is_effective_on(on)]
        if not effective:
            return None, "no_edition_effective"
        if len(effective) > 1:
            return None, "edition_ambiguous"
        return effective[0], None

    def is_grade_scheme_named_unmapped(self, scheme_id: str | None) -> bool:
        return (scheme_id or "") in self.unmapped_grade_scheme_ids


# ── Parsing ───────────────────────────────────────────────────────────


def _date(value: Any) -> date | None:
    if value in (None, ""):
        return None
    return date.fromisoformat(str(value))


def parse_graph(raw: dict[str, Any]) -> AuthorityGraph:
    """Build an :class:`AuthorityGraph` from the artifact dict, validating
    referential integrity fail-closed. Exposed so tests can load synthetic
    graphs (version transitions, conflicts) without touching the artifact."""
    authorities: dict[str, Authority] = {}
    versions: dict[str, AuthorityEdition] = {}
    supersedes_links: dict[str, str] = {}

    for a in raw.get("authorities", []):
        aid = str(a["authorityId"])
        if aid in authorities:
            raise AuthorityGraphError(f"duplicate authority id '{aid}'")
        if a["authorityType"] not in AUTHORITY_TYPES:
            raise AuthorityGraphError(f"{aid}: unknown authority type '{a['authorityType']}'")
        languages = tuple(str(x) for x in (a.get("languages") or ()))
        if not languages:
            # A language pin is exact or explicitly unresolved; an authority
            # with no languages could never pin one.
            raise AuthorityGraphError(f"{aid}: an authority must declare at least one language")
        subjects = tuple(str(x) for x in (a.get("subjects") or ()))
        subjects_evidence = str(a.get("subjectsEvidence") or SUBJECTS_NOT_EVIDENCED)
        if subjects and subjects_evidence == SUBJECTS_NOT_EVIDENCED:
            raise AuthorityGraphError(f"{aid}: declares subjects without subjectsEvidence")
        if not subjects and subjects_evidence != SUBJECTS_NOT_EVIDENCED:
            raise AuthorityGraphError(
                f"{aid}: subjectsEvidence names evidence but declares no subjects"
            )
        editions: list[AuthorityEdition] = []
        for e in a.get("editions", []):
            ed = AuthorityEdition(
                version_id=str(e["versionId"]),
                authority_id=str(e.get("authorityId") or aid),
                edition=str(e.get("edition", "")),
                effective_from=_date(e.get("effectiveFrom")),
                effective_to=_date(e.get("effectiveTo")),
                supersedes_version_id=e.get("supersedesVersionId"),
                languages=tuple(e.get("languages") or languages),
                grade_scheme_id=e.get("gradeSchemeId", a.get("gradeSchemeId")),
                source_card_ids=tuple(e.get("sourceCardIds") or ()),
                evidence=str(e.get("evidence", "")),
                subjects=tuple(
                    str(x) for x in (e["subjects"] if e.get("subjects") is not None else subjects)
                ),
            )
            editions.append(ed)
            if ed.authority_id == aid:
                if ed.version_id in versions:
                    raise AuthorityGraphError(f"duplicate version id '{ed.version_id}'")
                versions[ed.version_id] = ed
                if ed.supersedes_version_id:
                    supersedes_links[ed.version_id] = ed.supersedes_version_id
        if not editions:
            raise AuthorityGraphError(f"{aid}: an authority must carry at least one edition")
        authorities[aid] = Authority(
            authority_id=aid,
            display_name=str(a.get("displayName", aid)),
            authority_type=str(a["authorityType"]),
            jurisdiction_path=tuple(str(p) for p in a.get("jurisdictionPath", [])),
            parent_authority_id=a.get("parentAuthorityId"),
            framework_family_id=a.get("frameworkFamilyId"),
            framework_family_name=a.get("frameworkFamilyName"),
            legacy_framework_code=a.get("legacyFrameworkCode"),
            languages=languages,
            grade_scheme_id=a.get("gradeSchemeId"),
            editions=tuple(editions),
            sync_source_ids=tuple(a.get("syncSourceIds") or ()),
            source_card_ids=tuple(a.get("sourceCardIds") or ()),
            notes=str(a.get("notes", "")),
            selectable=bool(a.get("selectable", True)),
            subjects=subjects,
            subjects_evidence=subjects_evidence,
        )

    # Delegated editions (school-framework choices) must point at real rows.
    for a in authorities.values():
        if a.parent_authority_id is not None and a.parent_authority_id not in authorities:
            raise AuthorityGraphError(f"{a.authority_id}: unknown parent '{a.parent_authority_id}'")
        for e in a.editions:
            if e.authority_id != a.authority_id and e.version_id not in versions:
                raise AuthorityGraphError(
                    f"{a.authority_id}: delegated edition '{e.version_id}' does not exist"
                )
    for vid, sup in supersedes_links.items():
        if sup not in versions:
            raise AuthorityGraphError(f"{vid} supersedes unknown version '{sup}'")
    # Derive superseded_by WITHOUT touching the stored row content.
    superseded_by: dict[str, str] = {}
    for vid, sup in supersedes_links.items():
        if sup in superseded_by:
            raise AuthorityGraphError(f"version '{sup}' is superseded by two rows")
        superseded_by[sup] = vid
    if superseded_by:
        for vid, successor in superseded_by.items():
            versions[vid] = AuthorityEdition(
                **{**versions[vid].__dict__, "superseded_by_version_id": successor}
            )
        for aid, a in list(authorities.items()):
            new_editions = tuple(
                versions[e.version_id] if e.authority_id == aid and e.version_id in versions else e
                for e in a.editions
            )
            authorities[aid] = Authority(**{**a.__dict__, "editions": new_editions})

    families: dict[str, FrameworkFamily] = {}
    for f in raw.get("frameworkFamilies", []):
        fam = FrameworkFamily(
            family_id=str(f["familyId"]),
            display_name=str(f.get("displayName", f["familyId"])),
            legacy_framework_code=f.get("legacyFrameworkCode"),
            owner_authority_id=str(f["ownerAuthorityId"]),
        )
        if fam.owner_authority_id not in authorities:
            raise AuthorityGraphError(
                f"family {fam.family_id}: unknown owner '{fam.owner_authority_id}'"
            )
        families[fam.family_id] = fam
    for a in authorities.values():
        if a.framework_family_id is not None and a.framework_family_id not in families:
            raise AuthorityGraphError(
                f"{a.authority_id}: unknown framework family '{a.framework_family_id}'"
            )

    countries: dict[str, CountryEntry] = {}
    for c in raw.get("countries", []):
        country_entry = CountryEntry(
            code=str(c["code"]).upper(),
            name=str(c.get("name", c["code"])),
            default_authority_id=c.get("defaultAuthorityId"),
            selection_required_reason=c.get("selectionRequiredReason"),
        )
        if (
            country_entry.default_authority_id is not None
            and country_entry.default_authority_id not in authorities
        ):
            raise AuthorityGraphError(f"country {country_entry.code}: unknown default authority")
        countries[country_entry.code] = country_entry

    subdivisions: dict[str, SubdivisionEntry] = {}
    sub_by_key: dict[tuple[str, str], SubdivisionEntry] = {}
    for s in raw.get("subdivisions", []):
        sub_entry = SubdivisionEntry(
            code=str(s["code"]).upper(),
            country=str(s["country"]).upper(),
            name=str(s.get("name", s["code"])),
            aliases=tuple(str(x) for x in s.get("aliases", [])),
            default_authority_id=s.get("defaultAuthorityId"),
        )
        if sub_entry.country not in countries:
            raise AuthorityGraphError(
                f"subdivision {sub_entry.code}: unknown country {sub_entry.country}"
            )
        if (
            sub_entry.default_authority_id is not None
            and sub_entry.default_authority_id not in authorities
        ):
            raise AuthorityGraphError(f"subdivision {sub_entry.code}: unknown default authority")
        subdivisions[sub_entry.code] = sub_entry
        for label in (sub_entry.name, sub_entry.code, *sub_entry.aliases):
            k = (sub_entry.country, _key(label))
            existing = sub_by_key.get(k)
            if existing is not None and existing.code != sub_entry.code:
                raise AuthorityGraphError(
                    f"region label '{label}' is ambiguous between {existing.code} and {sub_entry.code}"
                )
            sub_by_key[k] = sub_entry

    for a in authorities.values():
        if a.jurisdiction_path:
            if a.jurisdiction_path[0] not in countries:
                raise AuthorityGraphError(f"{a.authority_id}: unknown country in path")
            for code in a.jurisdiction_path[1:]:
                if code not in subdivisions:
                    raise AuthorityGraphError(
                        f"{a.authority_id}: unknown subdivision '{code}' in path"
                    )

    aliases: dict[str, AuthorityAlias] = {}
    for al in raw.get("aliases", []):
        alias_entry = AuthorityAlias(
            alias=str(al["alias"]).upper(),
            alias_kind=str(al.get("aliasKind", "legacy_country_code")),
            iso_country=str(al.get("isoCountry", al["alias"])).upper(),
            default_authority_id=al.get("defaultAuthorityId"),
            candidate_authority_ids=tuple(al.get("candidateAuthorityIds") or ()),
            # Fail closed: an alias whose lossiness is unknown is treated as lossy.
            lossy=bool(al.get("lossy", True)),
            loss_reason=al.get("lossReason"),
            legacy_framework_name=str(al.get("legacyFrameworkName", "")),
            legacy_framework_code=str(al.get("legacyFrameworkCode", "")),
            legacy_grade_scheme=str(al.get("legacyGradeScheme", "")),
        )
        for cid in (alias_entry.default_authority_id, *alias_entry.candidate_authority_ids):
            if cid is not None and cid not in authorities:
                raise AuthorityGraphError(f"alias {alias_entry.alias}: unknown authority '{cid}'")
        aliases[alias_entry.alias] = alias_entry

    family_by_code = {
        (f.legacy_framework_code or "").upper(): f
        for f in families.values()
        if f.legacy_framework_code
    }

    return AuthorityGraph(
        schema_version=int(raw.get("schemaVersion", 0)),
        graph_version=str(raw.get("graphVersion", "")),
        generated_at=str(raw.get("generatedAt", "")),
        authorities=authorities,
        families=families,
        countries=countries,
        subdivisions=subdivisions,
        aliases=aliases,
        unmapped_grade_scheme_ids=tuple(raw.get("unmappedGradeSchemeIds") or ()),
        _versions=versions,
        _family_by_legacy_code=family_by_code,
        _subdivision_by_key=sub_by_key,
    )


def bundled_graph_raw() -> dict[str, Any]:
    return json.loads(resources.files("curriculum_svc.data").joinpath(_ARTIFACT).read_text("utf-8"))


@lru_cache(maxsize=1)
def get_graph() -> AuthorityGraph:
    """The (memoized) bundled authority graph."""
    return parse_graph(bundled_graph_raw())


def authority_to_dict(a: Authority) -> dict[str, Any]:
    """Wire shape of an authority record (matches the
    ``CurriculumAuthorityRecord`` contract)."""
    return {
        "authorityId": a.authority_id,
        "displayName": a.display_name,
        "authorityType": a.authority_type,
        "jurisdictionPath": list(a.jurisdiction_path),
        "parentAuthorityId": a.parent_authority_id,
        "frameworkFamilyId": a.framework_family_id,
        "frameworkFamilyName": a.framework_family_name,
        "legacyFrameworkCode": a.legacy_framework_code,
        "languages": list(a.languages),
        "gradeSchemeId": a.grade_scheme_id,
        "subjects": list(a.subjects),
        "subjectsEvidence": a.subjects_evidence,
        "editions": [edition_to_dict(e) for e in a.editions],
        "syncSourceIds": list(a.sync_source_ids),
        "sourceCardIds": list(a.source_card_ids),
        "selectable": a.selectable,
        "notes": a.notes,
    }


def edition_to_dict(e: AuthorityEdition) -> dict[str, Any]:
    return {
        "versionId": e.version_id,
        "authorityId": e.authority_id,
        "edition": e.edition,
        "effectiveFrom": e.effective_from.isoformat() if e.effective_from else None,
        "effectiveTo": e.effective_to.isoformat() if e.effective_to else None,
        "supersedesVersionId": e.supersedes_version_id,
        "supersededByVersionId": e.superseded_by_version_id,
        "languages": list(e.languages),
        "gradeSchemeId": e.grade_scheme_id,
        "subjects": list(e.subjects),
        "sourceCardIds": list(e.source_card_ids),
        "evidence": e.evidence,
        "recordDigest": e.record_digest(),
    }


def alias_to_dict(al: AuthorityAlias) -> dict[str, Any]:
    return {
        "alias": al.alias,
        "aliasKind": al.alias_kind,
        "isoCountry": al.iso_country,
        "defaultAuthorityId": al.default_authority_id,
        "candidateAuthorityIds": list(al.candidate_authority_ids),
        "lossy": al.lossy,
        "lossReason": al.loss_reason,
        "legacyFrameworkName": al.legacy_framework_name,
        "legacyFrameworkCode": al.legacy_framework_code,
        "legacyGradeScheme": al.legacy_grade_scheme,
    }
