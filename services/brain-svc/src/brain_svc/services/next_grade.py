"""Wave D (G6) — next-grade opening units from the authoritative catalogue.

The summer bridge previews the NEXT grade band. Those units come from
curriculum-svc (the single source of curriculum truth, ADR-0040) via the
jurisdiction-scoped ``/api/curriculum/lookup`` — never from an LLM. Mirrors the transport
discipline of ``curriculum_validator.py``: service-token header, short
timeout, and every failure returns ``[]`` so the caller degrades to plain
holiday prep instead of inventing a preview (ADR-0041).

BX10 phase 2 adds the ZIP-jurisdiction tier's fetch
(:func:`fetch_zip_jurisdiction`): the same ``/lookup``, read for its district
(LEAID), its adult-readable standards provenance (``ccss`` /
``ccss_proxy_for_<st>`` / ``state_standards``) and, for a state whose
standards were ingested under recorded terms, the state's own codes in the
state's order. Nothing here invents a code: every unit and standard is what
curriculum-svc served.
"""
from __future__ import annotations

import logging
import os
import re
from collections.abc import Mapping
from typing import Any, TypedDict

import httpx

logger = logging.getLogger("brain-svc.next-grade")

_DEFAULT_CURRICULUM_SVC_URL = "http://localhost:3013"

#: curriculum-svc mounts its routers under ``/api/curriculum`` (main.py);
#: ``CURRICULUM_SVC_URL`` is the service ROOT (svc-urls-configmap:
#: ``http://curriculum-svc:3000``), exactly as identity-svc / learning-svc
#: use it. Every lookup brain-svc makes (this module and
#: ``curriculum_validator``) goes through this one path.
CURRICULUM_API_PREFIX = "/api/curriculum"
CURRICULUM_LOOKUP_PATH = f"{CURRICULUM_API_PREFIX}/lookup"


def curriculum_lookup_url() -> str:
    """The absolute ``GET /api/curriculum/lookup`` URL. ``CURRICULUM_SVC_URL``
    is read at call time, so a test or a late env override sees the
    current base."""
    base = os.environ.get("CURRICULUM_SVC_URL") or _DEFAULT_CURRICULUM_SVC_URL
    return f"{base.rstrip('/')}{CURRICULUM_LOOKUP_PATH}"

# Pacing subjects → catalogue subjects. The web app paces "reading"; the
# CCSS catalogue names the strand "ela". Sage's umbrella tutor domain
# "Reading & Writing" (learning-svc sessions) lands on the same strand.
_SUBJECT_ALIASES = {
    "reading": "ela",
    "english": "ela",
    "writing": "ela",
    "reading & writing": "ela",
    "reading and writing": "ela",
    "social studies": "social-studies",
}

#: How many opening domains become preview units, and caps per unit so the
#: bridge focus stays lesson-sized.
OPENING_DOMAINS = 2
MAX_TOPICS_PER_UNIT = 6
MAX_STANDARDS_PER_UNIT = 8


def catalogue_subject(subject: str | None) -> str:
    s = str(subject or "").strip().lower()
    return _SUBJECT_ALIASES.get(s, s)


_NGSS_DOMAIN_IN_ID = re.compile(r"(?:^|[.-])(ess|ls|ps|ets)\d+(?=[.-]|$)")
_NGSS_DOMAINS = {
    "ess": "Earth and Space Science",
    "ls": "Life Science",
    "ps": "Physical Science",
    "ets": "Engineering and Technology",
}
_C3_DOMAINS = {
    "d1": "Questions and Inquiry",
    "civ": "Civics",
    "eco": "Economics",
    "geo": "Geography",
    "his": "History",
    "d3": "Sources and Evidence",
    "d4": "Communicating and Taking Action",
}


def _domain_of(skill_id: str, subject: str) -> tuple[str, str] | None:
    """Use the served framework's ID layout and keep domains framework-scoped."""
    skill_id = skill_id.lower()
    parts = skill_id.split(".")
    framework = parts[0]
    if len(parts) < 2 or not all(parts):
        return None
    if framework == "ngss":
        match = _NGSS_DOMAIN_IN_ID.search(skill_id)
        if match:
            return framework, _NGSS_DOMAINS[match[1]]
        if parts[1] in {"eng", "engineering", "stem"}:
            return framework, _NGSS_DOMAINS["ets"]
    if framework == "c3" and len(parts) >= 4:
        dimension = parts[2]
        # Dimension 2 contains the four disciplines. Some catalogue depth
        # rows use `c3.depth.<grade>.<discipline>.<skill>` instead.
        domain = parts[3] if dimension == "d2" or parts[1] == "depth" else dimension
        return framework, _C3_DOMAINS.get(domain, domain.upper())
    if parts[1] != subject or len(parts) < 4:
        return None
    if framework == "ccss":
        if subject == "math":
            return framework, parts[3].upper()
        if subject == "ela":
            # Seed IDs put the grade first; imported IDs put the strand first.
            domain = parts[3] if re.fullmatch(r"k|\d+(?:-\d+)?", parts[2]) else parts[2]
            return framework, domain.upper()
    if framework not in {"aivo", "ccss"}:
        # Jurisdiction IDs use framework.subject.grade.[strand.]skill. With
        # no separate strand in the ID, keep those skills in a subject unit.
        domain = parts[3] if len(parts) >= 5 else subject
        return framework, domain.replace("-", " ").upper()
    return None


_CCSS_MATH_CLUSTER_ID = re.compile(r"ccss\.math\.[^.]+\.[^.]+\.[a-z]", re.IGNORECASE)


def group_skills_into_units(
    skills: list[dict],
    subject: str,
    grade_band: str,
    *,
    opening_domains: int | None = OPENING_DOMAINS,
) -> list[dict]:
    """Pure: catalogue skills (id-sorted) → the opening preview units.

    Skills are grouped by domain in first-appearance order; the first
    ``opening_domains`` domains become units (``None`` = every domain, the
    whole-grade pacing scope). A unit's title prefers the domain's
    CCSS math cluster statement when present. Topics and source references
    come from the skill rows, retaining the catalogue ID behind each reference.
    """
    domains: dict[tuple[str, str], list[dict]] = {}
    for s in skills:
        dom = _domain_of(str(s.get("id", "")), subject)
        if dom is not None:
            domains.setdefault(dom, []).append(s)

    units: list[dict] = []
    picked = list(domains.items())
    if opening_domains is not None:
        picked = picked[: max(0, opening_domains)]
    for (_framework, domain), rows in picked:
        cluster_title = ""
        standard_rows: list[dict] = []
        for row in rows:
            if _CCSS_MATH_CLUSTER_ID.fullmatch(str(row.get("id", ""))):
                cluster_title = cluster_title or str(row.get("label") or "").strip()
            else:
                standard_rows.append(row)
        title = cluster_title or f"Grade {grade_band} {domain}"
        topics = [
            str(r.get("label") or "").strip()
            for r in (standard_rows or rows)
            if str(r.get("label") or "").strip()
        ][:MAX_TOPICS_PER_UNIT]
        coded = [
            (str(r.get("source") or "").strip(), str(r.get("id") or ""))
            for r in (standard_rows or rows)
            if str(r.get("source") or "").strip()
        ][:MAX_STANDARDS_PER_UNIT]
        if not topics:
            continue
        units.append(
            {
                "title": title,
                "grade_band": grade_band,
                "topics": topics,
                "standards": [code for code, _sid in coded],
                # The catalogue skill id behind each standard (same order):
                # the catalogue validator matches skill ids, not notations.
                "skillIds": [sid for _code, sid in coded],
                "vocabulary": [],
            }
        )
    return units




# ---------------------------------------------------------------------------
# BX10 phase 2 — state-standard skills, CCSS short codes, the ZIP tier fetch
# ---------------------------------------------------------------------------

#: A state pack's units: this many consecutive standards (in the state's
#: published order) per unit — the CCSS domain grouping does not apply.
STATE_STANDARDS_PER_UNIT = 6


def is_state_skill(skill: dict) -> bool:
    """A state standard carries its own code and place in the state's order."""
    return bool(skill.get("stateCode")) and skill.get("stateOrder") is not None


def _state_order(skill: dict) -> int:
    raw: Any = skill.get("stateOrder")
    try:
        return int(raw)
    except (TypeError, ValueError):
        return 1 << 30


def group_state_skills_into_units(
    skills: list[dict], grade_band: str, *, opening_units: int | None = OPENING_DOMAINS
) -> list[dict]:
    """Pure: state-standard skills → units of ``STATE_STANDARDS_PER_UNIT``
    consecutive standards in the STATE's order (``stateOrder``). Topics are
    the standards' labels, standards are the state's own codes."""
    rows = sorted((s for s in skills if is_state_skill(s)), key=_state_order)
    units: list[dict] = []
    for i in range(0, len(rows), STATE_STANDARDS_PER_UNIT):
        chunk = rows[i : i + STATE_STANDARDS_PER_UNIT]
        topics = [str(r.get("label") or "").strip() for r in chunk if str(r.get("label") or "").strip()]
        if not topics:
            continue
        units.append(
            {
                "title": topics[0],
                "grade_band": grade_band,
                "topics": topics[:MAX_TOPICS_PER_UNIT],
                "standards": [str(r.get("stateCode")) for r in chunk][:MAX_STANDARDS_PER_UNIT],
                "skillIds": [str(r.get("id") or "") for r in chunk][:MAX_STANDARDS_PER_UNIT],
                "vocabulary": [],
            }
        )
    if opening_units is not None:
        units = units[: max(0, opening_units)]
    return units


def units_from_skills(
    skills: list[dict], subject: str, grade_band: str, *, opening_domains: int | None = OPENING_DOMAINS
) -> list[dict]:
    """Pure: a lookup's skills → units. A state pack (any skill with a state
    code + order) groups in the state's order; other frameworks group by
    domain on the id-sorted skills."""
    rows = [s for s in skills if isinstance(s, dict)]
    if any(is_state_skill(s) for s in rows):
        return group_state_skills_into_units(rows, grade_band, opening_units=opening_domains)
    rows.sort(key=lambda s: str(s.get("id", "")))
    return group_skills_into_units(rows, subject, grade_band, opening_domains=opening_domains)


def ccss_short_code(code: str) -> str:
    """The short CCSS notation the skill graph matches on.

    ``"CCSS.Math.Content.4.NF.A.1"`` → ``"4.NF.A.1"``;
    ``"CCSS.ELA-Literacy.RF.4.1"`` → ``"RF.4.1"``; anything that is not a
    CCSS dotted notation is returned unchanged."""
    raw = str(code or "").strip()
    if not raw.lower().startswith("ccss."):
        return raw
    rest = raw[len("ccss.") :]
    for prefix in ("math.content.", "ela-literacy.", "math."):
        if rest.lower().startswith(prefix):
            rest = rest[len(prefix) :]
            break
    return rest or raw


def crosswalk_code(catalogue_skill_id: str) -> str | None:
    """A CCSS-anchored catalogue skill id as its short CCSS code.

    ``"ccss.math.1.oa.a.1"`` → ``"1.OA.A.1"``; ``"ccss.ela.rf.k.1"`` →
    ``"RF.K.1"`` (alphabetic tokens upper-cased, tokens with digits kept, so
    ``rf.4.3a`` → ``RF.4.3a``). Non-CCSS ids → None."""
    parts = [p for p in str(catalogue_skill_id or "").strip().split(".") if p]
    if len(parts) < 3 or parts[0].lower() != "ccss" or parts[1].lower() not in ("math", "ela"):
        return None
    tail = parts[2:]
    return ".".join(p.upper() if p.isalpha() else p for p in tail)


# Status vocabulary of :func:`fetch_zip_jurisdiction` (contract B.2/B.3).
ZIP_STATUS_RESOLVED = "resolved"
ZIP_STATUS_SELECTION_REQUIRED = "selection_required"
ZIP_STATUS_NOT_MAPPED = "not_mapped"
ZIP_STATUS_UNAVAILABLE = "unavailable"
ZIP_STATUS_NO_ZIP = "no_zip"


def _service_headers() -> dict[str, str]:
    headers: dict[str, str] = {}
    token = os.environ.get("INTERNAL_SERVICE_TOKEN")
    if token:
        headers["X-Service-Token"] = token
    return headers


def normalize_us_zip(value: Any) -> str | None:
    """Five-digit lookup key, inferred only from a ZIP or ZIP+4."""
    postal_code = str(value or "").strip()
    return postal_code[:5] if re.fullmatch(r"[0-9]{5}(?:-[0-9]{4})?", postal_code) else None


def catalogue_district_id(value: Any, country: str | None) -> str | None:
    """Ignore a stale numeric NCES district for an explicitly non-US country."""
    district = str(value or "").strip()
    country = (country or "").strip().upper()
    if country and country != "US" and re.fullmatch(r"[0-9]{7}", district):
        return None
    return district or None


def _lookup_params(
    subject: str,
    grade_band: str | None,
    zip_code: str | None,
    district_id: str | None,
    *,
    country: str | None,
    region: str | None,
    language: str | None,
) -> dict[str, str] | None:
    postal_code = str(zip_code or "").strip()
    district = catalogue_district_id(district_id, country)
    country = (country or "").strip().upper()
    international = bool(country and country != "US")
    us_zip = normalize_us_zip(postal_code)
    params: dict[str, str] = {"subject": catalogue_subject(subject)}
    if grade_band:
        params["gradeBand"] = grade_band
    if district:
        params["districtId"] = district
    elif international and postal_code:
        params["postalCode"] = postal_code
    elif us_zip:
        params["zipCode"] = us_zip
    if not country and "districtId" not in params and "zipCode" not in params:
        return None
    if country:
        params["country"] = country
    if region:
        params["region"] = region
    if language:
        params["language"] = language
    return params


class CatalogueLocation(TypedDict, total=False):
    """The keyword arguments `learner_catalogue_location` can supply. Typed
    per key so `**location` is checked against each callee's parameters."""

    country: str
    region: str
    language: str


def learner_catalogue_location(learner: Mapping[Any, Any]) -> CatalogueLocation:
    """The learner's recorded location and explicit instructional language.

    Omit absent inputs so the catalogue can resolve or refuse based on what
    is known. A legacy free-text language profile isn't an edition tag.
    Accepts a plain dict or a SQLAlchemy ``RowMapping``.
    """
    location: CatalogueLocation = {}
    country = learner.get("country")
    if isinstance(country, str) and country.strip():
        location["country"] = country.strip()
    region = learner.get("region")
    if isinstance(region, str) and region.strip():
        location["region"] = region.strip()
    language = learner.get("instruction_language")
    if isinstance(language, str) and re.fullmatch(r"[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}", language.strip()):
        tag = language.strip()
        if len(tag) <= 16:
            location["language"] = tag
    return location


async def _lookup(params: dict[str, str], timeout_seconds: float) -> tuple[int | None, Any]:
    """GET /api/curriculum/lookup → (status_code, parsed body). (None, None)
    on transport failure; a non-JSON body parses as None."""
    try:
        async with httpx.AsyncClient(timeout=timeout_seconds) as client:
            r = await client.get(
                curriculum_lookup_url(), params=params, headers=_service_headers()
            )
    except httpx.HTTPError as exc:
        logger.warning("curriculum lookup transport error: %s", exc)
        return None, None
    try:
        body = r.json()
    except ValueError:
        body = None
    return r.status_code, body


async def fetch_next_grade_units(
    subject: str,
    grade_band: str,
    *,
    zip_code: str | None = None,
    district_id: str | None = None,
    country: str | None = None,
    region: str | None = None,
    language: str | None = None,
    timeout_seconds: float = 5.0,
) -> list[dict]:
    """Fetch the next grade band's opening units for the learner's
    jurisdiction. ``[]`` on ANY failure — the bridge then falls back to
    plain holiday prep rather than fabricating next-grade content."""
    return await fetch_grade_units(
        subject,
        grade_band,
        zip_code=zip_code,
        district_id=district_id,
        country=country,
        region=region,
        language=language,
        opening_domains=OPENING_DOMAINS,
        timeout_seconds=timeout_seconds,
    )


async def fetch_grade_units(
    subject: str,
    grade_band: str,
    *,
    zip_code: str | None = None,
    district_id: str | None = None,
    country: str | None = None,
    region: str | None = None,
    language: str | None = None,
    opening_domains: int | None = None,
    timeout_seconds: float = 5.0,
) -> list[dict]:
    """A grade band's units from the learner's jurisdiction catalogue —
    like :func:`fetch_next_grade_units`, but ``opening_domains=None`` returns
    EVERY domain (the whole-grade pacing scope). ``[]`` on any failure."""
    if not grade_band:
        return []
    params = _lookup_params(
        subject, grade_band, zip_code, district_id,
        country=country, region=region, language=language,
    )
    if params is None:
        return []
    status, data = await _lookup(params, timeout_seconds)
    if status != 200 or not isinstance(data, dict):
        if status is not None:
            logger.info("grade-units lookup non-200 status=%s", status)
        return []
    skills = [s for s in (data.get("skills") or []) if isinstance(s, dict)]
    return units_from_skills(
        skills, catalogue_subject(subject), grade_band, opening_domains=opening_domains
    )


_CANDIDATE_IN_MESSAGE = re.compile(r"(\d{7}) ([^()]+?) \((\d+(?:\.\d+)?)%\)")


def _split_zip_candidates(detail: Any) -> list[dict] | None:
    """The ranked district candidates of a split-ZIP refusal, or None when
    the body is not a split-ZIP refusal. Accepts the authority resolver's
    ``selection_required`` body (``postal_code_candidate`` evidence rows) and
    the ``postal_code_spans_districts`` body (``candidates`` with weights)."""
    if not isinstance(detail, dict):
        return None
    if detail.get("reason") == "postal_code_spans_districts":
        out = []
        for c in detail.get("candidates") or []:
            if isinstance(c, dict) and (c.get("leaid") or c.get("districtId")):
                out.append(
                    {
                        "leaid": str(c.get("leaid") or c.get("districtId")),
                        "name": c.get("name"),
                        "weight": c.get("weight"),
                    }
                )
        return out
    rows = [
        e
        for e in (detail.get("evidenceConsidered") or [])
        if isinstance(e, dict) and e.get("tier") == "postal_code_candidate"
    ]
    if not rows:
        return None
    # The evidence rows carry only ids; the refusal's adult message names
    # each candidate with its share of the ZIP ("5101260 Fairfax County
    # Public Schools, VA (76.06%)"). Read those when present — never invented.
    named: dict[str, tuple[str, float]] = {}
    message = detail.get("message")
    if isinstance(message, str):
        for m in _CANDIDATE_IN_MESSAGE.finditer(message):
            named[m.group(1)] = (m.group(2).strip(), round(float(m.group(3)) / 100.0, 4))
    out = []
    for e in rows:
        leaid = str(e.get("scopeId") or e.get("districtId") or "")
        if not leaid:
            continue
        name, weight = named.get(leaid, (None, None))
        out.append(
            {
                "leaid": leaid,
                "name": e.get("name") or name,
                "weight": e.get("weight") if e.get("weight") is not None else weight,
            }
        )
    return out


#: Lookup refusals that mean "no district for this evidence": a bad or
#: unknown ZIP (400/404) and the authority resolver's 409 (split ZIP →
#: candidates; ``postal_code_not_mapped`` → nothing). Every other non-200
#: is ``unavailable``.
_NOT_MAPPED_STATUSES = frozenset({400, 404, 409})


def _refusal_body(data: Any) -> dict | None:
    """The structured refusal of a non-200 lookup. curriculum-svc's error
    envelope handler sends a dict-valued HTTPException detail AS the body
    (error_envelopes.py), so the refusal sits at the root; a FastAPI-default
    ``{"detail": {...}}`` wrapper is accepted as a fallback."""
    if not isinstance(data, dict):
        return None
    detail = data.get("detail")
    return detail if isinstance(detail, dict) else data


def _empty_jurisdiction(status: str) -> dict:
    return {
        "status": status,
        "district": None,
        "standardsProvenance": None,
        "skills": [],
        "units": [],
        "candidates": [],
    }


async def fetch_zip_jurisdiction(
    subject: str,
    grade_band: str | None,
    *,
    zip_code: str | None = None,
    district_id: str | None = None,
    country: str | None = None,
    region: str | None = None,
    language: str | None = None,
    timeout_seconds: float = 5.0,
) -> dict:
    """The ZIP-jurisdiction tier's evidence from curriculum-svc
    ``GET /api/curriculum/lookup`` (BX10 phase 2, contract B.3). NEVER raises.

    ``districtId`` is preferred over postal evidence. A lookup using only
    country and region, or an international lookup, needs resolved authority
    evidence as well as a district. Maps:
    200 with a district → ``resolved`` (district, ``standardsProvenance``,
    skills with ``stateCode``/``stateOrder``/``crosswalk``, units); a 409
    split-ZIP refusal (read from the body root) → ``selection_required`` with
    the ranked candidates and NOTHING picked; 400/404, a non-split 409 (or a
    200 naming no district) → ``not_mapped``; transport, 5xx and every other
    non-200 (401/403/429 …) → ``unavailable``; no location evidence →
    ``no_zip``. Returns ``{"status", "district", "standardsProvenance",
    "skills", "units", "candidates"}``.
    """
    try:
        params = _lookup_params(
            subject, grade_band, zip_code, district_id,
            country=country, region=region, language=language,
        )
        if params is None:
            return _empty_jurisdiction(ZIP_STATUS_NO_ZIP)
        status, data = await _lookup(params, timeout_seconds)
        if status is None or status >= 500:
            return _empty_jurisdiction(ZIP_STATUS_UNAVAILABLE)
        if status != 200:
            if status not in _NOT_MAPPED_STATUSES:
                # 401/403 (missing or rotated service token), 429, any other
                # 4xx: an outage of the lookup — never "this ZIP is unmapped".
                logger.warning("zip jurisdiction lookup refused status=%s", status)
                return _empty_jurisdiction(ZIP_STATUS_UNAVAILABLE)
            candidates = _split_zip_candidates(_refusal_body(data)) if status == 409 else None
            if candidates:
                out = _empty_jurisdiction(ZIP_STATUS_SELECTION_REQUIRED)
                out["candidates"] = candidates
                return out
            return _empty_jurisdiction(ZIP_STATUS_NOT_MAPPED)
        if not isinstance(data, dict) or not isinstance(data.get("district"), dict):
            return _empty_jurisdiction(ZIP_STATUS_NOT_MAPPED)
        d = data["district"]
        raw_resolution = data.get("resolution")
        resolution: dict = raw_resolution if isinstance(raw_resolution, dict) else {}
        authority = resolution.get("authority")
        lookup_country = params.get("country")
        international = bool(lookup_country and lookup_country != "US")
        if international or ("zipCode" not in params and "districtId" not in params):
            if resolution.get("status") != "resolved" or not isinstance(authority, dict):
                return _empty_jurisdiction(ZIP_STATUS_NOT_MAPPED)
            jurisdiction = authority.get("jurisdictionPath")
            if international and (
                not isinstance(jurisdiction, list) or not jurisdiction or jurisdiction[0] == "US"
            ):
                return _empty_jurisdiction(ZIP_STATUS_NOT_MAPPED)
        prov = resolution.get("standardsProvenance")
        skills = [s for s in (data.get("skills") or []) if isinstance(s, dict)]
        units = (
            units_from_skills(skills, catalogue_subject(subject), grade_band)
            if grade_band
            else []
        )
        leaid = None if international else d.get("leaid")
        lookup_district = params.get("districtId", "")
        if not international and not leaid and re.fullmatch(r"[0-9]{7}", lookup_district):
            leaid = lookup_district
        return {
            "status": ZIP_STATUS_RESOLVED,
            "district": {
                "id": d.get("id"),
                "leaid": str(leaid) if leaid else None,
                "name": d.get("name"),
                "state": d.get("state"),
            },
            "authorityFramework": (
                authority.get("legacyFrameworkCode") or authority.get("frameworkFamilyId")
                if isinstance(authority, dict)
                else None
            ),
            "standardsProvenance": prov if isinstance(prov, dict) else None,
            "skills": skills,
            "units": units,
            "candidates": [],
            "contentPacks": [p for p in (data.get("contentPacks") or []) if isinstance(p, dict)],
        }
    except Exception as exc:  # never raises — the tier is simply unavailable
        logger.warning("zip jurisdiction lookup failed: %s", exc)
        return _empty_jurisdiction(ZIP_STATUS_UNAVAILABLE)
