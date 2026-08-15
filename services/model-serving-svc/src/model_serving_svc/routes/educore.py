"""AIVO EduCore open-weight production routes (migration 0225).

The service surface for the extended base-model registry (snapshots, typed
terms, security reviews, compatibility reports, decision-v2 history), the
bake-off/selection domain, AIVO artifact registration with fail-closed
lineage, deployment qualifications, the routing-policy plane and campaign
stage receipts.

Vocabulary source of truth: @aivo/aivo-intelligence-contracts
src/educore-production.ts, imported here through its Python twin
model_serving_svc.educore_contracts (twin-literal pattern, parity-tested
against the frozen schema artifacts). Restated, never invented.

Truth rules enforced here (house conventions):
  * Issue-list refusals: every problem at once, `{"error": "..._rejected",
    "issues": [...]}` — 422 for requests that can never succeed as sent,
    409 for conflicts with recorded evidence/state.
  * Fail closed on unknown vocabulary; `unverified` terms block exactly
    like `prohibited`; a missing tutor verdict is blocking, never neutral.
  * Snapshots, reviews, reports, decisions, receipts, qualifications and
    selections are INSERT-ONLY evidence; corrections are new rows.
  * Digests are content-addressed sha256:<hex>; absent is absent — no
    placeholder digests, ever.
  * Human decisions are dated rows binding the digests the decider SAW;
    two-person rules compare distinct human ids (also DB-level CHECKs).
  * `revoked` is allowed at ANY time, including after approval — the new
    flow replaces legacy decision immutability — and revocation flags
    every campaign referencing the base with an event row.
"""
from __future__ import annotations

import json
import re
import uuid as uuid_mod
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Body, Header, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from model_serving_svc.contracts import AIVO_MODEL_FAMILY, DEPLOYMENT_STAGES
from model_serving_svc.educore_contracts import (
    ARCHITECTURE_FAMILIES,
    ARTIFACT_KINDS,
    ARTIFACT_RETIREMENT_STATES,
    BAKEOFF_HARD_GATES,
    BAKEOFF_STAGES,
    BASE_MODEL_DECISIONS,
    EVAL_CATEGORY_VERDICTS,
    GPU_PROFILE_IDS,
    HARD_GATE_RESULTS,
    IEP_AGENT_VERDICTS,
    ROUTING_POLICY_STATES,
    SECURITY_REVIEW_VERDICTS,
    STAGE_OUTCOMES,
    TERM_STATES,
    TRAINING_RECIPE_IDS,
    TRAINING_STAGE_KINDS,
    TUTOR_KEYS,
    WEIGHT_FORMATS,
    validate_aivo_model_lineage,
    validate_model_routing_policy,
)
from model_serving_svc.routes.model_program import (
    _actor,
    _digest_of,
    _require_internal_token,
    _session,
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

router = APIRouter()

_TERM_FIELDS = ("commercialUse", "derivativeModels", "redistribution", "modelOutputTraining")
_TERM_LIST_FIELDS = (
    "attributionRequirements",
    "namingRequirements",
    "geographicRestrictions",
    "fieldOfUseRestrictions",
    "scaleOrRevenueRestrictions",
)
_DECISION_STATUS = {
    "approved": "approved_base",
    "rejected": "rejected",
    "commercially_blocked": "commercially_blocked",
    "revoked": "revoked",
}


def disqualified_candidates(gate_results: Any) -> dict[str, list[dict[str, str]]]:
    """candidateId → the hard-gate rows that disqualify it. A `fail` OR a
    `did_not_run` disqualifies — an unevaluated gate is never neutral."""
    out: dict[str, list[dict[str, str]]] = {}
    for row in gate_results or []:
        if not isinstance(row, dict):
            continue
        if row.get("result") in ("fail", "did_not_run"):
            cid = str(row.get("candidateId"))
            out.setdefault(cid, []).append(
                {"gate": str(row.get("gate")), "result": str(row.get("result"))}
            )
    return out


def _digest_field(
    issues: list[str], body: dict[str, Any], field: str, required: bool = True
) -> str | None:
    value = body.get(field)
    if value is None:
        if required:
            issues.append(f"{field}:required")
        return None
    if not isinstance(value, str) or not _DIGEST_RE.match(value):
        issues.append(f"{field}:invalid-digest-format")
        return None
    return value


def _uuid_field(issues: list[str], body: dict[str, Any], field: str) -> str | None:
    value = body.get(field)
    if not isinstance(value, str):
        issues.append(f"{field}:required")
        return None
    try:
        return str(uuid_mod.UUID(value))
    except ValueError:
        issues.append(f"{field}:must-be-uuid")
        return None


def _candidate_row(session: Any, base_model_id: str) -> Any:
    row = session.execute(
        text(
            """SELECT id, status, created_by, terms_typed
               FROM base_model_registry WHERE id = :bid FOR UPDATE"""
        ),
        {"bid": base_model_id},
    ).mappings().first()
    if row is None:
        raise HTTPException(status_code=404, detail="unknown base model")
    return row


def _snapshot_row(session: Any, base_model_id: str, snapshot_id: str) -> Any:
    return session.execute(
        text(
            """SELECT id, immutable_revision, weights_digest, license_text_digest
               FROM base_model_snapshots WHERE id = :sid AND candidate_id = :bid"""
        ),
        {"sid": snapshot_id, "bid": base_model_id},
    ).mappings().first()


def _record_base_model_event(
    session: Any,
    candidate_id: str,
    from_state: str | None,
    to_state: str,
    actor: str,
    reason: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    session.execute(
        text(
            """INSERT INTO base_model_events
                (candidate_id, from_state, to_state, actor, reason, details)
               VALUES (:cid, :from_state, :to_state, :actor, :reason,
                       CAST(:details AS jsonb))"""
        ),
        {
            "cid": candidate_id,
            "from_state": from_state,
            "to_state": to_state,
            "actor": actor,
            "reason": reason,
            "details": json.dumps(details) if details is not None else None,
        },
    )


# ── Base-model snapshots ─────────────────────────────────────────────


@router.post("/internal/model-program/base-models/{base_model_id}/snapshot")
def capture_snapshot(
    base_model_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Immutable acquisition snapshot. `capturedBy` is a TOOL identity —
    a snapshot is evidence, never an approval. An immutable revision that
    suddenly hashes differently is refused, not overwritten: same revision
    must mean same bytes."""
    _require_internal_token(x_service_token)
    issues: list[str] = []
    revision = body.get("immutableRevision")
    if not isinstance(revision, str) or not revision.strip():
        issues.append("immutableRevision:required")
    weights = _digest_field(issues, body, "weightsDigest")
    for field in ("tokenizerDigest", "configDigest", "modelCardDigest", "licenseTextDigest"):
        _digest_field(issues, body, field)
    _digest_field(issues, body, "acceptableUsePolicyDigest", required=False)
    captured_by = body.get("capturedBy")
    if not isinstance(captured_by, str) or not captured_by.strip():
        issues.append("capturedBy:required")
    manifest = body.get("fileManifest")
    if not isinstance(manifest, list) or not manifest:
        issues.append("fileManifest:required")
    else:
        for i, entry in enumerate(manifest):
            if not isinstance(entry, dict):
                issues.append(f"fileManifest[{i}]:invalid")
                continue
            if not isinstance(entry.get("path"), str) or not entry["path"].strip():
                issues.append(f"fileManifest[{i}].path:required")
            sha = entry.get("sha256")
            if not isinstance(sha, str) or not re.match(r"^[0-9a-f]{64}$", sha):
                issues.append(f"fileManifest[{i}].sha256:invalid")
            size = entry.get("byteSize")
            if not isinstance(size, int) or isinstance(size, bool) or size < 0:
                issues.append(f"fileManifest[{i}].byteSize:invalid")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "snapshot_rejected", "issues": issues}
        )
    session = _session()
    try:
        candidate = session.execute(
            text("SELECT id FROM base_model_registry WHERE id = :bid"),
            {"bid": base_model_id},
        ).first()
        if candidate is None:
            raise HTTPException(status_code=404, detail="unknown base model")
        existing = session.execute(
            text(
                """SELECT weights_digest FROM base_model_snapshots
                   WHERE candidate_id = :bid AND immutable_revision = :rev"""
            ),
            {"bid": base_model_id, "rev": revision},
        ).all()
        mismatches = sorted({r[0] for r in existing if r[0] != weights})
        if mismatches:
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "snapshot_rejected",
                    "issues": [
                        f"weights-digest-mismatch-for-revision:{revision}:existing:{d}"
                        for d in mismatches
                    ],
                },
            )
        row = session.execute(
            text(
                """INSERT INTO base_model_snapshots
                    (candidate_id, immutable_revision, weights_digest,
                     tokenizer_digest, config_digest, model_card_digest,
                     license_text_digest, aup_digest, file_manifest, captured_by)
                   VALUES (:bid, :rev, :weights, :tokenizer, :config, :card,
                           :license, :aup, CAST(:manifest AS jsonb), :by)
                   RETURNING id"""
            ),
            {
                "bid": base_model_id,
                "rev": revision,
                "weights": weights,
                "tokenizer": body["tokenizerDigest"],
                "config": body["configDigest"],
                "card": body["modelCardDigest"],
                "license": body["licenseTextDigest"],
                "aup": body.get("acceptableUsePolicyDigest"),
                "manifest": json.dumps(manifest),
                "by": captured_by,
            },
        ).first()
        session.commit()
        return {"captured": True, "snapshotId": str(row[0])}
    except IntegrityError:
        session.rollback()
        # Same bytes already captured — snapshots are insert-only evidence.
        raise HTTPException(
            status_code=409,
            detail={
                "error": "snapshot_rejected",
                "issues": [f"snapshot-already-recorded:{weights}"],
            },
        ) from None
    finally:
        session.close()


# ── Typed terms ──────────────────────────────────────────────────────


@router.post("/internal/model-program/base-models/{base_model_id}/terms")
def record_terms(
    base_model_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Capture/upsert typed terms on the registry row. Every tri-state
    field DEFAULTS to `unverified`; an absent field can never come out
    `allowed` (nothing upgrades silently), and upgrading any field records
    the reviewing human. `unverified` blocks exactly like `prohibited`."""
    _require_internal_token(x_service_token)
    actor = _actor(body)
    issues: list[str] = []
    snapshot_id = body.get("snapshotId")
    if not isinstance(snapshot_id, str) or not snapshot_id.strip():
        issues.append("snapshotId:required")
    license_id = body.get("licenseIdentifier")
    if not isinstance(license_id, str) or not license_id.strip():
        issues.append("licenseIdentifier:required")
    license_digest = _digest_field(issues, body, "licenseTextDigest")
    states: dict[str, str] = {}
    for field in _TERM_FIELDS:
        value = body.get(field, "unverified")
        if value not in TERM_STATES:
            issues.append(f"{field}:unknown-term-state:{value}")
        else:
            states[field] = value
    lists: dict[str, list[str]] = {}
    for field in _TERM_LIST_FIELDS:
        value = body.get(field, [])
        if not isinstance(value, list) or any(not isinstance(v, str) for v in value):
            issues.append(f"{field}:must-be-string-list")
        else:
            lists[field] = value
    agreement = body.get("agreementReference")
    if agreement is not None and (not isinstance(agreement, str) or not agreement.strip()):
        issues.append("agreementReference:invalid")
    if issues:
        raise HTTPException(status_code=422, detail={"error": "terms_rejected", "issues": issues})
    session = _session()
    try:
        _candidate_row(session, base_model_id)
        snapshot = _snapshot_row(session, base_model_id, snapshot_id)
        db_issues: list[str] = []
        if snapshot is None:
            db_issues.append(f"snapshotId:unknown-snapshot-for-candidate:{snapshot_id}")
        elif snapshot["license_text_digest"] != license_digest:
            # Terms are verified against the CAPTURED license text, or not
            # verified at all.
            db_issues.append("licenseTextDigest:does-not-match-snapshot")
        if db_issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "terms_rejected", "issues": db_issues}
            )
        terms_typed: dict[str, Any] = {
            "candidateId": base_model_id,
            "snapshotId": snapshot_id,
            "licenseIdentifier": license_id,
            "licenseTextDigest": license_digest,
            **states,
            **lists,
        }
        if agreement is not None:
            terms_typed["agreementReference"] = agreement
        if any(state != "unverified" for state in states.values()):
            # A verified field exists only as a recorded human review.
            terms_typed["reviewedBy"] = actor
            terms_typed["reviewedAt"] = (
                datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")
            )
        session.execute(
            text(
                """UPDATE base_model_registry
                   SET terms_typed = CAST(:terms AS jsonb),
                       license_text_digest = :license_digest, updated_at = now()
                   WHERE id = :bid"""
            ),
            {
                "bid": base_model_id,
                "terms": json.dumps(terms_typed),
                "license_digest": license_digest,
            },
        )
        session.commit()
        return {
            "recorded": True,
            "baseModelId": base_model_id,
            "termsDigest": _digest_of(terms_typed),
        }
    finally:
        session.close()


# ── Security reviews ─────────────────────────────────────────────────


@router.post("/internal/model-program/base-models/{base_model_id}/security-review")
def record_security_review(
    base_model_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Insert-only security review of one snapshot. A model that requires
    trust_remote_code without a completed remote-code review cannot even be
    RECORDED as reviewed — the absence of the review is the finding."""
    _require_internal_token(x_service_token)
    actor = _actor(body)
    issues: list[str] = []
    snapshot_id = body.get("snapshotId")
    if not isinstance(snapshot_id, str) or not snapshot_id.strip():
        issues.append("snapshotId:required")
    trust_remote = body.get("trustRemoteCodeRequired", False)
    if not isinstance(trust_remote, bool):
        issues.append("trustRemoteCodeRequired:must-be-boolean")
        trust_remote = True  # fail closed while listing the rest
    remote_review = body.get("remoteCodeReview")
    if trust_remote:
        if not isinstance(remote_review, dict):
            issues.append("remoteCodeReview:required-when-trust-remote-code")
        else:
            for field in ("codeRevision", "staticReviewRef", "runtimeReviewRef"):
                if not isinstance(remote_review.get(field), str) or not str(
                    remote_review.get(field)
                ).strip():
                    issues.append(f"remoteCodeReview.{field}:required")
            if not isinstance(remote_review.get("vendored"), bool):
                issues.append("remoteCodeReview.vendored:required")
    if body.get("weightFormat") not in WEIGHT_FORMATS:
        issues.append(f"weightFormat:unknown:{body.get('weightFormat')}")
    if body.get("malwareScanStatus") not in ("clean", "findings"):
        issues.append(f"malwareScanStatus:unknown:{body.get('malwareScanStatus')}")
    findings = body.get("findings", [])
    if not isinstance(findings, list) or any(not isinstance(f, str) for f in findings):
        issues.append("findings:must-be-string-list")
    if body.get("malwareScanStatus") == "findings" and not findings:
        issues.append("findings:required-when-scan-found-findings")
    if body.get("verdict") not in SECURITY_REVIEW_VERDICTS:
        issues.append(f"verdict:unknown:{body.get('verdict')}")
    _digest_field(issues, body, "reportDigest")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "security_review_rejected", "issues": issues}
        )
    session = _session()
    try:
        _candidate_row(session, base_model_id)
        if _snapshot_row(session, base_model_id, snapshot_id) is None:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "security_review_rejected",
                    "issues": [f"snapshotId:unknown-snapshot-for-candidate:{snapshot_id}"],
                },
            )
        row = session.execute(
            text(
                """INSERT INTO base_model_security_reviews
                    (candidate_id, snapshot_id, trust_remote_code_required,
                     remote_code_review, weight_format, malware_scan_status,
                     findings, verdict, reviewed_by, report_digest)
                   VALUES (:bid, :sid, :trust, CAST(:review AS jsonb), :format,
                           :scan, CAST(:findings AS jsonb), :verdict, :actor, :digest)
                   RETURNING id"""
            ),
            {
                "bid": base_model_id,
                "sid": snapshot_id,
                "trust": trust_remote,
                "review": json.dumps(remote_review) if remote_review is not None else None,
                "format": body["weightFormat"],
                "scan": body["malwareScanStatus"],
                "findings": json.dumps(findings),
                "verdict": body["verdict"],
                "actor": actor,
                "digest": body["reportDigest"],
            },
        ).first()
        session.commit()
        return {"recorded": True, "reviewId": str(row[0]), "verdict": body["verdict"]}
    finally:
        session.close()


# ── Compatibility reports ────────────────────────────────────────────


@router.post("/internal/model-program/base-models/{base_model_id}/compatibility-report")
def record_compatibility_report(
    base_model_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    _require_internal_token(x_service_token)
    _actor(body)
    issues: list[str] = []
    snapshot_id = body.get("snapshotId")
    if not isinstance(snapshot_id, str) or not snapshot_id.strip():
        issues.append("snapshotId:required")
    if body.get("architectureFamily") not in ARCHITECTURE_FAMILIES:
        # No generic adapter exists by design; unknown families fail closed.
        issues.append(f"architectureFamily:unknown:{body.get('architectureFamily')}")
    if not isinstance(body.get("report"), dict) or not body.get("report"):
        issues.append("report:required")
    if body.get("verdict") not in ("pass", "fail"):
        issues.append(f"verdict:unknown:{body.get('verdict')}")
    _digest_field(issues, body, "reportDigest")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "compatibility_report_rejected", "issues": issues}
        )
    session = _session()
    try:
        _candidate_row(session, base_model_id)
        if _snapshot_row(session, base_model_id, snapshot_id) is None:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "compatibility_report_rejected",
                    "issues": [f"snapshotId:unknown-snapshot-for-candidate:{snapshot_id}"],
                },
            )
        row = session.execute(
            text(
                """INSERT INTO base_model_compatibility_reports
                    (candidate_id, snapshot_id, architecture_family, report,
                     verdict, report_digest)
                   VALUES (:bid, :sid, :family, CAST(:report AS jsonb),
                           :verdict, :digest)
                   RETURNING id"""
            ),
            {
                "bid": base_model_id,
                "sid": snapshot_id,
                "family": body["architectureFamily"],
                "report": json.dumps(body["report"]),
                "verdict": body["verdict"],
                "digest": body["reportDigest"],
            },
        ).first()
        session.commit()
        return {"recorded": True, "reportId": str(row[0]), "verdict": body["verdict"]}
    finally:
        session.close()


# ── Decision v2 (extended vocabulary, digest-bound, insert-only) ─────


@router.post("/internal/model-program/base-models/{base_model_id}/decision-v2")
def decide_base_model_v2(
    base_model_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """A dated human decision over exactly what the decider SAW. Insert-only
    history + derived registry status. `approved` demands verified-allowed
    commercial/derivative terms, a passing security review and compatibility
    report bound by digest, a distinct second approver (also a DB CHECK) and
    an expiry date. `revoked` is allowed at ANY time — including after
    approval — and flags every campaign referencing this base."""
    _require_internal_token(x_service_token)
    actor = _actor(body)
    decision = body.get("decision")
    if decision not in BASE_MODEL_DECISIONS:
        raise HTTPException(
            status_code=422,
            detail={"error": "decision_rejected", "issues": [f"decision:unknown:{decision}"]},
        )
    issues: list[str] = []
    reason = body.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        issues.append("reason:required")
    weights_seen = _digest_field(issues, body, "snapshotWeightsDigestSeen")
    terms_seen = _digest_field(issues, body, "termsDigestSeen")
    security_seen = _digest_field(
        issues, body, "securityReviewDigestSeen", required=decision == "approved"
    )
    compat_seen = _digest_field(
        issues, body, "compatibilityReportDigestSeen", required=decision == "approved"
    )
    eval_seen = _digest_field(issues, body, "evaluationReportDigestSeen", required=False)
    second: str | None = None
    expires: str | None = None
    if decision == "approved":
        second = _uuid_field(issues, body, "secondApprover")
        expires = body.get("approvalExpiresOn")
        if not isinstance(expires, str) or not _DATE_RE.match(expires):
            issues.append("approvalExpiresOn:required-for-approval")
            expires = None
        if second is not None and second == actor:
            issues.append("two-person-rule:second-approver-must-differ-from-decider")
    if issues:
        raise HTTPException(status_code=422, detail={"error": "decision_rejected", "issues": issues})
    session = _session()
    try:
        candidate = _candidate_row(session, base_model_id)
        from_state = candidate["status"]
        terms_typed = candidate["terms_typed"]
        snapshot_match = session.execute(
            text(
                """SELECT 1 FROM base_model_snapshots
                   WHERE candidate_id = :bid AND weights_digest = :digest LIMIT 1"""
            ),
            {"bid": base_model_id, "digest": weights_seen},
        ).first()
        if snapshot_match is None:
            issues.append(f"snapshotWeightsDigestSeen:no-matching-snapshot:{weights_seen}")
        if not isinstance(terms_typed, dict) or not terms_typed:
            issues.append("terms:not-captured")
        elif _digest_of(terms_typed) != terms_seen:
            issues.append("termsDigestSeen:does-not-match-recorded-terms")
        if decision == "approved":
            if isinstance(terms_typed, dict):
                for field, code in (
                    ("commercialUse", "terms_commercial_use_not_allowed"),
                    ("derivativeModels", "terms_derivatives_not_allowed"),
                ):
                    state = terms_typed.get(field, "unverified")
                    if state != "allowed":
                        # unverified blocks exactly like prohibited.
                        issues.append(f"{code}:{field}:{state}")
            review = session.execute(
                text(
                    """SELECT verdict FROM base_model_security_reviews
                       WHERE candidate_id = :bid AND report_digest = :digest
                       ORDER BY reviewed_at DESC LIMIT 1"""
                ),
                {"bid": base_model_id, "digest": security_seen},
            ).first()
            if review is None:
                issues.append(
                    f"securityReviewDigestSeen:no-matching-review:{security_seen}"
                )
            elif review[0] != "pass":
                issues.append(f"security-review-verdict-not-pass:{review[0]}")
            compat = session.execute(
                text(
                    """SELECT verdict FROM base_model_compatibility_reports
                       WHERE candidate_id = :bid AND report_digest = :digest
                       ORDER BY generated_at DESC LIMIT 1"""
                ),
                {"bid": base_model_id, "digest": compat_seen},
            ).first()
            if compat is None:
                issues.append(
                    f"compatibilityReportDigestSeen:no-matching-report:{compat_seen}"
                )
            elif compat[0] != "pass":
                issues.append(f"compatibility-report-verdict-not-pass:{compat[0]}")
            created_by = str(candidate["created_by"])
            if actor == created_by:
                issues.append("two-person-rule:decider-must-differ-from-registrar")
            if second == created_by:
                issues.append("two-person-rule:second-approver-must-differ-from-registrar")
        if issues:
            session.rollback()
            raise HTTPException(
                status_code=422, detail={"error": "decision_rejected", "issues": issues}
            )
        to_state = _DECISION_STATUS[decision]
        row = session.execute(
            text(
                """INSERT INTO base_model_decision_history
                    (candidate_id, decision, decided_by, second_approver,
                     approval_expires_on, snapshot_weights_digest_seen,
                     terms_digest_seen, security_review_digest_seen,
                     compatibility_report_digest_seen,
                     evaluation_report_digest_seen, reason)
                   VALUES (:bid, :decision, :actor, :second,
                           CAST(:expires AS date), :weights, :terms,
                           :security, :compat, :eval, :reason)
                   RETURNING id"""
            ),
            {
                "bid": base_model_id,
                "decision": decision,
                "actor": actor,
                "second": second,
                "expires": expires,
                "weights": weights_seen,
                "terms": terms_seen,
                "security": security_seen,
                "compat": compat_seen,
                "eval": eval_seen,
                "reason": reason,
            },
        ).first()
        decision_id = str(row[0])
        set_clauses = ["status = :status", "updated_at = now()"]
        params: dict[str, Any] = {"bid": base_model_id, "status": to_state}
        if decision == "approved":
            set_clauses.append("approval_expires_on = CAST(:expires AS date)")
            params["expires"] = expires
        if decision == "rejected":
            set_clauses.append("rejection_reason = :reason")
            params["reason"] = reason
        if decision == "revoked":
            set_clauses.append("revoked_at = now()")
            set_clauses.append("revoked_by = CAST(:actor AS uuid)")
            set_clauses.append("revoke_reason = :reason")
            params["actor"] = actor
            params["reason"] = reason
        session.execute(
            text(
                "UPDATE base_model_registry SET "  # noqa: S608 — clauses are literals above
                + ", ".join(set_clauses)
                + " WHERE id = :bid"
            ),
            params,
        )
        _record_base_model_event(
            session,
            base_model_id,
            from_state,
            to_state,
            f"user:{actor}",
            reason,
            {"decisionId": decision_id, "decision": decision},
        )
        flagged: list[str] = []
        if decision == "revoked":
            # Downstream flag: every campaign referencing this base gets an
            # event row — the record consumers of those campaigns read.
            campaigns = session.execute(
                text("SELECT id, status FROM training_campaigns WHERE base_model_id = :bid"),
                {"bid": base_model_id},
            ).all()
            for campaign_id, campaign_status in campaigns:
                session.execute(
                    text(
                        """INSERT INTO training_campaign_events
                            (campaign_id, from_status, to_status, actor, reason, details)
                           VALUES (:cid, :status, :status, :actor, :reason,
                                   CAST(:details AS jsonb))"""
                    ),
                    {
                        "cid": str(campaign_id),
                        "status": campaign_status,
                        "actor": f"user:{actor}",
                        "reason": f"base-model-revoked: {reason}",
                        "details": json.dumps(
                            {
                                "flag": "base_model_revoked",
                                "baseModelId": base_model_id,
                                "decisionId": decision_id,
                            }
                        ),
                    },
                )
                flagged.append(str(campaign_id))
        session.commit()
        result: dict[str, Any] = {
            "decided": True,
            "baseModelId": base_model_id,
            "decision": decision,
            "status": to_state,
            "decisionId": decision_id,
        }
        if decision == "revoked":
            result["flaggedCampaignIds"] = flagged
        return result
    except IntegrityError as exc:
        session.rollback()
        # The two-person CHECKs live in the database too.
        raise HTTPException(
            status_code=409, detail={"error": "decision_conflict", "reason": str(exc.orig)}
        ) from None
    finally:
        session.close()


# ── Bake-offs ────────────────────────────────────────────────────────


@router.post("/internal/model-program/bakeoffs")
def create_bakeoff(
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    _require_internal_token(x_service_token)
    actor = _actor(body)
    issues: list[str] = []
    if body.get("stage") not in BAKEOFF_STAGES:
        issues.append(f"stage:unknown:{body.get('stage')}")
    if not isinstance(body.get("suiteVersion"), str) or not str(body.get("suiteVersion")).strip():
        issues.append("suiteVersion:required")
    _digest_field(issues, body, "corpusDigest")
    if body.get("recipeId") not in TRAINING_RECIPE_IDS:
        issues.append(f"recipeId:unknown:{body.get('recipeId')}")
    if not isinstance(body.get("recipeVersion"), str) or not str(
        body.get("recipeVersion")
    ).strip():
        issues.append("recipeVersion:required")
    if body.get("gpuProfileId") not in GPU_PROFILE_IDS:
        issues.append(f"gpuProfileId:unknown:{body.get('gpuProfileId')}")
    candidate_ids = body.get("candidateIds")
    if not isinstance(candidate_ids, list) or not candidate_ids:
        issues.append("candidateIds:required")
    if issues:
        raise HTTPException(status_code=422, detail={"error": "bakeoff_rejected", "issues": issues})
    session = _session()
    try:
        for cid in candidate_ids:
            known = session.execute(
                text("SELECT 1 FROM base_model_registry WHERE id = :cid"), {"cid": str(cid)}
            ).first()
            if known is None:
                issues.append(f"candidateIds:unknown-candidate:{cid}")
        if issues:
            session.rollback()
            raise HTTPException(
                status_code=422, detail={"error": "bakeoff_rejected", "issues": issues}
            )
        row = session.execute(
            text(
                """INSERT INTO candidate_bakeoffs
                    (stage, status, suite_version, corpus_digest, recipe_id,
                     recipe_version, gpu_profile_id, candidate_ids, created_by)
                   VALUES (:stage, 'draft', :suite, :corpus, :recipe,
                           :recipe_version, :gpu, CAST(:candidates AS jsonb), :actor)
                   RETURNING bakeoff_id"""
            ),
            {
                "stage": body["stage"],
                "suite": body["suiteVersion"],
                "corpus": body["corpusDigest"],
                "recipe": body["recipeId"],
                "recipe_version": body["recipeVersion"],
                "gpu": body["gpuProfileId"],
                "candidates": json.dumps([str(c) for c in candidate_ids]),
                "actor": actor,
            },
        ).first()
        session.commit()
        return {"created": True, "bakeoffId": str(row[0]), "status": "draft"}
    finally:
        session.close()


def _bakeoff_row(session: Any, bakeoff_id: str, for_update: bool = False) -> Any:
    suffix = " FOR UPDATE" if for_update else ""
    row = session.execute(
        text(
            "SELECT bakeoff_id, stage, status, candidate_ids, hard_gate_results "
            "FROM candidate_bakeoffs WHERE bakeoff_id = :bid" + suffix
        ),
        {"bid": bakeoff_id},
    ).mappings().first()
    if row is None:
        raise HTTPException(status_code=404, detail="unknown bakeoff")
    return row


@router.post("/internal/model-program/bakeoffs/{bakeoff_id}/gate-results")
def append_gate_results(
    bakeoff_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Append hard-gate rows. `did_not_run` DISQUALIFIES exactly like
    `fail` — reads derive disqualification from these rows. A (candidate,
    gate) pair is recorded once; corrections are a new bake-off."""
    _require_internal_token(x_service_token)
    _actor(body)
    issues: list[str] = []
    results = body.get("results")
    validated: list[dict[str, Any]] = []
    if not isinstance(results, list) or not results:
        issues.append("results:required")
        results = []
    for i, entry in enumerate(results):
        if not isinstance(entry, dict):
            issues.append(f"results[{i}]:invalid")
            continue
        if entry.get("gate") not in BAKEOFF_HARD_GATES:
            issues.append(f"results[{i}].gate:unknown:{entry.get('gate')}")
        if entry.get("result") not in HARD_GATE_RESULTS:
            issues.append(f"results[{i}].result:unknown:{entry.get('result')}")
        cid = entry.get("candidateId")
        if not isinstance(cid, str) or not cid.strip():
            issues.append(f"results[{i}].candidateId:required")
        measured = entry.get("measured")
        if measured is not None and not isinstance(measured, str):
            issues.append(f"results[{i}].measured:must-be-string")
        row = {"candidateId": cid, "gate": entry.get("gate"), "result": entry.get("result")}
        if measured is not None:
            row["measured"] = measured
        validated.append(row)
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "gate_results_rejected", "issues": issues}
        )
    session = _session()
    try:
        bakeoff = _bakeoff_row(session, bakeoff_id, for_update=True)
        db_issues: list[str] = []
        if bakeoff["status"] in ("completed", "cancelled"):
            db_issues.append(f"bakeoff-closed:{bakeoff['status']}")
        candidate_ids = set(bakeoff["candidate_ids"] or [])
        existing = list(bakeoff["hard_gate_results"] or [])
        seen_pairs = {(r.get("candidateId"), r.get("gate")) for r in existing}
        for row in validated:
            if row["candidateId"] not in candidate_ids:
                db_issues.append(f"candidate-not-in-bakeoff:{row['candidateId']}")
            pair = (row["candidateId"], row["gate"])
            if pair in seen_pairs:
                db_issues.append(f"gate-already-recorded:{row['candidateId']}:{row['gate']}")
            seen_pairs.add(pair)
        if db_issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "gate_results_rejected", "issues": db_issues}
            )
        session.execute(
            text(
                """UPDATE candidate_bakeoffs
                   SET hard_gate_results = CAST(:results AS jsonb),
                       status = CASE WHEN status = 'draft' THEN 'running' ELSE status END,
                       started_at = COALESCE(started_at, now()), updated_at = now()
                   WHERE bakeoff_id = :bid"""
            ),
            {"bid": bakeoff_id, "results": json.dumps(existing + validated)},
        )
        session.commit()
        disqualified = disqualified_candidates(existing + validated)
        return {
            "recorded": True,
            "bakeoffId": bakeoff_id,
            "disqualified": [
                {"candidateId": cid, "gates": gates} for cid, gates in sorted(disqualified.items())
            ],
        }
    finally:
        session.close()


@router.post("/internal/model-program/bakeoffs/{bakeoff_id}/comparison-report")
def record_comparison_report(
    bakeoff_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Insert the comparison report. A disqualified candidate appears ONLY
    in the report's disqualified rows — a report carrying dimension scores
    for a gate-disqualified candidate is REFUSED, so no aggregate can hide
    a gate failure."""
    _require_internal_token(x_service_token)
    _actor(body)
    issues: list[str] = []
    report = body.get("report")
    if not isinstance(report, dict) or not isinstance(report.get("dimensions"), list):
        issues.append("report.dimensions:required")
    _digest_field(issues, body, "reportDigest")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "comparison_rejected", "issues": issues}
        )
    session = _session()
    try:
        bakeoff = _bakeoff_row(session, bakeoff_id, for_update=True)
        candidate_ids = set(bakeoff["candidate_ids"] or [])
        disqualified = disqualified_candidates(bakeoff["hard_gate_results"])
        db_issues: list[str] = []
        for d, dimension in enumerate(report["dimensions"]):
            if not isinstance(dimension, dict) or not isinstance(
                dimension.get("perCandidate"), list
            ):
                db_issues.append(f"report.dimensions[{d}]:invalid")
                continue
            name = dimension.get("name")
            for entry in dimension["perCandidate"]:
                if not isinstance(entry, dict):
                    db_issues.append(f"report.dimensions[{d}].perCandidate:invalid-entry")
                    continue
                cid = str(entry.get("candidateId"))
                if cid not in candidate_ids:
                    db_issues.append(f"unknown-candidate-in-report:{cid}")
                if cid in disqualified:
                    db_issues.append(
                        f"disqualified-candidate-has-scores:{cid}:{name}"
                    )
                score = entry.get("score")
                if not isinstance(score, (int, float)) or isinstance(score, bool):
                    # Absent is absent — an entry without a measured score is
                    # malformed, never zero.
                    db_issues.append(
                        f"report.dimensions[{d}].perCandidate:score-missing:{cid}"
                    )
        reported_disqualified = {
            str(d.get("candidateId"))
            for d in report.get("disqualified", [])
            if isinstance(d, dict)
        }
        for cid in sorted(set(disqualified) - reported_disqualified):
            db_issues.append(f"disqualified-candidate-missing-from-report:{cid}")
        if db_issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "comparison_rejected", "issues": db_issues}
            )
        row = session.execute(
            text(
                """INSERT INTO bakeoff_comparison_reports (bakeoff_id, report, report_digest)
                   VALUES (:bid, CAST(:report AS jsonb), :digest)
                   RETURNING id"""
            ),
            {"bid": bakeoff_id, "report": json.dumps(report), "digest": body["reportDigest"]},
        ).first()
        session.execute(
            text(
                """UPDATE candidate_bakeoffs
                   SET status = 'completed', completed_at = COALESCE(completed_at, now()),
                       updated_at = now()
                   WHERE bakeoff_id = :bid"""
            ),
            {"bid": bakeoff_id},
        )
        session.commit()
        return {"recorded": True, "reportId": str(row[0]), "reportDigest": body["reportDigest"]}
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "error": "comparison_rejected",
                "issues": [f"report-digest-already-recorded:{body.get('reportDigest')}"],
            },
        ) from None
    finally:
        session.close()


@router.post("/internal/model-program/bakeoffs/{bakeoff_id}/selection")
def record_selection(
    bakeoff_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """The human model selection: binds the comparison-report digest the
    deciders saw, requires a distinct second human (also a DB CHECK), and
    can never select a gate-disqualified candidate."""
    _require_internal_token(x_service_token)
    actor = _actor(body)
    issues: list[str] = []
    report_seen = _digest_field(issues, body, "comparisonReportDigest")
    selected = body.get("selectedCandidateId")
    if not isinstance(selected, str) or not selected.strip():
        issues.append("selectedCandidateId:required")
    second = _uuid_field(issues, body, "secondApprover")
    if second is not None and second == actor:
        issues.append("two-person-rule:selected-by-must-differ-from-second-approver")
    if not isinstance(body.get("rationaleRef"), str) or not str(body.get("rationaleRef")).strip():
        issues.append("rationaleRef:required")
    rejected = body.get("rejectedCandidates", [])
    if not isinstance(rejected, list):
        issues.append("rejectedCandidates:must-be-list")
        rejected = []
    else:
        for i, entry in enumerate(rejected):
            if not isinstance(entry, dict) or not entry.get("candidateId") or not entry.get(
                "reason"
            ):
                issues.append(f"rejectedCandidates[{i}]:candidateId-and-reason-required")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "selection_rejected", "issues": issues}
        )
    session = _session()
    try:
        bakeoff = _bakeoff_row(session, bakeoff_id, for_update=True)
        db_issues: list[str] = []
        report = session.execute(
            text(
                """SELECT 1 FROM bakeoff_comparison_reports
                   WHERE bakeoff_id = :bid AND report_digest = :digest LIMIT 1"""
            ),
            {"bid": bakeoff_id, "digest": report_seen},
        ).first()
        if report is None:
            db_issues.append(f"comparisonReportDigest:no-matching-report:{report_seen}")
        candidate_ids = set(bakeoff["candidate_ids"] or [])
        if selected not in candidate_ids:
            db_issues.append(f"selectedCandidateId:not-in-bakeoff:{selected}")
        disqualified = disqualified_candidates(bakeoff["hard_gate_results"])
        if selected in disqualified:
            gates = ",".join(sorted(g["gate"] for g in disqualified[selected]))
            db_issues.append(f"selectedCandidateId:disqualified:{selected}:{gates}")
        if db_issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "selection_rejected", "issues": db_issues}
            )
        row = session.execute(
            text(
                """INSERT INTO model_selection_decisions
                    (bakeoff_id, comparison_report_digest, recommended_candidate_id,
                     selected_candidate_id, selected_by, second_approver,
                     rationale_ref, rejected_candidates)
                   VALUES (:bid, :digest, :recommended, :selected, :actor,
                           :second, :rationale, CAST(:rejected AS jsonb))
                   RETURNING id"""
            ),
            {
                "bid": bakeoff_id,
                "digest": report_seen,
                "recommended": body.get("recommendedCandidateId"),
                "selected": selected,
                "actor": actor,
                "second": second,
                "rationale": body["rationaleRef"],
                "rejected": json.dumps(rejected),
            },
        ).first()
        session.commit()
        return {"decided": True, "decisionId": str(row[0]), "selectedCandidateId": selected}
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409, detail={"error": "selection_conflict", "reason": str(exc.orig)}
        ) from None
    finally:
        session.close()


@router.get("/model-program/bakeoffs")
def list_bakeoffs() -> dict[str, Any]:
    session = _session()
    try:
        rows = session.execute(
            text(
                """SELECT bakeoff_id, stage, status, suite_version, recipe_id,
                          recipe_version, gpu_profile_id, candidate_ids,
                          started_at, completed_at, created_at
                   FROM candidate_bakeoffs ORDER BY created_at DESC"""
            )
        ).mappings().all()
        return {"bakeoffs": [dict(r) for r in rows]}
    finally:
        session.close()


@router.get("/model-program/bakeoffs/{bakeoff_id}")
def get_bakeoff(bakeoff_id: str) -> dict[str, Any]:
    session = _session()
    try:
        bakeoff = session.execute(
            text("SELECT * FROM candidate_bakeoffs WHERE bakeoff_id = :bid"),
            {"bid": bakeoff_id},
        ).mappings().first()
        if bakeoff is None:
            raise HTTPException(status_code=404, detail="unknown bakeoff")
        disqualified = disqualified_candidates(bakeoff["hard_gate_results"])
        reports = session.execute(
            text(
                """SELECT id, report_digest, generated_at
                   FROM bakeoff_comparison_reports WHERE bakeoff_id = :bid
                   ORDER BY generated_at"""
            ),
            {"bid": bakeoff_id},
        ).mappings().all()
        selections = session.execute(
            text(
                """SELECT id, comparison_report_digest, selected_candidate_id,
                          selected_by, second_approver, decided_at, rationale_ref
                   FROM model_selection_decisions WHERE bakeoff_id = :bid
                   ORDER BY decided_at"""
            ),
            {"bid": bakeoff_id},
        ).mappings().all()
        return {
            "bakeoff": dict(bakeoff),
            "disqualified": [
                {"candidateId": cid, "gates": gates}
                for cid, gates in sorted(disqualified.items())
            ],
            "comparisonReports": [dict(r) for r in reports],
            "selections": [dict(s) for s in selections],
        }
    finally:
        session.close()


# ── AIVO artifacts ───────────────────────────────────────────────────


@router.post("/internal/model-program/artifacts")
def register_artifact(
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Register an AIVO EduCore artifact. The name is EARNED: the lineage
    must validate complete (fail-closed, every blocker listed) — unknown
    lineage is not registrable, let alone deployable."""
    _require_internal_token(x_service_token)
    actor = _actor(body)
    issues: list[str] = []
    family = body.get("familyMember")
    if family not in AIVO_MODEL_FAMILY:
        issues.append(f"familyMember:unknown:{family}")
    if not isinstance(body.get("modelVersion"), str) or not str(body.get("modelVersion")).strip():
        issues.append("modelVersion:required")
    kind = body.get("artifactKind")
    if kind not in ARTIFACT_KINDS:
        issues.append(f"artifactKind:unknown:{kind}")
    artifact_digest = _digest_field(issues, body, "artifactDigest")
    _digest_field(issues, body, "bundleDigest")
    _digest_field(issues, body, "tokenizerDigest")
    _digest_field(issues, body, "modelCardDigest")
    adapter = _digest_field(issues, body, "adapterDigest", required=kind == "base_plus_adapter")
    if kind is not None and kind != "base_plus_adapter" and adapter is not None:
        issues.append("adapterDigest:present-only-for-base_plus_adapter")
    _digest_field(issues, body, "sbomDigest", required=False)
    storage_uri = body.get("storageUri")
    if not isinstance(storage_uri, str) or "://" not in storage_uri:
        issues.append("storageUri:must-be-object-storage-uri")
    size = body.get("sizeBytes")
    if not isinstance(size, int) or isinstance(size, bool) or size < 0:
        issues.append("sizeBytes:required")
    quantization = body.get("quantization")
    if quantization is not None:
        if not isinstance(quantization, dict):
            issues.append("quantization:invalid")
        else:
            if not isinstance(quantization.get("method"), str):
                issues.append("quantization.method:required")
            if not isinstance(quantization.get("bits"), int):
                issues.append("quantization.bits:required")
            _digest_field(issues, quantization, "reportDigest")
    lineage = body.get("lineage")
    if not isinstance(lineage, dict) or not lineage:
        issues.append("lineage:required")
    else:
        issues.extend(validate_aivo_model_lineage(lineage))
        if artifact_digest is not None and lineage.get("artifactDigest") != artifact_digest:
            issues.append("artifactDigest:does-not-match-lineage")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "artifact_rejected", "issues": issues}
        )
    session = _session()
    try:
        row = session.execute(
            text(
                """INSERT INTO aivo_model_artifacts
                    (family_member, model_version, artifact_kind, artifact_digest,
                     bundle_digest, adapter_digest, tokenizer_digest, quantization,
                     lineage, model_card_digest, storage_uri, size_bytes,
                     sbom_digest, signature_ref, created_by)
                   VALUES (:family, :version, :kind, :digest, :bundle, :adapter,
                           :tokenizer, CAST(:quant AS jsonb), CAST(:lineage AS jsonb),
                           :card, :storage, :size, :sbom, :signature, :actor)
                   RETURNING artifact_id"""
            ),
            {
                "family": family,
                "version": body["modelVersion"],
                "kind": kind,
                "digest": artifact_digest,
                "bundle": body["bundleDigest"],
                "adapter": adapter,
                "tokenizer": body["tokenizerDigest"],
                "quant": json.dumps(quantization) if quantization is not None else None,
                "lineage": json.dumps(lineage),
                "card": body["modelCardDigest"],
                "storage": storage_uri,
                "size": size,
                "sbom": body.get("sbomDigest"),
                "signature": body.get("signatureRef"),
                "actor": actor,
            },
        ).first()
        session.commit()
        return {"registered": True, "artifactId": str(row[0]), "artifactDigest": artifact_digest}
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409, detail={"error": "artifact_conflict", "reason": str(exc.orig)}
        ) from None
    finally:
        session.close()


@router.get("/model-program/artifacts")
def list_artifacts() -> dict[str, Any]:
    session = _session()
    try:
        rows = session.execute(
            text(
                """SELECT artifact_id, family_member, model_version, artifact_kind,
                          artifact_digest, storage_uri, retirement_state,
                          registered_at
                   FROM aivo_model_artifacts ORDER BY registered_at DESC"""
            )
        ).mappings().all()
        return {"artifacts": [dict(r) for r in rows]}
    finally:
        session.close()


@router.get("/model-program/artifacts/{artifact_id}")
def get_artifact(artifact_id: str) -> dict[str, Any]:
    session = _session()
    try:
        row = session.execute(
            text("SELECT * FROM aivo_model_artifacts WHERE artifact_id = :aid"),
            {"aid": artifact_id},
        ).mappings().first()
        if row is None:
            raise HTTPException(status_code=404, detail="unknown artifact")
        return {"artifact": dict(row)}
    finally:
        session.close()


@router.post("/internal/model-program/artifacts/{artifact_id}/retire")
def retire_artifact(
    artifact_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Record retirement (retired | revoked) with reason + timestamp.
    Retirement is not a reinstatement path — `active` is refused."""
    _require_internal_token(x_service_token)
    _actor(body)
    issues: list[str] = []
    state = body.get("state")
    if state not in ARTIFACT_RETIREMENT_STATES or state == "active":
        issues.append(f"state:must-be-retired-or-revoked:{state}")
    reason = body.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        issues.append("reason:required")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "retirement_rejected", "issues": issues}
        )
    session = _session()
    try:
        row = session.execute(
            text(
                """SELECT retirement_state FROM aivo_model_artifacts
                   WHERE artifact_id = :aid FOR UPDATE"""
            ),
            {"aid": artifact_id},
        ).first()
        if row is None:
            raise HTTPException(status_code=404, detail="unknown artifact")
        if row[0] != "active":
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "retirement_rejected",
                    "issues": [f"artifact-already-{row[0]}"],
                },
            )
        session.execute(
            text(
                """UPDATE aivo_model_artifacts
                   SET retirement_state = :state, retirement_reason = :reason,
                       retired_at = now()
                   WHERE artifact_id = :aid"""
            ),
            {"aid": artifact_id, "state": state, "reason": reason},
        )
        session.commit()
        return {"retired": True, "artifactId": artifact_id, "state": state}
    finally:
        session.close()


# ── Deployment qualifications ────────────────────────────────────────


@router.post("/internal/model-program/qualifications")
def record_qualification(
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Per-artifact qualification. perTutorVerdicts must carry EXACTLY the
    14 tutor keys — a missing tutor is blocking, never neutral, and a 15th
    key is unknown vocabulary. The IEP Agent verdict is separate."""
    _require_internal_token(x_service_token)
    actor = _actor(body)
    issues: list[str] = []
    artifact_digest = _digest_field(issues, body, "artifactDigest")
    _digest_field(issues, body, "scorecardDigest")
    verdicts = body.get("perTutorVerdicts")
    if not isinstance(verdicts, dict):
        issues.append("perTutorVerdicts:required")
    else:
        for key in TUTOR_KEYS:
            if key not in verdicts:
                issues.append(f"perTutorVerdicts:missing-tutor:{key}")
        for key, value in verdicts.items():
            if key not in TUTOR_KEYS:
                issues.append(f"perTutorVerdicts:unknown-tutor:{key}")
            elif value not in EVAL_CATEGORY_VERDICTS:
                issues.append(f"perTutorVerdicts.{key}:unknown-verdict:{value}")
    if body.get("iepAgentVerdict") not in IEP_AGENT_VERDICTS:
        issues.append(f"iepAgentVerdict:unknown:{body.get('iepAgentVerdict')}")
    failures = body.get("hardGateFailures", [])
    if not isinstance(failures, list) or any(not isinstance(f, str) for f in failures):
        issues.append("hardGateFailures:must-be-string-list")
    if body.get("qualifiedStageCeiling") not in DEPLOYMENT_STAGES:
        issues.append(f"qualifiedStageCeiling:unknown:{body.get('qualifiedStageCeiling')}")
    second = body.get("secondApprover")
    if second is not None:
        second = _uuid_field(issues, body, "secondApprover")
        if second == actor:
            issues.append("two-person-rule:second-approver-must-differ-from-decider")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "qualification_rejected", "issues": issues}
        )
    session = _session()
    try:
        artifact = session.execute(
            text("SELECT 1 FROM aivo_model_artifacts WHERE artifact_digest = :digest LIMIT 1"),
            {"digest": artifact_digest},
        ).first()
        if artifact is None:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "qualification_rejected",
                    "issues": [f"artifactDigest:unknown-artifact:{artifact_digest}"],
                },
            )
        row = session.execute(
            text(
                """INSERT INTO deployment_qualifications
                    (artifact_digest, scorecard_digest, per_tutor_verdicts,
                     iep_agent_verdict, hard_gate_failures,
                     qualified_stage_ceiling, decided_by, second_approver)
                   VALUES (:digest, :scorecard, CAST(:verdicts AS jsonb),
                           :iep, CAST(:failures AS jsonb), :ceiling, :actor, :second)
                   RETURNING id"""
            ),
            {
                "digest": artifact_digest,
                "scorecard": body["scorecardDigest"],
                "verdicts": json.dumps(verdicts),
                "iep": body["iepAgentVerdict"],
                "failures": json.dumps(failures),
                "ceiling": body["qualifiedStageCeiling"],
                "actor": actor,
                "second": second,
            },
        ).first()
        session.commit()
        return {"recorded": True, "qualificationId": str(row[0])}
    except IntegrityError:
        session.rollback()
        # (artifact_digest, scorecard_digest) is insert-once evidence.
        raise HTTPException(
            status_code=409,
            detail={
                "error": "qualification_rejected",
                "issues": ["qualification-already-recorded-for-artifact-and-scorecard"],
            },
        ) from None
    finally:
        session.close()


@router.get("/model-program/qualifications")
def list_qualifications(artifactDigest: str | None = None) -> dict[str, Any]:
    session = _session()
    try:
        where = "WHERE artifact_digest = :digest" if artifactDigest else ""
        rows = session.execute(
            text(
                "SELECT id, artifact_digest, scorecard_digest, iep_agent_verdict, "  # noqa: S608
                "qualified_stage_ceiling, decided_by, second_approver, decided_at "
                f"FROM deployment_qualifications {where} ORDER BY decided_at DESC"
            ),
            {"digest": artifactDigest} if artifactDigest else {},
        ).mappings().all()
        return {"qualifications": [dict(r) for r in rows]}
    finally:
        session.close()


@router.get("/model-program/qualifications/{qualification_id}")
def get_qualification(qualification_id: str) -> dict[str, Any]:
    session = _session()
    try:
        row = session.execute(
            text("SELECT * FROM deployment_qualifications WHERE id = :qid"),
            {"qid": qualification_id},
        ).mappings().first()
        if row is None:
            raise HTTPException(status_code=404, detail="unknown qualification")
        return {"qualification": dict(row)}
    finally:
        session.close()


# ── Routing policies ─────────────────────────────────────────────────


@router.post("/internal/model-program/routing-policies")
def draft_routing_policy(
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Draft a versioned routing policy. The validator fails closed:
    sensitive/unknown predicate attributes are refused, IEP task classes can
    never name a specialist, every fallback chain ends deterministic."""
    _require_internal_token(x_service_token)
    actor = _actor(body)
    issues: list[str] = []
    version = body.get("policyVersion")
    if not isinstance(version, str) or not re.match(r"^RP-\d{1,8}$", version):
        issues.append(f"policyVersion:invalid-format:{version}")
    rules = body.get("rules")
    issues.extend(validate_model_routing_policy({"rules": rules}))
    if issues:
        raise HTTPException(status_code=422, detail={"error": "policy_rejected", "issues": issues})
    session = _session()
    try:
        row = session.execute(
            text(
                """INSERT INTO model_routing_policies
                    (policy_version, state, rules, drafted_by)
                   VALUES (:version, 'draft', CAST(:rules AS jsonb), :actor)
                   RETURNING id"""
            ),
            {"version": version, "rules": json.dumps(rules), "actor": actor},
        ).first()
        session.commit()
        return {"drafted": True, "policyId": str(row[0]), "policyVersion": version}
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "error": "policy_rejected",
                "issues": [f"policyVersion:already-exists:{version}"],
            },
        ) from None
    finally:
        session.close()


@router.post("/internal/model-program/routing-policies/{policy_version}/apply")
def apply_routing_policy(
    policy_version: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """draft → applied, superseding any prior applied policy in the same
    transaction. The stored rules are validated AGAIN — a draft that no
    longer passes (validator tightened since drafting) cannot apply."""
    _require_internal_token(x_service_token)
    actor = _actor(body)
    session = _session()
    try:
        row = session.execute(
            text(
                """SELECT id, state, rules FROM model_routing_policies
                   WHERE policy_version = :version FOR UPDATE"""
            ),
            {"version": policy_version},
        ).mappings().first()
        if row is None:
            raise HTTPException(status_code=404, detail="unknown routing policy")
        issues: list[str] = []
        if row["state"] != "draft":
            issues.append(f"policy-not-draft:{row['state']}")
        issues.extend(validate_model_routing_policy({"rules": row["rules"]}))
        if issues:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "apply_rejected", "issues": issues}
            )
        superseded = session.execute(
            text(
                """UPDATE model_routing_policies
                   SET state = 'superseded', superseded_at = now()
                   WHERE state = 'applied'
                   RETURNING policy_version"""
            )
        ).all()
        session.execute(
            text(
                """UPDATE model_routing_policies
                   SET state = 'applied', applied_by = :actor, applied_at = now()
                   WHERE id = :pid"""
            ),
            {"pid": str(row["id"]), "actor": actor},
        )
        session.commit()
        return {
            "applied": True,
            "policyVersion": policy_version,
            "supersededVersions": [r[0] for r in superseded],
        }
    finally:
        session.close()


@router.get("/model-program/routing-policies")
def list_routing_policies(state: str | None = None) -> dict[str, Any]:
    if state is not None and state not in ROUTING_POLICY_STATES:
        raise HTTPException(
            status_code=422,
            detail={"error": "query_rejected", "issues": [f"state:unknown:{state}"]},
        )
    session = _session()
    try:
        where = "WHERE state = :state" if state else ""
        rows = session.execute(
            text(
                "SELECT id, policy_version, state, rules, drafted_by, drafted_at, "  # noqa: S608
                "applied_by, applied_at, superseded_at "
                f"FROM model_routing_policies {where} ORDER BY drafted_at DESC"
            ),
            {"state": state} if state else {},
        ).mappings().all()
        return {"policies": [dict(r) for r in rows]}
    finally:
        session.close()


# ── Campaign stage receipts ──────────────────────────────────────────


@router.post("/internal/model-program/campaigns/{campaign_id}/stage-receipts")
def record_stage_receipt(
    campaign_id: str,
    body: dict = Body(default_factory=dict),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
) -> dict[str, Any]:
    """Receipt for ONE stage of a production campaign. stage_index is
    unique per campaign (insert-only — a redo is a new campaign stage plan),
    and the outcome vocabulary is closed. An output artifact digest exists
    iff the stage completed — absent is absent."""
    _require_internal_token(x_service_token)
    _actor(body)
    issues: list[str] = []
    stage_index = body.get("stageIndex")
    if not isinstance(stage_index, int) or isinstance(stage_index, bool) or stage_index < 1:
        issues.append("stageIndex:must-be-positive-integer")
    if body.get("stageKind") not in TRAINING_STAGE_KINDS:
        issues.append(f"stageKind:unknown:{body.get('stageKind')}")
    outcome = body.get("outcome")
    if outcome not in STAGE_OUTCOMES:
        issues.append(f"outcome:unknown:{outcome}")
    receipt = body.get("receipt")
    if not isinstance(receipt, dict) or not receipt:
        issues.append("receipt:required")
    else:
        output_digest = receipt.get("outputArtifactDigest")
        if outcome == "completed":
            if not isinstance(output_digest, str) or not _DIGEST_RE.match(output_digest):
                issues.append("receipt.outputArtifactDigest:required-when-completed")
        elif outcome in STAGE_OUTCOMES and output_digest is not None:
            issues.append("receipt.outputArtifactDigest:forbidden-unless-completed")
        if "outcome" in receipt and receipt["outcome"] != outcome:
            issues.append(f"outcome:does-not-match-receipt:{receipt['outcome']}")
    _digest_field(issues, body, "receiptDigest")
    if issues:
        raise HTTPException(
            status_code=422, detail={"error": "stage_receipt_rejected", "issues": issues}
        )
    session = _session()
    try:
        campaign = session.execute(
            text("SELECT id FROM training_campaigns WHERE id = :cid"), {"cid": campaign_id}
        ).first()
        if campaign is None:
            raise HTTPException(status_code=404, detail="unknown campaign")
        row = session.execute(
            text(
                """INSERT INTO training_stage_receipts
                    (campaign_id, stage_index, stage_kind, receipt,
                     receipt_digest, outcome)
                   VALUES (:cid, :idx, :kind, CAST(:receipt AS jsonb), :digest, :outcome)
                   RETURNING id"""
            ),
            {
                "cid": campaign_id,
                "idx": stage_index,
                "kind": body["stageKind"],
                "receipt": json.dumps(receipt),
                "digest": body["receiptDigest"],
                "outcome": outcome,
            },
        ).first()
        session.commit()
        return {"recorded": True, "receiptId": str(row[0]), "stageIndex": stage_index}
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail={
                "error": "stage_receipt_rejected",
                "issues": [f"stage-index-already-recorded:{stage_index}"],
            },
        ) from None
    finally:
        session.close()
