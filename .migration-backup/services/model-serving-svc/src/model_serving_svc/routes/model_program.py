"""Model-program governance routes (Phases 2-4).

The durable API over migration 0214: training sources, grants, dataset
manifest versions (build → reports → human approval), the base-model
registry, and the campaign state machine with its runner protocol.

Auth model (CC-05 — workload identity, see workload_identity.py; C02 —
human delegation, see human_delegation.py):
  * scope `program.govern` — the WORKLOAD that carries a governance call
    (the platform-admin BFF, or direct automation). It proves the service,
    never the human. Every governance route ALSO resolves the requesting
    human through `_human_actor(request, body, operation)`: a verified
    delegation assertion (`x-aivo-human-delegation`, bound to subject,
    operation, method, path, body digest and jti) whose `sub` is the row
    actor and the two-person comparand; or an explicit trust-document
    `automationOperations` grant (service acts as itself, never a
    human-only decision); or — `static` auth mode with
    MODEL_SERVING_HUMAN_DELEGATION_MODE=optional, local/test only — the
    legacy body `actorId`, recorded as `user-unverified:`. Legacy credential
    in `static`/`dual` mode: `x-service-token` (INTERNAL_SERVICE_TOKEN).
  * scope `campaign.run` — the training runner's NARROW identity: claim /
    heartbeat / suspend / complete / fail and nothing else. A standalone
    (RunPod) worker instead presents the WORKER CREDENTIAL the claim issued
    (`Authorization: AivoWorker …`, worker_credentials.py) — bound to ONE
    campaign attempt. A runner can never approve, qualify, or promote —
    HUMAN_ONLY_TRANSITIONS is enforced structurally (those edges only exist
    on the govern-scoped transition route, which in turn refuses runner
    edges). Legacy credential: `x-runner-token` (AIVO_TRAINING_RUNNER_TOKEN).
  * scope `read` — the GET routes (open in static/dual mode, mandatory in
    identity mode).

Truth rules enforced here:
  * Training never executes in this process. The service flips states and
    validates evidence; runners execute elsewhere and prove completion
    with a SIGNED receipt this service verifies (aivo_ml.receipts — the
    same module that signs).
  * A campaign can only reference APPROVED manifests, a PLANNED family
    member, and (track-a) an APPROVED base model. Reserved names refuse.
  * Manifest versions are immutable once built; approval binds the exact
    digests the approver saw; revocation tombstones the source and flags
    every past manifest that used it.
"""

from __future__ import annotations

import hashlib
import json
import os
import uuid as uuid_mod
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from model_serving_svc import worker_credentials
from model_serving_svc.db import get_session
from model_serving_svc.human_delegation import (
    HumanPrincipal,
    http_human_actor,
    transition_operation,
)
from model_serving_svc.model_program import (
    CAMPAIGN_JOB_KINDS,
    CAMPAIGN_PROGRESS_KIND,
    CAMPAIGN_RUNNER_STATES,
    DEFAULT_CAMPAIGN_JOB_KIND,
    HUMAN_ONLY_TRANSITIONS,
    TRAINING_CAMPAIGN_STATES,
    adaptation_completion_issues,
    candidate_eligibility_issues,
    candidate_identity,
    is_transition_allowed,
    manifest_approval_blockers,
    release_revocation_blockers,
    sanitize_failure,
    validate_campaign_draft,
    validate_campaign_progress,
    validate_report_submission,
    validate_source_registration,
    verification_keyring,
)
from model_serving_svc.worker_credentials import RunnerPrincipal, require_runner_credential
from model_serving_svc.workload_identity import (
    WorkloadPrincipal,
    require_program_govern,
    require_read,
)

router = APIRouter()

_UUID_ERROR = "actorId must be the authenticated user's uuid"


def _unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail={
            "unavailable": {
                "state": "unavailable",
                "capabilityId": "model-serving.model-program",
                "reasonCodes": ["registry-database-unconfigured"],
                "fallback": "none",
            }
        },
    )


def _session():
    session = get_session()
    if session is None:
        raise _unavailable()
    return session


def _actor(body: dict[str, Any]) -> str:
    """Shape check of a body ``actorId`` (uuid). NOT an authorization: the
    deciding human is resolved by :func:`_human_actor`. Kept for callers
    that only need the uuid shape (source cards / dataset releases)."""
    actor = body.get("actorId")
    if not isinstance(actor, str):
        raise HTTPException(status_code=422, detail=_UUID_ERROR)
    try:
        return str(uuid_mod.UUID(actor))
    except ValueError:
        raise HTTPException(status_code=422, detail=_UUID_ERROR) from None


def _human_actor(request: Request, body: dict[str, Any], operation: str) -> HumanPrincipal:
    """The requesting principal for ``operation`` (C02). ``.subject`` is the
    uuid every governance row records and the two-person rules compare;
    ``.actor_label()`` / ``.event_details()`` are the audit strings. The
    delegation's ``sub`` wins over any body ``actorId`` (they must agree);
    plain headers never authorize."""
    return http_human_actor(request, body, operation)


def _digest_of(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _lease_seconds() -> int:
    try:
        return max(60, int(os.environ.get("AIVO_TRAINING_LEASE_SECONDS", "900")))
    except ValueError:
        return 900


def _record_event(
    session: Any,
    campaign_id: str,
    from_status: str | None,
    to_status: str,
    actor: str,
    reason: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    session.execute(
        text(
            """INSERT INTO training_campaign_events
                (campaign_id, from_status, to_status, actor, reason, details)
               VALUES (:cid, :from_status, :to_status, :actor, :reason,
                       CAST(:details AS jsonb))"""
        ),
        {
            "cid": campaign_id,
            "from_status": from_status,
            "to_status": to_status,
            "actor": actor,
            "reason": reason,
            "details": json.dumps(details) if details is not None else None,
        },
    )


# ── Training sources ─────────────────────────────────────────────────


@router.post("/internal/model-program/sources")
def register_source(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.source.register")
    actor = human.subject
    issues = validate_source_registration(body)
    if issues:
        raise HTTPException(status_code=422, detail={"error": "source_rejected", "issues": issues})
    session = _session()
    try:
        row = session.execute(
            text(
                """INSERT INTO training_sources
                    (source_key, source_class, title, rights_holder,
                     license_identifier, license_snapshot, agreement_reference,
                     provenance, curriculum_source_id, data_origin, created_by)
                   VALUES (:key, :cls, :title, :holder, :license,
                           CAST(:snapshot AS jsonb), :agreement,
                           CAST(:provenance AS jsonb), :curriculum_source, :origin, :actor)
                   RETURNING id"""
            ),
            {
                "key": body["sourceKey"],
                "cls": body["sourceClass"],
                "title": body["title"],
                "holder": body["rightsHolder"],
                "license": body["licenseIdentifier"],
                "snapshot": json.dumps(body["licenseSnapshot"]),
                "agreement": body.get("agreementReference"),
                "provenance": json.dumps(body["provenance"]),
                "curriculum_source": body.get("curriculumSourceId"),
                "origin": body["dataOrigin"],
                "actor": actor,
            },
        ).first()
        session.commit()
        return {"registered": True, "sourceId": str(row[0])}
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409, detail={"error": "source_conflict", "reason": str(exc.orig)}
        ) from None
    finally:
        session.close()


@router.get("/model-program/sources")
def list_sources(
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    session = _session()
    try:
        rows = (
            session.execute(
                text(
                    """SELECT id, source_key, source_class, title, rights_holder,
                          license_identifier, agreement_reference, data_origin,
                          tombstoned, created_at
                   FROM training_sources ORDER BY created_at DESC"""
                )
            )
            .mappings()
            .all()
        )
        return {"sources": [dict(r) for r in rows]}
    finally:
        session.close()


@router.post("/internal/model-program/sources/{source_id}/grants")
def record_grant(
    request: Request,
    source_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    """Record a dated human training-use grant. Automation never calls this
    — the proxying surface authenticates a human and forwards their id."""
    human = _human_actor(request, body, "model_program.source.grant")
    actor = human.subject
    issues: list[str] = []
    scope = body.get("scope")
    if not isinstance(scope, dict) or not scope.get("uses"):
        issues.append("scope.uses:required")
    evidence = body.get("evidenceReference")
    if not isinstance(evidence, str) or not evidence.strip():
        issues.append("evidenceReference:required")
    if issues:
        raise HTTPException(status_code=422, detail={"error": "grant_rejected", "issues": issues})
    session = _session()
    try:
        source = session.execute(
            text("SELECT id, tombstoned FROM training_sources WHERE id = :sid"),
            {"sid": source_id},
        ).first()
        if source is None:
            raise HTTPException(status_code=404, detail="unknown source")
        if source[1]:
            raise HTTPException(
                status_code=409,
                detail={"error": "grant_rejected", "issues": ["source-tombstoned"]},
            )
        row = session.execute(
            text(
                """INSERT INTO training_use_grants
                    (source_id, scope, evidence_reference, granted_by, expires_on)
                   VALUES (:sid, CAST(:scope AS jsonb), :evidence, :actor,
                           CAST(:expires AS date))
                   RETURNING id"""
            ),
            {
                "sid": source_id,
                "scope": json.dumps(scope),
                "evidence": evidence,
                "actor": actor,
                "expires": body.get("expiresOn"),
            },
        ).first()
        session.commit()
        return {"granted": True, "grantId": str(row[0])}
    finally:
        session.close()


@router.post("/internal/model-program/sources/{source_id}/revoke")
def revoke_source(
    request: Request,
    source_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    """Tombstone a source: revocation row (insert-only history), tombstone
    flag, and `contains_revoked_source` on every manifest that used it —
    the flag the promotion gate reads for NEW promotions."""
    human = _human_actor(request, body, "model_program.source.revoke")
    actor = human.subject
    reason = body.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        raise HTTPException(
            status_code=422, detail={"error": "revocation_rejected", "issues": ["reason:required"]}
        )
    session = _session()
    try:
        source = session.execute(
            text("SELECT id FROM training_sources WHERE id = :sid"), {"sid": source_id}
        ).first()
        if source is None:
            raise HTTPException(status_code=404, detail="unknown source")
        session.execute(
            text(
                """INSERT INTO training_source_revocations (source_id, revoked_by, reason)
                   VALUES (:sid, :actor, :reason)"""
            ),
            {"sid": source_id, "actor": actor, "reason": reason},
        )
        session.execute(
            text(
                """UPDATE training_sources SET tombstoned = true, updated_at = now()
                   WHERE id = :sid"""
            ),
            {"sid": source_id},
        )
        # Grants die with the source: a revoked rights-holder decision
        # cannot keep authorizing future manifests.
        session.execute(
            text(
                """UPDATE training_use_grants
                   SET revoked_at = now(), revoked_by = :actor,
                       revoke_reason = 'source revoked: ' || :reason
                   WHERE source_id = :sid AND revoked_at IS NULL"""
            ),
            {"sid": source_id, "actor": actor, "reason": reason},
        )
        flagged = session.execute(
            text(
                """UPDATE training_dataset_manifests SET contains_revoked_source = true,
                       updated_at = now()
                   WHERE id IN (SELECT manifest_id FROM training_dataset_manifest_sources
                                WHERE source_id = :sid)
                   RETURNING id"""
            ),
            {"sid": source_id},
        ).all()
        session.commit()
        return {
            "revoked": True,
            "sourceId": source_id,
            "flaggedManifestIds": [str(r[0]) for r in flagged],
        }
    finally:
        session.close()


# ── Dataset manifests ────────────────────────────────────────────────


@router.post("/internal/model-program/manifests")
def create_manifest_draft(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.manifest.create")
    actor = human.subject
    issues = []
    name = body.get("datasetName")
    if not isinstance(name, str) or not name.strip():
        issues.append("datasetName:required")
    version = body.get("version")
    if not isinstance(version, int) or version < 1:
        issues.append("version:must-be-positive-integer")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "manifest_rejected", "issues": issues}
        )
    session = _session()
    try:
        row = session.execute(
            text(
                """INSERT INTO training_dataset_manifests
                    (dataset_name, version, data_origin, status, created_by)
                   VALUES (:name, :version, 'synthetic', 'draft', :actor)
                   RETURNING id"""
            ),
            {"name": name, "version": version, "actor": actor},
        ).first()
        session.commit()
        return {"created": True, "manifestId": str(row[0])}
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409, detail={"error": "manifest_conflict", "reason": str(exc.orig)}
        ) from None
    finally:
        session.close()


def _grant_row(session: Any, source_id: str) -> Any:
    return session.execute(
        text(
            """SELECT id FROM training_use_grants
               WHERE source_id = :sid AND revoked_at IS NULL
                 AND (expires_on IS NULL OR expires_on >= CURRENT_DATE)
               ORDER BY granted_at DESC LIMIT 1"""
        ),
        {"sid": source_id},
    ).first()


@router.post("/internal/model-program/manifests/{manifest_id}/build")
def build_manifest(
    request: Request,
    manifest_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    """Freeze a manifest version: sources (each with a LIVE grant), shards,
    digest, stats. One shot — only a draft can build, and nothing after
    build can change the digest, the source set or the shard set."""
    _human_actor(request, body, "model_program.manifest.build")
    issues: list[str] = []
    digest = body.get("manifestDigest")
    if not isinstance(digest, str) or not digest.startswith("sha256:") or len(digest) != 71:
        issues.append("manifestDigest:invalid-format")
    sources = body.get("sources")
    if not isinstance(sources, list) or not sources:
        issues.append("sources:required")
    shards = body.get("shards")
    if not isinstance(shards, list) or not shards:
        issues.append("shards:required")
    if issues:
        raise HTTPException(status_code=422, detail={"error": "build_rejected", "issues": issues})
    sources_list: list = body["sources"]
    shards_list: list = body["shards"]

    session = _session()
    try:
        manifest = session.execute(
            text(
                """SELECT id, status FROM training_dataset_manifests
                   WHERE id = :mid FOR UPDATE"""
            ),
            {"mid": manifest_id},
        ).first()
        if manifest is None:
            raise HTTPException(status_code=404, detail="unknown manifest")
        if manifest[1] != "draft":
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "build_rejected",
                    "issues": [f"manifest-not-draft:{manifest[1]} — versions are immutable"],
                },
            )

        origins: set[str] = set()
        resolved: list[dict[str, Any]] = []
        for i, entry in enumerate(sources_list):
            sid = entry.get("sourceId") if isinstance(entry, dict) else None
            if not sid:
                issues.append(f"sources[{i}].sourceId:required")
                continue
            source = (
                session.execute(
                    text(
                        """SELECT id, source_key, tombstoned, license_identifier,
                              license_snapshot, data_origin
                       FROM training_sources WHERE id = :sid"""
                    ),
                    {"sid": sid},
                )
                .mappings()
                .first()
            )
            if source is None:
                issues.append(f"sources[{i}]:unknown-source:{sid}")
                continue
            if source["tombstoned"]:
                issues.append(f"sources[{i}]:source-tombstoned:{source['source_key']}")
                continue
            grant = _grant_row(session, sid)
            if grant is None:
                # NOTHING is exempt: repository-owned content rests on a
                # recorded owner attestation, everything else on its
                # negotiated grant. Absence of evidence blocks.
                issues.append(f"sources[{i}]:no-live-training-use-grant:{source['source_key']}")
                continue
            origins.add(source["data_origin"])
            resolved.append(
                {
                    "sourceId": sid,
                    "grantId": str(grant[0]),
                    "licenseSnapshot": source["license_snapshot"],
                    "weight": entry.get("weight"),
                    "documentCount": entry.get("documentCount"),
                    "tokenCount": entry.get("tokenCount"),
                }
            )
        seen_indexes: set[int] = set()
        for i, shard in enumerate(shards_list):
            if not isinstance(shard, dict):
                issues.append(f"shards[{i}]:invalid")
                continue
            idx = shard.get("shardIndex")
            if not isinstance(idx, int) or idx < 0:
                issues.append(f"shards[{i}].shardIndex:invalid")
            elif idx in seen_indexes:
                issues.append(f"shards[{i}].shardIndex:duplicate:{idx}")
            else:
                seen_indexes.add(idx)
            sha = shard.get("sha256")
            if not isinstance(sha, str) or len(sha) != 64:
                issues.append(f"shards[{i}].sha256:invalid")
            if not isinstance(shard.get("byteSize"), int) or shard["byteSize"] < 0:
                issues.append(f"shards[{i}].byteSize:invalid")
            if not isinstance(shard.get("storageKey"), str) or not shard["storageKey"].strip():
                issues.append(f"shards[{i}].storageKey:required")
        if seen_indexes and sorted(seen_indexes) != list(range(len(seen_indexes))):
            issues.append("shards:indexes-not-contiguous-from-zero")
        if issues:
            session.rollback()
            raise HTTPException(
                status_code=422, detail={"error": "build_rejected", "issues": issues}
            )

        # The manifest's origin is DERIVED from its sources, never asserted.
        if origins == {"real"}:
            data_origin = "real"
        elif origins == {"synthetic"}:
            data_origin = "synthetic"
        else:
            data_origin = "mixed"

        for entry in resolved:
            session.execute(
                text(
                    """INSERT INTO training_dataset_manifest_sources
                        (manifest_id, source_id, weight, document_count,
                         token_count, license_snapshot, grant_id)
                       VALUES (:mid, :sid, :weight, :docs, :tokens,
                               CAST(:snapshot AS jsonb), :grant)"""
                ),
                {
                    "mid": manifest_id,
                    "sid": entry["sourceId"],
                    "weight": entry["weight"],
                    "docs": entry["documentCount"],
                    "tokens": entry["tokenCount"],
                    "snapshot": json.dumps(entry["licenseSnapshot"]),
                    "grant": entry["grantId"],
                },
            )
        for shard in shards_list:
            session.execute(
                text(
                    """INSERT INTO training_dataset_shards
                        (manifest_id, shard_index, sha256, byte_size,
                         document_count, token_count, storage_key)
                       VALUES (:mid, :idx, :sha, :bytes, :docs, :tokens, :key)"""
                ),
                {
                    "mid": manifest_id,
                    "idx": shard["shardIndex"],
                    "sha": shard["sha256"],
                    "bytes": shard["byteSize"],
                    "docs": shard.get("documentCount"),
                    "tokens": shard.get("tokenCount"),
                    "key": shard["storageKey"],
                },
            )
        session.execute(
            text(
                """UPDATE training_dataset_manifests
                   SET status = 'built', manifest_digest = :digest,
                       data_origin = :origin, storage_uri = :storage,
                       stats = CAST(:stats AS jsonb), built_at = now(),
                       updated_at = now()
                   WHERE id = :mid"""
            ),
            {
                "mid": manifest_id,
                "digest": digest,
                "origin": data_origin,
                "storage": body.get("storageUri"),
                "stats": json.dumps(body.get("stats")) if body.get("stats") else None,
            },
        )
        session.commit()
        return {"built": True, "manifestId": manifest_id, "dataOrigin": data_origin}
    finally:
        session.close()


@router.post("/internal/model-program/manifests/{manifest_id}/reports")
def submit_report(
    request: Request,
    manifest_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    _human_actor(request, body, "model_program.manifest.report")
    issues = validate_report_submission(body)
    if issues:
        raise HTTPException(status_code=422, detail={"error": "report_rejected", "issues": issues})
    session = _session()
    try:
        manifest = session.execute(
            text("SELECT status FROM training_dataset_manifests WHERE id = :mid"),
            {"mid": manifest_id},
        ).first()
        if manifest is None:
            raise HTTPException(status_code=404, detail="unknown manifest")
        if manifest[0] not in ("built",):
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "report_rejected",
                    "issues": [f"manifest-not-built:{manifest[0]}"],
                },
            )
        session.execute(
            text(
                """INSERT INTO training_dataset_reports
                    (manifest_id, report_kind, report_digest, status, summary)
                   VALUES (:mid, :kind, :digest, :status, CAST(:summary AS jsonb))"""
            ),
            {
                "mid": manifest_id,
                "kind": body["reportKind"],
                "digest": body["reportDigest"],
                "status": body["status"],
                "summary": json.dumps(body["summary"]),
            },
        )
        session.commit()
        return {"recorded": True, "manifestId": manifest_id, "reportKind": body["reportKind"]}
    except IntegrityError:
        session.rollback()
        # Reports are insert-only evidence: a re-run is a NEW manifest
        # version, not a quiet overwrite of the record an approver saw.
        raise HTTPException(
            status_code=409,
            detail={
                "error": "report_rejected",
                "issues": [f"report-already-recorded:{body.get('reportKind')}"],
            },
        ) from None
    finally:
        session.close()


@router.post("/internal/model-program/manifests/{manifest_id}/decision")
def decide_manifest(
    request: Request,
    manifest_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    """The dated human approval. The approver signs WHAT THEY SAW: the
    manifest digest and every report digest, all of which must match the
    rows at decision time."""
    human = _human_actor(request, body, "model_program.manifest.decide")
    actor = human.subject
    decision = body.get("decision")
    if decision not in ("approved", "rejected"):
        raise HTTPException(
            status_code=422,
            detail={"error": "decision_rejected", "issues": [f"decision:unknown:{decision}"]},
        )
    session = _session()
    try:
        manifest = session.execute(
            text(
                """SELECT status, manifest_digest, created_by
                   FROM training_dataset_manifests WHERE id = :mid FOR UPDATE"""
            ),
            {"mid": manifest_id},
        ).first()
        if manifest is None:
            raise HTTPException(status_code=404, detail="unknown manifest")
        status, digest, created_by = manifest[0], manifest[1], str(manifest[2])

        reports = {
            r[0]: {"status": r[1], "digest": r[2]}
            for r in session.execute(
                text(
                    """SELECT report_kind, status, report_digest
                       FROM training_dataset_reports WHERE manifest_id = :mid"""
                ),
                {"mid": manifest_id},
            ).all()
        }
        issues: list[str] = []
        if decision == "approved":
            issues.extend(
                manifest_approval_blockers(
                    status, digest, {k: v["status"] for k, v in reports.items()}
                )
            )
            if actor == created_by:
                issues.append("two-person-rule:approver-must-differ-from-builder")
            if body.get("manifestDigestSeen") != digest:
                issues.append("manifest-digest-seen-mismatch")
            seen = body.get("reportDigestsSeen")
            if not isinstance(seen, dict):
                issues.append("reportDigestsSeen:required")
            else:
                for kind, row in reports.items():
                    if seen.get(kind) != row["digest"]:
                        issues.append(f"report-digest-seen-mismatch:{kind}")
        else:
            if not isinstance(body.get("reason"), str) or not str(body.get("reason")).strip():
                issues.append("reason:required-for-rejection")
            if status not in ("built",):
                issues.append(f"manifest-not-built:{status}")
        if issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "decision_rejected", "issues": issues}
            )

        session.execute(
            text(
                """INSERT INTO training_dataset_approvals
                    (manifest_id, decision, decided_by, manifest_digest_seen,
                     report_digests_seen, reason)
                   VALUES (:mid, :decision, :actor, :digest,
                           CAST(:seen AS jsonb), :reason)"""
            ),
            {
                "mid": manifest_id,
                "decision": decision,
                "actor": actor,
                "digest": body.get("manifestDigestSeen") or digest or "",
                "seen": json.dumps(body.get("reportDigestsSeen") or {}),
                "reason": body.get("reason"),
            },
        )
        session.execute(
            text(
                """UPDATE training_dataset_manifests
                   SET status = :status, updated_at = now() WHERE id = :mid"""
            ),
            {"mid": manifest_id, "status": decision},
        )
        session.commit()
        return {"decided": True, "manifestId": manifest_id, "decision": decision}
    finally:
        session.close()


@router.get("/model-program/manifests")
def list_manifests(
    status: str | None = None,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    session = _session()
    try:
        where = "WHERE status = :status" if status else ""
        rows = (
            session.execute(
                text(
                    "SELECT id, dataset_name, version, manifest_digest, data_origin, "  # noqa: S608
                    "status, contains_revoked_source, built_at, created_at "
                    f"FROM training_dataset_manifests {where} ORDER BY created_at DESC"
                ),
                {"status": status} if status else {},
            )
            .mappings()
            .all()
        )
        return {"manifests": [dict(r) for r in rows]}
    finally:
        session.close()


@router.get("/model-program/manifests/{manifest_id}")
def get_manifest(
    manifest_id: str,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    session = _session()
    try:
        manifest = (
            session.execute(
                text("SELECT * FROM training_dataset_manifests WHERE id = :mid"),
                {"mid": manifest_id},
            )
            .mappings()
            .first()
        )
        if manifest is None:
            raise HTTPException(status_code=404, detail="unknown manifest")
        sources = (
            session.execute(
                text(
                    """SELECT ms.source_id, s.source_key, ms.weight, ms.document_count,
                          ms.token_count, ms.grant_id
                   FROM training_dataset_manifest_sources ms
                   JOIN training_sources s ON s.id = ms.source_id
                   WHERE ms.manifest_id = :mid"""
                ),
                {"mid": manifest_id},
            )
            .mappings()
            .all()
        )
        shards = (
            session.execute(
                text(
                    """SELECT shard_index, sha256, byte_size, document_count,
                          token_count, storage_key
                   FROM training_dataset_shards WHERE manifest_id = :mid
                   ORDER BY shard_index"""
                ),
                {"mid": manifest_id},
            )
            .mappings()
            .all()
        )
        reports = (
            session.execute(
                text(
                    """SELECT report_kind, report_digest, status, summary, created_at
                   FROM training_dataset_reports WHERE manifest_id = :mid"""
                ),
                {"mid": manifest_id},
            )
            .mappings()
            .all()
        )
        approvals = (
            session.execute(
                text(
                    """SELECT decision, decided_by, decided_at, manifest_digest_seen, reason
                   FROM training_dataset_approvals WHERE manifest_id = :mid
                   ORDER BY decided_at"""
                ),
                {"mid": manifest_id},
            )
            .mappings()
            .all()
        )
        return {
            "manifest": dict(manifest),
            "sources": [dict(r) for r in sources],
            "shards": [dict(r) for r in shards],
            "reports": [dict(r) for r in reports],
            "approvals": [dict(r) for r in approvals],
        }
    finally:
        session.close()


# ── Base-model registry ──────────────────────────────────────────────


@router.post("/internal/model-program/base-models")
def register_base_model_candidate(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    """A CANDIDATE. Downloadable never implies approved — approval is a
    separate dated human decision over a recorded evaluation."""
    human = _human_actor(request, body, "model_program.base_model.register")
    actor = human.subject
    issues: list[str] = []
    for field in ("modelRef", "displayName", "licenseIdentifier"):
        if not isinstance(body.get(field), str) or not str(body.get(field)).strip():
            issues.append(f"{field}:required")
    for field in ("terms", "provenance"):
        if not isinstance(body.get(field), dict) or not body.get(field):
            issues.append(f"{field}:required")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "candidate_rejected", "issues": issues}
        )
    session = _session()
    try:
        row = session.execute(
            text(
                """INSERT INTO base_model_registry
                    (model_ref, display_name, license_identifier, terms,
                     provenance, created_by)
                   VALUES (:ref, :name, :license, CAST(:terms AS jsonb),
                           CAST(:provenance AS jsonb), :actor)
                   RETURNING id"""
            ),
            {
                "ref": body["modelRef"],
                "name": body["displayName"],
                "license": body["licenseIdentifier"],
                "terms": json.dumps(body["terms"]),
                "provenance": json.dumps(body["provenance"]),
                "actor": actor,
            },
        ).first()
        session.commit()
        return {"registered": True, "baseModelId": str(row[0])}
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409, detail={"error": "candidate_conflict", "reason": str(exc.orig)}
        ) from None
    finally:
        session.close()


@router.post("/internal/model-program/base-models/{base_model_id}/evaluation")
def record_base_model_evaluation(
    request: Request,
    base_model_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    _human_actor(request, body, "model_program.base_model.evaluate")
    issues: list[str] = []
    report = body.get("evaluationReport")
    if not isinstance(report, dict) or not report:
        issues.append("evaluationReport:required")
    weights = body.get("weightsDigest")
    if not isinstance(weights, str) or not weights.startswith("sha256:") or len(weights) != 71:
        issues.append("weightsDigest:invalid-format")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "evaluation_rejected", "issues": issues}
        )
    session = _session()
    try:
        row = session.execute(
            text("SELECT status FROM base_model_registry WHERE id = :bid FOR UPDATE"),
            {"bid": base_model_id},
        ).first()
        if row is None:
            raise HTTPException(status_code=404, detail="unknown base model")
        if row[0] in ("approved", "rejected"):
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "evaluation_rejected",
                    "issues": [f"decision-already-made:{row[0]}"],
                },
            )
        session.execute(
            text(
                """UPDATE base_model_registry
                   SET status = 'evaluating', weights_digest = :weights,
                       evaluation_report = CAST(:report AS jsonb),
                       evaluation_report_digest = :digest, updated_at = now()
                   WHERE id = :bid"""
            ),
            {
                "bid": base_model_id,
                "weights": weights,
                "report": json.dumps(report),
                "digest": _digest_of(report),
            },
        )
        session.commit()
        return {"recorded": True, "baseModelId": base_model_id}
    finally:
        session.close()


@router.post("/internal/model-program/base-models/{base_model_id}/decision")
def decide_base_model(
    request: Request,
    base_model_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.base_model.decide")
    actor = human.subject
    decision = body.get("decision")
    if decision not in ("approved", "rejected"):
        raise HTTPException(
            status_code=422,
            detail={"error": "decision_rejected", "issues": [f"decision:unknown:{decision}"]},
        )
    session = _session()
    try:
        row = session.execute(
            text(
                """SELECT status, weights_digest, evaluation_report, created_by
                   FROM base_model_registry WHERE id = :bid FOR UPDATE"""
            ),
            {"bid": base_model_id},
        ).first()
        if row is None:
            raise HTTPException(status_code=404, detail="unknown base model")
        issues = []
        if decision == "approved":
            if row[0] != "evaluating":
                issues.append(f"not-evaluated:{row[0]}")
            if not row[1]:
                issues.append("weights-digest-missing")
            if not row[2]:
                issues.append("evaluation-report-missing")
            if str(row[3]) == actor:
                issues.append("two-person-rule:approver-must-differ-from-registrar")
        elif not isinstance(body.get("reason"), str) or not str(body.get("reason")).strip():
            issues.append("reason:required-for-rejection")
        if issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "decision_rejected", "issues": issues}
            )
        session.execute(
            text(
                """UPDATE base_model_registry
                   SET status = :status,
                       approved_by = CASE WHEN :status = 'approved'
                                          THEN CAST(:actor AS uuid) ELSE approved_by END,
                       approved_at = CASE WHEN :status = 'approved'
                                          THEN now() ELSE approved_at END,
                       rejection_reason = :reason, updated_at = now()
                   WHERE id = :bid"""
            ),
            {
                "bid": base_model_id,
                "status": decision,
                "actor": actor,
                "reason": body.get("reason"),
            },
        )
        session.commit()
        return {"decided": True, "baseModelId": base_model_id, "decision": decision}
    finally:
        session.close()


@router.get("/model-program/base-models")
def list_base_models(
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    session = _session()
    try:
        rows = (
            session.execute(
                text(
                    """SELECT id, model_ref, display_name, license_identifier, status,
                          weights_digest, approved_by, approved_at, created_at
                   FROM base_model_registry ORDER BY created_at DESC"""
                )
            )
            .mappings()
            .all()
        )
        return {"baseModels": [dict(r) for r in rows]}
    finally:
        session.close()


# ── Campaigns ────────────────────────────────────────────────────────


@router.post("/internal/model-program/campaigns")
def create_campaign(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.campaign.create")
    actor = human.subject
    issues = validate_campaign_draft(body)
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "campaign_rejected", "issues": issues}
        )
    # Integrity: the pinned digest must actually describe the pinned config.
    if _digest_of(body["config"]) != body["configDigest"]:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "campaign_rejected",
                "issues": ["configDigest:does-not-match-canonical-config"],
            },
        )
    session = _session()
    try:
        base_model_id = None
        if body["track"] == "track-a":
            base = session.execute(
                text("SELECT id, status FROM base_model_registry WHERE model_ref = :ref"),
                {"ref": body["baseModelRef"]},
            ).first()
            if base is None or base[1] != "approved":
                session.rollback()
                raise HTTPException(
                    status_code=422,
                    detail={
                        "error": "campaign_rejected",
                        "issues": [
                            "baseModelRef:not-approved:" + (f"{base[1]}" if base else "unknown")
                        ],
                    },
                )
            base_model_id = str(base[0])
        manifest_issues: list[str] = []
        for entry in body["manifests"]:
            manifest = session.execute(
                text(
                    """SELECT status, manifest_digest FROM training_dataset_manifests
                       WHERE id = :mid"""
                ),
                {"mid": entry["manifestId"]},
            ).first()
            if manifest is None:
                manifest_issues.append(f"manifest-unknown:{entry['manifestId']}")
            elif manifest[0] != "approved":
                manifest_issues.append(f"manifest-not-approved:{entry['manifestId']}:{manifest[0]}")
        if manifest_issues:
            session.rollback()
            raise HTTPException(
                status_code=422,
                detail={"error": "campaign_rejected", "issues": manifest_issues},
            )
        row = session.execute(
            text(
                """INSERT INTO training_campaigns
                    (campaign_name, family_member, model_version, track,
                     base_model_id, config, config_digest, eval_suite_version,
                     code_sha, priority, max_attempts, created_by, job_kind)
                   VALUES (:name, :member, :version, :track, :base,
                           CAST(:config AS jsonb), :digest, :suite, :sha,
                           :priority, :max_attempts, :actor, :job_kind)
                   RETURNING id"""
            ),
            {
                "name": body["campaignName"],
                "member": body["familyMember"],
                "version": body["modelVersion"],
                "track": body["track"],
                "base": base_model_id,
                "config": json.dumps(body["config"]),
                "digest": body["configDigest"],
                "suite": body["evalSuiteVersion"],
                "sha": body["codeSha"],
                "priority": int(body.get("priority", 0)),
                "max_attempts": int(body.get("maxAttempts", 3)),
                "actor": actor,
                "job_kind": str(body.get("jobKind") or DEFAULT_CAMPAIGN_JOB_KIND),
            },
        ).first()
        campaign_id = str(row[0])
        for entry in body["manifests"]:
            session.execute(
                text(
                    """INSERT INTO training_campaign_manifests (campaign_id, manifest_id, role)
                       VALUES (:cid, :mid, :role)"""
                ),
                {"cid": campaign_id, "mid": entry["manifestId"], "role": entry["role"]},
            )
        _record_event(
            session,
            campaign_id,
            None,
            "draft",
            human.actor_label(),
            details=human.event_details(
                {
                    "configDigest": body["configDigest"],
                    "jobKind": str(body.get("jobKind") or DEFAULT_CAMPAIGN_JOB_KIND),
                }
            ),
        )
        session.commit()
        return {
            "created": True,
            "campaignId": campaign_id,
            "status": "draft",
            "jobKind": str(body.get("jobKind") or DEFAULT_CAMPAIGN_JOB_KIND),
        }
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409, detail={"error": "campaign_conflict", "reason": str(exc.orig)}
        ) from None
    finally:
        session.close()


#: Campaign serving-ladder state → deployment-binding stage that must exist.
_LADDER_BINDING_STAGE = {
    "registered": "offline",
    "shadow": "shadow",
    "staging": "staging",
    "canary": "canary",
    "production": "production",
}

#: Rollback demotions (SLO halt path) — no binding requirement; the binding
#: side rolls back through its own rollback_deployment_id chain.
_DEMOTIONS = {("canary", "staging"), ("production", "canary")}


@router.post("/internal/model-program/campaigns/{campaign_id}/transition")
def transition_campaign(
    request: Request,
    campaign_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    """Every non-runner state change, human decisions included. The closed
    transition map is the only path; human-only edges additionally record
    the deciding actor and enforce the two-person rule where it applies:
    ``draft -> approved`` (the approver is not the author) and, since F20
    (CC-10 review), ``evaluating -> qualified`` (the qualifier is neither the
    author nor the approver — qualification is a second, independent human
    decision on the artifact, not a re-sign by the same pair).

    C02: the target state names the governance OPERATION
    (``model_program.campaign.transition.<toStatus>``) the delegation must
    have been minted for; runner edges have no operation and are refused
    here, and an automation principal can never take a HUMAN_ONLY edge."""
    to_status = body.get("toStatus")
    if to_status not in TRAINING_CAMPAIGN_STATES:
        raise HTTPException(
            status_code=422,
            detail={"error": "transition_rejected", "issues": [f"toStatus:unknown:{to_status}"]},
        )
    operation = transition_operation(to_status)
    if operation is None:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "transition_rejected",
                "issues": [f"toStatus:runner-protocol-only:{to_status}"],
            },
        )
    human = _human_actor(request, body, operation)
    actor = human.subject
    session = _session()
    try:
        campaign = (
            session.execute(
                text(
                    """SELECT status, created_by, approved_by, family_member, model_version,
                          artifact_digest, receipt_digest, receipt,
                          eval_suite_version, code_sha
                   FROM training_campaigns WHERE id = :cid FOR UPDATE"""
                ),
                {"cid": campaign_id},
            )
            .mappings()
            .first()
        )
        if campaign is None:
            raise HTTPException(status_code=404, detail="unknown campaign")
        from_status, created_by = campaign["status"], str(campaign["created_by"])
        if human.kind == "automation" and (from_status, to_status) in HUMAN_ONLY_TRANSITIONS:
            session.rollback()
            raise HTTPException(
                status_code=403,
                detail={
                    "error": "forbidden",
                    "reason": "automation-cannot-take-human-only-transition",
                    "message": f"{from_status}->{to_status} is a human decision",
                },
            )
        issues: list[str] = []
        if not is_transition_allowed(from_status, to_status):
            issues.append(f"transition-not-allowed:{from_status}->{to_status}")
        if to_status == "cancelled" and not (body.get("reason") or "").strip():
            issues.append("reason:required-for-cancellation")
        if (from_status, to_status) in _DEMOTIONS and not (body.get("reason") or "").strip():
            issues.append("reason:required-for-demotion")
        if from_status == "draft" and to_status == "approved" and actor == created_by:
            issues.append("two-person-rule:approver-must-differ-from-author")
        if from_status == "evaluating" and to_status == "qualified":
            # F20: the qualifier must differ from BOTH the author and the
            # training approver. A campaign at `evaluating` always passed
            # `draft -> approved` (closed map), so a missing approver means
            # the row was written outside this route — refuse, never guess.
            approved_by = campaign["approved_by"]
            if approved_by is None:
                issues.append("two-person-rule:campaign-approver-unrecorded")
            elif actor in (created_by, str(approved_by)):
                issues.append("two-person-rule:qualifier-must-differ-from-author-and-approver")
            scorecard_raw = body.get("scorecard")
            if not isinstance(scorecard_raw, dict) or not scorecard_raw:
                issues.append("scorecard:required-for-qualification")
            else:
                from model_serving_svc.model_program import (
                    scorecard_qualification_blockers,
                )

                manifest_digests = {
                    r[0]
                    for r in session.execute(
                        text(
                            """SELECT m.manifest_digest
                               FROM training_campaign_manifests cm
                               JOIN training_dataset_manifests m
                                 ON m.id = cm.manifest_id
                               WHERE cm.campaign_id = :cid
                                 AND m.manifest_digest IS NOT NULL"""
                        ),
                        {"cid": campaign_id},
                    ).all()
                }
                issues.extend(
                    f"scorecard:{blocker}"
                    for blocker in scorecard_qualification_blockers(
                        scorecard_raw, dict(campaign), manifest_digests
                    )
                )
        if (
            from_status == "evaluating"
            and to_status == "rejected"
            and not (body.get("reason") or "").strip()
        ):
            issues.append("reason:required-for-rejection")
        binding_stage = _LADDER_BINDING_STAGE.get(to_status)
        if binding_stage and (from_status, to_status) not in _DEMOTIONS:
            binding = session.execute(
                text(
                    """SELECT 1 FROM model_deployment_bindings
                       WHERE model_id = :mid AND model_version = :mv AND stage = :stage
                       LIMIT 1"""
                ),
                {
                    "mid": campaign["family_member"],
                    "mv": campaign["model_version"],
                    "stage": binding_stage,
                },
            ).first()
            if binding is None:
                issues.append(
                    f"no-deployment-binding:{campaign['family_member']}"
                    f"@{campaign['model_version']}:{binding_stage}"
                )
        if issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "transition_rejected", "issues": issues}
            )

        params: dict[str, Any] = {"cid": campaign_id, "status": to_status}
        set_clauses = ["status = :status", "updated_at = now()"]
        if from_status == "draft" and to_status == "approved":
            set_clauses.append("approved_by = CAST(:actor AS uuid)")
            set_clauses.append("approved_at = now()")
            params["actor"] = actor
        if to_status == "cancelled":
            set_clauses.append("cancelled_by = CAST(:actor AS uuid)")
            set_clauses.append("cancelled_at = now()")
            set_clauses.append("cancel_reason = :reason")
            params["actor"] = actor
            params["reason"] = body.get("reason")
        if to_status == "queued":
            # Re-queue clears the stale claim so a fresh runner can take it.
            set_clauses.append("claimed_by = NULL")
            set_clauses.append("lease_expires_at = NULL")
        if from_status == "evaluating" and to_status == "qualified":
            set_clauses.append("scorecard = CAST(:scorecard AS jsonb)")
            params["scorecard"] = json.dumps(body["scorecard"])
        if from_status == "evaluating" and to_status == "rejected":
            set_clauses.append("failure_reason = :reason")
            params["reason"] = body.get("reason")
        session.execute(
            text(
                "UPDATE training_campaigns SET "  # noqa: S608 — clauses are literals above
                + ", ".join(set_clauses)
                + " WHERE id = :cid"
            ),
            params,
        )
        _record_event(
            session,
            campaign_id,
            from_status,
            to_status,
            human.actor_label(),
            body.get("reason"),
            details=human.event_details(
                {"scorecardDigest": _digest_of(body["scorecard"])}
                if from_status == "evaluating" and to_status == "qualified"
                else None
            ),
        )
        session.commit()
        return {"transitioned": True, "campaignId": campaign_id, "status": to_status}
    finally:
        session.close()


# ── Runner protocol (narrow token; execution edges only) ─────────────


def _campaign_document(session: Any, campaign_id: str) -> dict[str, Any]:
    campaign = (
        session.execute(
            text("SELECT * FROM training_campaigns WHERE id = :cid"), {"cid": campaign_id}
        )
        .mappings()
        .first()
    )
    manifests = (
        session.execute(
            text(
                """SELECT cm.role, cm.manifest_id, m.dataset_name, m.version,
                      m.manifest_digest, m.data_origin, m.storage_uri
               FROM training_campaign_manifests cm
               JOIN training_dataset_manifests m ON m.id = cm.manifest_id
               WHERE cm.campaign_id = :cid"""
            ),
            {"cid": campaign_id},
        )
        .mappings()
        .all()
    )
    doc = dict(campaign or {})
    if doc and not doc.get("job_kind"):
        # C07: rows written before migration 0295 (or by a fake) are the
        # Track-B pipeline; the runner dispatches on this key.
        doc["job_kind"] = DEFAULT_CAMPAIGN_JOB_KIND
    doc["manifests"] = [dict(m) for m in manifests]
    return doc


def _campaign_row(session: Any, campaign_id: str) -> dict[str, Any]:
    """The bare campaign row (every column) as a dict; ``{}`` when unknown.
    C07 reads ``job_kind`` / ``config`` / ``progress`` / ``candidate`` from
    it beside the lease columns :func:`_held_campaign` locks."""
    row = (
        session.execute(
            text("SELECT * FROM training_campaigns WHERE id = :cid"), {"cid": campaign_id}
        )
        .mappings()
        .first()
    )
    return dict(row) if row else {}


def _now_rfc3339() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _progress_with_server_truth(
    progress: dict[str, Any] | None,
    row: dict[str, Any],
    *,
    job_kind: str,
    phase: str | None = None,
    failure: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """The stored ``progress`` document: the runner's (validated) report with
    the fields the CONTROL PLANE is authoritative for overwritten — attempt,
    lease holder and the heartbeat instant come from the row and the clock,
    never from the runner's claim."""
    stored = dict(row.get("progress") or {})
    merged: dict[str, Any] = {**stored, **(progress or {})}
    merged.setdefault("kind", CAMPAIGN_PROGRESS_KIND)
    merged["jobKind"] = job_kind
    merged.setdefault("phase", "admitted")
    if phase is not None:
        merged["phase"] = phase
    merged["attempt"] = int(row.get("attempt") or 0)
    merged["claimedBy"] = row.get("claimed_by")
    now = _now_rfc3339()
    merged["lastHeartbeatAt"] = now
    merged["updatedAt"] = now
    if failure is not None:
        merged["failure"] = failure
    for key in ("stepsDone", "stepsPlanned", "checkpoint", "artifacts", "spend"):
        merged.setdefault(key, None)
    merged.setdefault("receiptDigests", [])
    merged.setdefault("failure", None)
    return merged


def _validated_progress(body: dict[str, Any], job_kind: str) -> dict[str, Any] | None:
    """The optional ``progress`` document of a runner call, validated
    fail-closed (422 ``progress_rejected`` names every issue)."""
    progress = body.get("progress")
    if progress is None:
        return None
    issues = validate_campaign_progress(progress, job_kind)
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "progress_rejected", "issues": issues}
        )
    return dict(progress)


def _job_kinds_filter(body: dict[str, Any]) -> list[str]:
    """The job kinds a claim may dequeue (default: every kind)."""
    raw = body.get("jobKinds")
    if raw is None:
        return list(CAMPAIGN_JOB_KINDS)
    if not isinstance(raw, list) or not raw:
        raise HTTPException(
            status_code=422,
            detail={"error": "claim_rejected", "issues": ["jobKinds:must-be-a-non-empty-list"]},
        )
    unknown = sorted({str(k) for k in raw if k not in CAMPAIGN_JOB_KINDS})
    if unknown:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "claim_rejected",
                "issues": [f"jobKinds:unknown:{k}" for k in unknown],
            },
        )
    return sorted({str(k) for k in raw})


_CLAIM_NEXT = text(
    """UPDATE training_campaigns
       SET status = 'running', claimed_by = :runner,
           lease_expires_at = now() + make_interval(secs => :lease),
           attempt = attempt + 1, updated_at = now()
       WHERE id = (
         SELECT id FROM training_campaigns
         WHERE (status = 'queued'
                OR (status = 'checkpointed'
                    AND (lease_expires_at IS NULL OR lease_expires_at < now()))
                OR (status = 'running' AND lease_expires_at < now()))
           AND attempt < max_attempts
           AND COALESCE(job_kind, 'track-b-pretrain') = ANY(CAST(:kinds AS text[]))
         ORDER BY priority DESC, created_at ASC
         FOR UPDATE SKIP LOCKED LIMIT 1)
       RETURNING id, status, attempt"""
)

#: C02 targeted re-claim (worker credential): ONLY the bound campaign, at the
#: bound attempt — claimable states, or still held by the SAME runner (a Pod
#: restart inside its lease). Bumps the attempt like any claim.
_CLAIM_BOUND = text(
    """UPDATE training_campaigns
       SET status = 'running', claimed_by = :runner,
           lease_expires_at = now() + make_interval(secs => :lease),
           attempt = attempt + 1, updated_at = now()
       WHERE id = :cid AND attempt = :attempt AND attempt < max_attempts
         AND (status = 'queued'
              OR (status = 'checkpointed'
                  AND (lease_expires_at IS NULL OR lease_expires_at < now()))
              OR (status = 'running' AND (lease_expires_at < now() OR claimed_by = :runner)))
       RETURNING id, status, attempt"""
)


def _worker_credential_for(campaign_id: str, attempt: int, runner_id: str) -> dict[str, Any]:
    """The `workerCredential` fields of a claim / heartbeat response: the
    credential document, or ``null`` with the reason when the control plane
    holds no key (Kubernetes callers keep their projected token)."""
    document, reason = worker_credentials.issue(
        campaign_id=campaign_id,
        attempt=attempt,
        runner_id=runner_id,
        lease_seconds=_lease_seconds(),
    )
    out: dict[str, Any] = {"workerCredential": document}
    if reason is not None:
        out["workerCredentialReason"] = reason
    return out


@router.post("/internal/model-program/campaigns/claim")
def claim_campaign(
    body: dict = Body(default_factory=dict),
    principal: RunnerPrincipal = Depends(require_runner_credential),
) -> dict[str, Any]:
    """SKIP LOCKED claim of the next runnable campaign: queued, a
    checkpointed suspension, or a running campaign whose lease expired
    (stale-worker recovery). The claim bumps `attempt` and (C02) issues a
    worker credential bound to that attempt. Presented WITH a worker
    credential the claim is a TARGETED re-claim of the bound campaign
    (restart / resume) and reissues. (C07) ``jobKinds`` narrows the queue
    to the job kinds this runner can execute; the response names the
    claimed campaign's ``jobKind``."""
    runner_id = worker_credentials.require_runner_id(body, principal)
    if not runner_id.strip():
        raise HTTPException(status_code=422, detail="runnerId required")
    kinds = _job_kinds_filter(body)
    session = _session()
    try:
        if principal.credential is not None:
            row = session.execute(
                _CLAIM_BOUND,
                {
                    "runner": runner_id,
                    "lease": _lease_seconds(),
                    "cid": principal.credential.campaign_id,
                    "attempt": principal.credential.attempt,
                },
            ).first()
        else:
            row = session.execute(
                _CLAIM_NEXT, {"runner": runner_id, "lease": _lease_seconds(), "kinds": kinds}
            ).first()
        if row is None:
            session.rollback()
            if principal.credential is not None:
                # The bound campaign is not claimable at this attempt: another
                # runner took it, it finished, or the credential is stale.
                raise HTTPException(
                    status_code=409,
                    detail={
                        "error": "not_claimable",
                        "issues": [
                            f"bound-campaign-not-claimable:{principal.credential.campaign_id}"
                            f"@attempt:{principal.credential.attempt}"
                        ],
                    },
                )
            return {"claimed": False}
        campaign_id, attempt = str(row[0]), int(row[2])
        _record_event(
            session,
            campaign_id,
            None,
            "running",
            f"runner:{runner_id}",
            "claimed",
            details=principal.event_details({"attempt": attempt}),
        )
        doc = _campaign_document(session, campaign_id)
        job_kind = str(doc.get("job_kind") or DEFAULT_CAMPAIGN_JOB_KIND)
        session.commit()
        return {
            "claimed": True,
            "campaign": doc,
            "jobKind": job_kind,
            **_worker_credential_for(campaign_id, attempt, runner_id),
        }
    finally:
        session.close()


def _held_campaign(
    session: Any, campaign_id: str, runner_id: str, principal: RunnerPrincipal | None = None
) -> Any:
    row = session.execute(
        text(
            """SELECT status, claimed_by, family_member, model_version, track,
                      config_digest, attempt
               FROM training_campaigns WHERE id = :cid FOR UPDATE"""
        ),
        {"cid": campaign_id},
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="unknown campaign")
    if principal is not None:
        # A worker credential speaks for ONE attempt; checked before the
        # lease so a stale credential never learns the current holder.
        worker_credentials.require_attempt(principal, row[6])
    if row[0] not in CAMPAIGN_RUNNER_STATES:
        raise HTTPException(
            status_code=409,
            detail={"error": "not_runnable", "issues": [f"campaign-status:{row[0]}"]},
        )
    if row[1] != runner_id:
        raise HTTPException(
            status_code=409,
            detail={"error": "not_lease_holder", "issues": [f"claimed-by:{row[1]}"]},
        )
    return row


@router.post("/internal/model-program/campaigns/{campaign_id}/heartbeat")
def heartbeat(
    campaign_id: str,
    body: dict = Body(default_factory=dict),
    principal: RunnerPrincipal = Depends(require_runner_credential),
) -> dict[str, Any]:
    """Extend the lease; (C02) a worker credential is ROTATED on every
    heartbeat — fresh jti / exp, the previous one valid until its own exp.
    (C07) an optional ``progress`` document (closed keys, closed phase
    vocabulary, bounded secret-free text) is stored with the control
    plane's own attempt / holder / instant written over the runner's."""
    runner_id = worker_credentials.require_runner_id(body, principal)
    session = _session()
    try:
        held = _held_campaign(session, campaign_id, runner_id, principal)
        if body.get("progress") is not None:
            row = _campaign_row(session, campaign_id)
            job_kind = str(row.get("job_kind") or DEFAULT_CAMPAIGN_JOB_KIND)
            progress = _validated_progress(body, job_kind)
            stored = _progress_with_server_truth(progress, row, job_kind=job_kind)
            session.execute(
                text(
                    """UPDATE training_campaigns
                       SET lease_expires_at = now() + make_interval(secs => :lease),
                           progress = CAST(:progress AS jsonb), updated_at = now()
                       WHERE id = :cid"""
                ),
                {"cid": campaign_id, "lease": _lease_seconds(), "progress": json.dumps(stored)},
            )
        else:
            session.execute(
                text(
                    """UPDATE training_campaigns
                       SET lease_expires_at = now() + make_interval(secs => :lease),
                           updated_at = now()
                       WHERE id = :cid"""
                ),
                {"cid": campaign_id, "lease": _lease_seconds()},
            )
        session.commit()
        out: dict[str, Any] = {"extended": True}
        if principal.credential is not None:
            out.update(_worker_credential_for(campaign_id, int(held[6]), runner_id))
        return out
    finally:
        session.close()


@router.post("/internal/model-program/campaigns/{campaign_id}/suspend")
def suspend_campaign(
    campaign_id: str,
    body: dict = Body(default_factory=dict),
    principal: RunnerPrincipal = Depends(require_runner_credential),
) -> dict[str, Any]:
    """Clean preemption: record the checkpoint, release the lease, leave
    the campaign claimable (checkpointed) for a resume. (C07) an optional
    ``progress`` document is stored with ``phase = interrupted`` — the
    resume identity (campaign, run, last VERIFIED remote checkpoint) rides
    on ``progress.checkpoint``."""
    runner_id = worker_credentials.require_runner_id(body, principal)
    checkpoint = body.get("checkpoint")
    if not isinstance(checkpoint, dict) or not checkpoint:
        raise HTTPException(status_code=422, detail="checkpoint required")
    session = _session()
    try:
        _held_campaign(session, campaign_id, runner_id, principal)
        if body.get("progress") is not None:
            row = _campaign_row(session, campaign_id)
            job_kind = str(row.get("job_kind") or DEFAULT_CAMPAIGN_JOB_KIND)
            progress = _validated_progress(body, job_kind)
            stored = _progress_with_server_truth(
                progress, row, job_kind=job_kind, phase="interrupted"
            )
            session.execute(
                text(
                    """UPDATE training_campaigns
                       SET status = 'checkpointed', checkpoint = CAST(:ckpt AS jsonb),
                           progress = CAST(:progress AS jsonb),
                           lease_expires_at = NULL, updated_at = now()
                       WHERE id = :cid"""
                ),
                {
                    "cid": campaign_id,
                    "ckpt": json.dumps(checkpoint),
                    "progress": json.dumps(stored),
                },
            )
        else:
            session.execute(
                text(
                    """UPDATE training_campaigns
                       SET status = 'checkpointed', checkpoint = CAST(:ckpt AS jsonb),
                           lease_expires_at = NULL, updated_at = now()
                       WHERE id = :cid"""
                ),
                {"cid": campaign_id, "ckpt": json.dumps(checkpoint)},
            )
        _record_event(
            session,
            campaign_id,
            "running",
            "checkpointed",
            f"runner:{runner_id}",
            "suspended",
            details=principal.event_details(),
        )
        session.commit()
        return {"suspended": True}
    finally:
        session.close()


@router.post("/internal/model-program/campaigns/{campaign_id}/complete")
def complete_campaign(
    campaign_id: str,
    body: dict = Body(default_factory=dict),
    principal: RunnerPrincipal = Depends(require_runner_credential),
) -> dict[str, Any]:
    """Completion is proved, not asserted: the runner submits the SIGNED
    training receipt and this service verifies it — signature, completed
    run, artifact digest match, and that the receipt's pins (config digest,
    corpus manifest digest, track, model identity) are exactly the
    campaign's pins. Verification failing closed means a runner without the
    signing key, or with the wrong corpus, cannot complete a campaign.

    (C07) a ``qlora-adaptation`` campaign completes with the adapter-run
    receipt PLUS the exported candidate document
    (:func:`_complete_adaptation`); the Track-B path below is unchanged."""
    from aivo_ml.receipts import TrainingReceipt, keyring_from_env, verify_receipt

    runner_id = worker_credentials.require_runner_id(body, principal)
    receipt_raw = body.get("receipt")
    artifact_digest = body.get("artifactDigest")
    if not isinstance(receipt_raw, dict):
        raise HTTPException(status_code=422, detail="receipt required")
    if not isinstance(artifact_digest, str) or not artifact_digest.startswith("sha256:"):
        raise HTTPException(status_code=422, detail="artifactDigest required")
    session = _session()
    try:
        row = _campaign_row(session, campaign_id)
        if str(row.get("job_kind") or DEFAULT_CAMPAIGN_JOB_KIND) == "qlora-adaptation":
            return _complete_adaptation(
                session, campaign_id, runner_id, principal, body, row, receipt_raw, artifact_digest
            )
        campaign = _held_campaign(session, campaign_id, runner_id, principal)
        try:
            receipt = TrainingReceipt.from_dict(receipt_raw)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=422,
                detail={"error": "receipt_rejected", "issues": [f"unparseable:{exc}"]},
            ) from None
        issues = verify_receipt(receipt, keyring_from_env())
        if receipt.artifact_digest != artifact_digest:
            issues.append("artifact-digest-mismatch")
        if receipt.model_id != campaign[2]:
            issues.append(f"receipt-model-id-mismatch:{receipt.model_id}!={campaign[2]}")
        if receipt.model_version != campaign[3]:
            issues.append(f"receipt-model-version-mismatch:{receipt.model_version}!={campaign[3]}")
        if receipt.track != campaign[4]:
            issues.append(f"receipt-track-mismatch:{receipt.track}!={campaign[4]}")
        if receipt.inputs.config_digest != campaign[5]:
            issues.append("receipt-config-digest-mismatch")
        manifest_digests = {
            r[0]
            for r in session.execute(
                text(
                    """SELECT m.manifest_digest
                       FROM training_campaign_manifests cm
                       JOIN training_dataset_manifests m ON m.id = cm.manifest_id
                       WHERE cm.campaign_id = :cid AND m.manifest_digest IS NOT NULL"""
                ),
                {"cid": campaign_id},
            ).all()
        }
        if receipt.inputs.corpus_manifest_digest not in manifest_digests:
            issues.append("receipt-corpus-manifest-not-pinned-by-campaign")
        if issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "receipt_rejected", "issues": issues}
            )
        receipt_digest = _digest_of(receipt.payload())
        session.execute(
            text(
                """UPDATE training_campaigns
                   SET status = 'completed', artifact_digest = :artifact,
                       receipt = CAST(:receipt AS jsonb), receipt_digest = :rdigest,
                       lease_expires_at = NULL, updated_at = now()
                   WHERE id = :cid"""
            ),
            {
                "cid": campaign_id,
                "artifact": artifact_digest,
                "receipt": json.dumps(receipt.to_dict()),
                "rdigest": receipt_digest,
            },
        )
        _record_event(
            session,
            campaign_id,
            campaign[0],
            "completed",
            f"runner:{runner_id}",
            details=principal.event_details(
                {"artifactDigest": artifact_digest, "receiptDigest": receipt_digest}
            ),
        )
        session.commit()
        # The worker credential dies with the attempt (single use from here on).
        worker_credentials.consume(principal)
        return {"completed": True, "campaignId": campaign_id, "receiptDigest": receipt_digest}
    finally:
        session.close()


def _adaptation_revocation_issues(session: Any, campaign_id: str, row: dict[str, Any]) -> list[str]:
    """A stale or revoked campaign cannot complete: a base whose registry
    row is no longer approved, a manifest flagged by a source revocation,
    or a dataset release the registry has revoked / deleted since the run
    was admitted (the LIVE state, on top of the sealed package's offline
    checks)."""
    issues: list[str] = []
    base_model_id = row.get("base_model_id")
    if base_model_id:
        base = session.execute(
            text("SELECT status FROM base_model_registry WHERE id = :bid"),
            {"bid": str(base_model_id)},
        ).first()
        status = base[0] if base is not None else "unknown"
        if status != "approved":
            issues.append(f"base-model-not-approved:{status}")
    manifests = session.execute(
        text(
            """SELECT m.id, m.contains_revoked_source
               FROM training_campaign_manifests cm
               JOIN training_dataset_manifests m ON m.id = cm.manifest_id
               WHERE cm.campaign_id = :cid"""
        ),
        {"cid": campaign_id},
    ).all()
    issues.extend(
        f"manifest-contains-revoked-source:{m[0]}" for m in manifests if m is not None and m[1]
    )
    release_id = (row.get("config") or {}).get("releaseId")
    if isinstance(release_id, str) and release_id.strip():
        release = (
            session.execute(
                text(
                    """SELECT release_id, status, contains_revoked_source,
                              contains_deleted_records
                       FROM dataset_releases WHERE release_id = :rid"""
                ),
                {"rid": release_id},
            )
            .mappings()
            .first()
        )
        issues.extend(release_revocation_blockers(dict(release) if release else None))
    return issues


def _complete_adaptation(
    session: Any,
    campaign_id: str,
    runner_id: str,
    principal: RunnerPrincipal,
    body: dict[str, Any],
    row: dict[str, Any],
    receipt_raw: dict[str, Any],
    artifact_digest: str,
) -> dict[str, Any]:
    """C07: prove a ``qlora-adaptation`` completion.

    The receipt is the loop's ``adapter-run-receipt/1`` (signature verified
    with the policy keyring), the candidate is the exported
    ``aivo.candidate-bundle/1``; both must repeat the campaign's pins
    (campaign request, materialization, recipe), bind to each other and to
    this campaign, and the campaign must still be live (not cancelled, base
    still approved, no revoked source or release).

    ``completed`` is NOT qualification: the row becomes ``completed`` with
    ``progress.phase = candidate-ready`` only when the candidate is
    eligible (remote objects verified, evaluation ran clean); an evaluation
    with blockers or failed categories completes the RUN with
    ``phase = evaluation-failed`` and ``candidate.eligible = false``, and
    ``evaluating -> rejected`` stays the human decision.

    A REPEATED identical completion (a lost response) is idempotent and
    answers the stored receipt digest; a different candidate for a
    completed campaign is refused (409 ``candidate_conflict``)."""
    from aivo_ml.training.adapter_run import receipt_signature_issues

    candidate = body.get("candidate")
    if not isinstance(candidate, dict) or not candidate:
        raise HTTPException(status_code=422, detail="candidate required for qlora-adaptation")
    submitted_digest = _digest_of({k: v for k, v in receipt_raw.items() if k != "signature"})
    if row.get("status") == "completed":
        worker_credentials.require_attempt(principal, row.get("attempt"))
        if row.get("claimed_by") != runner_id:
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "not_lease_holder",
                    "issues": [f"claimed-by:{row.get('claimed_by')}"],
                },
            )
        stored_candidate = row.get("candidate") or {}
        if submitted_digest == row.get("receipt_digest") and candidate_identity(
            candidate
        ) == candidate_identity(stored_candidate):
            session.rollback()
            return {
                "completed": True,
                "campaignId": campaign_id,
                "receiptDigest": row.get("receipt_digest"),
                "idempotent": True,
                "candidateEligible": bool(stored_candidate.get("eligible")),
                "phase": (row.get("progress") or {}).get("phase"),
            }
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "error": "candidate_conflict",
                "issues": ["completed-with-a-different-candidate-or-receipt"],
            },
        )
    campaign = _held_campaign(session, campaign_id, runner_id, principal)
    issues = adaptation_completion_issues(
        receipt_raw,
        candidate,
        campaign={"config": row.get("config") or {}, "campaign_name": row.get("campaign_name")},
        receipt_signature_issues=receipt_signature_issues(receipt_raw, verification_keyring()),
    )
    artifact = receipt_raw.get("adapterArtifact")
    if not isinstance(artifact, dict) or artifact.get("sha256") != artifact_digest:
        issues.append("artifact-digest-mismatch")
    issues.extend(_adaptation_revocation_issues(session, campaign_id, row))
    if issues:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail={"error": "completion_rejected", "issues": sorted(dict.fromkeys(issues))},
        )
    eligibility = candidate_eligibility_issues(candidate)
    phase = "candidate-ready" if not eligibility else "evaluation-failed"
    remote_keys = candidate.get("remoteKeys") or {}
    bundle_key = remote_keys.get("candidate") or remote_keys.get("bundleManifest")
    progress = _progress_with_server_truth(
        None,
        {**row, "claimed_by": runner_id},
        job_kind="qlora-adaptation",
        phase=phase,
    )
    progress["failure"] = None
    progress["artifacts"] = {
        **dict(progress.get("artifacts") or {}),
        "bundle": (
            {"remoteKey": bundle_key, "bundleDigest": candidate.get("bundleDigest")}
            if bundle_key
            else (progress.get("artifacts") or {}).get("bundle")
        ),
    }
    digests = list(progress.get("receiptDigests") or [])
    for digest in (submitted_digest, (candidate.get("receipts") or {}).get("evaluation")):
        if isinstance(digest, str) and digest not in digests:
            digests.append(digest)
    progress["receiptDigests"] = digests
    session.execute(
        text(
            """UPDATE training_campaigns
               SET status = 'completed', artifact_digest = :artifact,
                   receipt = CAST(:receipt AS jsonb), receipt_digest = :rdigest,
                   candidate = CAST(:candidate AS jsonb), progress = CAST(:progress AS jsonb),
                   lease_expires_at = NULL, updated_at = now()
               WHERE id = :cid"""
        ),
        {
            "cid": campaign_id,
            "artifact": artifact_digest,
            "receipt": json.dumps(receipt_raw),
            "rdigest": submitted_digest,
            "candidate": json.dumps(candidate),
            "progress": json.dumps(progress),
        },
    )
    _record_event(
        session,
        campaign_id,
        campaign[0],
        "completed",
        f"runner:{runner_id}",
        details=principal.event_details(
            {
                "artifactDigest": artifact_digest,
                "receiptDigest": submitted_digest,
                "bundleDigest": candidate.get("bundleDigest"),
                "candidateEligible": not eligibility,
                "eligibilityIssues": eligibility,
                "phase": phase,
            }
        ),
    )
    session.commit()
    worker_credentials.consume(principal)
    return {
        "completed": True,
        "campaignId": campaign_id,
        "receiptDigest": submitted_digest,
        "candidateEligible": not eligibility,
        "phase": phase,
    }


@router.post("/internal/model-program/campaigns/{campaign_id}/fail")
def fail_campaign(
    campaign_id: str,
    body: dict = Body(default_factory=dict),
    principal: RunnerPrincipal = Depends(require_runner_credential),
) -> dict[str, Any]:
    """The runner's honest failure report. (C07) the reason is ALSO stored
    sanitized — a stable code and bounded, credential-redacted text — under
    ``progress.failure`` for the operator status surface; ``failure_reason``
    keeps the raw text as before."""
    runner_id = worker_credentials.require_runner_id(body, principal)
    reason = body.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        raise HTTPException(status_code=422, detail="reason required")
    session = _session()
    try:
        campaign = _held_campaign(session, campaign_id, runner_id, principal)
        row = _campaign_row(session, campaign_id)
        job_kind = str(row.get("job_kind") or DEFAULT_CAMPAIGN_JOB_KIND)
        progress = _progress_with_server_truth(
            None,
            {**row, "claimed_by": runner_id, "attempt": row.get("attempt") or campaign[6]},
            job_kind=job_kind,
            failure=sanitize_failure(reason),
        )
        session.execute(
            text(
                """UPDATE training_campaigns
                   SET status = 'failed', failure_reason = :reason,
                       progress = CAST(:progress AS jsonb),
                       lease_expires_at = NULL, updated_at = now()
                   WHERE id = :cid"""
            ),
            {"cid": campaign_id, "reason": reason, "progress": json.dumps(progress)},
        )
        _record_event(
            session,
            campaign_id,
            campaign[0],
            "failed",
            f"runner:{runner_id}",
            reason,
            details=principal.event_details({"failure": progress["failure"]}),
        )
        session.commit()
        worker_credentials.consume(principal)
        return {"failed": True, "campaignId": campaign_id}
    finally:
        session.close()


@router.get("/model-program/campaigns")
def list_campaigns(
    status: str | None = None,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    session = _session()
    try:
        where = "WHERE status = :status" if status else ""
        rows = (
            session.execute(
                text(
                    "SELECT id, campaign_name, family_member, model_version, track, "  # noqa: S608
                    "status, attempt, artifact_digest, created_at, updated_at "
                    f"FROM training_campaigns {where} ORDER BY created_at DESC"
                ),
                {"status": status} if status else {},
            )
            .mappings()
            .all()
        )
        return {"campaigns": [dict(r) for r in rows]}
    finally:
        session.close()


@router.get("/model-program/campaigns/{campaign_id}")
def get_campaign(
    campaign_id: str,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    session = _session()
    try:
        doc = _campaign_document(session, campaign_id)
        if not doc.get("id"):
            raise HTTPException(status_code=404, detail="unknown campaign")
        events = (
            session.execute(
                text(
                    """SELECT from_status, to_status, actor, reason, details, created_at
                   FROM training_campaign_events WHERE campaign_id = :cid
                   ORDER BY created_at"""
                ),
                {"cid": campaign_id},
            )
            .mappings()
            .all()
        )
        doc["events"] = [dict(e) for e in events]
        return {"campaign": doc}
    finally:
        session.close()


# HUMAN_ONLY_TRANSITIONS is enforced structurally: the runner token can
# only reach claim/heartbeat/suspend/complete/fail, whose edges are
# disjoint from the human-only set. The assertion below keeps that true if
# either literal changes.
_RUNNER_EDGES = {
    ("queued", "running"),
    ("checkpointed", "running"),
    ("running", "running"),
    ("running", "checkpointed"),
    ("running", "completed"),
    ("checkpointed", "completed"),
    ("running", "failed"),
    ("checkpointed", "failed"),
}
assert not (_RUNNER_EDGES & HUMAN_ONLY_TRANSITIONS), (
    "runner protocol may never take a human-only transition"
)
