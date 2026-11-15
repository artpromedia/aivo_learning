"""Async client for curriculum-svc — provides district-scoped skill nodes
and prerequisite chains so the baseline generator can ground LLM output
in the curriculum the learner's enrolled district actually teaches.

The client is intentionally tolerant: every failure mode (missing ZIP,
unknown subject, 4xx/5xx, network timeout) returns an empty grounding
result so the LLM still gets called and the parent still sees a
baseline. Since F12-4 the result is no longer silent about WHY it is
empty: every returned grounding carries ``status`` —

  ``grounded``     skill anchors were resolved for at least one subject;
  ``general``      the jurisdiction resolved but nothing matched this
                   grade/subject (honest "nothing seeded", not an outage);
  ``unavailable``  kill switch off, no evidence, transport error, non-200,
                   or an explicit unresolved authority verdict.

Callers persist the status (receipt + response provenance) so a general
assessment can never be presented as curriculum-aligned.

Grounding is **on by default** (ADR 0041 / Sprint 3): personalization is
always anchored to the authoritative catalogue. ``AIVO_FEATURE_CURRICULUM_
GROUNDING`` remains only as an ops kill switch — set it to a falsey value
to disable.
"""

from __future__ import annotations

import logging
import os
import re
from collections.abc import Iterable
from typing import Any

import httpx

from ..internal_secret import internal_sender_secret
from ..log_redaction import content_digest

logger = logging.getLogger("ai-svc.curriculum_client")


#: curriculum-svc mounts every router under ``/api/curriculum``
#: (curriculum_svc/main.py); ``CURRICULUM_SVC_URL`` is the service ROOT
#: (svc-urls-configmap: ``http://curriculum-svc:3000``), exactly as
#: identity-svc, learning-svc and brain-svc use it. Every call this client
#: makes goes through :func:`_curriculum_url` — a bare ``{base}/lookup`` is a
#: 404 in production.
CURRICULUM_API_PREFIX = "/api/curriculum"
_DEFAULT_CURRICULUM_SVC_URL = "http://localhost:3013"


def _curriculum_url(path: str) -> str:
    """The absolute curriculum-svc URL for a route ``path`` (``"/lookup"`` →
    ``{CURRICULUM_SVC_URL}/api/curriculum/lookup``). The base is read at call
    time so a test or a late env override sees the current value."""
    base = os.environ.get("CURRICULUM_SVC_URL") or _DEFAULT_CURRICULUM_SVC_URL
    return f"{base.rstrip('/')}{CURRICULUM_API_PREFIX}{path}"


# curriculum-svc requires auth (service token or verified JWT). We send the
# internal service token; in local development both services share the
# documented fallback. Production and staging never send it (X9): an unset
# token sends an empty header, which curriculum-svc refuses.
def _service_headers() -> dict[str, str]:
    return {"X-Service-Token": internal_sender_secret("INTERNAL_SERVICE_TOKEN")}


# ai-svc speaks 7 subjects; curriculum-svc's catalogue currently covers a
# subset (math, ela). When a subject has no matching catalogue entries we
# silently skip it so the LLM still receives partial grounding rather
# than no grounding at all.
SUBJECTS_TO_FETCH: tuple[str, ...] = (
    "math",
    "ela",
    "science",
    "speech",
    "sel",
    "life_skills",
    "executive_function",
)


def curriculum_grounding_enabled() -> bool:
    """On by default (Sprint 3). Only an explicit falsey value disables it,
    so the env var acts purely as an ops kill switch."""
    raw = os.environ.get("AIVO_FEATURE_CURRICULUM_GROUNDING")
    if raw is None or raw.strip() == "":
        return True
    return raw.strip().lower() not in {"0", "false", "no", "off"}


def normalize_grade_band(grade: str | int | None) -> str | None:
    """Coerce noisy grade strings ("3", "3rd", "Third", "Kindergarten",
    "Pre-K") into the short grade-band tokens curriculum-svc indexes on
    (``K``, ``1``..``12``, ``PK``). Returns ``None`` for unmappable input.
    """
    if grade is None:
        return None
    s = str(grade).strip().lower()
    if not s:
        return None
    if s in {"pk", "pre-k", "prek", "pre kindergarten", "pre-kindergarten"}:
        return "PK"
    if s in {"k", "kindergarten", "kinder"}:
        return "K"
    # Pull the first integer 1..12 we can find ("3", "3rd", "grade 3", "third").
    # Word boundaries would miss "3rd" (digit followed by letter), so we
    # accept any 1-2 digit run and clamp the result.
    m = re.search(r"(\d{1,2})", s)
    if m:
        n = int(m.group(1))
        if 1 <= n <= 12:
            return str(n)
    word_map = {
        "first": "1",
        "second": "2",
        "third": "3",
        "fourth": "4",
        "fifth": "5",
        "sixth": "6",
        "seventh": "7",
        "eighth": "8",
        "ninth": "9",
        "tenth": "10",
        "eleventh": "11",
        "twelfth": "12",
    }
    for word, num in word_map.items():
        if word in s:
            return num
    return None


def _normalize_provenance(raw: Any) -> dict | None:
    """Compact view of the lookup's BX10 ``standardsProvenance``: what the
    served standards ARE — ``ccss`` (evidenced adoption), ``state_standards``
    (the state's own pack) or ``ccss_proxy_for_<st>`` (Common Core taught as a
    stand-in for a state that never adopted, withdrew or is unverified) — and
    the state code. ``None`` outside the US or when the server sent none."""
    if not isinstance(raw, dict) or not isinstance(raw.get("provenance"), str):
        return None
    return {"provenance": raw["provenance"], "stateCode": raw.get("stateCode")}


def _normalize_resolution(raw: Any) -> dict | None:
    """Compact view of the lookup's CC-12 ``resolution`` block: the status,
    the exact authority pins (id / version / language), the graph version and
    the standards provenance. ``None`` when the response carried none. Never
    learner data."""
    if not isinstance(raw, dict) or not raw.get("status"):
        return None
    authority = raw.get("authority") if isinstance(raw.get("authority"), dict) else None
    return {
        "status": str(raw["status"]),
        "authority": (
            {
                "authorityId": authority.get("authorityId"),
                "versionId": authority.get("authorityVersionId"),
                "language": authority.get("language"),
            }
            if authority
            else None
        ),
        "graphVersion": raw.get("graphVersion"),
        "standardsProvenance": _normalize_provenance(raw.get("standardsProvenance")),
    }


async def _fetch_subject(
    client: httpx.AsyncClient,
    *,
    subject: str,
    grade_band: str,
    location_params: dict[str, str],
) -> tuple[list[dict], dict | None, str | None]:
    """``(skills, resolution, curriculumVersion)`` for (subject, grade,
    jurisdiction). ``location_params`` carries the jurisdiction locator
    (``zipCode`` for US or ``country``/``region`` for intl) plus any overlay
    pins (``learnerId`` / ``classId``). On any non-200/transport error
    returns ``([], None, None)``.
    """
    try:
        r = await client.get(
            _curriculum_url("/lookup"),
            params={**location_params, "subject": subject, "gradeBand": grade_band},
            headers=_service_headers(),
        )
    except (httpx.HTTPError, httpx.InvalidURL) as exc:
        logger.warning("curriculum-svc lookup transport error (%s): %s", subject, exc)
        return [], None, None
    if r.status_code != 200:
        # 404 = no district for ZIP, 400 = bad params, etc. All non-fatal.
        logger.info(
            "curriculum-svc lookup non-200 subject=%s grade=%s status=%s",
            subject,
            grade_band,
            r.status_code,
        )
        return [], None, None
    try:
        data = r.json()
    except ValueError:
        return [], None, None
    resolution = _normalize_resolution(data.get("resolution"))
    version = data.get("curriculumVersion")
    version = version if isinstance(version, str) and version else None
    skills = data.get("skills") or []
    if not isinstance(skills, list):
        return [], resolution, version
    return [s for s in skills if isinstance(s, dict)], resolution, version


def _pin_params(
    district_id: str | None, school_id: str | None, language: str | None
) -> dict[str, str]:
    """Explicit learner evidence the resolver accepts (CC-12): the
    curriculum-catalogue ``districtId`` identity-svc persisted from a prior
    resolution, a ``schoolId`` pin and the instruction ``language``. Only
    values the caller actually knows are sent — never a guess."""
    params: dict[str, str] = {}
    if isinstance(district_id, str) and district_id.strip():
        params["districtId"] = district_id.strip()
    if isinstance(school_id, str) and school_id.strip():
        params["schoolId"] = school_id.strip()
    if isinstance(language, str) and language.strip():
        params["language"] = language.strip()
    return params


def _overlay_params(learner_id: str | None, class_id: str | None) -> dict[str, str]:
    """Overlay pins for ``/lookup`` ONLY (GL-A4-6 narrowest-wins resolution:
    learner > class > school > district). They never ride the jurisdiction
    resolver — overlay selection is a content-scope question, not an
    authority question. Only values the caller actually knows are sent."""
    params: dict[str, str] = {}
    if isinstance(learner_id, str) and learner_id.strip():
        params["learnerId"] = learner_id.strip()
    if isinstance(class_id, str) and class_id.strip():
        params["classId"] = class_id.strip()
    return params


BLUEPRINT_VERSION = "balanced-blueprint/1"


def select_blueprint(skills: list[dict], k: int = 5) -> list[dict]:
    """Objective-balanced assessment blueprint (F12-3): a deterministic pick
    of up to ``k`` skills, replacing the old first-five-lexicographic slice.

      * strand-deduplicated — skills are grouped by the root of their in-set
        prerequisite chain and picked round-robin across strands, so five
        siblings of one strand are never all taken while another strand goes
        unsampled;
      * foundation-first — within each strand the lowest in-set prerequisite
        depth comes first, so a strand is sampled from its foundation up;
      * deterministic — every tie breaks on sorted skill id; skills with no
        prerequisites degrade to plain sorted-by-id order.

    Pure: no IO; the input list is not mutated.
    """
    by_id: dict[str, dict] = {}
    for skill in skills:
        if isinstance(skill, dict) and skill.get("id"):
            by_id.setdefault(str(skill["id"]), skill)
    if k <= 0 or not by_id:
        return []

    def _prereqs(sid: str) -> list[str]:
        raw = by_id[sid].get("prerequisites") or []
        if not isinstance(raw, list):
            return []
        return sorted({str(p) for p in raw if str(p) in by_id and str(p) != sid})

    depth_cache: dict[str, int] = {}

    def _depth(sid: str, seen: frozenset[str]) -> int:
        if sid in depth_cache:
            return depth_cache[sid]
        if sid in seen:  # cycle guard: the loop's entry counts as a foundation
            return 0
        pres = _prereqs(sid)
        depth = 1 + max(_depth(p, seen | {sid}) for p in pres) if pres else 0
        depth_cache[sid] = depth
        return depth

    root_cache: dict[str, str] = {}

    def _root(sid: str, seen: frozenset[str]) -> str:
        if sid in root_cache:
            return root_cache[sid]
        if sid in seen:
            return sid
        pres = _prereqs(sid)
        root = min(_root(p, seen | {sid}) for p in pres) if pres else sid
        root_cache[sid] = root
        return root

    strands: dict[str, list[str]] = {}
    for sid in sorted(by_id):
        strands.setdefault(_root(sid, frozenset()), []).append(sid)
    queues = [
        sorted(members, key=lambda sid: (_depth(sid, frozenset()), sid))
        for _root_id, members in sorted(strands.items())
    ]
    picked: list[str] = []
    while len(picked) < k and any(queues):
        for queue in queues:
            if queue and len(picked) < k:
                picked.append(queue.pop(0))
    return [by_id[sid] for sid in picked]


def _unresolved_reason(response: httpx.Response) -> str | None:
    """The resolver's explicit ``reason`` (an enum token such as
    ``language_selection_required``) from an unresolved body — carried as the
    HTTP error ``detail`` — for the log line. Never learner data."""
    try:
        body = response.json()
    except ValueError:
        return None
    detail = body.get("detail") if isinstance(body, dict) else None
    inner = detail if isinstance(detail, dict) else body
    reason = inner.get("reason") if isinstance(inner, dict) else None
    return reason if isinstance(reason, str) else None


async def _resolve_jurisdiction(
    client: httpx.AsyncClient, params: dict[str, str]
) -> tuple[dict | None, dict[str, str] | None]:
    """``GET /jurisdictions/resolve`` with the caller's explicit evidence.

    ``200`` yields ``(district, params)``; ``district["id"]`` is ``None`` when
    the authority resolved with no seeded district scope — a real answer, and
    ``/lookup`` then serves nothing. Any other status — including the explicit
    ``409`` ``unresolved`` body (selection / language required) — yields
    ``(None, None)`` so grounding degrades to EMPTY. Nothing is inferred and a
    non-US learner is never mapped to US/CCSS.
    """
    try:
        jr = await client.get(
            _curriculum_url("/jurisdictions/resolve"),
            params=params,
            headers=_service_headers(),
        )
    except httpx.HTTPError as exc:
        logger.warning("curriculum-svc jurisdiction resolve transport error: %s", exc)
        return None, None
    if jr.status_code != 200:
        logger.info(
            "curriculum-svc jurisdiction resolve non-200 status=%s reason=%s",
            jr.status_code,
            _unresolved_reason(jr),
        )
        return None, None
    try:
        body = jr.json() or {}
    except ValueError:
        return None, None
    if not isinstance(body, dict) or body.get("status") not in (None, "resolved"):
        return None, None
    district = {
        "id": body.get("districtId"),
        "name": body.get("districtName"),
        "state": body.get("region"),
    }
    return district, params


async def _resolve_location(
    client: httpx.AsyncClient,
    *,
    zip_code: str | None,
    country: str | None,
    region: str | None,
    district_id: str | None = None,
    school_id: str | None = None,
    language: str | None = None,
) -> tuple[dict | None, dict[str, str] | None]:
    """Resolve a learner's jurisdiction to ``(district_info, location_params)``.

    Non-US countries resolve by country(+region) plus any explicit
    ``districtId`` / ``schoolId`` / ``language`` evidence via
    ``/jurisdictions/resolve``. US learners resolve by ZIP via
    ``/districts/resolve`` (legacy) — the explicit pins ride along to
    ``/lookup``, where the resolver gives a ``districtId`` precedence over the
    ZIP — or, without a ZIP, by the pins themselves. Returns ``(None, None)``
    when the location cannot be resolved — grounding then degrades to empty.
    """
    pins = _pin_params(district_id, school_id, language)
    if country and country.strip().upper() != "US":
        params = {"country": country.strip().upper()}
        if region:
            params["region"] = region
        params.update(pins)
        return await _resolve_jurisdiction(client, params)

    # US path — ZIP names the catalogue district (legacy behaviour). A pinned
    # districtId rides along: curriculum-svc honours it when it is one of the
    # ZIP's candidate districts (BX10 — a ZIP spanning districts names none).
    if zip_code:
        resolve_params = {"zipCode": zip_code}
        if "districtId" in pins:
            resolve_params["districtId"] = pins["districtId"]
        try:
            dr = await client.get(
                _curriculum_url("/districts/resolve"),
                params=resolve_params,
                headers=_service_headers(),
            )
        except httpx.HTTPError as exc:
            logger.warning("curriculum-svc district resolve transport error: %s", exc)
            return None, None
        if dr.status_code != 200:
            # The ZIP is a coarse learner location: a 5-digit number survives the
            # redaction hook's number rule, so only its digest leaves the process.
            logger.info(
                "curriculum-svc district resolve non-200 status=%s",
                dr.status_code,
                extra={"zip_sha256": content_digest(zip_code)},
            )
            # The ZIP alone could not name a district (e.g. 409 — it spans
            # several); explicit district / school evidence still can.
            if "districtId" in pins or "schoolId" in pins:
                return await _resolve_jurisdiction(client, {"country": "US", **pins})
            return None, None
        try:
            district = (dr.json() or {}).get("district") or {}
        except ValueError:
            return None, None
        return (
            {
                "id": district.get("id"),
                "name": district.get("name"),
                "state": district.get("state"),
            },
            {"zipCode": zip_code, **pins},
        )

    # No ZIP but explicit district / school evidence: resolve that evidence
    # itself — never a country-level default, never a guess.
    if "districtId" in pins or "schoolId" in pins:
        return await _resolve_jurisdiction(client, {"country": "US", **pins})
    return None, None


#: Closed vocabulary for the grounding provenance label (F12-4). Twin of the
#: routing_receipts.GROUNDING_STATUSES enum and the response models'
#: curriculum_grounding_status field.
GROUNDING_STATUSES: tuple[str, ...] = ("grounded", "general", "unavailable")


async def load_curriculum_grounding(
    *,
    zip_code: str | None = None,
    grade_level: str | int | None,
    country: str | None = None,
    region: str | None = None,
    district_id: str | None = None,
    school_id: str | None = None,
    language: str | None = None,
    learner_id: str | None = None,
    class_id: str | None = None,
    subjects: Iterable[str] = SUBJECTS_TO_FETCH,
    max_skills_per_subject: int = 5,
    timeout_seconds: float = 3.0,
) -> dict:
    """Fetch jurisdiction-scoped skill anchors for each requested subject and
    bundle them into a single structure for the prompt builder.

    US learners pass ``zip_code``; non-US learners pass ``country`` (and
    optionally ``region``). A non-US country is resolved against its own
    framework — never US/CCSS. ``district_id`` (the curriculum-catalogue id
    identity-svc persisted), ``school_id`` and ``language`` are forwarded
    to the resolver and the lookup as explicit evidence when the caller
    knows them (CC-12); ``learner_id`` / ``class_id`` ride the lookup ONLY,
    selecting curriculum overlays narrowest-wins (GL-A4-6), so a learner- or
    class-bound pack is never flattened to the district default. An explicit
    ``unresolved`` verdict (409 — selection / language required) degrades to
    EMPTY grounding, never a guess.

    Per-subject skills are chosen by :func:`select_blueprint`
    (foundation-first, strand-deduplicated, deterministic), not the first
    five lexicographic ids.

    Returns a dict with shape::

        {
            "district": {"id": "...", "name": "...", "state": "..."} | None,
            "gradeBand": "3" | "K" | "Primary-3" | None,
            "subjects": {"math": [{"id", "label", "summary", "prerequisites"}, ...]},
            "status": "grounded" | "general" | "unavailable",
            # present once the jurisdiction resolved:
            "resolution": {"status", "authority": {"authorityId", "versionId",
                           "language"} | None, "graphVersion",
                           "standardsProvenance": {"provenance",
                           "stateCode"} | None} | None,
            "curriculumVersion": str | None,
            # per grounded subject, when the lookup said what its standards are:
            "standardsProvenance": {"math": {"provenance", "stateCode"}, ...},
        }

    ``status`` is the honest provenance label (F12-4): ``grounded`` only
    when real skill anchors were resolved; ``general`` when the jurisdiction
    resolved but nothing matched this grade/subject; ``unavailable`` for the
    kill switch, missing evidence, transport errors and explicit unresolved
    verdicts. Empty subjects keys are omitted so the prompt builder doesn't
    emit "no anchors" sections for every untaught subject.

    ``standardsProvenance`` is kept per subject because curriculum-svc
    answers it per subject (a state can have adopted the CCSS for one
    subject only): a ``ccss_proxy_for_<st>`` subject's anchors are Common
    Core taught as a stand-in, never the district's or state's approved
    standards, and the prompt builder must not present them as such.
    """
    empty: dict = {"district": None, "gradeBand": None, "subjects": {}, "status": "unavailable"}
    if not curriculum_grounding_enabled():
        return empty
    if not zip_code and not country and not district_id and not school_id:
        return empty

    # US grade strings are normalised to catalogue tokens; intl grade bands
    # (e.g. "Primary-3", "Year-1") are framework-native and pass through.
    if country and country.strip().upper() != "US":
        grade_band = str(grade_level).strip() if grade_level not in (None, "") else None
    else:
        grade_band = normalize_grade_band(grade_level)

    out: dict = {
        "district": None,
        "gradeBand": grade_band,
        "subjects": {},
        "status": "unavailable",
        "resolution": None,
        "curriculumVersion": None,
        "standardsProvenance": {},
    }

    try:
        async with httpx.AsyncClient(timeout=timeout_seconds) as client:
            district, location_params = await _resolve_location(
                client,
                zip_code=zip_code,
                country=country,
                region=region,
                district_id=district_id,
                school_id=school_id,
                language=language,
            )
            if district is None or location_params is None:
                return empty
            out["district"] = district

            if grade_band is None:
                # Jurisdiction resolved, but no grade to match against:
                # honestly general, never presented as aligned.
                out["status"] = "general"
                return out

            lookup_params = {**location_params, **_overlay_params(learner_id, class_id)}
            saw_unresolved = False
            for subject in subjects:
                skills, resolution, version = await _fetch_subject(
                    client, subject=subject, grade_band=grade_band, location_params=lookup_params
                )
                if resolution is not None and out["resolution"] is None:
                    out["resolution"] = resolution
                if version and not out["curriculumVersion"]:
                    out["curriculumVersion"] = version
                if resolution is not None and resolution.get("status") == "unresolved":
                    # Content served by district scope without an exact
                    # authority pin may not claim curriculum grounding.
                    saw_unresolved = True
                    continue
                if not skills:
                    continue
                out["subjects"][subject] = [
                    {
                        "id": s.get("id"),
                        "label": s.get("label") or "",
                        "summary": s.get("summary") or "",
                        "prerequisites": list(s.get("prerequisites") or []),
                    }
                    for s in select_blueprint(skills, max_skills_per_subject)
                ]
                provenance = (resolution or {}).get("standardsProvenance")
                if provenance is not None:
                    out["standardsProvenance"][subject] = provenance
            if out["subjects"]:
                out["status"] = "grounded"
            elif saw_unresolved:
                out["status"] = "unavailable"
            else:
                out["status"] = "general"
    except Exception as exc:
        logger.warning("curriculum-svc grounding aborted: %s", exc)
        return empty

    return out
