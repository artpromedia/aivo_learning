"""D12 restoration proposals for legacy seeds. Only a parent can apply them."""

from __future__ import annotations

import json
from collections.abc import Sequence
from dataclasses import dataclass
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.services.clone_pipeline import neutral_seed_template
from brain_svc.services.plan_tutor_entitlements import (
    PlanTutorEntitlements,
    fetch_plan_tutor_entitlements,
)

RESTORATION_SOURCE = "legacy_seed_restoration_v1"


@dataclass
class RestorationResult:
    affected: int = 0
    proposed: int = 0
    already_proposed: int = 0
    unchanged: int = 0
    entitlement_unavailable: int = 0
    discovery_managed: int = 0


def propose_legacy_seed_amendments(
    db: Session,
    tenant_id: str,
    *,
    learner_ids: Sequence[str] | None = None,
    resolve_entitlements: PlanTutorEntitlements = fetch_plan_tutor_entitlements,
) -> RestorationResult:
    """Queue additive proposals for the latest affected brain in the tenant.

    The caller controls commit/rollback. The optional allowlist lets a fixture
    run select exactly its synthetic learners. Discovery-owned state has its
    own approval workflow and cannot be updated by the legacy apply route.
    """
    rows = db.execute(text("""
        WITH latest AS (
          SELECT DISTINCT ON (b.learner_id) b.* FROM brain_states b
          WHERE b.tenant_id = :tenant
            AND (CAST(:learners AS uuid[]) IS NULL OR b.learner_id = ANY(CAST(:learners AS uuid[])))
          ORDER BY b.learner_id, b.version DESC, b.created_at DESC, b.id DESC
        )
        SELECT b.id AS brain_id, b.learner_id, b.mastery_levels, b.active_tutors,
          EXISTS (SELECT 1 FROM discovery_brain_registry d WHERE d.learner_id = b.learner_id) AS discovery
        FROM latest b
        JOIN learners l ON l.id = b.learner_id AND l.tenant_id = b.tenant_id
        WHERE COALESCE(b.functioning_level_profile->>'seed_level', b.functioning_level_profile->>'level')
              IN ('SUPPORTED', 'LOW_VERBAL', 'NON_VERBAL', 'PRE_SYMBOLIC')
          AND b.functioning_level_profile->>'seed_generation' IS DISTINCT FROM 'support_profile_v1'
          AND (b.functioning_level_profile->>'master_brain_version' IS NULL OR EXISTS (
            SELECT 1 FROM brain_seed_templates t
            WHERE t.functioning_level = COALESCE(b.functioning_level_profile->>'seed_level', b.functioning_level_profile->>'level')
              AND t.version::text = b.functioning_level_profile->>'master_brain_version'
              AND t.seed_generation = 'legacy_level'
          ))
        ORDER BY b.learner_id
        """), {"tenant": tenant_id, "learners": list(learner_ids) if learner_ids is not None else None}).mappings().all()

    result = RestorationResult(affected=len(rows))
    common_domains = neutral_seed_template()["mastery_levels"]
    for row in rows:
        if row["discovery"]:
            result.discovery_managed += 1
            continue
        learner_id = str(row["learner_id"])
        entitlement = resolve_entitlements(tenant_id, learner_id)
        if entitlement is None:
            result.entitlement_unavailable += 1
            continue
        current_domains = row["mastery_levels"] or {}
        current_tutors = row["active_tutors"] or []
        added_skills = [domain for domain in common_domains if domain not in current_domains]
        added_tutors = sorted(entitlement.difference(current_tutors))
        if not added_skills and not added_tutors:
            result.unchanged += 1
            continue
        recommendation_id = str(uuid5(NAMESPACE_URL, f"aivo:{RESTORATION_SOURCE}:{tenant_id}:{learner_id}"))
        payload = {
            "source": RESTORATION_SOURCE,
            "brain_state_id": str(row["brain_id"]),
            "delta": {"added_skills": added_skills, "added_tutors": added_tutors},
        }
        saved = db.execute(text("""
            INSERT INTO brain_recommendations
                (id, tenant_id, learner_id, type, status, title, description, payload, evidence, source_signals, confidence)
            VALUES (:id, :tenant, :learner, 'brain_upgrade', 'PENDING', 'Restore subjects and tutors',
                'Review the subjects and tutors available to add to this learner''s plan.',
                CAST(:payload AS jsonb), CAST(:evidence AS jsonb), '[]'::jsonb, 1)
            ON CONFLICT (id) DO NOTHING RETURNING id
            """), {
                "id": recommendation_id, "tenant": tenant_id, "learner": learner_id,
                "payload": json.dumps(payload), "evidence": json.dumps({"source": RESTORATION_SOURCE}),
            }).first()
        if saved:
            result.proposed += 1
        else:
            result.already_proposed += 1
    return result


def main() -> None:
    """Run the scoped proposal job and print aggregate counts."""
    from argparse import ArgumentParser
    from dataclasses import asdict
    from uuid import UUID

    from brain_svc.models.database import SessionLocal, bind_tenant

    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--tenant-id", required=True, type=UUID)
    parser.add_argument("--learner-id", action="append", type=UUID)
    options = parser.parse_args()
    tenant_id = str(options.tenant_id)
    learner_ids = [str(value) for value in options.learner_id] if options.learner_id else None
    with SessionLocal.begin() as db:
        bind_tenant(db, tenant_id)
        result = propose_legacy_seed_amendments(db, tenant_id, learner_ids=learner_ids)
    print(json.dumps(asdict(result)))


if __name__ == "__main__":
    main()
