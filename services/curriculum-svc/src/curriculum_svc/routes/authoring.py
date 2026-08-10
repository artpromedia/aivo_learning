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
from curriculum_svc.catalogue import get_catalogue
from curriculum_svc.error_envelopes import api_error
from curriculum_svc.frameworks import get_framework
from curriculum_svc.lifecycle import LifecycleError, assert_transition, is_valid_state
from curriculum_svc.store import get_store, store_enabled

logger = logging.getLogger("curriculum-svc.authoring")

router = APIRouter()

# Roles permitted to mutate the catalogue. Internal service-token callers
# (mode == "service") are trusted platform components and also allowed.
ADMIN_ROLES = {"admin", "district_admin", "school_admin", "superadmin", "engineering"}


def require_admin(principal: Principal = Depends(require_service_or_user)) -> Principal:
    """Authorize a catalogue-mutating caller: an internal service, or a user
    JWT carrying an admin role. Everyone else gets 403."""
    if principal.mode == "service" or principal.role in ADMIN_ROLES:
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


class TransitionIn(BaseModel):
    targetStatus: str = Field(min_length=1, max_length=16)


class WriteResult(BaseModel):
    status: str
    kind: str
    id: str


def _validate_pack_references(store, pack: PackIn) -> None:
    """Reject a pack that references unknown districts or skills (422)."""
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
    frameworkCode: str
    frameworkName: str


class DistrictListResult(BaseModel):
    districts: list[DistrictListItem]


@router.get("/admin/districts", response_model=DistrictListResult)
def list_districts(_principal: Principal = Depends(require_admin)) -> DistrictListResult:
    """List every district / jurisdiction mapping (admin console read model).

    Readable in any persistence mode — snapshot mode lists the bundled
    catalogue; memory/postgres list the live store. Each row carries the
    governing framework resolved from its country so the console can show
    which standards a region maps to.
    """
    cat = get_catalogue()
    items: list[DistrictListItem] = []
    for d in cat.list_districts():
        framework = get_framework(d.country)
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
def delete_district(
    district_id: str, principal: Principal = Depends(require_admin)
) -> WriteResult:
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
        "retiredAt": (
            datetime.now(UTC).isoformat() if body.targetStatus == "retired" else None
        ),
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
