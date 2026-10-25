"""
Authoring / CMS write path for the curriculum catalogue (Sprint 4).

Lets ADMIN-role callers create/update/delete districts, skills, and content
packs against the mutable store (``store.py``) instead of hand-editing the
JSON snapshot. Writes are validated, RBAC-gated via the Sprint 1 principal,
and audit-logged; an explicit ``/admin/reload`` rebuilds the read model.

Authoring requires a mutable persistence mode (``CURRICULUM_PERSISTENCE=
memory`` or ``postgres``); in the default ``snapshot`` mode the catalogue is
read-only and these routes return 503.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from curriculum_svc.auth import Principal, require_service_or_user
from curriculum_svc.authority_graph import get_graph
from curriculum_svc.catalogue import authority_pin_to_dict, get_catalogue
from curriculum_svc.error_envelopes import api_error
from curriculum_svc.frameworks import get_framework
from curriculum_svc.lifecycle import LifecycleError, assert_transition, is_valid_state
from curriculum_svc.store import get_store, store_enabled

logger = logging.getLogger("curriculum-svc.authoring")

router = APIRouter()

# Roles permitted to mutate the GLOBAL catalogue every tenant resolves against
# (G-018): platform staff only. identity-svc mints platform roles in upper
# case (packages/security Role: PLATFORM_ADMIN, ENGINEERING); the lower-case
# names are the legacy spellings. Tenant roles (DISTRICT_ADMIN, SCHOOL_ADMIN,
# ...) are refused. The platform-admin console reaches these routes through
# admin-svc with the internal service token (mode == "service"), also allowed.
ADMIN_ROLES = frozenset({"PLATFORM_ADMIN", "ENGINEERING", "superadmin", "engineering"})


def is_platform_author(role: str | None) -> bool:
    return isinstance(role, str) and role in ADMIN_ROLES


def require_admin(principal: Principal = Depends(require_service_or_user)) -> Principal:
    """Authorize a catalogue-mutating caller: an internal service, or a user
    JWT carrying a platform-staff role. Everyone else gets 403."""
    if principal.mode == "service" or is_platform_author(principal.role):
        return principal
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="admin role required to modify the curriculum catalogue",
    )


def _require_store():
    if not store_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "catalogue authoring is disabled in snapshot mode; "
                "set CURRICULUM_PERSISTENCE=memory or postgres"
            ),
        )
    return get_store()


def _audit(principal: Principal, action: str, kind: str, record_id: str) -> None:
    # Structured audit event for every mutation of catalogue state.
    logger.info(
        "audit curriculum.authoring action=%s kind=%s id=%s actor=%s role=%s tenant=%s",
        action,
        kind,
        record_id,
        principal.sub,
        principal.role,
        principal.tenant_id,
    )


# ── Input models (Pydantic enforces required fields → 422) ─────────────


class DistrictIn(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=1, max_length=256)
    state: str = ""
    country: str = "US"
    region: str | None = None
    zipCodes: list[str] = Field(default_factory=list)


class SkillIn(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    subject: str = Field(min_length=1, max_length=64)
    gradeBand: str = Field(min_length=1, max_length=32)
    label: str = ""
    summary: str = ""
    source: str = ""
    prerequisites: list[str] = Field(default_factory=list)


class OverlayIn(BaseModel):
    """GL-A4-6: a school/class/learner binding for a pack."""

    scopeType: str = Field(min_length=1, max_length=16)
    scopeId: str = Field(min_length=1, max_length=128)


class PackIn(BaseModel):
    id: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=256)
    subject: str = Field(min_length=1, max_length=64)
    gradeBand: str = Field(min_length=1, max_length=32)
    frameworkCode: str = ""
    districtIds: list[str] = Field(default_factory=list)
    skillIds: list[str] = Field(default_factory=list)
    # GL-A4-5: a NEW pack starts as a draft — authoring never publishes
    # straight to serving. An existing pack's state is changed only through
    # the explicit transition endpoint, never by an ordinary upsert.
    lifecycleStatus: str = "draft"
    # SPDX-style license id; None = unspecified (never fabricated).
    license: str | None = Field(default=None, max_length=64)
    # GL-A4-6: school/class/learner overlay bindings. Omitted (None) leaves
    # existing bindings untouched; [] explicitly clears them.
    overlays: list[OverlayIn] | None = None
    # CC-12: the exact authority edition (curriculum_authorities.json
    # versionId) the pack's standards were taken from. Omitted = unattributed
    # — coverage never guesses one from the framework code.
    authorityVersionId: str | None = Field(default=None, max_length=128)


class AuthorityPinIn(BaseModel):
    """CC-12: an explicit authority assignment for a school, a district, or
    a homeschool learner. This is the ONLY way a scope receives an authority
    other than its jurisdiction default; nothing is inferred from location."""

    scopeType: str = Field(min_length=1, max_length=24)
    scopeId: str = Field(min_length=1, max_length=128)
    authorityId: str = Field(min_length=1, max_length=64)
    authorityVersionId: str | None = Field(default=None, max_length=128)
    effectiveFrom: str | None = Field(default=None, max_length=10)
    effectiveTo: str | None = Field(default=None, max_length=10)
    evidenceRef: str | None = Field(default=None, max_length=512)


class TransitionIn(BaseModel):
    targetStatus: str = Field(min_length=1, max_length=16)


class WriteResult(BaseModel):
    status: str
    kind: str
    id: str


def _validate_pack_references(store, pack: PackIn) -> None:
    """Reject a pack that references unknown districts, skills, or an
    authority edition that does not exist in the graph (422)."""
    cat = store.to_catalogue()
    known_skills = {s.id for s in cat.list_skills()}
    known_districts = {d.id for d in cat.list_districts()}
    errors: list[dict] = []
    for sid in pack.skillIds:
        if sid not in known_skills:
            errors.append({"field": "skillIds", "value": sid, "error": "unknown skill id"})
    for did in pack.districtIds:
        if did not in known_districts:
            errors.append({"field": "districtIds", "value": did, "error": "unknown district id"})
    if pack.authorityVersionId:
        graph = get_graph()
        edition = graph.get_version(pack.authorityVersionId)
        if edition is None:
            errors.append(
                {
                    "field": "authorityVersionId",
                    "value": pack.authorityVersionId,
                    "error": "unknown authority edition",
                }
            )
        else:
            family = graph.family_for_legacy_code(pack.frameworkCode)
            owner = family.owner_authority_id if family else None
            if owner is not None and edition.authority_id != owner:
                errors.append(
                    {
                        "field": "authorityVersionId",
                        "value": pack.authorityVersionId,
                        "error": (
                            f"edition belongs to {edition.authority_id}, but frameworkCode "
                            f"{pack.frameworkCode} is owned by {owner}"
                        ),
                    }
                )
    if errors:
        raise HTTPException(status_code=422, detail=errors)


def _validate_pin(body: AuthorityPinIn) -> None:
    """A pin must name a selectable authority and, if it pins an edition,
    one of THAT authority's editions; dates must be ISO and ordered (422)."""
    from datetime import date

    from curriculum_svc.jurisdiction import AUTHORITY_PIN_SCOPES

    errors: list[dict] = []
    graph = get_graph()
    if body.scopeType not in AUTHORITY_PIN_SCOPES:
        errors.append(
            {
                "field": "scopeType",
                "value": body.scopeType,
                "error": f"must be one of {list(AUTHORITY_PIN_SCOPES)}",
            }
        )
    authority = graph.get_authority(body.authorityId)
    if authority is None:
        errors.append(
            {"field": "authorityId", "value": body.authorityId, "error": "unknown authority"}
        )
    elif not authority.selectable:
        errors.append(
            {
                "field": "authorityId",
                "value": body.authorityId,
                "error": f"{authority.authority_type} rows are not selectable curriculum authorities",
            }
        )
    if body.authorityVersionId:
        edition = graph.get_version(body.authorityVersionId)
        if edition is None:
            errors.append(
                {
                    "field": "authorityVersionId",
                    "value": body.authorityVersionId,
                    "error": "unknown edition",
                }
            )
        elif authority is not None and authority.edition(body.authorityVersionId) is None:
            errors.append(
                {
                    "field": "authorityVersionId",
                    "value": body.authorityVersionId,
                    "error": f"edition does not belong to {authority.authority_id}",
                }
            )
    for field_name in ("effectiveFrom", "effectiveTo"):
        value = getattr(body, field_name)
        if value:
            try:
                date.fromisoformat(value)
            except ValueError:
                errors.append({"field": field_name, "value": value, "error": "must be an ISO date"})
    if body.effectiveFrom and body.effectiveTo and body.effectiveTo <= body.effectiveFrom:
        errors.append(
            {
                "field": "effectiveTo",
                "value": body.effectiveTo,
                "error": "must follow effectiveFrom",
            }
        )
    if errors:
        raise HTTPException(status_code=422, detail=errors)


# ── Districts ─────────────────────────────────────────────────────────


class DistrictListItem(BaseModel):
    id: str
    name: str
    state: str
    country: str
    region: str | None = None
    zipCodes: list[str]
    # LEGACY alias strings for the district's country code. `frameworkLossy`
    # is true when that code stood in for several authorities (US, GB, …),
    # so the console never presents the alias as "the" governing framework.
    frameworkCode: str
    frameworkName: str
    frameworkLossy: bool = False
    # CC-12: what the district ACTUALLY serves — the framework families of
    # its approved packs — and the jurisdiction's registered default
    # authority. Both derived; neither implies the other.
    servedFrameworkFamilies: list[str] = []
    jurisdictionDefaultAuthorityId: str | None = None
    contentServed: bool = False


class DistrictListResult(BaseModel):
    districts: list[DistrictListItem]
    registryNote: str = (
        "frameworkCode/frameworkName are legacy country aliases; servedFrameworkFamilies is "
        "what approved packs actually serve. Registry presence is not seeded curriculum."
    )


@router.get("/admin/districts", response_model=DistrictListResult)
def list_districts(_principal: Principal = Depends(require_admin)) -> DistrictListResult:
    """List every district / jurisdiction mapping (admin console read model).

    Readable in any persistence mode — snapshot mode lists the bundled
    catalogue; memory/postgres list the live store. Each row carries the
    legacy alias strings for its country, flagged lossy where the alias
    collapsed several authorities, plus the framework families its approved
    packs actually serve — so the console can never mistake a registry
    alias for seeded curriculum.
    """
    cat = get_catalogue()
    graph = get_graph()
    items: list[DistrictListItem] = []
    for d in cat.list_districts():
        framework = get_framework(d.country)
        served: set[str] = set()
        for pack in cat.list_packs(district_id=d.id):
            if pack.scope == "aivo_global":
                continue
            family = graph.family_for_legacy_code(pack.framework_code)
            if family is not None:
                served.add(family.family_id)
        sub = graph.subdivision_for_region(d.country, d.region or d.state)
        default_id: str | None = None
        if sub is not None:
            default_id = sub.default_authority_id
        elif (country := graph.country(d.country)) is not None:
            default_id = country.default_authority_id
        items.append(
            DistrictListItem(
                id=d.id,
                name=d.name,
                state=d.state,
                country=d.country,
                region=d.region,
                zipCodes=list(d.zip_codes),
                frameworkCode=framework.standards_code if framework else "",
                frameworkName=framework.framework if framework else "",
                frameworkLossy=bool(framework and framework.lossy),
                servedFrameworkFamilies=sorted(served),
                jurisdictionDefaultAuthorityId=default_id,
                contentServed=bool(served),
            )
        )
    return DistrictListResult(districts=items)


@router.put("/admin/districts/{district_id}", response_model=WriteResult)
@router.post("/admin/districts", response_model=WriteResult, status_code=201)
def upsert_district(
    body: DistrictIn,
    district_id: str | None = None,
    principal: Principal = Depends(require_admin),
) -> WriteResult:
    store = _require_store()
    if district_id is not None and district_id != body.id:
        raise HTTPException(status_code=422, detail="path id and body id must match")
    store.upsert("districts", body.model_dump())
    _audit(principal, "upsert", "district", body.id)
    return WriteResult(status="ok", kind="district", id=body.id)


@router.delete("/admin/districts/{district_id}", response_model=WriteResult)
def delete_district(district_id: str, principal: Principal = Depends(require_admin)) -> WriteResult:
    store = _require_store()
    if not store.delete("districts", district_id):
        raise HTTPException(status_code=404, detail=f"district {district_id} not found")
    _audit(principal, "delete", "district", district_id)
    return WriteResult(status="deleted", kind="district", id=district_id)


# ── Skills ────────────────────────────────────────────────────────────


@router.put("/admin/skills/{skill_id}", response_model=WriteResult)
@router.post("/admin/skills", response_model=WriteResult, status_code=201)
def upsert_skill(
    body: SkillIn,
    skill_id: str | None = None,
    principal: Principal = Depends(require_admin),
) -> WriteResult:
    store = _require_store()
    if skill_id is not None and skill_id != body.id:
        raise HTTPException(status_code=422, detail="path id and body id must match")
    store.upsert("skills", body.model_dump())
    _audit(principal, "upsert", "skill", body.id)
    return WriteResult(status="ok", kind="skill", id=body.id)


@router.delete("/admin/skills/{skill_id}", response_model=WriteResult)
def delete_skill(skill_id: str, principal: Principal = Depends(require_admin)) -> WriteResult:
    store = _require_store()
    if not store.delete("skills", skill_id):
        raise HTTPException(status_code=404, detail=f"skill {skill_id} not found")
    _audit(principal, "delete", "skill", skill_id)
    return WriteResult(status="deleted", kind="skill", id=skill_id)


# ── Content packs ─────────────────────────────────────────────────────


class PackListItem(BaseModel):
    id: str
    title: str
    subject: str
    gradeBand: str
    frameworkCode: str
    districtIds: list[str]
    skillIds: list[str]
    scope: str
    lifecycleStatus: str
    license: str | None = None
    retiredAt: str | None = None


class PackListResult(BaseModel):
    packs: list[PackListItem]


@router.get("/admin/packs", response_model=PackListResult)
def list_packs_admin(_principal: Principal = Depends(require_admin)) -> PackListResult:
    """Authoring view of every pack (GL-A4-5): includes draft, in_review and
    RETIRED packs. Serving reads (`/lookup`, `/path`) see approved packs
    only — a retired pack remains here as an auditable tombstone."""
    cat = get_catalogue()
    return PackListResult(
        packs=[
            PackListItem(
                id=p.id,
                title=p.title,
                subject=p.subject,
                gradeBand=p.grade_band,
                frameworkCode=p.framework_code,
                districtIds=list(p.district_ids),
                skillIds=list(p.skill_ids),
                scope=p.scope,
                lifecycleStatus=p.lifecycle_status,
                license=p.license,
                retiredAt=p.retired_at,
            )
            for p in cat.list_packs(include_unserved=True)
        ]
    )


@router.put("/admin/packs/{pack_id}", response_model=WriteResult)
@router.post("/admin/packs", response_model=WriteResult, status_code=201)
def upsert_pack(
    body: PackIn,
    pack_id: str | None = None,
    principal: Principal = Depends(require_admin),
) -> WriteResult:
    store = _require_store()
    if pack_id is not None and pack_id != body.id:
        raise HTTPException(status_code=422, detail="path id and body id must match")
    if not is_valid_state(body.lifecycleStatus):
        raise HTTPException(
            status_code=422,
            detail=api_error(
                "validation-failed",
                f"unknown lifecycleStatus: {body.lifecycleStatus}",
                details={"field": "lifecycleStatus"},
            ),
        )
    _validate_pack_references(store, body)
    record = body.model_dump()
    # GL-A4-5: an ordinary upsert never changes an EXISTING pack's lifecycle
    # state — that only moves through the transition endpoint, so content
    # edits can never silently publish or unpublish a pack.
    existing = _find_pack(store, body.id)
    if existing is not None:
        record["lifecycleStatus"] = existing.lifecycle_status
        record["retiredAt"] = existing.retired_at
        # GL-A4-6: omitting `overlays` preserves the existing bindings — a
        # content edit never silently unbinds a school/class/learner. Send
        # an explicit [] to clear them.
        if body.overlays is None:
            record["overlays"] = [
                {"scopeType": st, "scopeId": sid} for (st, sid) in existing.overlays
            ]
    elif record.get("overlays") is None:
        record["overlays"] = []
    store.upsert("contentPacks", record)
    _audit(principal, "upsert", "pack", body.id)
    return WriteResult(status="ok", kind="pack", id=body.id)


def _find_pack(store, pack_id: str):
    """Pack by id across EVERY lifecycle state (authoring view)."""
    for pack in store.to_catalogue().list_packs(include_unserved=True):
        if pack.id == pack_id:
            return pack
    return None


@router.post("/admin/packs/{pack_id}/lifecycle", response_model=WriteResult)
def transition_pack(
    pack_id: str,
    body: TransitionIn,
    principal: Principal = Depends(require_admin),
) -> WriteResult:
    """GL-A4-5: move a pack through the authoring lifecycle
    (draft → in_review → approved, retire from anywhere, restore to draft).
    Illegal jumps are refused, so `approved` always means a review happened."""
    store = _require_store()
    existing = _find_pack(store, pack_id)
    if existing is None:
        raise HTTPException(status_code=404, detail=f"pack {pack_id} not found")
    try:
        assert_transition(existing.lifecycle_status, body.targetStatus)
    except LifecycleError as exc:
        raise HTTPException(
            status_code=409,
            detail=api_error(
                "conflict",
                str(exc),
                details={"from": existing.lifecycle_status, "to": body.targetStatus},
            ),
        ) from exc

    record = {
        "id": existing.id,
        "title": existing.title,
        "subject": existing.subject,
        "gradeBand": existing.grade_band,
        "frameworkCode": existing.framework_code,
        "districtIds": list(existing.district_ids),
        "skillIds": list(existing.skill_ids),
        "lifecycleStatus": body.targetStatus,
        "license": existing.license,
        # The tombstone: set on retire, cleared on restore.
        "retiredAt": (datetime.now(UTC).isoformat() if body.targetStatus == "retired" else None),
        "retiredBy": principal.sub if body.targetStatus == "retired" else None,
    }
    store.upsert("contentPacks", record)
    _audit(principal, f"lifecycle:{body.targetStatus}", "pack", pack_id)
    return WriteResult(status=body.targetStatus, kind="pack", id=pack_id)


@router.delete("/admin/packs/{pack_id}", response_model=WriteResult)
def delete_pack(pack_id: str, principal: Principal = Depends(require_admin)) -> WriteResult:
    """GL-A4-5: DELETE is a RETIRE, not a hard delete. The row is preserved
    as a tombstone (retiredAt/retiredBy) and excluded from serving, so a
    withdrawn pack stays auditable and restorable."""
    store = _require_store()
    existing = _find_pack(store, pack_id)
    if existing is None:
        raise HTTPException(status_code=404, detail=f"pack {pack_id} not found")
    if existing.lifecycle_status == "retired":
        return WriteResult(status="retired", kind="pack", id=pack_id)
    store.upsert(
        "contentPacks",
        {
            "id": existing.id,
            "title": existing.title,
            "subject": existing.subject,
            "gradeBand": existing.grade_band,
            "frameworkCode": existing.framework_code,
            "districtIds": list(existing.district_ids),
            "skillIds": list(existing.skill_ids),
            "lifecycleStatus": "retired",
            "license": existing.license,
            "retiredAt": datetime.now(UTC).isoformat(),
            "retiredBy": principal.sub,
        },
    )
    _audit(principal, "retire", "pack", pack_id)
    return WriteResult(status="retired", kind="pack", id=pack_id)


# ── Authority pins (CC-12) ────────────────────────────────────────────


class AuthorityPinListResult(BaseModel):
    pins: list[dict]


@router.get("/admin/authority-pins", response_model=AuthorityPinListResult)
def list_authority_pins(
    scopeType: str | None = None,
    scopeId: str | None = None,
    _principal: Principal = Depends(require_admin),
) -> AuthorityPinListResult:
    """Explicit authority pins (school / district / homeschool learner).
    Readable in any persistence mode; the bundled snapshot carries none."""
    cat = get_catalogue()
    return AuthorityPinListResult(
        pins=[authority_pin_to_dict(p) for p in cat.authority_pins(scopeType, scopeId)]
    )


@router.put("/admin/authority-pins", response_model=WriteResult)
@router.post("/admin/authority-pins", response_model=WriteResult, status_code=201)
def upsert_authority_pin(
    body: AuthorityPinIn, principal: Principal = Depends(require_admin)
) -> WriteResult:
    """Assign an authority (and optionally an exact edition) to a scope.

    The pin is validated against the graph: unknown or non-selectable
    authorities and editions that belong to another authority are 422.
    A pin never mutates an edition — a learner pinned to an old edition
    keeps it after a newer one is published.
    """
    store = _require_store()
    _validate_pin(body)
    record = body.model_dump()
    record["assignedBy"] = principal.sub
    store.upsert("authorityPins", record)
    pin_id = str(record["id"])
    _audit(principal, "upsert", "authorityPin", pin_id)
    return WriteResult(status="ok", kind="authorityPin", id=pin_id)


@router.delete("/admin/authority-pins/{pin_id:path}", response_model=WriteResult)
def delete_authority_pin(pin_id: str, principal: Principal = Depends(require_admin)) -> WriteResult:
    store = _require_store()
    if not store.delete("authorityPins", pin_id):
        raise HTTPException(status_code=404, detail=f"authority pin {pin_id} not found")
    _audit(principal, "delete", "authorityPin", pin_id)
    return WriteResult(status="deleted", kind="authorityPin", id=pin_id)


# ── Reload ────────────────────────────────────────────────────────────


class ReloadResult(BaseModel):
    status: str
    districts: int
    skills: int
    contentPacks: int


@router.post("/admin/reload", response_model=ReloadResult)
def reload_catalogue(principal: Principal = Depends(require_admin)) -> ReloadResult:
    """Rebuild the read model from the backing store (or bundled snapshot)."""
    store = _require_store()
    store.reload()
    cat = store.to_catalogue()
    _audit(principal, "reload", "catalogue", "*")
    return ReloadResult(
        status="reloaded",
        districts=len(cat.list_districts()),
        skills=len(cat.list_skills()),
        contentPacks=len(cat.list_packs()),
    )
