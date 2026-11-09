"""Dataset release registry routes (CC-28) over migration 0256.

The canonical, METADATA-ONLY registry of versioned dataset releases: refs,
digests, index descriptors, gate summaries, the signed release receipt,
signed two-person approvals, status and consumers. Records never pass
through here — the validators (`model_program.validate_release_seed`) and
migration 0256's content guard refuse any content-shaped key.

Identity: a release names ONE family; its manifest kind, storage prefix,
principal and every shard / index key are derived from that family and
refused otherwise (validator + CHECKs + the shard prefix trigger), so a
reference-graph, training, interaction-research or evaluation release can
never be recorded — or read — under another family's identity.

Auth model (CC-05, exactly as routes/model_program.py): `program.govern`
for every write (the release CLI / platform operations, proxied by a
surface that authenticates the human and forwards `actorId`), `read` for
GETs; the runner credential (`campaign.run`) can never reach these routes.

Truth rules:
  * A plan is BOUND to its signed receipt: the release manifest it carries
    must hash to the digest the receipt signs and every repeated fact
    (family, kind, prefix, key, digests, shards, indexes, count, artifacts,
    releaser, time, gate summary, source refs, splits) must equal the
    manifest / the receipt (`validate_release_seed` + 0256 CHECKs and the
    shard / index receipt-binding triggers). The row is persisted FROM the
    receipt and the manifest, never from the plan's loose fields.
  * Seeding is idempotent on (releaseId, seedDigest) with the seed digest
    RECOMPUTED here over the plan's facts; a re-seed with the same facts is
    a no-op that records any approval not yet on the row; a different plan
    for the same release id is a 409, never an overwrite.
  * The receipt and every approval must VERIFY against the receipt
    keyring (`AIVO_TRAINING_RECEIPT_KEY_V<N>`); no keyring ⇒ 503, never an
    unverified seed.
  * Approval = legal_rights + educational_data by two distinct people,
    neither the releaser, each over the exact digests on the row (route +
    trigger). Activation needs both; a release with a revoked source or
    with deleted records never activates and is never a rollback target
    (route + the 0256 status-gate trigger) — a re-release without the
    revoked / deleted records is the only way back into service.
  * `previousReleaseId` must name a seeded release of the SAME family and
    dataset (validator, route and the 0256 previous-release gate trigger),
    so a rollback — which re-activates exactly that release — can never
    cross families or datasets; the rollback route re-checks it and that
    no other release of the dataset is active.
  * A release whose signed manifest says `clockSource: override` is seeded,
    activated or rolled back onto only under the registry's own dev posture
    (`AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE=1`), never on a client flag.
  * Rollback re-activates the previous release; revocation tombstones every
    release resting on the card (one edition, or every edition with
    version "*"), flags its consumers and raises the 0250 flag on bound
    campaigns (SQL function); deletion propagation flags the releases named
    and their consumers. Every move is an append-only event.
"""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from model_serving_svc.db import report_registry_failure, unavailable_envelope
from model_serving_svc.model_program import (
    RELEASE_ANY_SOURCE_VERSION,
    RELEASE_CONSUMER_KINDS,
    RELEASE_FAMILIES,
    RELEASE_FAMILIES_CONSUMABLE_BY_CAMPAIGNS,
    release_activation_blockers,
    release_approval_state,
    release_clock_override_allowed,
    release_previous_binding_issues,
    seed_plan_digest,
    validate_release_approval,
    validate_release_seed,
)
from model_serving_svc.routes.model_program import _human_actor, _session
from model_serving_svc.workload_identity import (
    WorkloadPrincipal,
    require_program_govern,
    require_read,
)

router = APIRouter()

#: The capability every dataset-release read reports unavailability under —
#: the same id routes/model_program._unavailable() uses for an unconfigured
#: registry, so a console sees ONE envelope shape for both.
CAPABILITY_ID = "model-serving.model-program"


def _read_failed(request: Request, exc: SQLAlchemyError) -> HTTPException:
    """A configured registry that could not answer a dataset-release read:
    the typed, bounded 503 (reason code + correlation id). Release rows are
    never replaced by an empty list or invented counts."""
    reason, correlation_id = report_registry_failure(
        exc, route=f"{request.method} {request.url.path}"
    )
    return HTTPException(
        status_code=503, detail=unavailable_envelope(CAPABILITY_ID, reason, correlation_id)
    )


_RELEASE_COLUMNS = """id, release_id, family, manifest_kind, dataset_name, dataset_version,
    release_manifest_digest, release_manifest_key, dataset_manifest_digest, reports_digest,
    report_digests, store_kind, principal, storage_prefix, gate_summary, splits, record_count,
    seed_digest, artifact_digests, status, approval_state, contains_revoked_source,
    contains_deleted_records, deleted_record_count, previous_release_id, releaser, released_at,
    seeded_by, seeded_at, updated_at,
    release_manifest->>'clockSource' AS clock_source"""


def _keyring() -> Any:
    from aivo_ml.receipts import keyring_from_env

    ring = keyring_from_env()
    if ring is None:
        raise HTTPException(
            status_code=503,
            detail={
                "error": "seed_rejected",
                "issues": [
                    "signing-unavailable: no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; a "
                    "release receipt or approval is never accepted unverified"
                ],
            },
        )
    return ring


def _verify(payload: dict[str, Any], signature: dict[str, Any], ring: Any) -> list[str]:
    from aivo_ml.acquisition.receipts import verify_document_signature

    return verify_document_signature(payload, signature, ring)


def _approval_payload(approval: dict[str, Any]) -> dict[str, Any]:
    return {
        "approvalKind": "aivo.release-approval/1",
        "releaseId": approval["releaseId"],
        "kind": approval["kind"],
        "approver": approval["approver"],
        "decidedAt": approval["decidedAt"],
        "rationale": approval["rationale"],
        "releaseManifestDigestSeen": approval["releaseManifestDigestSeen"],
        "reportsDigestSeen": approval["reportsDigestSeen"],
    }


def _event(
    session: Any,
    release_uuid: str | None,
    kind: str,
    actor: str,
    reason: str | None = None,
    from_status: str | None = None,
    to_status: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    session.execute(
        text(
            """INSERT INTO dataset_release_events
                (release_id, kind, from_status, to_status, actor, reason, details)
               VALUES (:rid, :kind, :from_status, :to_status, :actor, :reason,
                       CAST(:details AS jsonb))"""
        ),
        {
            "rid": release_uuid,
            "kind": kind,
            "from_status": from_status,
            "to_status": to_status,
            "actor": actor,
            "reason": reason,
            "details": json.dumps(details) if details is not None else None,
        },
    )


def _commit(session: Any, error: str) -> None:
    """Commit; the deferred 0256 constraint triggers (receipt completeness)
    fire here, and a refusal is a 409 with the trigger's own reason."""
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail={"error": error, "issues": [str(exc.orig).splitlines()[0]]},
        ) from None


def _record_new_approvals(
    session: Any, row: Any, approvals: list[Any], actor: str, ring: Any
) -> list[str]:
    """Approvals in a plan the row does not hold yet, each validated over
    the ROW's digests. Used by the first seed and by an idempotent re-seed."""
    present = {a["kind"] for a in _approvals(session, str(row["id"]))}
    recorded: list[str] = []
    for approval in approvals:
        if not isinstance(approval, dict) or approval.get("kind") in present:
            continue
        _record_approval(session, row, approval, actor, ring)
        present.add(str(approval.get("kind")))
        recorded.append(str(approval.get("kind")))
    return recorded


def _row(session: Any, release_id: str, lock: bool = False) -> Any:
    return (
        session.execute(
            text(
                f"SELECT {_RELEASE_COLUMNS} FROM dataset_releases WHERE release_id = :rid"  # noqa: S608 — column list is a module literal
                + (" FOR UPDATE" if lock else "")
            ),
            {"rid": release_id},
        )
        .mappings()
        .first()
    )


def _approvals(session: Any, release_uuid: str) -> list[dict[str, Any]]:
    rows = (
        session.execute(
            text(
                """SELECT kind, approver, release_manifest_digest_seen, reports_digest_seen,
                          rationale, decided_at, signature, recorded_by, created_at
                   FROM dataset_release_approvals WHERE release_id = :rid ORDER BY kind"""
            ),
            {"rid": release_uuid},
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


def _refresh_approval_state(session: Any, row: Any) -> tuple[str, list[str]]:
    state, issues = release_approval_state(
        _approvals(session, str(row["id"])), str(row["releaser"])
    )
    session.execute(
        text("UPDATE dataset_releases SET approval_state = :state WHERE id = :id"),
        {"state": state, "id": str(row["id"])},
    )
    return state, issues


def _serialize(row: Any) -> dict[str, Any]:
    out = dict(row)
    for key in ("id", "previous_release_id", "seeded_by"):
        if out.get(key) is not None:
            out[key] = str(out[key])
    for key in ("released_at", "seeded_at", "updated_at"):
        if out.get(key) is not None:
            out[key] = out[key].isoformat()
    return out


def _record_approval(
    session: Any, row: Any, approval: dict[str, Any], actor: str, ring: Any
) -> None:
    issues = validate_release_approval(approval)
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "approval_rejected", "issues": issues}
        )
    problems: list[str] = []
    if approval["releaseId"] != row["release_id"]:
        problems.append("approval.releaseId:names-another-release")
    if approval["releaseManifestDigestSeen"] != row["release_manifest_digest"]:
        problems.append("release-manifest-digest-seen-mismatch")
    if approval["reportsDigestSeen"] != row["reports_digest"]:
        problems.append("reports-digest-seen-mismatch")
    if approval["approver"] == row["releaser"]:
        problems.append("self-approval:approver-is-the-releaser")
    problems.extend(
        f"approval-signature:{i}"
        for i in _verify(_approval_payload(approval), approval["signature"], ring)
    )
    if problems:
        raise HTTPException(
            status_code=409, detail={"error": "approval_rejected", "issues": problems}
        )
    try:
        session.execute(
            text(
                """INSERT INTO dataset_release_approvals
                    (release_id, kind, approver, recorded_by, release_manifest_digest_seen,
                     reports_digest_seen, rationale, decided_at, signature)
                   VALUES (:rid, :kind, :approver, :actor, :mseen, :rseen, :rationale,
                           CAST(:decided AS timestamptz), CAST(:sig AS jsonb))"""
            ),
            {
                "rid": str(row["id"]),
                "kind": approval["kind"],
                "approver": approval["approver"],
                "actor": actor,
                "mseen": approval["releaseManifestDigestSeen"],
                "rseen": approval["reportsDigestSeen"],
                "rationale": approval["rationale"],
                "decided": approval["decidedAt"],
                "sig": json.dumps(approval["signature"]),
            },
        )
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail={"error": "approval_rejected", "issues": [str(exc.orig).splitlines()[0]]},
        ) from None


# ── Seed ─────────────────────────────────────────────────────────────


@router.post("/internal/model-program/dataset-releases")
def seed_release(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.dataset_release.seed")
    actor = human.subject
    issues = validate_release_seed(body)
    if issues:
        raise HTTPException(status_code=422, detail={"error": "seed_rejected", "issues": issues})
    if body.get("clockSource") == "override" and not release_clock_override_allowed():
        raise HTTPException(
            status_code=422,
            detail={
                "error": "seed_rejected",
                "issues": [
                    "clockSource:override-refused-without-dev-posture:"
                    "AIVO_DATASET_RELEASE_ALLOW_CLOCK_OVERRIDE"
                ],
            },
        )
    ring = _keyring()
    receipt = body["receipt"]
    payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
    sig_issues = _verify(payload, receipt["signature"], ring)
    if sig_issues:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "seed_rejected",
                "issues": [f"receipt-signature:{i}" for i in sig_issues],
            },
        )
    # The validator proved body["seedDigest"] == seed_plan_digest(body); the
    # registry still keys on the value IT computes, never the declared one.
    seed_digest = seed_plan_digest(body)
    manifest = body["releaseManifest"]
    record_count = sum(int(s["recordCount"]) for s in receipt["shards"])
    session = _session()
    try:
        existing = _row(session, body["releaseId"])
        if existing is not None:
            if existing["seed_digest"] == seed_digest:
                recorded = _record_new_approvals(
                    session, existing, body.get("approvals") or [], actor, ring
                )
                state, _issues = _refresh_approval_state(session, existing)
                _event(
                    session,
                    str(existing["id"]),
                    "seed-idempotent",
                    actor,
                    details={"seedDigest": seed_digest, "approvalsRecorded": recorded},
                )
                _commit(session, "seed_rejected")
                return {
                    "seeded": False,
                    "idempotent": True,
                    "releaseId": body["releaseId"],
                    "seedDigest": seed_digest,
                    "approvalState": state,
                    "approvalsRecorded": recorded,
                }
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "seed_conflict",
                    "issues": [f"seed-conflict:{body['releaseId']}:existing-seed-digest-differs"],
                },
            )
        previous_uuid = None
        if body.get("previousReleaseId"):
            previous = _row(session, str(body["previousReleaseId"]))
            if previous is None:
                raise HTTPException(
                    status_code=422,
                    detail={
                        "error": "seed_rejected",
                        "issues": [f"previousReleaseId:unknown:{body['previousReleaseId']}"],
                    },
                )
            # The predecessor is BOUND to this release's family and dataset:
            # it is the only rollback target the row can ever have.
            problems = release_previous_binding_issues(
                {"family": receipt["family"], "dataset_name": manifest["datasetName"]},
                dict(previous),
            )
            if problems:
                raise HTTPException(
                    status_code=422, detail={"error": "seed_rejected", "issues": problems}
                )
            previous_uuid = str(previous["id"])
        try:
            release_uuid = str(
                session.execute(
                    text(
                        """INSERT INTO dataset_releases
                            (release_id, family, manifest_kind, dataset_name, dataset_version,
                             release_manifest_digest, release_manifest_key, dataset_manifest_digest,
                             reports_digest, report_digests, store_kind, principal, storage_prefix,
                             gate_summary, splits, record_count, receipt, release_manifest,
                             artifact_digests, seed_digest, previous_release_id, releaser,
                             released_at, seeded_by)
                           VALUES (:rid, :family, :kind, :name, :version, :rmd, :rmk, :dmd, :rpd,
                                   CAST(:rds AS jsonb), :store, :principal, :prefix,
                                   CAST(:gates AS jsonb), CAST(:splits AS jsonb), :count,
                                   CAST(:receipt AS jsonb), CAST(:manifest AS jsonb),
                                   CAST(:artifacts AS jsonb), :seed, :previous, :releaser,
                                   CAST(:released AS timestamptz), :actor)
                           RETURNING id"""
                    ),
                    {
                        # Every fact comes FROM the signed receipt or the manifest
                        # it binds (the validator proved the plan repeats them).
                        "rid": receipt["releaseId"],
                        "family": receipt["family"],
                        "kind": receipt["manifestKind"],
                        "name": manifest["datasetName"],
                        "version": manifest["datasetVersion"],
                        "rmd": receipt["releaseManifestDigest"],
                        "rmk": receipt["releaseManifestKey"],
                        "dmd": manifest["datasetManifestDigest"],
                        "rpd": receipt["reportsDigest"],
                        "rds": json.dumps(manifest.get("reportDigests") or {}),
                        "store": manifest["storeKind"],
                        "principal": manifest["principal"],
                        "prefix": receipt["storagePrefix"],
                        "gates": json.dumps(manifest.get("gateSummary") or {}),
                        "splits": json.dumps((manifest.get("splits") or {}).get("counts") or {}),
                        "count": record_count,
                        "receipt": json.dumps(receipt),
                        "manifest": json.dumps(manifest),
                        "artifacts": json.dumps(receipt.get("artifacts") or {}),
                        "seed": seed_digest,
                        "previous": previous_uuid,
                        "releaser": receipt["releaser"],
                        "released": receipt["releasedAt"],
                        "actor": actor,
                    },
                ).scalar_one()
            )
            for shard in manifest["shards"]:
                session.execute(
                    text(
                        """INSERT INTO dataset_release_shards
                            (release_id, shard_index, sha256, byte_size, record_count, storage_key, split)
                           VALUES (:rid, :idx, :sha, :bytes, :count, :key, :split)"""
                    ),
                    {
                        "rid": release_uuid,
                        "idx": shard["shardIndex"],
                        "sha": shard["sha256"],
                        "bytes": shard["byteSize"],
                        "count": shard["recordCount"],
                        "key": shard["storageKey"],
                        "split": shard["split"],
                    },
                )
            for index in body["indexes"]:
                session.execute(
                    text(
                        """INSERT INTO dataset_release_indexes
                            (release_id, index_kind, status, digest, storage_key, descriptor)
                           VALUES (:rid, :kind, :status, :digest, :key, CAST(:descriptor AS jsonb))"""
                    ),
                    {
                        "rid": release_uuid,
                        "kind": index["indexKind"],
                        "status": index["status"],
                        "digest": index.get("digest") if index["status"] == "built" else None,
                        "key": index.get("storageKey") if index["status"] == "built" else None,
                        "descriptor": json.dumps(index.get("descriptor") or {}),
                    },
                )
            for ref in manifest["sourceRefs"]:
                session.execute(
                    text(
                        """INSERT INTO dataset_release_source_refs
                            (release_id, source_card_id, source_card_version, card_digest,
                             classification, rights_source_id, rights_record_digest, record_count)
                           VALUES (:rid, :sid, :ver, :cd, :cls, :rs, :rd, :count)"""
                    ),
                    {
                        "rid": release_uuid,
                        "sid": ref["sourceCardId"],
                        "ver": ref["sourceCardVersion"],
                        "cd": ref.get("cardDigest"),
                        "cls": ref.get("classification"),
                        "rs": ref["rightsSourceId"],
                        "rd": ref.get("rightsRecordDigest"),
                        "count": int(ref.get("recordCount") or 0),
                    },
                )
        except IntegrityError as exc:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={"error": "seed_rejected", "issues": [str(exc.orig).splitlines()[0]]},
            ) from None
        row = _row(session, body["releaseId"])
        recorded = _record_new_approvals(session, row, body.get("approvals") or [], actor, ring)
        state, _issues = _refresh_approval_state(session, row)
        _event(
            session,
            release_uuid,
            "seeded",
            actor,
            to_status="released",
            details={"seedDigest": seed_digest, "approvals": recorded},
        )
        _commit(session, "seed_rejected")
        return {
            "seeded": True,
            "idempotent": False,
            "releaseId": body["releaseId"],
            "seedDigest": seed_digest,
            "approvalState": state,
        }
    finally:
        session.close()


# ── Reads ────────────────────────────────────────────────────────────


@router.get("/model-program/dataset-releases")
def list_releases(
    request: Request,
    family: str | None = None,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    if family is not None and family not in RELEASE_FAMILIES:
        raise HTTPException(
            status_code=422,
            detail={"error": "family_unknown", "issues": [f"family:unknown:{family}"]},
        )
    session = _session()
    try:
        rows = (
            session.execute(
                text(
                    f"""SELECT {_RELEASE_COLUMNS},
                              (SELECT count(*) FROM dataset_release_shards s WHERE s.release_id = r.id) AS shard_count,
                              (SELECT count(*) FROM dataset_release_approvals a WHERE a.release_id = r.id) AS approval_count,
                              (SELECT count(*) FROM dataset_release_consumers c WHERE c.release_id = r.id) AS consumer_count
                       FROM dataset_releases r
                       WHERE (:family IS NULL OR family = :family)
                       ORDER BY family, dataset_name, released_at DESC"""  # noqa: S608 — column list is a module literal
                ),
                {"family": family},
            )
            .mappings()
            .all()
        )
        return {"releases": [_serialize(r) for r in rows], "families": list(RELEASE_FAMILIES)}
    except SQLAlchemyError as exc:
        raise _read_failed(request, exc) from None
    finally:
        session.close()


@router.get("/model-program/dataset-releases/{release_id:path}")
def get_release(
    request: Request,
    release_id: str,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    session = _session()
    try:
        row = _row(session, release_id)
        if row is None:
            raise HTTPException(status_code=404, detail="unknown release")
        rid = str(row["id"])
        shards = (
            session.execute(
                text(
                    "SELECT shard_index, sha256, byte_size, record_count, storage_key, split FROM dataset_release_shards WHERE release_id = :rid ORDER BY shard_index"
                ),
                {"rid": rid},
            )
            .mappings()
            .all()
        )
        indexes = (
            session.execute(
                text(
                    "SELECT index_kind, status, digest, storage_key, descriptor FROM dataset_release_indexes WHERE release_id = :rid ORDER BY index_kind"
                ),
                {"rid": rid},
            )
            .mappings()
            .all()
        )
        refs = (
            session.execute(
                text(
                    "SELECT source_card_id, source_card_version, card_digest, classification, rights_source_id, rights_record_digest, record_count, tombstoned, tombstoned_at, tombstone_reason FROM dataset_release_source_refs WHERE release_id = :rid ORDER BY source_card_id"
                ),
                {"rid": rid},
            )
            .mappings()
            .all()
        )
        consumers = (
            session.execute(
                text(
                    "SELECT consumer_kind, consumer_ref, campaign_id, contains_revoked_source, contains_deleted_records, bound_at FROM dataset_release_consumers WHERE release_id = :rid ORDER BY bound_at"
                ),
                {"rid": rid},
            )
            .mappings()
            .all()
        )
        events = (
            session.execute(
                text(
                    "SELECT kind, from_status, to_status, actor, reason, details, created_at FROM dataset_release_events WHERE release_id = :rid ORDER BY created_at, id"
                ),
                {"rid": rid},
            )
            .mappings()
            .all()
        )
        bound = (
            session.execute(
                text(
                    "SELECT receipt, release_manifest, artifact_digests FROM dataset_releases WHERE id = :rid"
                ),
                {"rid": rid},
            )
            .mappings()
            .one()
        )
        return {
            "release": _serialize(row),
            "receipt": bound["receipt"],
            "releaseManifest": bound["release_manifest"],
            "artifacts": bound["artifact_digests"],
            "shards": [dict(s) for s in shards],
            "indexes": [dict(i) for i in indexes],
            "sourceRefs": [
                {
                    **dict(r),
                    "tombstoned_at": r["tombstoned_at"].isoformat() if r["tombstoned_at"] else None,
                }
                for r in refs
            ],
            "approvals": [
                {
                    "kind": a["kind"],
                    "approver": a["approver"],
                    "decidedAt": a["decided_at"].isoformat(),
                    "releaseManifestDigestSeen": a["release_manifest_digest_seen"],
                    "reportsDigestSeen": a["reports_digest_seen"],
                    "signaturePayloadSha256": a["signature"].get("payloadSha256"),
                }
                for a in _approvals(session, rid)
            ],
            "consumers": [
                {
                    **dict(c),
                    "campaign_id": str(c["campaign_id"]) if c["campaign_id"] else None,
                    "bound_at": c["bound_at"].isoformat(),
                }
                for c in consumers
            ],
            "events": [
                {**dict(e), "actor": str(e["actor"]), "created_at": e["created_at"].isoformat()}
                for e in events
            ],
        }
    except SQLAlchemyError as exc:
        raise _read_failed(request, exc) from None
    finally:
        session.close()


# ── Approvals, activation, rollback ──────────────────────────────────


@router.post("/internal/model-program/dataset-releases/{release_id:path}/approvals")
def record_approval(
    request: Request,
    release_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.dataset_release.approve")
    actor = human.subject
    ring = _keyring()
    approval = body.get("approval")
    if not isinstance(approval, dict):
        raise HTTPException(
            status_code=422, detail={"error": "approval_rejected", "issues": ["approval:required"]}
        )
    session = _session()
    try:
        row = _row(session, release_id, lock=True)
        if row is None:
            raise HTTPException(status_code=404, detail="unknown release")
        _record_approval(session, row, approval, actor, ring)
        state, issues = _refresh_approval_state(session, row)
        _event(
            session,
            str(row["id"]),
            "approval",
            actor,
            details={"kind": approval["kind"], "approver": approval["approver"]},
        )
        session.commit()
        return {"recorded": True, "releaseId": release_id, "approvalState": state, "issues": issues}
    finally:
        session.close()


@router.post("/internal/model-program/dataset-releases/{release_id:path}/activate")
def activate_release(
    request: Request,
    release_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.dataset_release.activate")
    actor = human.subject
    session = _session()
    try:
        row = _row(session, release_id, lock=True)
        if row is None:
            raise HTTPException(status_code=404, detail="unknown release")
        if row["status"] == "active":
            session.commit()
            return {"activated": False, "idempotent": True, "releaseId": release_id}
        _state, issues = _refresh_approval_state(session, row)
        blockers = [f"not-approved:{i}" for i in issues]
        blockers.extend(release_activation_blockers(dict(row), release_clock_override_allowed()))
        if blockers:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "activation_rejected", "issues": blockers}
            )
        try:
            superseded = session.execute(
                text(
                    """UPDATE dataset_releases SET status = 'superseded'
                       WHERE family = :family AND dataset_name = :name AND status = 'active' AND id <> :id
                       RETURNING release_id, id"""
                ),
                {"family": row["family"], "name": row["dataset_name"], "id": str(row["id"])},
            ).all()
            previous = str(superseded[0][1]) if superseded else row["previous_release_id"]
            session.execute(
                text(
                    "UPDATE dataset_releases SET status = 'active', previous_release_id = :prev WHERE id = :id"
                ),
                {"prev": str(previous) if previous else None, "id": str(row["id"])},
            )
        except IntegrityError as exc:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={"error": "activation_rejected", "issues": [str(exc.orig).splitlines()[0]]},
            ) from None
        _event(
            session,
            str(row["id"]),
            "activated",
            actor,
            from_status=row["status"],
            to_status="active",
            details={"superseded": [s[0] for s in superseded]},
        )
        session.commit()
        return {
            "activated": True,
            "idempotent": False,
            "releaseId": release_id,
            "superseded": [s[0] for s in superseded],
        }
    finally:
        session.close()


@router.post("/internal/model-program/dataset-releases/{release_id:path}/rollback")
def rollback_release(
    request: Request,
    release_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.dataset_release.rollback")
    actor = human.subject
    reason = body.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        raise HTTPException(
            status_code=422, detail={"error": "rollback_rejected", "issues": ["reason:required"]}
        )
    session = _session()
    try:
        row = _row(session, release_id, lock=True)
        if row is None:
            raise HTTPException(status_code=404, detail="unknown release")
        blockers: list[str] = []
        if row["status"] != "active":
            blockers.append(f"not-active:{row['status']}")
        previous = None
        if row["previous_release_id"] is None:
            blockers.append("no-previous-release-to-roll-back-to")
        else:
            previous = (
                session.execute(
                    text(
                        f"SELECT {_RELEASE_COLUMNS} FROM dataset_releases WHERE id = :id FOR UPDATE"  # noqa: S608 — column list is a module literal
                    ),
                    {"id": str(row["previous_release_id"])},
                )
                .mappings()
                .first()
            )
            if previous is None:
                blockers.append("previous-release-missing")
            else:
                # Defence in depth: the target is of THIS release's family and
                # dataset (seed + the 0256 previous gate already bind it), and
                # no other release of the dataset is active meanwhile.
                blockers.extend(
                    release_previous_binding_issues(
                        dict(row), dict(previous), prefix="previous-release-"
                    )
                )
                blockers.extend(
                    f"previous-release-{b}:{previous['release_id']}"
                    for b in release_activation_blockers(
                        dict(previous), release_clock_override_allowed()
                    )
                )
                others = (
                    session.execute(
                        text(
                            """SELECT release_id FROM dataset_releases
                               WHERE family = :family AND dataset_name = :name
                                 AND status = 'active' AND id <> :id ORDER BY release_id"""
                        ),
                        {
                            "family": row["family"],
                            "name": row["dataset_name"],
                            "id": str(row["id"]),
                        },
                    )
                    .scalars()
                    .all()
                )
                blockers.extend(f"another-release-active-in-dataset:{o}" for o in others)
                prev_state, _ = _refresh_approval_state(session, previous)
                if prev_state != "approved":
                    blockers.append(f"previous-release-not-approved:{previous['release_id']}")
        if blockers:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "rollback_rejected", "issues": blockers}
            )
        assert previous is not None
        try:
            session.execute(
                text("UPDATE dataset_releases SET status = 'rolled_back' WHERE id = :id"),
                {"id": str(row["id"])},
            )
            session.execute(
                text("UPDATE dataset_releases SET status = 'active' WHERE id = :id"),
                {"id": str(previous["id"])},
            )
        except IntegrityError as exc:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={"error": "rollback_rejected", "issues": [str(exc.orig).splitlines()[0]]},
            ) from None
        _event(
            session,
            str(row["id"]),
            "rolled-back",
            actor,
            reason=reason,
            from_status="active",
            to_status="rolled_back",
            details={"to": previous["release_id"]},
        )
        _event(
            session,
            str(previous["id"]),
            "reactivated",
            actor,
            reason=reason,
            from_status=previous["status"],
            to_status="active",
            details={"from": release_id},
        )
        session.commit()
        return {"rolledBack": True, "from": release_id, "to": previous["release_id"]}
    finally:
        session.close()


# ── Revocation / deletion propagation, consumers ────────────────────


@router.post("/internal/model-program/dataset-releases/tombstone-source")
def tombstone_source(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.dataset_release.tombstone_source")
    actor = human.subject
    issues = [
        f"{field}:required"
        for field in ("sourceCardId", "sourceCardVersion", "reason")
        if not isinstance(body.get(field), str) or not str(body.get(field)).strip()
    ]
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "tombstone_rejected", "issues": issues}
        )
    # sourceCardVersion names one edition, or RELEASE_ANY_SOURCE_VERSION
    # ("*") for every edition of the card; descendant cards are their own
    # targets (the CLI expands them from the card ledger).
    session = _session()
    try:
        affected = (
            session.execute(
                text(
                    "SELECT dataset_release_tombstone_source(:sid, :ver, :reason, CAST(:actor AS uuid))"
                ),
                {
                    "sid": body["sourceCardId"],
                    "ver": body["sourceCardVersion"],
                    "reason": body["reason"],
                    "actor": actor,
                },
            )
            .scalars()
            .all()
        )
        ids = [str(a) for a in affected]
        releases = (
            session.execute(
                text(
                    "SELECT release_id, status, contains_revoked_source FROM dataset_releases WHERE id = ANY(CAST(:ids AS uuid[]))"
                ),
                {"ids": ids},
            )
            .mappings()
            .all()
            if ids
            else []
        )
        consumers = (
            session.execute(
                text(
                    "SELECT r.release_id, c.consumer_kind, c.consumer_ref, c.campaign_id FROM dataset_release_consumers c JOIN dataset_releases r ON r.id = c.release_id WHERE c.release_id = ANY(CAST(:ids AS uuid[]))"
                ),
                {"ids": ids},
            )
            .mappings()
            .all()
            if ids
            else []
        )
        session.commit()
        return {
            "sourceCardId": body["sourceCardId"],
            "sourceCardVersion": body["sourceCardVersion"],
            "allEditions": body["sourceCardVersion"] == RELEASE_ANY_SOURCE_VERSION,
            "affectedReleases": [dict(r) for r in releases],
            "affectedConsumers": [
                {**dict(c), "campaign_id": str(c["campaign_id"]) if c["campaign_id"] else None}
                for c in consumers
            ],
        }
    finally:
        session.close()


@router.post("/internal/model-program/dataset-releases/deletions")
def propagate_deletion(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.dataset_release.deletions")
    actor = human.subject
    reason = body.get("reason")
    affected = body.get("affected")
    issues: list[str] = []
    if not isinstance(reason, str) or not reason.strip():
        issues.append("reason:required")
    if not isinstance(affected, list) or not affected:
        issues.append("affected:required")
    else:
        for i, item in enumerate(affected):
            if not isinstance(item, dict) or not isinstance(item.get("releaseId"), str):
                issues.append(f"affected[{i}].releaseId:required")
            if (
                not isinstance(item, dict)
                or not isinstance(item.get("recordCount"), int)
                or item.get("recordCount", 0) <= 0
            ):
                issues.append(f"affected[{i}].recordCount:must-be-positive")
            if not isinstance(item, dict) or not isinstance(item.get("recordHashesDigest"), str):
                issues.append(f"affected[{i}].recordHashesDigest:required")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "deletion_rejected", "issues": issues}
        )
    assert isinstance(affected, list)
    session = _session()
    try:
        touched: list[str] = []
        for item in affected:
            row = _row(session, item["releaseId"], lock=True)
            if row is None:
                session.rollback()
                raise HTTPException(status_code=404, detail=f"unknown release {item['releaseId']}")
            session.execute(
                text(
                    """UPDATE dataset_releases
                       SET contains_deleted_records = true,
                           deleted_record_count = deleted_record_count + :count,
                           status = CASE WHEN status = 'active' THEN 'deleted' ELSE status END
                       WHERE id = :id"""
                ),
                {"count": int(item["recordCount"]), "id": str(row["id"])},
            )
            session.execute(
                text(
                    "UPDATE dataset_release_consumers SET contains_deleted_records = true, updated_at = now() WHERE release_id = :id"
                ),
                {"id": str(row["id"])},
            )
            _event(
                session,
                str(row["id"]),
                "propagate-deletion",
                actor,
                reason=reason,
                details={
                    "recordCount": item["recordCount"],
                    "recordHashesDigest": item["recordHashesDigest"],
                },
            )
            touched.append(item["releaseId"])
        session.commit()
        return {"affectedReleases": touched}
    finally:
        session.close()


@router.post("/internal/model-program/dataset-releases/{release_id:path}/consumers")
def bind_consumer(
    request: Request,
    release_id: str,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.dataset_release.consumer")
    actor = human.subject
    kind, ref = body.get("consumerKind"), body.get("consumerRef")
    issues: list[str] = []
    if kind not in RELEASE_CONSUMER_KINDS:
        issues.append(f"consumerKind:unknown:{kind}")
    if not isinstance(ref, str) or not ref.strip():
        issues.append("consumerRef:required")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "consumer_rejected", "issues": issues}
        )
    session = _session()
    try:
        row = _row(session, release_id)
        if row is None:
            raise HTTPException(status_code=404, detail="unknown release")
        if (
            kind == "training_campaign"
            and row["family"] not in RELEASE_FAMILIES_CONSUMABLE_BY_CAMPAIGNS
        ):
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "consumer_rejected",
                    "issues": [f"consumer-kind-incompatible:training_campaign:for:{row['family']}"],
                },
            )
        try:
            session.execute(
                text(
                    """INSERT INTO dataset_release_consumers
                        (release_id, consumer_kind, consumer_ref, campaign_id, contains_revoked_source, bound_by)
                       VALUES (:rid, :kind, :ref, :campaign, :revoked, :actor)"""
                ),
                {
                    "rid": str(row["id"]),
                    "kind": kind,
                    "ref": ref,
                    "campaign": body.get("campaignId"),
                    "revoked": bool(row["contains_revoked_source"]),
                    "actor": actor,
                },
            )
        except IntegrityError as exc:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={"error": "consumer_rejected", "issues": [str(exc.orig).splitlines()[0]]},
            ) from None
        _event(
            session,
            str(row["id"]),
            "consumer-bound",
            actor,
            details={"consumerKind": kind, "consumerRef": ref},
        )
        session.commit()
        return {"bound": True, "releaseId": release_id}
    finally:
        session.close()
