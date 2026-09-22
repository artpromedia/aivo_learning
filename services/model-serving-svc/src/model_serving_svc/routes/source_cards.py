"""Training-source card registry routes (CC-11) over migration 0250.

The DB-backed twin of ml/src/aivo_ml/corpus/source_cards.py's offline
ledger. Every rule is computed by THAT module (schema validation against
the shared TrainingSourceCard.schema.json, evidence-derived issues and
suggestion, hierarchy/narrowest-wins, decision blockers, signing) so the
service can never drift from the contract; this file owns persistence,
authorization plumbing and revocation propagation through the 0214
tombstone path.

Auth model (one place — the workload-identity dependencies from CC-05,
exactly as routes/model_program.py uses them):
  * `Depends(require_program_govern)` for every write (the `program.govern`
    scope: workload identity in production, the static service token only
    in legacy/dual mode); `Depends(require_read)` for reads. The proxying
    surface authenticates the human and forwards `actorId` (uuid) +
    `actorRole`.
  * A decision additionally requires `actorRole` ∈ RIGHTS_REVIEWER_ROLES.
    The platform-admin BFF forwards the SERVER-AUTHORITATIVE session identity
    as `x-aivo-user` (user id) and `x-aivo-active-role` (`session.role`: an
    `@aivo/security` Role value such as PLATFORM_ADMIN or SECURITY); when
    present, the body's `actorId` must be that user and `actorRole` must be
    the reviewer seat that wire role carries (PLATFORM_ADMIN → platform-admin,
    SECURITY → legal-compliance — lib/rbac/roles.ts platformRoleFromWire +
    lib/rbac/intel.ts FAMILY_TO_INTEL; every other family, and display
    labels such as PLATFORM_SECOPS, are refused). A body can neither claim a
    seat the session does not hold nor decide as somebody else.
  * A grant-like decision (TRAINING_CANDIDATE / KT_POLICY_RESEARCH_CANDIDATE)
    on a card whose declared parent is not a current card in the registry
    (never imported, ambiguous, wrong edition) is refused: the hierarchy
    must be resolved before narrowest-wins can be evaluated. Narrowing
    decisions never need the parent.
  * The runner credential holds only `campaign.run` and can never reach
    these routes.

Truth rules:
  * Import is idempotent on (sourceId, version, evidenceDigest); new bytes
    or terms supersede the previous revision and re-open review; a batch
    with any invalid card imports NOTHING (a broken batch is a broken batch).
  * Decisions are append-only SIGNED events (HMAC keyring from the
    environment — AIVO_TRAINING_RECEIPT_KEY_V<N>; no key ⇒ 503, never an
    unsigned decision); each binds the card digest the reviewer saw.
  * A TRAINING_CANDIDATE grant needs two distinct authorized reviewers;
    the discoverer and the importer can never decide their own card.
  * Revocation is terminal for the revision and propagates EDITION-EXACTLY:
    descendants of that (sourceId, version) are revoked (sticky — a
    descendant's own events can never re-derive it to decided, and no
    further decision is accepted on it), and every training_sources row
    bound to that card (sourceCardId AND sourceCardVersion) or to one of
    the revoked descendants walks the 0214 tombstone path (revocation row,
    tombstone, grants revoked, manifests + campaigns flagged
    contains_revoked_source). Another edition of the same source id, and
    the sources bound to it, are untouched.
  * Eligibility is evaluated LIVE. The frozen state columns are refreshed
    on decide/revoke and by POST …/source-cards/refresh; every read also
    reports `training_eligible_now` / `ineligibility_reason` from migration
    0250's `training_source_card_ineligibility(id, now())` — the same rule
    the manifest gate applies — so a grant that lapsed (decision or terms
    expiry) never reads as eligible.
"""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from model_serving_svc.model_program import (
    CARD_GATED_SOURCE_CLASSES,
    RIGHTS_REVIEWER_ROLES,
    SOURCE_CARD_CLASSIFICATIONS,
    SOURCE_CARD_STATES,
    WIRE_ROLE_TO_RIGHTS_REVIEWER_ROLE,
    source_card_binding_issues,
    validate_source_card_decision,
    validate_source_card_import,
)
from model_serving_svc.routes.model_program import _human_actor, _record_event, _session
from model_serving_svc.workload_identity import (
    WorkloadPrincipal,
    require_program_govern,
    require_read,
)

router = APIRouter()

_LIST_COLUMNS = """id, source_id, version, revision, level, parent_source_id, parent_version,
                   evidence_digest, card_digest, suggested_classification, classification,
                   state, training_eligible, discovered_by, imported_by, imported_at,
                   revoked_at, superseded_by, updated_at,
                   card->>'title' AS title,
                   card->'authority'->>'name' AS authority_name,
                   card->'authority'->>'kind' AS authority_kind,
                   card->'jurisdictionPath' AS jurisdiction_path,
                   card->>'language' AS language,
                   card->>'sourceUrl' AS source_url,
                   card->>'assetUrl' AS asset_url,
                   card->>'rightsOwner' AS rights_owner,
                   card->'licence'->>'identifier' AS licence_identifier,
                   card->'licence'->'snapshot'->>'sha256' AS licence_snapshot_sha256,
                   card->'licence'->>'termsEffectiveFrom' AS terms_effective_from,
                   card->'licence'->>'termsEffectiveUntil' AS terms_effective_until,
                   card->'licence'->>'commercialUse' AS commercial_use,
                   card->'licence'->>'modelTraining' AS model_training,
                   card->'licence'->>'redistribution' AS redistribution,
                   card->'licence'->>'attribution' AS attribution,
                   card->'licence'->>'shareAlike' AS share_alike,
                   card->'licence'->>'noDerivatives' AS no_derivatives,
                   card->'licence'->>'trademarkRestrictions' AS trademark_restrictions,
                   card->'licence'->'robotsOrApiTerms'->>'status' AS robots_or_api_terms,
                   card->'privacy'->>'childData' AS child_data,
                   card->'privacy'->>'personalData' AS personal_data,
                   card->'retrievalEvidence'->>'retrievedAtUtc' AS retrieved_at_utc,
                   card->'retrievalEvidence'->>'contentSha256' AS content_sha256,
                   card->'retrievalEvidence'->>'httpStatus' AS http_status,
                   card->'retrievalEvidence'->'evidenceObjectRef'->>'uri' AS evidence_uri,
                   card->'automation'->'issues' AS automation_issues,
                   card->'review'->>'reviewer' AS reviewer,
                   card->'review'->>'reviewedAtUtc' AS reviewed_at_utc,
                   card->'review'->>'expiresAtUtc' AS review_expires_at_utc,
                   jsonb_array_length(coalesce(card->'thirdPartyExclusions', '[]'::jsonb))
                     AS third_party_exclusion_count,
                   training_source_card_ineligibility(training_source_cards.id, now())
                     AS ineligibility_reason"""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _cards_module() -> Any:
    """The contract twin. Missing ⇒ 503: the registry never validates by itself."""
    try:
        from aivo_ml.corpus import source_cards
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail={
                "unavailable": {
                    "state": "unavailable",
                    "capabilityId": "model-serving.source-cards",
                    "reasonCodes": ["source-card-contract-module-unavailable"],
                    "fallback": "none",
                }
            },
        ) from None
    return source_cards


def _schema(mod: Any) -> dict[str, Any]:
    try:
        return mod.load_card_schema()
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "unavailable": {
                    "state": "unavailable",
                    "capabilityId": "model-serving.source-cards",
                    "reasonCodes": ["source-card-schema-unavailable"],
                    "fallback": "none",
                    "detail": str(exc),
                }
            },
        ) from None


def _keyring(mod: Any) -> Any:
    from aivo_ml.receipts import keyring_from_env

    ring = keyring_from_env()
    if ring is None:
        raise HTTPException(
            status_code=503,
            detail={
                "error": "decision_rejected",
                "issues": [
                    "signing-unavailable: no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; "
                    "a rights decision is never recorded unsigned"
                ],
            },
        )
    return ring


def _session_identity(
    human: Any, header_role: str | None, header_user: str | None
) -> tuple[str | None, str | None]:
    """The server-authoritative (role, user) a decision is checked against.
    C02: a VERIFIED delegation is that identity — its role and subject win
    and the plain `x-aivo-*` headers are diagnostics only. Without a
    verified delegation (static auth mode, optional delegation) the
    proxy's headers keep their legacy meaning."""
    if getattr(human, "verified", False):
        return human.role, human.subject
    return header_role, header_user


def _require_reviewer(
    body: dict[str, Any], active_role: str | None, session_user: str | None, kind: str
) -> str:
    """The reviewer role this request may decide as. `active_role` /
    `session_user` are the proxy's server-authoritative headers (either
    dialect); a mismatch with the body is an authorization failure (403)."""
    issues = validate_source_card_decision(
        body, kind, session_role=active_role, session_user=session_user
    )
    if issues:
        status = (
            403
            if any(i.startswith(("actorRole:", "actorId:does-not-match")) for i in issues)
            else 422
        )
        raise HTTPException(
            status_code=status, detail={"error": "decision_rejected", "issues": issues}
        )
    return str(body.get("actorRole"))


def _row_to_summary(row: Any) -> dict[str, Any]:
    out = dict(row)
    for key in ("id", "imported_by", "superseded_by"):
        if out.get(key) is not None:
            out[key] = str(out[key])
    for key in ("imported_at", "revoked_at", "updated_at"):
        if out.get(key) is not None:
            out[key] = out[key].isoformat()
    if isinstance(out.get("http_status"), str) and out["http_status"].isdigit():
        out["http_status"] = int(out["http_status"])
    # Live eligibility (0250's rule, evaluated at read time) next to the
    # recorded flag: a lapsed grant reads eligible=true / eligible_now=false
    # with the reason, never as eligible.
    out["training_eligible_now"] = out.get("ineligibility_reason") is None
    return out


def _decision_rows(session: Any, card_id: str) -> list[dict[str, Any]]:
    rows = (
        session.execute(
            text(
                """SELECT id, event_id, kind, classification, card_digest_seen, decided_by,
                      decided_by_role, decided_at, expires_at, rationale, signature, event
               FROM training_source_card_decisions WHERE card_id = :cid ORDER BY decided_at, id"""
            ),
            {"cid": card_id},
        )
        .mappings()
        .all()
    )
    out = []
    for r in rows:
        d = dict(r)
        d["id"], d["decided_by"] = str(d["id"]), str(d["decided_by"])
        d["decided_at"] = d["decided_at"].isoformat()
        d["expires_at"] = d["expires_at"].isoformat() if d["expires_at"] else None
        out.append(d)
    return out


def _load_card(session: Any, card_id: str, for_update: bool = False) -> Any:
    row = (
        session.execute(
            text(
                "SELECT id, source_id, version, revision, parent_source_id, parent_version, "
                "card_digest, evidence_digest, card, state, classification, training_eligible, "
                "discovered_by, imported_by, revoked_at "
                "FROM training_source_cards WHERE id = :cid" + (" FOR UPDATE" if for_update else "")
            ),
            {"cid": card_id},
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="unknown source card")
    return row


def _current_card(session: Any, source_id: str, version: str | None) -> Any:
    rows = (
        session.execute(
            text(
                """SELECT id, source_id, version, parent_source_id, parent_version, card, state,
                      classification, training_eligible, card_digest, revoked_at
               FROM training_source_cards
               WHERE source_id = :sid AND (:ver IS NULL OR version = :ver)
                 AND state <> 'superseded'"""
            ),
            {"sid": source_id, "ver": version},
        )
        .mappings()
        .all()
    )
    return rows[0] if len(rows) == 1 else None


def _card_with_decisions(session: Any, row: Any) -> dict[str, Any]:
    """The stored card with its append-only events re-attached from the decision table."""
    card = json.loads(json.dumps(row["card"]))
    card["decisions"] = [d["event"] for d in _decision_rows(session, str(row["id"]))]
    return card


def _ancestors(session: Any, card: dict[str, Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    node = card
    while node.get("parentSourceId") and node["parentSourceId"] not in seen and len(out) < 16:
        seen.add(node["parentSourceId"])
        parent = _current_card(session, node["parentSourceId"], node.get("parentVersion"))
        if parent is None:
            break
        pcard = _card_with_decisions(session, parent)
        out.append(pcard)
        node = pcard
    return out


_DESCENDANTS_SQL = """WITH RECURSIVE down AS (
     SELECT id, source_id, version, 1 AS depth FROM training_source_cards
      WHERE parent_source_id = :sid
        AND (parent_version IS NULL OR parent_version = :ver)
        AND state {state_filter}
     UNION ALL
     SELECT c.id, c.source_id, c.version, d.depth + 1 FROM training_source_cards c
       JOIN down d ON c.parent_source_id = d.source_id
                  AND (c.parent_version IS NULL OR c.parent_version = d.version)
      WHERE c.state {state_filter} AND d.depth < 16)
   SELECT DISTINCT id FROM down"""


def _descendant_ids(session: Any, source_id: str, version: str, state_filter: str) -> list[str]:
    """Current cards under (source_id, version), EDITION-EXACT: a child that
    names `parent_version` belongs to that edition only; a child naming no
    parent version is claimed by every edition (conservative)."""
    return [
        str(r[0])
        for r in session.execute(
            text(_DESCENDANTS_SQL.format(state_filter=state_filter)),
            {"sid": source_id, "ver": version},
        ).all()
    ]


def _descendants(session: Any, source_id: str, version: str) -> list[dict[str, Any]]:
    rows = _descendant_ids(session, source_id, version, "<> 'superseded'")
    out = []
    for cid in rows:
        row = _load_card(session, cid)
        out.append(_card_with_decisions(session, row))
    return out


def _refresh_state(session: Any, mod: Any, card_id: str, now_iso: str) -> dict[str, Any]:
    row = _load_card(session, card_id, for_update=True)
    if row["state"] == "superseded":
        return {"state": "superseded"}
    if row["state"] == "revoked" or row["revoked_at"] is not None:
        # Sticky: a revocation inherited from an ancestor leaves no event on
        # this card; its own events must never re-derive it to decided.
        session.execute(
            text(
                """UPDATE training_source_cards
                   SET state = 'revoked', classification = NULL, training_eligible = false,
                       revoked_at = coalesce(revoked_at, now()), updated_at = now()
                   WHERE id = :cid"""
            ),
            {"cid": card_id},
        )
        return {
            "state": "revoked",
            "classification": None,
            "trainingEligible": False,
            "approvers": [],
            "notes": ["revoked"],
        }
    card = _card_with_decisions(session, row)
    derived = mod.derived_state(card, now_iso, row["card_digest"])
    revoked_at = row["revoked_at"]
    state = derived.state
    if state == "revoked" and revoked_at is None:
        revoked_at = now_iso
    session.execute(
        text(
            """UPDATE training_source_cards
               SET state = :state, classification = :cls, training_eligible = :elig,
                   revoked_at = CASE WHEN :state = 'revoked' THEN coalesce(revoked_at, now())
                                     ELSE revoked_at END,
                   updated_at = now()
               WHERE id = :cid"""
        ),
        {
            "cid": card_id,
            "state": state,
            "cls": derived.effective_classification,
            "elig": derived.training_eligible,
        },
    )
    return {
        "state": state,
        "classification": derived.effective_classification,
        "trainingEligible": derived.training_eligible,
        "approvers": list(derived.approvers),
        "notes": list(derived.notes),
    }


def _bound_training_sources(session: Any, row: Any, card: dict[str, Any]) -> list[dict[str, Any]]:
    """Every 0214 training source naming this card, with the binding issues
    the manifest gate would raise — a source that only NAMES the card is
    reported as unbound, never as covered."""
    rows = (
        session.execute(
            text(
                """SELECT id, source_key, source_class, tombstoned, provenance, license_snapshot
                   FROM training_sources
                   WHERE provenance->>'sourceCardId' = :sid
                     AND provenance->>'sourceCardVersion' = :ver
                   ORDER BY created_at, id"""
            ),
            {"sid": row["source_id"], "ver": row["version"]},
        )
        .mappings()
        .all()
    )
    return [
        {
            "trainingSourceId": str(r["id"]),
            "sourceKey": r["source_key"],
            "sourceClass": r["source_class"],
            "tombstoned": bool(r["tombstoned"]),
            "bindingIssues": source_card_binding_issues(
                {"provenance": r["provenance"], "licenseSnapshot": r["license_snapshot"]}, card
            ),
        }
        for r in rows
    ]


# ── Reads ─────────────────────────────────────────────────────────────


@router.get("/model-program/source-cards")
def list_source_cards(
    state: str | None = None,
    classification: str | None = None,
    source_id: str | None = None,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    if state is not None and state not in SOURCE_CARD_STATES:
        raise HTTPException(status_code=422, detail=f"state:unknown:{state}")
    if classification is not None and classification not in SOURCE_CARD_CLASSIFICATIONS:
        raise HTTPException(status_code=422, detail=f"classification:unknown:{classification}")
    session = _session()
    try:
        rows = (
            session.execute(
                text(
                    f"""SELECT {_LIST_COLUMNS},
                       (SELECT count(*) FROM training_source_card_decisions d
                         WHERE d.card_id = training_source_cards.id) AS decision_count
                   FROM training_source_cards
                   WHERE (:state IS NULL OR state = :state)
                     AND (:cls IS NULL OR classification = :cls)
                     AND (:sid IS NULL OR source_id = :sid)
                   ORDER BY imported_at DESC, source_id, version, revision DESC"""  # noqa: S608 — column list is a module literal
                ),
                {"state": state, "cls": classification, "sid": source_id},
            )
            .mappings()
            .all()
        )
        return {
            "sourceCards": [_row_to_summary(r) for r in rows],
            "classifications": list(SOURCE_CARD_CLASSIFICATIONS),
            "states": list(SOURCE_CARD_STATES),
        }
    finally:
        session.close()


@router.get("/model-program/source-cards/{card_id}")
def get_source_card(
    card_id: str, principal: WorkloadPrincipal = Depends(require_read)
) -> dict[str, Any]:
    mod = _cards_module()
    session = _session()
    try:
        row = _load_card(session, card_id)
        card = _card_with_decisions(session, row)
        decisions = _decision_rows(session, card_id)
        from aivo_ml.receipts import keyring_from_env

        ring = keyring_from_env()
        for d in decisions:
            d["signatureVerification"] = (
                "unverifiable:no-keyring"
                if ring is None
                else ("verified" if mod.verify_decision(d["event"], ring) == [] else "INVALID")
            )
        ancestors = _ancestors(session, card)
        descendants = (
            _descendants(session, row["source_id"], row["version"])
            if row["state"] != "superseded"
            else []
        )
        now = _now()
        gate: dict[str, Any]
        if row["state"] == "superseded":
            gate = {"purpose": "generative_training", "blockers": ["self:superseded"]}
        else:
            gate = {
                "purpose": "generative_training",
                "blockers": mod.training_inclusion_blockers(
                    card,
                    now,
                    "generative_training",
                    ancestors=ancestors,
                    descendants=descendants,
                    schema=_schema(mod),
                ),
                "rawZoneDownloadBlockers": mod.raw_zone_download_blockers(
                    card, now, ancestors=ancestors, schema=_schema(mod)
                ),
            }
        summary = _row_to_summary(
            session.execute(
                text(f"SELECT {_LIST_COLUMNS} FROM training_source_cards WHERE id = :cid"),  # noqa: S608
                {"cid": card_id},
            )
            .mappings()
            .first()
        )
        # The DB rule (what the manifest gate applies) and the contract twin's
        # gate must agree; where they would not, the read fails closed and
        # names the contract blocker — a card is never reported eligible
        # while any gate blocker stands.
        blockers: list[str] = list(gate.get("blockers", []))
        reason = summary["ineligibility_reason"]
        if reason is None and blockers:
            reason = f"contract-gate:{blockers[0]}"
        summary["ineligibility_reason"] = reason
        summary["training_eligible_now"] = reason is None
        return {
            "sourceCard": summary,
            "card": card,
            "decisions": decisions,
            "trainingEligibleNow": summary["training_eligible_now"],
            "ineligibilityReason": summary["ineligibility_reason"],
            "boundTrainingSources": _bound_training_sources(session, row, card),
            "effectiveRights": mod.effective_rights(card, ancestors, now),
            "ancestors": [
                {"sourceId": a["sourceId"], "version": a["version"], "level": a["level"]}
                for a in ancestors
            ],
            "descendants": [
                {"sourceId": d["sourceId"], "version": d["version"], "level": d["level"]}
                for d in descendants
            ],
            "gate": gate,
            "evaluatedAtUtc": now,
        }
    finally:
        session.close()


# ── Import (idempotent) ───────────────────────────────────────────────


@router.post("/internal/model-program/source-cards/import")
def import_source_cards(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.source_card.import")
    actor = human.subject
    shape = validate_source_card_import(body)
    if shape:
        raise HTTPException(status_code=422, detail={"error": "import_rejected", "issues": shape})
    mod = _cards_module()
    schema = _schema(mod)
    now = _now()
    cards: list[dict[str, Any]] = body["cards"]
    invalid = []
    for i, card in enumerate(cards):
        issues = mod.validate_card(card, schema)
        if issues:
            invalid.append({"index": i, "sourceId": card.get("sourceId"), "issues": issues})
    if invalid:
        # All-or-nothing: a batch containing a broken card imports nothing.
        raise HTTPException(
            status_code=422, detail={"error": "import_rejected", "invalidCards": invalid}
        )
    session = _session()
    try:
        results = []
        for card in cards:
            sid, ver = card["sourceId"], card["version"]
            evd = mod.evidence_digest(card)
            cdigest = mod.card_digest(card)
            existing = session.execute(
                text(
                    """SELECT id, revision, state FROM training_source_cards
                       WHERE source_id = :sid AND version = :ver AND evidence_digest = :evd"""
                ),
                {"sid": sid, "ver": ver, "evd": evd},
            ).first()
            if existing is not None:
                results.append(
                    {
                        "sourceId": sid,
                        "version": ver,
                        "evidenceDigest": evd,
                        "outcome": "duplicate",
                        "cardId": str(existing[0]),
                        "revision": existing[1],
                        "state": existing[2],
                    }
                )
                continue
            previous = session.execute(
                text(
                    """SELECT id, revision, evidence_digest FROM training_source_cards
                       WHERE source_id = :sid AND version = :ver AND state <> 'superseded'
                       FOR UPDATE"""
                ),
                {"sid": sid, "ver": ver},
            ).all()
            max_rev = session.execute(
                text(
                    """SELECT coalesce(max(revision), 0) FROM training_source_cards
                       WHERE source_id = :sid AND version = :ver"""
                ),
                {"sid": sid, "ver": ver},
            ).scalar_one()
            for prev in previous:
                # New bytes/terms: supersede — decisions are bound to the old
                # digest and never carry over; review re-opens on the new row.
                session.execute(
                    text(
                        """UPDATE training_source_cards
                           SET state = 'superseded', training_eligible = false, updated_at = now()
                           WHERE id = :pid"""
                    ),
                    {"pid": prev[0]},
                )
            stored = json.loads(json.dumps(card))
            stored["decisions"] = []  # events live in the decision table only
            row = session.execute(
                text(
                    """INSERT INTO training_source_cards
                        (source_id, version, revision, level, parent_source_id, parent_version,
                         evidence_digest, card_digest, card, suggested_classification,
                         state, training_eligible, discovered_by, imported_by)
                       VALUES (:sid, :ver, :rev, :level, :parent, :pver, :evd, :cdigest,
                               CAST(:card AS jsonb), :suggested, 'awaiting_review', false,
                               :discovered, :actor)
                       RETURNING id"""
                ),
                {
                    "sid": sid,
                    "ver": ver,
                    "rev": int(max_rev) + 1,
                    "level": card["level"],
                    "parent": card.get("parentSourceId"),
                    "pver": card.get("parentVersion"),
                    "evd": evd,
                    "cdigest": cdigest,
                    "card": json.dumps(stored),
                    "suggested": mod.suggest_classification(card, now),
                    "discovered": card["automation"]["discoveredBy"],
                    "actor": actor,
                },
            ).first()
            new_id = str(row[0])
            for prev in previous:
                session.execute(
                    text("UPDATE training_source_cards SET superseded_by = :nid WHERE id = :pid"),
                    {"nid": new_id, "pid": prev[0]},
                )
            results.append(
                {
                    "sourceId": sid,
                    "version": ver,
                    "evidenceDigest": evd,
                    "cardDigest": cdigest,
                    "outcome": "superseded-previous" if previous else "created",
                    "cardId": new_id,
                    "revision": int(max_rev) + 1,
                    "state": "awaiting_review",
                    "supersededCardIds": [str(p[0]) for p in previous],
                    "recordedIssues": mod.card_issues(card, now),
                    "suggestedClassification": mod.suggest_classification(card, now),
                }
            )
        session.commit()
        return {"imported": True, "results": results}
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=409, detail={"error": "import_conflict", "reason": str(exc.orig)}
        ) from None
    finally:
        session.close()


# ── Decisions (append-only, signed) ──────────────────────────────────


@router.post("/internal/model-program/source-cards/{card_id}/decide")
def decide_source_card(
    request: Request,
    card_id: str,
    body: dict = Body(default_factory=dict),
    x_aivo_active_role: str | None = Header(default=None, alias="x-aivo-active-role"),
    x_aivo_user: str | None = Header(default=None, alias="x-aivo-user"),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.source_card.decide")
    actor = human.subject
    role = _require_reviewer(
        body, *_session_identity(human, x_aivo_active_role, x_aivo_user), "classify"
    )
    mod = _cards_module()
    ring = _keyring(mod)
    now = _now()
    session = _session()
    try:
        row = _load_card(session, card_id, for_update=True)
        if row["state"] == "superseded":
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "decision_rejected",
                    "issues": ["card-superseded: decide the current revision"],
                },
            )
        if row["state"] == "revoked" or row["revoked_at"] is not None:
            # Terminal — including a revocation inherited from an ancestor.
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "decision_rejected",
                    "issues": ["card-revoked: revocation is terminal for this revision"],
                },
            )
        card = _card_with_decisions(session, row)
        ancestors = _ancestors(session, card)
        try:
            event = mod.make_decision(
                card,
                "classify",
                actor,
                role,
                str(body["rationale"]),
                now,
                classification=str(body["classification"]),
                expires_at_utc=body.get("expiresAtUtc"),
                conflicted_actors=[str(row["imported_by"]), str(row["discovered_by"])],
                ancestors=ancestors,
                keyring=ring,
            )
        except mod.DecisionRefused as exc:
            session.rollback()
            issues = list(exc.issues)
            if body.get("cardDigestSeen") != row["card_digest"]:
                issues.append("card-digest-seen-mismatch")
            raise HTTPException(
                status_code=409, detail={"error": "decision_rejected", "issues": issues}
            ) from None
        if body.get("cardDigestSeen") != row["card_digest"]:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail={"error": "decision_rejected", "issues": ["card-digest-seen-mismatch"]},
            )
        session.execute(
            text(
                """INSERT INTO training_source_card_decisions
                    (card_id, event_id, kind, classification, card_digest_seen, decided_by,
                     decided_by_role, decided_at, expires_at, rationale, signature, event)
                   VALUES (:cid, :eid, 'classify', :cls, :seen, :actor, :role,
                           CAST(:decided_at AS timestamptz), CAST(:expires AS timestamptz),
                           :rationale, CAST(:signature AS jsonb), CAST(:event AS jsonb))"""
            ),
            {
                "cid": card_id,
                "eid": event["eventId"],
                "cls": event["classification"],
                "seen": event["cardDigest"],
                "actor": actor,
                "role": role,
                "decided_at": event["decidedAtUtc"],
                "expires": event.get("expiresAtUtc"),
                "rationale": event["rationale"],
                "signature": json.dumps(event["signature"]),
                "event": json.dumps(event),
            },
        )
        state = _refresh_state(session, mod, card_id, now)
        session.commit()
        return {"decided": True, "cardId": card_id, "event": event, **state}
    finally:
        session.close()


def _propagate_revocation(
    session: Any, mod: Any, source_id: str, version: str, actor: str, reason: str, now: str
) -> dict[str, Any]:
    """Descendant cards of THIS edition + every 0214 training source bound
    to this card (sourceCardId AND sourceCardVersion) or to one of the
    revoked descendants. Another edition of the same source id is a
    different card: its descendants and bound sources are untouched."""
    descendant_ids = _descendant_ids(
        session, source_id, version, "NOT IN ('superseded', 'revoked')"
    )
    for did in descendant_ids:
        # The complete revoked state (no classification in force) — the
        # sticky refresh keeps it exactly so; nothing is left to re-derive.
        session.execute(
            text(
                """UPDATE training_source_cards
                   SET state = 'revoked', classification = NULL, training_eligible = false,
                       revoked_at = coalesce(revoked_at, now()), updated_at = now()
                   WHERE id = :did"""
            ),
            {"did": did},
        )
    # 0214 tombstone path for every training source resting on this card
    # (or on one of its now-revoked descendants) — matched on BOTH the card
    # id and the card version the source names.
    affected = session.execute(
        text(
            """SELECT ts.id FROM training_sources ts
               WHERE ts.tombstoned = false
                 AND ts.source_class = ANY(:classes)
                 AND ((ts.provenance->>'sourceCardId' = :sid
                       AND ts.provenance->>'sourceCardVersion' = :ver)
                      OR (ts.provenance->>'sourceCardId', ts.provenance->>'sourceCardVersion') IN (
                        SELECT c.source_id, c.version FROM training_source_cards c
                         WHERE c.id = ANY(CAST(:dids AS uuid[]))))
               ORDER BY ts.created_at, ts.id"""
        ),
        {
            "classes": list(CARD_GATED_SOURCE_CLASSES),
            "sid": source_id,
            "ver": version,
            "dids": descendant_ids,
        },
    ).all()
    flagged_manifests: list[str] = []
    flagged_campaigns: list[str] = []
    tombstoned: list[str] = []
    for (raw_tsid,) in affected:
        tsid = str(raw_tsid)
        tombstoned.append(tsid)
        session.execute(
            text(
                """INSERT INTO training_source_revocations (source_id, revoked_by, reason)
                   VALUES (:sid, :actor, :reason)"""
            ),
            {
                "sid": tsid,
                "actor": actor,
                "reason": f"source card {source_id}@{version} revoked: {reason}",
            },
        )
        session.execute(
            text(
                "UPDATE training_sources SET tombstoned = true, updated_at = now() WHERE id = :sid"
            ),
            {"sid": tsid},
        )
        session.execute(
            text(
                """UPDATE training_use_grants
                   SET revoked_at = now(), revoked_by = :actor,
                       revoke_reason = 'source card revoked: ' || :reason
                   WHERE source_id = :sid AND revoked_at IS NULL"""
            ),
            {"sid": tsid, "actor": actor, "reason": reason},
        )
        for (mid,) in session.execute(
            text(
                """UPDATE training_dataset_manifests SET contains_revoked_source = true,
                       updated_at = now()
                   WHERE id IN (SELECT manifest_id FROM training_dataset_manifest_sources
                                WHERE source_id = :sid)
                   RETURNING id"""
            ),
            {"sid": tsid},
        ).all():
            flagged_manifests.append(str(mid))
    if flagged_manifests:
        for cid, status in session.execute(
            text(
                """UPDATE training_campaigns SET contains_revoked_source = true, updated_at = now()
                   WHERE id IN (SELECT campaign_id FROM training_campaign_manifests
                                WHERE manifest_id = ANY(CAST(:mids AS uuid[])))
                   RETURNING id, status"""
            ),
            {"mids": flagged_manifests},
        ).all():
            flagged_campaigns.append(str(cid))
            _record_event(
                session,
                str(cid),
                status,
                status,
                "system:source-card-revocation",
                f"source card {source_id}@{version} revoked: {reason}",
                {"sourceCardId": source_id, "sourceCardVersion": version, "flaggedAtUtc": now},
            )
    return {
        "revokedDescendantCardIds": descendant_ids,
        "tombstonedTrainingSourceIds": tombstoned,
        "flaggedManifestIds": sorted(set(flagged_manifests)),
        "flaggedCampaignIds": sorted(set(flagged_campaigns)),
    }


@router.post("/internal/model-program/source-cards/{card_id}/revoke")
def revoke_source_card(
    request: Request,
    card_id: str,
    body: dict = Body(default_factory=dict),
    x_aivo_active_role: str | None = Header(default=None, alias="x-aivo-active-role"),
    x_aivo_user: str | None = Header(default=None, alias="x-aivo-user"),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    human = _human_actor(request, body, "model_program.source_card.revoke")
    actor = human.subject
    role = _require_reviewer(
        body, *_session_identity(human, x_aivo_active_role, x_aivo_user), "revoke"
    )
    mod = _cards_module()
    ring = _keyring(mod)
    now = _now()
    session = _session()
    try:
        row = _load_card(session, card_id, for_update=True)
        if row["state"] == "superseded":
            raise HTTPException(
                status_code=409,
                detail={"error": "revocation_rejected", "issues": ["card-superseded"]},
            )
        if row["state"] == "revoked" or row["revoked_at"] is not None:
            raise HTTPException(
                status_code=409,
                detail={"error": "revocation_rejected", "issues": ["card-already-revoked"]},
            )
        card = _card_with_decisions(session, row)
        try:
            event = mod.make_decision(
                card,
                "revoke",
                actor,
                role,
                str(body["reason"]),
                now,
                conflicted_actors=[],
                keyring=ring,
            )
        except mod.DecisionRefused as exc:
            session.rollback()
            raise HTTPException(
                status_code=409, detail={"error": "revocation_rejected", "issues": exc.issues}
            ) from None
        session.execute(
            text(
                """INSERT INTO training_source_card_decisions
                    (card_id, event_id, kind, classification, card_digest_seen, decided_by,
                     decided_by_role, decided_at, rationale, signature, event)
                   VALUES (:cid, :eid, 'revoke', NULL, :seen, :actor, :role,
                           CAST(:decided_at AS timestamptz), :rationale,
                           CAST(:signature AS jsonb), CAST(:event AS jsonb))"""
            ),
            {
                "cid": card_id,
                "eid": event["eventId"],
                "seen": event["cardDigest"],
                "actor": actor,
                "role": role,
                "decided_at": event["decidedAtUtc"],
                "rationale": event["rationale"],
                "signature": json.dumps(event["signature"]),
                "event": json.dumps(event),
            },
        )
        state = _refresh_state(session, mod, card_id, now)
        propagation = _propagate_revocation(
            session, mod, row["source_id"], row["version"], actor, str(body["reason"]), now
        )
        session.commit()
        return {"revoked": True, "cardId": card_id, "event": event, **state, **propagation}
    finally:
        session.close()


# ── Refresh (idempotent re-derivation; the periodic path for lapsed grants) ──


@router.post("/internal/model-program/source-cards/refresh")
def refresh_source_cards(
    request: Request,
    body: dict = Body(default_factory=dict),
    principal: WorkloadPrincipal = Depends(require_program_govern),
) -> dict[str, Any]:
    """Re-derive every current card's recorded state from its events at
    now(). A decision or terms window that has lapsed since the last write
    flips the recorded state (the manifest gate and the reads already
    evaluate live; this keeps the stored columns and consoles honest).
    Idempotent: a second run changes nothing."""
    _human_actor(request, body, "model_program.source_card.refresh")
    mod = _cards_module()
    now = _now()
    session = _session()
    try:
        ids = [
            str(r[0])
            for r in session.execute(
                text(
                    """SELECT id FROM training_source_cards
                       WHERE state <> 'superseded' ORDER BY imported_at, id"""
                )
            ).all()
        ]
        changed: list[dict[str, Any]] = []
        for cid in ids:
            before = session.execute(
                text(
                    "SELECT state, classification, training_eligible "
                    "FROM training_source_cards WHERE id = :cid"
                ),
                {"cid": cid},
            ).first()
            after = _refresh_state(session, mod, cid, now)
            was = {
                "state": before[0],
                "classification": before[1],
                "trainingEligible": bool(before[2]),
            }
            is_now = {
                "state": after["state"],
                "classification": after.get("classification"),
                "trainingEligible": bool(after.get("trainingEligible", False)),
            }
            if was != is_now:
                changed.append({"cardId": cid, "from": was, "to": is_now})
        session.commit()
        return {"refreshed": True, "evaluatedAtUtc": now, "cards": len(ids), "changed": changed}
    finally:
        session.close()


# The runner credential (campaign.run) must never reach a rights decision:
# every write above requires the program.govern scope.
assert RIGHTS_REVIEWER_ROLES == ("legal-compliance", "platform-admin"), (
    "rights-reviewer roles must stay the platform-admin `license.decide` seats"
)
assert set(WIRE_ROLE_TO_RIGHTS_REVIEWER_ROLE.values()) == set(RIGHTS_REVIEWER_ROLES), (
    "every reviewer seat must be reachable from exactly the wire roles that carry it"
)
assert os.environ.get("AIVO_SOURCE_CARD_ALLOW_UNSIGNED_DECISIONS") is None, (
    "unsigned decisions are structurally impossible; this switch must not exist"
)
