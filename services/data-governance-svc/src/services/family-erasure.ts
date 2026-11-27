import { sql } from "drizzle-orm";
import { runErasureFanout, type ErasureRequest } from "../orchestrator/erasure.js";
import {
  governanceSubscribers,
  REQUIRED_OWNER_NAMES,
  type GovernanceFetch,
} from "../orchestrator/subscribers.js";

import { ADDITIONAL_FAMILY_OWNERS, createFamilyOwnerFetch } from "./family-owner-erasure.js";

export const FAMILY_ERASURE_OWNERS = [...REQUIRED_OWNER_NAMES, ...ADDITIONAL_FAMILY_OWNERS];
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

export class FamilyErasureHeld extends Error {}

/** Runs only from the existing approved, freshly stepped-up operator route.
 * Serialize erasure with the legal-hold store's per-tenant advisory lock. */
export async function runAuthorizedErasure(db: any, req: ErasureRequest, dispatch?: GovernanceFetch) {
  if (!req.dsarId || !req.tenantId) return runErasureFanout(req);
  return db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${req.tenantId},true),
      pg_advisory_xact_lock(hashtextextended(${"privacy-hold:" + req.tenantId},0))`);
    const [subject] = rows(
      await tx.execute(sql`SELECT s.*,q.status AS request_status,q.billing_receipt,q.user_id,t.type AS tenant_type,
        l.parent_id,l.district_id AS live_district,l.tenant_id AS live_tenant
      FROM family_deletion_subjects s JOIN account_deletion_requests q ON q.id=s.request_id JOIN tenants t ON t.id=q.tenant_id
      LEFT JOIN learners l ON s.subject_type='learner' AND l.id=s.subject_id
      WHERE s.dsar_id=${req.dsarId}::uuid AND q.tenant_id=${req.tenantId}::uuid AND s.subject_id=${req.subjectId}::uuid`),
    );
    const holds = rows(
      await tx.execute(sql`SELECT id FROM legal_holds WHERE tenant_id=${req.tenantId}::uuid
      AND released_at IS NULL AND (expires_at IS NULL OR expires_at>now()) AND
      ((scope_type='tenant' AND scope_id=${req.tenantId}) OR (scope_type='learner' AND scope_id=${req.subjectId})
       OR (scope_type='district' AND scope_id IN (SELECT district_id FROM learners WHERE id=${req.subjectId}::uuid AND tenant_id=${req.tenantId}::uuid))
       OR (scope_type='district' AND scope_id=${subject?.district_id ?? null})) LIMIT 1`),
    );
    if (holds.length) throw new FamilyErasureHeld("legal_hold");
    if (!subject) return runErasureFanout(req);
    if (
      subject.disposition !== "erase" ||
      subject.request_status !== "processing" ||
      !subject.billing_receipt
    )
      throw new FamilyErasureHeld("request_on_hold");
    if (
      subject.subject_type === "learner" &&
      (subject.tenant_type !== "B2C_FAMILY" ||
        ((subject.live_tenant !== req.tenantId || subject.parent_id !== subject.user_id) &&
          !rows(
            await tx.execute(
              sql`SELECT dsar_id FROM family_identity_erasure_receipts WHERE dsar_id=${req.dsarId}::uuid AND subject_id=${req.subjectId}::uuid AND tenant_id=${req.tenantId}::uuid`,
            ),
          ).length))
    )
      throw new FamilyErasureHeld("ownership_changed");
    // Some legacy subscribers also delete children when called for a parent.
    // Dispatch the adult only after all children have been handled and
    // transferred or school-controlled records are protected.
    if (subject.subject_type === "user") {
      const linked = rows(
        await tx.execute(sql`SELECT id FROM learners WHERE parent_id=${subject.user_id}::uuid LIMIT 1`),
      );
      if (linked.length) throw new FamilyErasureHeld("dependent_records_remaining");
    }
    const subscribers = governanceSubscribers().concat(
      ADDITIONAL_FAMILY_OWNERS.map((name) => ({ name, baseUrl: "" })),
    );
    const fetchImpl = dispatch ?? createFamilyOwnerFetch(db);
    const dependencies = subscribers.filter((owner) => owner.name !== "identity-svc");
    const tutor = await runErasureFanout(req, {
      subscribers: dependencies.filter((owner) => owner.name === "tutor-svc"),
      requiredServices: ["tutor-svc"],
      priorResults: subject.owner_receipts.filter((r: any) => r.service === "tutor-svc"),
      fetchImpl,
    });
    if (!tutor.allConfirmed)
      return {
        ...tutor,
        requiredServices: FAMILY_ERASURE_OWNERS,
        missingServices: FAMILY_ERASURE_OWNERS.filter((name) => name !== "tutor-svc"),
      };
    const beforeIdentity = await runErasureFanout(req, {
      subscribers: dependencies,
      requiredServices: FAMILY_ERASURE_OWNERS.filter((name) => name !== "identity-svc"),
      priorResults: [
        ...tutor.results,
        ...subject.owner_receipts.filter((r: any) => !["tutor-svc", "identity-svc"].includes(r.service)),
      ],
      fetchImpl,
    });
    const priorResults = beforeIdentity.results.filter((r) => r.ok);
    // Keep the canonical learner/login available while other physical stores
    // resolve its aliases or obtain manual external-provider confirmation.
    if (beforeIdentity.allConfirmed) {
      // Commit the short-lived permit before the identity owner reads it on a
      // separate connection. The governance transaction still holds the tenant's
      // legal-hold lock while identity consumes the one-time permit.
      await db.execute(sql`UPDATE family_deletion_subjects SET identity_authorized_until=now()+interval '20 seconds',
        owner_receipts=${JSON.stringify(priorResults)}::jsonb WHERE dsar_id=${req.dsarId}::uuid`);
    }
    const result = beforeIdentity.allConfirmed
      ? await runErasureFanout(req, {
          subscribers: subscribers.filter((s) => s.name === "identity-svc"),
          requiredServices: FAMILY_ERASURE_OWNERS,
          priorResults: [
            ...priorResults,
            ...subject.owner_receipts.filter((r: any) => r.service === "identity-svc"),
          ],
          fetchImpl,
        })
      : {
          ...beforeIdentity,
          requiredServices: FAMILY_ERASURE_OWNERS,
          missingServices: [...beforeIdentity.missingServices, "identity-svc"],
        };
    await tx.execute(
      sql`UPDATE family_deletion_subjects SET identity_authorized_until=NULL,owner_receipts=${JSON.stringify(result.results.filter((r) => r.ok))}::jsonb WHERE dsar_id=${req.dsarId}::uuid`,
    );
    return result;
  });
}
