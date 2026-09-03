#!/usr/bin/env python3
"""
Deterministic compiler for the curriculum authority graph (CC-12).

Compiles the compact source tables in this file into
``services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json``
— the versioned authority graph that replaced the 19-row country-level
``FRAMEWORKS`` registry. The JSON is what the service reads at runtime;
this script is the thing humans edit. CI runs ``--check`` to fail the build
when the committed artifact drifts from these tables.

What the graph asserts (and only this):

* which curriculum AUTHORITIES exist (a stable ``authorityId`` slug), their
  type, ISO-3166 ``jurisdictionPath`` (country + optional subdivision), parent,
  framework family, languages, grade scheme, evidenced ``subjects`` (with the
  evidence named, or ``not_evidenced``), and their EDITIONS (version rows
  with effective dates and a forward ``supersedesVersionId`` link);
* which jurisdictions (countries / ISO-3166-2 subdivisions) have a single
  unambiguous default authority, and which REQUIRE a selection;
* how the OLD country-level registry codes map onto the graph (``aliases``),
  with every lossy collapse named rather than silently defaulted.

What the graph never asserts: that any authority has seeded, crosswalked,
content-grounded, training-eligible or certified curriculum. Coverage is
DERIVED at runtime from the served catalogue (``curriculum_svc.coverage``);
a row here means exactly ``registered`` and nothing more.

Determinism: authorities/aliases/subdivisions are sorted by id, JSON is
emitted with a stable 2-space indent, and ``generatedAt`` is a fixed
constant (bumped only when the format changes). ``graphVersion`` is a
content hash so any change to the tables yields a new, pinnable version.

Usage::

    python build_authority_graph.py            # regenerate in place
    python build_authority_graph.py --check    # exit 1 if the artifact is stale
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[3]
_PACKAGE_DATA_DIR = _REPO_ROOT / "services" / "curriculum-svc" / "src" / "curriculum_svc" / "data"
_ARTIFACT_PATH = _PACKAGE_DATA_DIR / "curriculum_authorities.json"

SCHEMA_VERSION = 1
# Bumped only when the artifact FORMAT changes — never a wall-clock time.
GRAPH_GENERATED_AT = "2026-09-01T00:00:00Z"

AUTHORITY_TYPES = (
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

COVERAGE_STATES = (
    "registered",
    "source_discovered",
    "reference_ingested",
    "crosswalked",
    "content_grounded",
    "training_eligible",
    "certified",
)

EVIDENCE_REGISTERED_ONLY = "registered_only"

#: ``subjectsEvidence`` value REQUIRED when an authority declares no subjects.
#: A subject list is a claim about what the framework covers; an empty list
#: must say why (nothing evidenced yet) rather than read as "no subjects".
SUBJECTS_NOT_EVIDENCED = "not_evidenced"

#: The AIVO platform baseline's subject ids — exactly the subjects the seed
#: catalogue (`packages/skill-graphs/data/catalogue.generated.json`) ships
#: approved `aivo_global` packs for. The snapshot compiler refuses a pack
#: whose subject its framework owner does not declare, so this list can never
#: silently lag the served catalogue.
_AIVO_PLATFORM_SUBJECTS = [
    "art",
    "coding",
    "engineering",
    "executive-function",
    "geography",
    "life",
    "math",
    "music",
    "physical-education",
    "reading",
    "science",
    "social",
    "social-studies",
    "speech",
    "world-languages",
    "writing",
]


class BuildError(RuntimeError):
    """A structural defect in the source tables (duplicate id, dangling ref, …)."""


# ── Compact source tables ─────────────────────────────────────────────
#
# Each authority tuple:
#   (authority_id, display_name, authority_type, jurisdiction_path, parent_id,
#    framework_family_id, framework_family_name, legacy_framework_code,
#    languages, grade_scheme_id, editions, sync_source_ids, notes)
#
# ``editions`` is a list of (version_suffix, edition_label, effective_from,
# effective_to, supersedes_suffix, evidence). A single ("unspecified", …,
# registered_only) edition means: the authority is REGISTERED, its current
# edition has not been evidenced by a source card yet, and any pin to it
# says so explicitly.

_UNSPEC = [("unspecified", "unspecified", None, None, None, EVIDENCE_REGISTERED_ONLY)]

# ISO-3166-2 subdivision tables: (code, name, aliases)
_US_STATES: list[tuple[str, str, str, str, str]] = [
    # (iso, name, agency_slug, agency_display, framework_family_name)
    ("AL", "Alabama", "alsde", "Alabama State Department of Education", "Alabama Course of Study"),
    (
        "AK",
        "Alaska",
        "deed",
        "Alaska Department of Education & Early Development",
        "Alaska Content Standards",
    ),
    ("AZ", "Arizona", "ade", "Arizona Department of Education", "Arizona Academic Standards"),
    ("AR", "Arkansas", "dese", "Arkansas Department of Education", "Arkansas Academic Standards"),
    (
        "CA",
        "California",
        "cde",
        "California Department of Education",
        "California Common Core + NGSS",
    ),
    ("CO", "Colorado", "cde", "Colorado Department of Education", "Colorado Academic Standards"),
    (
        "CT",
        "Connecticut",
        "csde",
        "Connecticut State Department of Education",
        "Connecticut Core Standards",
    ),
    ("DE", "Delaware", "ddoe", "Delaware Department of Education", "Delaware Content Standards"),
    (
        "DC",
        "District of Columbia",
        "osse",
        "DC Office of the State Superintendent of Education",
        "DC Common Core State Standards",
    ),
    ("FL", "Florida", "fdoe", "Florida Department of Education", "Florida B.E.S.T. Standards"),
    (
        "GA",
        "Georgia",
        "gadoe",
        "Georgia Department of Education",
        "Georgia Standards of Excellence",
    ),
    ("HI", "Hawaii", "hidoe", "Hawaii State Department of Education", "Hawaii Common Core"),
    ("ID", "Idaho", "sde", "Idaho State Department of Education", "Idaho Content Standards"),
    ("IL", "Illinois", "isbe", "Illinois State Board of Education", "Illinois Learning Standards"),
    ("IN", "Indiana", "idoe", "Indiana Department of Education", "Indiana Academic Standards"),
    ("IA", "Iowa", "doe", "Iowa Department of Education", "Iowa Core"),
    ("KS", "Kansas", "ksde", "Kansas State Department of Education", "Kansas Curricular Standards"),
    ("KY", "Kentucky", "kde", "Kentucky Department of Education", "Kentucky Academic Standards"),
    ("LA", "Louisiana", "ldoe", "Louisiana Department of Education", "Louisiana Student Standards"),
    ("ME", "Maine", "doe", "Maine Department of Education", "Maine Learning Results"),
    (
        "MD",
        "Maryland",
        "msde",
        "Maryland State Department of Education",
        "Maryland College and Career Ready",
    ),
    (
        "MA",
        "Massachusetts",
        "dese",
        "Massachusetts Department of Elementary and Secondary Education",
        "Massachusetts Curriculum Frameworks",
    ),
    ("MI", "Michigan", "mde", "Michigan Department of Education", "Michigan Merit Curriculum"),
    ("MN", "Minnesota", "mde", "Minnesota Department of Education", "Minnesota Academic Standards"),
    (
        "MS",
        "Mississippi",
        "mde",
        "Mississippi Department of Education",
        "Mississippi College and Career Ready",
    ),
    (
        "MO",
        "Missouri",
        "dese",
        "Missouri Department of Elementary and Secondary Education",
        "Missouri Learning Standards",
    ),
    ("MT", "Montana", "opi", "Montana Office of Public Instruction", "Montana Content Standards"),
    (
        "NE",
        "Nebraska",
        "nde",
        "Nebraska Department of Education",
        "Nebraska College and Career Ready",
    ),
    ("NV", "Nevada", "nde", "Nevada Department of Education", "Nevada Academic Content Standards"),
    (
        "NH",
        "New Hampshire",
        "doe",
        "New Hampshire Department of Education",
        "New Hampshire College and Career Ready",
    ),
    (
        "NJ",
        "New Jersey",
        "njdoe",
        "New Jersey Department of Education",
        "New Jersey Student Learning Standards",
    ),
    (
        "NM",
        "New Mexico",
        "ped",
        "New Mexico Public Education Department",
        "New Mexico Content Standards",
    ),
    (
        "NY",
        "New York",
        "nysed",
        "New York State Education Department",
        "New York State Learning Standards",
    ),
    (
        "NC",
        "North Carolina",
        "ncdpi",
        "North Carolina Department of Public Instruction",
        "North Carolina Standard Course of Study",
    ),
    (
        "ND",
        "North Dakota",
        "dpi",
        "North Dakota Department of Public Instruction",
        "North Dakota Content Standards",
    ),
    ("OH", "Ohio", "ode", "Ohio Department of Education and Workforce", "Ohio Learning Standards"),
    (
        "OK",
        "Oklahoma",
        "osde",
        "Oklahoma State Department of Education",
        "Oklahoma Academic Standards",
    ),
    ("OR", "Oregon", "ode", "Oregon Department of Education", "Oregon Content Standards"),
    (
        "PA",
        "Pennsylvania",
        "pde",
        "Pennsylvania Department of Education",
        "Pennsylvania Core Standards",
    ),
    (
        "RI",
        "Rhode Island",
        "ride",
        "Rhode Island Department of Education",
        "Rhode Island Core Standards",
    ),
    (
        "SC",
        "South Carolina",
        "scde",
        "South Carolina Department of Education",
        "South Carolina College and Career Ready",
    ),
    (
        "SD",
        "South Dakota",
        "doe",
        "South Dakota Department of Education",
        "South Dakota Content Standards",
    ),
    (
        "TN",
        "Tennessee",
        "tdoe",
        "Tennessee Department of Education",
        "Tennessee Academic Standards",
    ),
    ("TX", "Texas", "tea", "Texas Education Agency", "Texas Essential Knowledge and Skills"),
    ("UT", "Utah", "usbe", "Utah State Board of Education", "Utah Core Standards"),
    ("VT", "Vermont", "aoe", "Vermont Agency of Education", "Vermont Framework of Standards"),
    (
        "VA",
        "Virginia",
        "vdoe",
        "Virginia Department of Education",
        "Virginia Standards of Learning",
    ),
    (
        "WA",
        "Washington",
        "ospi",
        "Washington Office of Superintendent of Public Instruction",
        "Washington State Learning Standards",
    ),
    (
        "WV",
        "West Virginia",
        "wvde",
        "West Virginia Department of Education",
        "West Virginia College and Career Readiness",
    ),
    (
        "WI",
        "Wisconsin",
        "dpi",
        "Wisconsin Department of Public Instruction",
        "Wisconsin Academic Standards",
    ),
    (
        "WY",
        "Wyoming",
        "wde",
        "Wyoming Department of Education",
        "Wyoming Content and Performance Standards",
    ),
]

_CA_PROVINCES: list[tuple[str, str, str, str, str, list[str]]] = [
    # (iso, name, type, agency_slug, agency_display, languages)
    ("AB", "Alberta", "province", "education", "Alberta Education", ["en-CA", "fr-CA"]),
    (
        "BC",
        "British Columbia",
        "province",
        "moe",
        "British Columbia Ministry of Education and Child Care",
        ["en-CA", "fr-CA"],
    ),
    (
        "MB",
        "Manitoba",
        "province",
        "education",
        "Manitoba Education and Early Childhood Learning",
        ["en-CA", "fr-CA"],
    ),
    (
        "NB",
        "New Brunswick",
        "province",
        "eecd",
        "New Brunswick Department of Education and Early Childhood Development",
        ["en-CA", "fr-CA"],
    ),
    (
        "NL",
        "Newfoundland and Labrador",
        "province",
        "education",
        "Newfoundland and Labrador Department of Education",
        ["en-CA", "fr-CA"],
    ),
    (
        "NS",
        "Nova Scotia",
        "province",
        "eecd",
        "Nova Scotia Department of Education and Early Childhood Development",
        ["en-CA", "fr-CA"],
    ),
    ("ON", "Ontario", "province", "moe", "Ontario Ministry of Education", ["en-CA", "fr-CA"]),
    (
        "PE",
        "Prince Edward Island",
        "province",
        "education",
        "Prince Edward Island Department of Education and Early Years",
        ["en-CA", "fr-CA"],
    ),
    ("QC", "Quebec", "province", "meq", "Ministère de l'Éducation du Québec", ["fr-CA", "en-CA"]),
    (
        "SK",
        "Saskatchewan",
        "province",
        "moe",
        "Saskatchewan Ministry of Education",
        ["en-CA", "fr-CA"],
    ),
    (
        "NT",
        "Northwest Territories",
        "territory",
        "ece",
        "Northwest Territories Department of Education, Culture and Employment",
        ["en-CA", "fr-CA"],
    ),
    (
        "NU",
        "Nunavut",
        "territory",
        "education",
        "Nunavut Department of Education",
        ["en-CA", "iu", "fr-CA"],
    ),
    ("YT", "Yukon", "territory", "education", "Yukon Department of Education", ["en-CA", "fr-CA"]),
]

_AU_STATES: list[tuple[str, str, str, str, str]] = [
    ("NSW", "New South Wales", "state", "nesa", "NSW Education Standards Authority"),
    ("VIC", "Victoria", "state", "vcaa", "Victorian Curriculum and Assessment Authority"),
    ("QLD", "Queensland", "state", "qcaa", "Queensland Curriculum and Assessment Authority"),
    (
        "WA",
        "Western Australia",
        "state",
        "scsa",
        "School Curriculum and Standards Authority (Western Australia)",
    ),
    ("SA", "South Australia", "state", "education", "South Australia Department for Education"),
    (
        "TAS",
        "Tasmania",
        "state",
        "education",
        "Tasmania Department for Education, Children and Young People",
    ),
    ("ACT", "Australian Capital Territory", "territory", "education", "ACT Education Directorate"),
    (
        "NT",
        "Northern Territory",
        "territory",
        "education",
        "Northern Territory Department of Education",
    ),
]

_DE_LAENDER: list[tuple[str, str, str, str]] = [
    ("BW", "Baden-Württemberg", "km", "Ministerium für Kultus, Jugend und Sport Baden-Württemberg"),
    ("BY", "Bayern", "stmuk", "Bayerisches Staatsministerium für Unterricht und Kultus"),
    ("BE", "Berlin", "senbjf", "Senatsverwaltung für Bildung, Jugend und Familie Berlin"),
    ("BB", "Brandenburg", "mbjs", "Ministerium für Bildung, Jugend und Sport Brandenburg"),
    ("HB", "Bremen", "skb", "Senatorin für Kinder und Bildung Bremen"),
    ("HH", "Hamburg", "bsb", "Behörde für Schule und Berufsbildung Hamburg"),
    ("HE", "Hessen", "hkm", "Hessisches Kultusministerium"),
    (
        "MV",
        "Mecklenburg-Vorpommern",
        "bm",
        "Ministerium für Bildung und Kindertagesförderung Mecklenburg-Vorpommern",
    ),
    ("NI", "Niedersachsen", "mk", "Niedersächsisches Kultusministerium"),
    ("NW", "Nordrhein-Westfalen", "msb", "Ministerium für Schule und Bildung Nordrhein-Westfalen"),
    ("RP", "Rheinland-Pfalz", "bm", "Ministerium für Bildung Rheinland-Pfalz"),
    ("SL", "Saarland", "mbk", "Ministerium für Bildung und Kultur Saarland"),
    ("SN", "Sachsen", "smk", "Sächsisches Staatsministerium für Kultus"),
    ("ST", "Sachsen-Anhalt", "mb", "Ministerium für Bildung Sachsen-Anhalt"),
    (
        "SH",
        "Schleswig-Holstein",
        "bimi",
        "Ministerium für Allgemeine und Berufliche Bildung Schleswig-Holstein",
    ),
    ("TH", "Thüringen", "tmbjs", "Thüringer Ministerium für Bildung, Jugend und Sport"),
]

_IN_STATE_BOARDS: list[tuple[str, str, str, str, list[str]]] = [
    # (iso, state name, board slug, board display, languages)
    (
        "MH",
        "Maharashtra",
        "msbshse",
        "Maharashtra State Board of Secondary and Higher Secondary Education",
        ["mr-IN", "en-IN", "hi-IN"],
    ),
    (
        "TN",
        "Tamil Nadu",
        "dge",
        "Tamil Nadu State Board (Directorate of Government Examinations)",
        ["ta-IN", "en-IN"],
    ),
    (
        "KA",
        "Karnataka",
        "kseab",
        "Karnataka School Examination and Assessment Board",
        ["kn-IN", "en-IN"],
    ),
    ("KL", "Kerala", "scert", "Kerala State Board (SCERT Kerala)", ["ml-IN", "en-IN"]),
    (
        "UP",
        "Uttar Pradesh",
        "upmsp",
        "Uttar Pradesh Madhyamik Shiksha Parishad",
        ["hi-IN", "en-IN"],
    ),
    ("WB", "West Bengal", "wbbse", "West Bengal Board of Secondary Education", ["bn-IN", "en-IN"]),
    (
        "GJ",
        "Gujarat",
        "gseb",
        "Gujarat Secondary and Higher Secondary Education Board",
        ["gu-IN", "en-IN"],
    ),
    (
        "AP",
        "Andhra Pradesh",
        "bse",
        "Board of Secondary Education, Andhra Pradesh",
        ["te-IN", "en-IN"],
    ),
    ("TG", "Telangana", "bse", "Board of Secondary Education, Telangana", ["te-IN", "en-IN"]),
    ("RJ", "Rajasthan", "rbse", "Board of Secondary Education, Rajasthan", ["hi-IN", "en-IN"]),
    (
        "MP",
        "Madhya Pradesh",
        "mpbse",
        "Madhya Pradesh Board of Secondary Education",
        ["hi-IN", "en-IN"],
    ),
]

_NG_STATES: list[tuple[str, str]] = [
    ("AB", "Abia"),
    ("AD", "Adamawa"),
    ("AK", "Akwa Ibom"),
    ("AN", "Anambra"),
    ("BA", "Bauchi"),
    ("BY", "Bayelsa"),
    ("BE", "Benue"),
    ("BO", "Borno"),
    ("CR", "Cross River"),
    ("DE", "Delta"),
    ("EB", "Ebonyi"),
    ("ED", "Edo"),
    ("EK", "Ekiti"),
    ("EN", "Enugu"),
    ("FC", "Federal Capital Territory"),
    ("GO", "Gombe"),
    ("IM", "Imo"),
    ("JI", "Jigawa"),
    ("KD", "Kaduna"),
    ("KN", "Kano"),
    ("KT", "Katsina"),
    ("KE", "Kebbi"),
    ("KO", "Kogi"),
    ("KW", "Kwara"),
    ("LA", "Lagos"),
    ("NA", "Nasarawa"),
    ("NI", "Niger"),
    ("OG", "Ogun"),
    ("ON", "Ondo"),
    ("OS", "Osun"),
    ("OY", "Oyo"),
    ("PL", "Plateau"),
    ("RI", "Rivers"),
    ("SO", "Sokoto"),
    ("TA", "Taraba"),
    ("YO", "Yobe"),
    ("ZA", "Zamfara"),
]

_AE_EMIRATES: list[tuple[str, str, list[str]]] = [
    ("AZ", "Abu Dhabi", ["Abu Dhabi", "Abu-Dhabi", "AbuDhabi"]),
    ("AJ", "Ajman", ["Ajman"]),
    ("FU", "Fujairah", ["Fujairah"]),
    ("SH", "Sharjah", ["Sharjah"]),
    ("DU", "Dubai", ["Dubai"]),
    ("RK", "Ras Al Khaimah", ["Ras Al Khaimah", "Ras al-Khaimah", "RAK"]),
    ("UQ", "Umm Al Quwain", ["Umm Al Quwain", "UAQ"]),
]


def _authority(
    authority_id: str,
    display_name: str,
    authority_type: str,
    jurisdiction_path: list[str],
    parent_id: str | None,
    family_id: str | None,
    family_name: str | None,
    legacy_code: str | None,
    languages: list[str],
    grade_scheme_id: str | None,
    editions: list[tuple] | None = None,
    sync_source_ids: list[str] | None = None,
    notes: str = "",
    selectable: bool = True,
    subjects: list[str] | None = None,
    subjects_evidence: str | None = None,
) -> dict:
    """One authority row.

    ``subjects`` are the platform subject ids the framework is EVIDENCED to
    cover, with ``subjects_evidence`` naming the evidence. An authority with
    no evidenced subjects carries ``[]`` + ``"not_evidenced"`` — never an
    inferred list. ``compile_graph`` refuses the two inconsistent states
    (subjects without evidence, evidence without subjects).
    """
    return {
        "authorityId": authority_id,
        "displayName": display_name,
        "authorityType": authority_type,
        "jurisdictionPath": list(jurisdiction_path),
        "parentAuthorityId": parent_id,
        "frameworkFamilyId": family_id,
        "frameworkFamilyName": family_name,
        "legacyFrameworkCode": legacy_code,
        "languages": list(languages),
        "gradeSchemeId": grade_scheme_id,
        "subjects": sorted(set(subjects or [])),
        "subjectsEvidence": subjects_evidence
        if subjects_evidence is not None
        else SUBJECTS_NOT_EVIDENCED,
        "editions": list(editions if editions is not None else _UNSPEC),
        "syncSourceIds": list(sync_source_ids or []),
        "notes": notes,
        "selectable": selectable,
    }


def _source_authorities() -> list[dict]:
    out: list[dict] = []

    # ── United States ────────────────────────────────────────────────
    out.append(
        _authority(
            "us-ed",
            "U.S. Department of Education (federal context)",
            "federal_context",
            ["US"],
            None,
            None,
            None,
            None,
            ["en-US"],
            "US-K12",
            notes="No national curriculum exists in the United States; standards are set per state. "
            "This row is the federal CONTEXT only and is never a curriculum pin.",
            selectable=False,
        )
    )
    out.append(
        _authority(
            "us-ccss",
            "Common Core State Standards (NGA Center / CCSSO)",
            "consortium",
            ["US"],
            "us-ed",
            "us-ccss",
            "Common Core State Standards",
            "US-CCSS",
            ["en-US"],
            "US-K12",
            editions=[
                (
                    "2010",
                    "2010",
                    "2010-06-02",
                    None,
                    None,
                    "vendored_source:packages/content-pack/data/sources/ccss (CC BY 3.0 US, © 2010 NGA Center/CCSSO)",
                )
            ],
            sync_source_ids=["us-ccss-csp"],
            notes="A multi-state framework family adopted (in whole, in part, or not at all) by state "
            "authorities. Adoption is a per-state fact this graph does not assert.",
            subjects=["ela", "math"],
            subjects_evidence="vendored_source:packages/content-pack/data/sources/ccss — the CCSS "
            "are published for Mathematics and English Language Arts/Literacy only",
        )
    )
    for iso, name, slug, agency, family_name in _US_STATES:
        aid = f"us-{iso.lower()}-{slug}"
        out.append(
            _authority(
                aid,
                agency,
                "state",
                ["US", f"US-{iso}"],
                "us-ed",
                f"us-{iso.lower()}-standards",
                family_name,
                None,
                ["en-US"],
                "US-K12",
                notes=f"{name} state standards authority. Registered only; no standards ingested.",
            )
        )

    # ── United Kingdom — four nations, separately ─────────────────────
    out.append(
        _authority(
            "gb-eng-dfe",
            "Department for Education (England)",
            "constituent_nation",
            ["GB", "GB-ENG"],
            None,
            "gb-eng-nc",
            "National Curriculum in England",
            "UK-NC",
            ["en-GB"],
            "GB-KS",
            editions=[
                (
                    "nc-2014",
                    "2014",
                    "2014-09-01",
                    None,
                    None,
                    "public_record: National curriculum in England framework document, statutory from September 2014",
                )
            ],
            sync_source_ids=["gb-national-curriculum"],
            subjects=["ela", "math"],
            subjects_evidence="catalogue:packages/content-pack/data/gb/catalogue.json (mathematics, "
            "English) — the statutory framework lists further subjects that are not ingested; "
            "only ingested subjects are declared",
        )
    )
    out.append(
        _authority(
            "gb-sct-es",
            "Education Scotland / Scottish Government",
            "constituent_nation",
            ["GB", "GB-SCT"],
            None,
            "gb-sct-cfe",
            "Curriculum for Excellence",
            None,
            ["en-GB", "gd"],
            "GB-SCT-CFE",
            editions=[
                (
                    "cfe-2010",
                    "cfe-2010",
                    "2010-08-01",
                    None,
                    None,
                    "public_record: Curriculum for Excellence implemented from the 2010/11 session",
                )
            ],
        )
    )
    out.append(
        _authority(
            "gb-wls-hwb",
            "Welsh Government (Curriculum for Wales)",
            "constituent_nation",
            ["GB", "GB-WLS"],
            None,
            "gb-wls-cfw",
            "Curriculum for Wales",
            None,
            ["en-GB", "cy"],
            "GB-WLS-STEPS",
            editions=[
                (
                    "cfw-2022",
                    "cfw-2022",
                    "2022-09-01",
                    None,
                    None,
                    "public_record: Curriculum for Wales rolled out from September 2022",
                )
            ],
        )
    )
    out.append(
        _authority(
            "gb-nir-ccea",
            "Council for the Curriculum, Examinations and Assessment (Northern Ireland)",
            "constituent_nation",
            ["GB", "GB-NIR"],
            None,
            "gb-nir-nic",
            "Northern Ireland Curriculum",
            None,
            ["en-GB", "ga"],
            "GB-NIR-KS",
            editions=[
                (
                    "nic-2007",
                    "nic-2007",
                    "2007-09-01",
                    None,
                    None,
                    "public_record: revised Northern Ireland Curriculum phased in from September 2007",
                )
            ],
        )
    )

    # ── Republic of Ireland ───────────────────────────────────────────
    out.append(
        _authority(
            "ie-ncca",
            "National Council for Curriculum and Assessment (Ireland)",
            "national",
            ["IE"],
            None,
            "ie-ncca-curriculum",
            "Irish Primary / Junior Cycle / Senior Cycle curriculum",
            "IE-NC",
            ["en-IE", "ga"],
            "IE-CLASSES",
        )
    )

    # ── Canada — provinces and territories; no national curriculum ────
    out.append(
        _authority(
            "ca-cmec",
            "Council of Ministers of Education, Canada (coordination)",
            "coordination",
            ["CA"],
            None,
            None,
            None,
            None,
            ["en-CA", "fr-CA"],
            "CAN-GRADES",
            notes="Education is a provincial/territorial responsibility; CMEC coordinates but sets no "
            "curriculum. Never a curriculum pin.",
            selectable=False,
        )
    )
    for iso, name, kind, slug, agency, langs in _CA_PROVINCES:
        aid = f"ca-{iso.lower()}-{slug}"
        scheme = "CA-QC-LEVELS" if iso == "QC" else "CAN-GRADES"
        out.append(
            _authority(
                aid,
                agency,
                kind,
                ["CA", f"CA-{iso}"],
                "ca-cmec",
                f"ca-{iso.lower()}-curriculum",
                f"{name} curriculum",
                None,
                langs,
                scheme,
                notes=f"{name} curriculum authority. Registered only; no standards ingested.",
            )
        )

    # ── Australia ─────────────────────────────────────────────────────
    out.append(
        _authority(
            "au-acara",
            "Australian Curriculum, Assessment and Reporting Authority",
            "national",
            ["AU"],
            None,
            "au-acara-curriculum",
            "Australian Curriculum",
            "ACARA",
            ["en-AU"],
            "AU-YEARS",
            notes="National framework; each state/territory authority decides how it is implemented "
            "(some publish their own syllabuses). Country-level selection is therefore required.",
        )
    )
    for iso, name, kind, slug, agency in _AU_STATES:
        aid = f"au-{iso.lower()}-{slug}"
        out.append(
            _authority(
                aid,
                agency,
                kind,
                ["AU", f"AU-{iso}"],
                "au-acara",
                f"au-{iso.lower()}-curriculum",
                f"{name} implementation of the Australian Curriculum",
                None,
                ["en-AU"],
                "AU-YEARS",
                notes=f"{name} implementation context. Registered only.",
            )
        )

    # ── New Zealand ───────────────────────────────────────────────────
    out.append(
        _authority(
            "nz-moe",
            "New Zealand Ministry of Education",
            "national",
            ["NZ"],
            None,
            "nz-nzc",
            "The New Zealand Curriculum / Te Marautanga o Aotearoa",
            "NZC",
            ["en-NZ", "mi"],
            "NZ-LEVELS",
        )
    )

    # ── Germany — 16 Länder + KMK coordination ────────────────────────
    out.append(
        _authority(
            "de-kmk",
            "Kultusministerkonferenz (KMK) — Bildungsstandards coordination",
            "coordination",
            ["DE"],
            None,
            "de-kmk-bildungsstandards",
            "KMK Bildungsstandards",
            "DE-KMK",
            ["de-DE"],
            "DE-KLASSEN",
            notes="Cross-Land coordination of Bildungsstandards; each Land publishes its own Lehrplan. "
            "Country-level selection is therefore required. Never a curriculum pin.",
            selectable=False,
        )
    )
    for iso, name, slug, agency in _DE_LAENDER:
        aid = f"de-{iso.lower()}-{slug}"
        out.append(
            _authority(
                aid,
                agency,
                "land",
                ["DE", f"DE-{iso}"],
                "de-kmk",
                f"de-{iso.lower()}-lehrplan",
                f"{name} Lehrplan / Bildungsplan",
                None,
                ["de-DE"],
                "DE-KLASSEN",
                notes=f"{name} curriculum authority. Registered only; no standards ingested.",
            )
        )

    # ── India — national bodies and priority state boards ─────────────
    out.append(
        _authority(
            "in-ncert",
            "National Council of Educational Research and Training (India)",
            "national",
            ["IN"],
            None,
            "in-ncf",
            "National Curriculum Framework (NCERT)",
            None,
            ["en-IN", "hi-IN"],
            "IN-CLASSES",
            notes="Publishes the National Curriculum Framework and textbooks; boards adopt or adapt it.",
        )
    )
    out.append(
        _authority(
            "in-cbse",
            "Central Board of Secondary Education",
            "board",
            ["IN"],
            "in-ncert",
            "in-cbse-curriculum",
            "CBSE curriculum",
            "CBSE",
            ["en-IN", "hi-IN"],
            "IN-CLASSES",
        )
    )
    out.append(
        _authority(
            "in-cisce",
            "Council for the Indian School Certificate Examinations (ICSE / ISC)",
            "board",
            ["IN"],
            None,
            "in-cisce-curriculum",
            "CISCE curriculum (ICSE / ISC)",
            None,
            ["en-IN"],
            "IN-CLASSES",
        )
    )
    for iso, name, slug, board, langs in _IN_STATE_BOARDS:
        aid = f"in-{iso.lower()}-{slug}"
        out.append(
            _authority(
                aid,
                board,
                "board",
                ["IN", f"IN-{iso}"],
                "in-ncert",
                f"in-{iso.lower()}-state-board",
                f"{name} state board curriculum",
                None,
                langs,
                "IN-CLASSES",
                notes=f"{name} state board. Registered only; no standards ingested.",
            )
        )

    # ── United Arab Emirates — federal MoE, emirate regulators, frameworks
    out.append(
        _authority(
            "ae-moe",
            "United Arab Emirates Ministry of Education",
            "national",
            ["AE"],
            None,
            "ae-moe-curriculum",
            "UAE MoE national curriculum",
            "UAE-MOE",
            ["ar-AE", "en-AE"],
            "AE-CYCLE",
            sync_source_ids=["ae-moe"],
            notes="Governs public schools and MoE-curriculum private schools. Many private schools "
            "deliver another framework (British, American, Indian, IB, …) under an emirate regulator; "
            "the framework is a school-level choice this graph never infers.",
            subjects=["ela", "math"],
            subjects_evidence="catalogue:packages/content-pack/data/ae/catalogue.json (mathematics, "
            "English) — only ingested subjects are declared",
        )
    )
    out.append(
        _authority(
            "ae-du-khda",
            "Knowledge and Human Development Authority (Dubai)",
            "regulator",
            ["AE", "AE-DU"],
            "ae-moe",
            None,
            None,
            None,
            ["ar-AE", "en-AE"],
            "AE-CYCLE",
            notes="Regulates private schools in Dubai; does not publish a curriculum. Selecting KHDA "
            "as a pin is a category error — the school's framework must be selected instead.",
            selectable=False,
        )
    )
    out.append(
        _authority(
            "ae-ad-adek",
            "Abu Dhabi Department of Education and Knowledge",
            "regulator",
            ["AE", "AE-AZ"],
            "ae-moe",
            None,
            None,
            None,
            ["ar-AE", "en-AE"],
            "AE-CYCLE",
            notes="Regulates schools in Abu Dhabi; does not publish a curriculum.",
            selectable=False,
        )
    )
    out.append(
        _authority(
            "ae-sh-spea",
            "Sharjah Private Education Authority",
            "regulator",
            ["AE", "AE-SH"],
            "ae-moe",
            None,
            None,
            None,
            ["ar-AE", "en-AE"],
            "AE-CYCLE",
            notes="Regulates private schools in Sharjah; does not publish a curriculum.",
            selectable=False,
        )
    )
    # School-framework CHOICES delivered in UAE schools (framework families owned elsewhere).
    out.append(
        _authority(
            "ae-sf-british",
            "British curriculum (National Curriculum in England) as delivered in UAE schools",
            "school_framework",
            ["AE"],
            "ae-moe",
            "gb-eng-nc",
            "National Curriculum in England",
            "UK-NC",
            ["en-GB"],
            "GB-KS",
            editions=[
                (
                    "gb-eng-dfe:nc-2014",
                    "delegated",
                    None,
                    None,
                    None,
                    "delegated_to:gb-eng-dfe:nc-2014",
                )
            ],
            notes="A framework choice, not a jurisdiction authority; its editions are gb-eng-dfe's.",
        )
    )
    out.append(
        _authority(
            "ae-sf-american",
            "American curriculum (Common Core aligned) as delivered in UAE schools",
            "school_framework",
            ["AE"],
            "ae-moe",
            "us-ccss",
            "Common Core State Standards",
            "US-CCSS",
            ["en-US"],
            "US-K12",
            editions=[("us-ccss:2010", "delegated", None, None, None, "delegated_to:us-ccss:2010")],
            notes="A framework choice, not a jurisdiction authority; its editions are us-ccss's.",
        )
    )
    out.append(
        _authority(
            "ae-sf-indian-cbse",
            "Indian (CBSE) curriculum as delivered in UAE schools",
            "school_framework",
            ["AE"],
            "ae-moe",
            "in-cbse-curriculum",
            "CBSE curriculum",
            "CBSE",
            ["en-IN", "hi-IN"],
            "IN-CLASSES",
            editions=[
                (
                    "in-cbse:unspecified",
                    "delegated",
                    None,
                    None,
                    None,
                    "delegated_to:in-cbse:unspecified",
                )
            ],
            notes="A framework choice, not a jurisdiction authority; its editions are in-cbse's.",
        )
    )

    # ── International framework publishers (school-framework choices) ─
    out.append(
        _authority(
            "ibo",
            "International Baccalaureate Organization",
            "school_framework",
            [],
            None,
            "ib",
            "International Baccalaureate (PYP / MYP / DP)",
            None,
            ["en", "fr", "es"],
            "US-K12",
            notes="International framework publisher; selectable as a school framework in any jurisdiction. "
            "Grade scheme is age-anchored to the AIVO ladder pending an authored IB band table.",
        )
    )
    out.append(
        _authority(
            "cambridge-international",
            "Cambridge Assessment International Education",
            "school_framework",
            [],
            None,
            "cambridge-pathway",
            "Cambridge Pathway (Primary / Lower Secondary / IGCSE / A Level)",
            None,
            ["en-GB"],
            "GB-KS",
            notes="International framework publisher; selectable as a school framework in any jurisdiction.",
        )
    )

    # ── Explicit Gulf national records ────────────────────────────────
    out.append(
        _authority(
            "sa-moe",
            "Saudi Arabia Ministry of Education",
            "national",
            ["SA"],
            None,
            "sa-moe-curriculum",
            "Saudi national curriculum (Ministry of Education)",
            None,
            ["ar-SA", "en-SA"],
            "SA-GRADES",
            notes="Explicit national record. Registered only; no standards ingested; grade-band table not yet authored.",
        )
    )
    out.append(
        _authority(
            "qa-moehe",
            "Qatar Ministry of Education and Higher Education",
            "national",
            ["QA"],
            None,
            "qa-moehe-curriculum",
            "Qatar national curriculum (MoEHE)",
            None,
            ["ar-QA", "en-QA"],
            "QA-GRADES",
            notes="Explicit national record. Registered only; no standards ingested; grade-band table not yet authored.",
        )
    )

    # ── Genuinely national systems ────────────────────────────────────
    out.append(
        _authority(
            "ng-nerdc",
            "Nigerian Educational Research and Development Council",
            "national",
            ["NG"],
            None,
            "ng-nerdc-bec",
            "NERDC Basic / Senior Secondary Education Curriculum",
            "NG-NERDC",
            ["en-NG"],
            "NG-BASIC",
            sync_source_ids=["ng-nerdc"],
            editions=[
                (
                    "unspecified",
                    "unspecified",
                    None,
                    None,
                    None,
                    "catalogue_source_string: 'NERDC Primary Mathematics' (edition not evidenced)",
                )
            ],
            subjects=["ela", "math"],
            subjects_evidence="catalogue:packages/content-pack/data/ng/catalogue.json (mathematics, "
            "English) — only ingested subjects are declared",
        )
    )
    out.append(
        _authority(
            "za-dbe",
            "South Africa Department of Basic Education (CAPS)",
            "national",
            ["ZA"],
            None,
            "za-caps",
            "Curriculum and Assessment Policy Statements (CAPS)",
            "ZA-CAPS",
            ["en-ZA", "af", "zu", "xh"],
            "ZA-GRADES",
        )
    )
    out.append(
        _authority(
            "ke-kicd",
            "Kenya Institute of Curriculum Development (CBC)",
            "national",
            ["KE"],
            None,
            "ke-cbc",
            "Competency Based Curriculum",
            "KE-CBC",
            ["en-KE", "sw-KE"],
            "KE-GRADES",
        )
    )
    out.append(
        _authority(
            "sg-moe",
            "Singapore Ministry of Education",
            "national",
            ["SG"],
            None,
            "sg-moe-syllabus",
            "Singapore MOE syllabuses",
            "SG-MOE",
            ["en-SG", "zh-SG", "ms-SG", "ta-SG"],
            "SG-PRIMARY",
        )
    )
    out.append(
        _authority(
            "ph-deped",
            "Philippines Department of Education (K to 12)",
            "national",
            ["PH"],
            None,
            "ph-k12",
            "K to 12 Basic Education Curriculum",
            "PH-K12",
            ["en-PH", "fil"],
            "PH-K12",
        )
    )
    out.append(
        _authority(
            "jp-mext",
            "Japan Ministry of Education, Culture, Sports, Science and Technology",
            "national",
            ["JP"],
            None,
            "jp-mext-course-of-study",
            "MEXT Course of Study",
            "JP-MEXT",
            ["ja-JP"],
            "JP-GRADES",
        )
    )
    out.append(
        _authority(
            "kr-moe",
            "Republic of Korea Ministry of Education",
            "national",
            ["KR"],
            None,
            "kr-national-curriculum",
            "Korean National Curriculum",
            "KR-NC",
            ["ko-KR"],
            "KR-GRADES",
        )
    )
    out.append(
        _authority(
            "fr-men",
            "France Ministère de l'Éducation nationale (Éduscol)",
            "national",
            ["FR"],
            None,
            "fr-programmes",
            "Programmes scolaires (Éduscol)",
            "FR-EN",
            ["fr-FR"],
            "FR-NIVEAUX",
        )
    )
    out.append(
        _authority(
            "br-mec",
            "Brazil Ministério da Educação (BNCC)",
            "national",
            ["BR"],
            None,
            "br-bncc",
            "Base Nacional Comum Curricular",
            "BR-BNCC",
            ["pt-BR"],
            "BR-ANOS",
        )
    )
    out.append(
        _authority(
            "mx-sep",
            "Mexico Secretaría de Educación Pública",
            "national",
            ["MX"],
            None,
            "mx-sep-plan",
            "Plan y programas de estudio (SEP)",
            "MX-SEP",
            ["es-MX"],
            "MX-GRADOS",
        )
    )

    # ── Platform baseline (the AIVO seed catalogue's framework code) ──
    out.append(
        _authority(
            "aivo-platform",
            "AIVO platform baseline (seed catalogue)",
            "platform",
            [],
            None,
            "aivo-internal",
            "AIVO internal ladder (platform-approved baseline)",
            "AIVO",
            ["en-US"],
            "US-K12",
            editions=[
                (
                    "seed",
                    "seed",
                    None,
                    None,
                    None,
                    "repository:packages/skill-graphs/data/catalogue.generated.json",
                )
            ],
            notes="Platform-approved baseline packs visible to every district until it curates its own. "
            "Not a jurisdiction authority and never a jurisdiction default.",
            selectable=False,
            subjects=_AIVO_PLATFORM_SUBJECTS,
            subjects_evidence="repository:packages/skill-graphs/data/catalogue.generated.json "
            "(approved aivo_global packs per subject)",
        )
    )
    return out


def _source_countries_and_subdivisions() -> tuple[list[dict], list[dict]]:
    countries: list[dict] = []
    subdivisions: list[dict] = []

    def country(code: str, name: str, default: str | None, reason: str | None = None) -> None:
        countries.append(
            {
                "code": code,
                "name": name,
                "defaultAuthorityId": default,
                "selectionRequiredReason": reason,
            }
        )

    def sub(code: str, ctry: str, name: str, aliases: list[str], default: str | None) -> None:
        subdivisions.append(
            {
                "code": code,
                "country": ctry,
                "name": name,
                "aliases": sorted({name, *aliases, code.split("-", 1)[1]}),
                "defaultAuthorityId": default,
            }
        )

    country(
        "US",
        "United States",
        None,
        "Standards are set per state; a state (or district/school) must be evidenced.",
    )
    for iso, name, slug, _agency, _fam in _US_STATES:
        sub(f"US-{iso}", "US", name, [], f"us-{iso.lower()}-{slug}")

    country(
        "GB",
        "United Kingdom",
        None,
        "England, Scotland, Wales and Northern Ireland each have their own curriculum.",
    )
    sub("GB-ENG", "GB", "England", ["ENG"], "gb-eng-dfe")
    sub("GB-SCT", "GB", "Scotland", ["SCT"], "gb-sct-es")
    sub("GB-WLS", "GB", "Wales", ["WLS", "Cymru"], "gb-wls-hwb")
    sub("GB-NIR", "GB", "Northern Ireland", ["NIR", "Northern-Ireland"], "gb-nir-ccea")

    country("IE", "Ireland", "ie-ncca")

    country(
        "CA", "Canada", None, "Curriculum is provincial/territorial; a province must be evidenced."
    )
    for iso, name, _kind, slug, _agency, _langs in _CA_PROVINCES:
        aliases = ["Québec"] if iso == "QC" else []
        sub(f"CA-{iso}", "CA", name, aliases, f"ca-{iso.lower()}-{slug}")

    country(
        "AU",
        "Australia",
        None,
        "ACARA publishes the national framework; states/territories decide implementation.",
    )
    for iso, name, _kind, slug, _agency in _AU_STATES:
        sub(f"AU-{iso}", "AU", name, [], f"au-{iso.lower()}-{slug}")

    country("NZ", "New Zealand", "nz-moe")

    country(
        "DE", "Germany", None, "Each Land publishes its own Lehrplan; a Land must be evidenced."
    )
    for iso, name, slug, _agency in _DE_LAENDER:
        sub(f"DE-{iso}", "DE", name, [], f"de-{iso.lower()}-{slug}")

    country(
        "IN",
        "India",
        None,
        "National boards (CBSE, CISCE) and state boards coexist; the board must be evidenced.",
    )
    for iso, name, _slug, _board, _langs in _IN_STATE_BOARDS:
        # A state has its own board AND CBSE/CISCE schools — no single default.
        sub(f"IN-{iso}", "IN", name, [], None)

    country(
        "AE",
        "United Arab Emirates",
        None,
        "Public schools follow the MoE curriculum; private schools deliver a school-selected "
        "framework under an emirate regulator. The school's framework must be evidenced.",
    )
    for iso, name, aliases in _AE_EMIRATES:
        sub(f"AE-{iso}", "AE", name, aliases, None)

    country("SA", "Saudi Arabia", "sa-moe")
    country("QA", "Qatar", "qa-moehe")

    country("NG", "Nigeria", "ng-nerdc")
    for iso, name in _NG_STATES:
        sub(f"NG-{iso}", "NG", name, [], "ng-nerdc")

    country("ZA", "South Africa", "za-dbe")
    country("KE", "Kenya", "ke-kicd")
    country("SG", "Singapore", "sg-moe")
    country("PH", "Philippines", "ph-deped")
    country("JP", "Japan", "jp-mext")
    country("KR", "South Korea", "kr-moe")
    country("FR", "France", "fr-men")
    country("BR", "Brazil", "br-mec")
    country("MX", "Mexico", "mx-sep")
    return countries, subdivisions


# Legacy country-level registry rows (the OLD ``FRAMEWORKS`` table, verbatim),
# so the alias view reproduces exactly what consumers used to receive.
_LEGACY_ROWS: list[tuple[str, str, str, str]] = [
    ("US", "US State Standards (CCSS-aligned)", "US-CCSS", "US-K12"),
    ("GB", "UK National Curriculum", "UK-NC", "GB-KS"),
    ("NG", "Nigeria NERDC Curriculum", "NG-NERDC", "NG-BASIC"),
    ("AE", "UAE MOE Curriculum", "UAE-MOE", "AE-CYCLE"),
    ("CA_INT", "Canadian Provincial Curricula", "CAN", "CAN-GRADES"),
    ("AU", "Australian Curriculum (ACARA)", "ACARA", "AU-YEARS"),
    ("NZ", "New Zealand Curriculum (NZC)", "NZC", "NZ-LEVELS"),
    ("IE", "Irish Primary/Junior Cycle Curriculum", "IE-NC", "IE-CLASSES"),
    ("SG", "Singapore MOE Syllabus", "SG-MOE", "SG-PRIMARY"),
    ("IN", "Indian CBSE/ICSE Curriculum", "CBSE", "IN-CLASSES"),
    ("ZA", "South African CAPS Curriculum", "ZA-CAPS", "ZA-GRADES"),
    ("PH", "Philippines K-12 Curriculum", "PH-K12", "PH-K12"),
    ("KE", "Kenya CBC Curriculum", "KE-CBC", "KE-GRADES"),
    ("JP", "Japan MEXT Course of Study", "JP-MEXT", "JP-GRADES"),
    ("KR", "South Korea National Curriculum", "KR-NC", "KR-GRADES"),
    ("DE", "German Bildungsstandards", "DE-KMK", "DE-KLASSEN"),
    ("FR", "French Programme Scolaire", "FR-EN", "FR-NIVEAUX"),
    ("BR", "Brazil BNCC", "BR-BNCC", "BR-ANOS"),
    ("MX", "Mexico SEP Curriculum", "MX-SEP", "MX-GRADOS"),
]

# alias → (iso country the alias denotes, loss reason or None)
_ALIAS_LOSS: dict[str, tuple[str, str | None]] = {
    "US": (
        "US",
        "collapsed 51 state authorities (and the CCSS consortium) into one 'US' row; "
        "the legacy US-CCSS code named content served to districts, not any state's standards",
    ),
    "GB": (
        "GB",
        "collapsed England, Scotland, Wales and Northern Ireland into one 'UK National "
        "Curriculum' row; only England's National Curriculum was ever seeded",
    ),
    "AE": (
        "AE",
        "collapsed the federal MoE curriculum, three emirate regulators and school-selected "
        "frameworks into one 'UAE MOE' row",
    ),
    "CA_INT": (
        "CA",
        "non-ISO code (chosen to avoid clashing with US 'CA'); collapsed 13 provincial/"
        "territorial authorities into one row",
    ),
    "AU": (
        "AU",
        "collapsed the national ACARA framework and 8 state/territory implementations into one row",
    ),
    "IN": ("IN", "collapsed NCERT, CBSE, CISCE and the state boards into one 'CBSE/ICSE' row"),
    "DE": (
        "DE",
        "collapsed KMK coordination and 16 Länder Lehrpläne into one 'Bildungsstandards' row",
    ),
    "NG": ("NG", None),
    "NZ": ("NZ", None),
    "IE": ("IE", None),
    "SG": ("SG", None),
    "ZA": ("ZA", None),
    "PH": ("PH", None),
    "KE": ("KE", None),
    "JP": ("JP", None),
    "KR": ("KR", None),
    "FR": ("FR", None),
    "BR": ("BR", None),
    "MX": ("MX", None),
}


def _build_aliases(authorities: dict[str, dict], countries: dict[str, dict]) -> list[dict]:
    out: list[dict] = []
    for code, name, std_code, scheme in _LEGACY_ROWS:
        iso, loss = _ALIAS_LOSS[code]
        ctry = countries[iso]
        candidates = sorted(
            a["authorityId"]
            for a in authorities.values()
            if a["jurisdictionPath"][:1] == [iso] and a["selectable"]
        )
        default = ctry["defaultAuthorityId"]
        lossy = loss is not None
        if lossy and default is not None:
            raise BuildError(f"alias {code} is lossy but its country {iso} has a default authority")
        if not lossy and default is None:
            raise BuildError(
                f"alias {code} is not lossy but its country {iso} has no default authority"
            )
        out.append(
            {
                "alias": code,
                "aliasKind": "legacy_country_code",
                "isoCountry": iso,
                "defaultAuthorityId": default,
                "candidateAuthorityIds": candidates,
                "lossy": lossy,
                "lossReason": loss,
                "legacyFrameworkName": name,
                "legacyFrameworkCode": std_code,
                "legacyGradeScheme": scheme,
            }
        )
    # The ISO code for Canada, which the legacy registry deliberately avoided.
    ca = next(a for a in out if a["alias"] == "CA_INT")
    out.append(
        {
            **ca,
            "alias": "CA",
            "aliasKind": "iso_country_code",
            "lossReason": "ISO-3166 code for Canada; " + (ca["lossReason"] or ""),
        }
    )
    return sorted(out, key=lambda a: a["alias"])


def _expand_editions(a: dict) -> list[dict]:
    editions: list[dict] = []
    for suffix, label, eff_from, eff_to, supersedes, evidence in a["editions"]:
        # A delegated edition (school-framework choice) pins ANOTHER authority's
        # version id verbatim; everything else is namespaced under this authority.
        version_id = suffix if ":" in suffix else f"{a['authorityId']}:{suffix}"
        supersedes_id = (
            None
            if supersedes is None
            else (supersedes if ":" in supersedes else f"{a['authorityId']}:{supersedes}")
        )
        editions.append(
            {
                "versionId": version_id,
                # A delegated edition belongs to the authority that publishes it;
                # the delegating school-framework row merely re-lists the pin.
                "authorityId": version_id.split(":", 1)[0] if ":" in suffix else a["authorityId"],
                "edition": label,
                "effectiveFrom": eff_from,
                "effectiveTo": eff_to,
                "supersedesVersionId": supersedes_id,
                "languages": list(a["languages"]),
                "gradeSchemeId": a["gradeSchemeId"],
                # An edition covers the subjects its authority evidences; a
                # narrower per-edition list is a future source-card fact.
                "subjects": list(a["subjects"]),
                "sourceCardIds": [],
                "evidence": evidence,
            }
        )
    return editions


_SUBJECT_ID_RE = re.compile(r"^[a-z][a-z0-9-]*$")


def _check_subjects(a: dict) -> None:
    """Fail closed on the two dishonest states: subjects with no evidence,
    or evidence with no subjects. Subject ids are platform slugs."""
    subjects = a["subjects"]
    evidence = a["subjectsEvidence"]
    for s in subjects:
        if not _SUBJECT_ID_RE.match(s):
            raise BuildError(f"{a['authorityId']}: subject id '{s}' is not a platform subject slug")
    if len(set(subjects)) != len(subjects):
        raise BuildError(f"{a['authorityId']}: duplicate subject id")
    if subjects and (not evidence or evidence == SUBJECTS_NOT_EVIDENCED):
        raise BuildError(
            f"{a['authorityId']}: declares subjects {subjects} without subjectsEvidence"
        )
    if not subjects and evidence != SUBJECTS_NOT_EVIDENCED:
        raise BuildError(
            f"{a['authorityId']}: subjectsEvidence '{evidence}' names evidence but no subjects — "
            f"declare the subjects or use '{SUBJECTS_NOT_EVIDENCED}'"
        )
    if not a["languages"]:
        raise BuildError(f"{a['authorityId']}: an authority must declare at least one language")


def compile_graph() -> dict:
    raw_authorities = _source_authorities()
    authorities: dict[str, dict] = {}
    for a in raw_authorities:
        if a["authorityId"] in authorities:
            raise BuildError(f"duplicate authority id '{a['authorityId']}'")
        if a["authorityType"] not in AUTHORITY_TYPES:
            raise BuildError(f"{a['authorityId']}: unknown authority type '{a['authorityType']}'")
        _check_subjects(a)
        authorities[a["authorityId"]] = a

    countries_list, subdivisions_list = _source_countries_and_subdivisions()
    countries = {c["code"]: c for c in countries_list}
    subdivisions: dict[str, dict] = {}
    for s in subdivisions_list:
        if s["code"] in subdivisions:
            raise BuildError(f"duplicate subdivision '{s['code']}'")
        if s["country"] not in countries:
            raise BuildError(f"subdivision {s['code']} names unknown country {s['country']}")
        subdivisions[s["code"]] = s

    # Referential integrity, fail closed.
    families: dict[str, dict] = {}
    for a in authorities.values():
        if a["parentAuthorityId"] is not None and a["parentAuthorityId"] not in authorities:
            raise BuildError(f"{a['authorityId']}: unknown parent '{a['parentAuthorityId']}'")
        path = a["jurisdictionPath"]
        if path:
            if path[0] not in countries:
                raise BuildError(
                    f"{a['authorityId']}: unknown country '{path[0]}' in jurisdiction path"
                )
            for code in path[1:]:
                if code not in subdivisions or subdivisions[code]["country"] != path[0]:
                    raise BuildError(
                        f"{a['authorityId']}: unknown subdivision '{code}' in jurisdiction path"
                    )
        fam = a["frameworkFamilyId"]
        if fam is not None:
            owner = families.setdefault(
                fam,
                {
                    "familyId": fam,
                    "displayName": a["frameworkFamilyName"],
                    "legacyFrameworkCode": a["legacyFrameworkCode"],
                    "ownerAuthorityId": a["authorityId"],
                },
            )
            if (
                owner["ownerAuthorityId"] != a["authorityId"]
                and a["authorityType"] != "school_framework"
            ):
                raise BuildError(f"framework family '{fam}' has two owners")
    for c in countries.values():
        if c["defaultAuthorityId"] is not None and c["defaultAuthorityId"] not in authorities:
            raise BuildError(f"country {c['code']}: unknown default authority")
    for s in subdivisions.values():
        d = s["defaultAuthorityId"]
        if d is not None:
            if d not in authorities:
                raise BuildError(f"subdivision {s['code']}: unknown default authority '{d}'")
            if authorities[d]["jurisdictionPath"][:1] != [s["country"]]:
                raise BuildError(
                    f"subdivision {s['code']}: default authority '{d}' is in another country"
                )

    # Editions: expand, verify supersession links resolve, dates are ordered.
    all_versions: dict[str, dict] = {}
    for a in authorities.values():
        expanded = _expand_editions(a)
        if not expanded:
            raise BuildError(
                f"{a['authorityId']}: an authority must carry at least one edition row"
            )
        for e in expanded:
            if (
                e["versionId"] in all_versions
                and all_versions[e["versionId"]]["authorityId"] != a["authorityId"]
            ):
                # A delegated pin re-lists another authority's version; that is fine only
                # when the delegating row is a school_framework.
                if a["authorityType"] != "school_framework":
                    raise BuildError(f"duplicate version id '{e['versionId']}'")
                continue
            all_versions.setdefault(e["versionId"], e)
            if e["effectiveFrom"] and e["effectiveTo"] and e["effectiveTo"] <= e["effectiveFrom"]:
                raise BuildError(f"{e['versionId']}: effectiveTo precedes effectiveFrom")
        a["editions"] = expanded
    for e in all_versions.values():
        sup = e["supersedesVersionId"]
        if sup is not None and sup not in all_versions:
            raise BuildError(f"{e['versionId']} supersedes unknown version '{sup}'")

    aliases = _build_aliases(authorities, countries)

    # Grade schemes the graph declares that have no authored band table are
    # NAMED here so the registry can never silently claim routability.
    schemes_table = json.loads((_PACKAGE_DATA_DIR / "grade_band_schemes.json").read_text("utf-8"))
    mapped = {s["code"] for s in schemes_table["schemes"]}
    declared = {a["gradeSchemeId"] for a in authorities.values() if a["gradeSchemeId"]}
    unmapped = sorted(declared - mapped)

    body = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": GRAPH_GENERATED_AT,
        "authorityTypes": list(AUTHORITY_TYPES),
        "coverageStates": list(COVERAGE_STATES),
        "countries": [countries[k] for k in sorted(countries)],
        "subdivisions": [subdivisions[k] for k in sorted(subdivisions)],
        "frameworkFamilies": [families[k] for k in sorted(families)],
        "authorities": [authorities[k] for k in sorted(authorities)],
        "aliases": aliases,
        "unmappedGradeSchemeIds": unmapped,
    }
    digest = hashlib.sha256(
        json.dumps(body, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()
    body["graphVersion"] = f"cag-{digest[:16]}"
    return body


def render(graph: dict) -> str:
    return json.dumps(graph, indent=2, ensure_ascii=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compile the curriculum authority graph.")
    parser.add_argument(
        "--check", action="store_true", help="exit 1 if the committed artifact is stale"
    )
    args = parser.parse_args(argv)

    rendered = render(compile_graph())
    if args.check:
        current = _ARTIFACT_PATH.read_text(encoding="utf-8") if _ARTIFACT_PATH.exists() else ""
        if current != rendered:
            print(
                "✗ curriculum_authorities.json is stale — run "
                "`python services/curriculum-svc/scripts/build_authority_graph.py` and commit.",
                file=sys.stderr,
            )
            return 1
        print("✓ curriculum_authorities.json is up to date.")
        return 0

    _ARTIFACT_PATH.write_text(rendered, encoding="utf-8")
    graph = json.loads(rendered)
    print(
        f"✓ wrote {_ARTIFACT_PATH.relative_to(_REPO_ROOT)} — {graph['graphVersion']}: "
        f"{len(graph['authorities'])} authorities, {len(graph['subdivisions'])} subdivisions, "
        f"{len(graph['aliases'])} aliases, {len(graph['unmappedGradeSchemeIds'])} unmapped schemes."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
