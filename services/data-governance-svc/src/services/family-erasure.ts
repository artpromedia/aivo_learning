import { sql } from "drizzle-orm";
import { runErasureFanout, type ErasureRequest } from "../orchestrator/erasure.js";
import {
  governanceSubscribers,
  REQUIRED_OWNER_NAMES,
  type GovernanceFetch,
  type Subscriber,
  type SubscriberResult,
} from "../orchestrator/subscribers.js";

import { ADDITIONAL_FAMILY_OWNERS, createFamilyOwnerFetch } from "./family-owner-erasure.js";

export const FAMILY_ERASURE_OWNERS = [...REQUIRED_OWNER_NAMES, ...ADDITIONAL_FAMILY_OWNERS];
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

export class FamilyErasureHeld extends Error {}

/** Tutor must read assignment-keyed cache locators before learning deletes
 * the assignments. Keep the remaining owners independently retryable. */
async function dispatchContentOwners(
  req: ErasureRequest,
  owners: Subscriber[],
  priorResults: SubscriberResult[],
  fetchImpl: GovernanceFetch,
) {
  const tutor = await runErasureFanout(req, {
    subscribers: owners.filter((o) => o.name === "tutor-svc"),
    requiredServices: ["tutor-svc"],
    priorResults: priorResults.filter((r) => r.service === "tutor-svc"),
    fetchImpl,
  });
  if (!tutor.allConfirmed)
    return {
      ...tutor,
      allConfirmed: false,
      requiredServices: FAMILY_ERASURE_OWNERS,
      missingServices: FAMILY_ERASURE_OWNERS.filter((n) => n !== "tutor-svc"),
    };
  return runErasureFanout(req, {
    subscribers: owners,
    requiredServices: owners.map((o) => o.name),
    priorResults: [...tutor.results, ...priorResults.filter((r) => r.service !== "tutor-svc")],
    fetchImpl,
  });
}

function reconcileCounts(original: Record<string, number> = {}, delta: Record<string, number> = {}) {
  const result = { ...original };
  for (const [key, value] of Object.entries(delta)) result[key] = (result[key] ?? 0) + value;
  return result;
}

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
    const [closed] = rows(
      await tx.execute(sql`SELECT counts FROM family_identity_erasure_receipts
      WHERE dsar_id=${req.dsarId}::uuid AND tenant_id=${req.tenantId}::uuid AND subject_id=${req.subjectId}::uuid`),
    );
    if (closed) {
      // Identity committed after the final reconciled checkpoint. A dropped
      // HTTP reply may be retried after the canonical profile no longer exists.
      const resumed = await runErasureFanout(req, {
        subscribers: [],
        requiredServices: FAMILY_ERASURE_OWNERS,
        priorResults: [
          ...subject.owner_receipts.filter((r: SubscriberResult) => r.service !== "identity-svc"),
          subject.owner_receipts.find((r: SubscriberResult) => r.service === "identity-svc" && r.ok) ?? {
            service: "identity-svc",
            ok: true,
            counts: closed.counts,
          },
        ],
      });
      await tx.execute(sql`UPDATE family_deletion_subjects SET identity_authorized_until=NULL,
        owner_receipts=${JSON.stringify(resumed.results)}::jsonb WHERE dsar_id=${req.dsarId}::uuid`);
      return resumed;
    }
    if (
      subject.subject_type === "learner" &&
      (subject.tenant_type !== "B2C_FAMILY" ||
        subject.live_tenant !== req.tenantId ||
        subject.parent_id !== subject.user_id)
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
    const previous: SubscriberResult[] = subject.owner_receipts.filter(
      (r: SubscriberResult) => r.ok && r.service !== "identity-svc",
    );
    const first = await dispatchContentOwners(req, dependencies, previous, fetchImpl);
    const retained = new Map(
      [...previous, ...first.results.filter((r) => r.ok)].map((r) => [r.service, r]),
    );
    const checkpoint = async () =>
      tx.execute(sql`UPDATE family_deletion_subjects
      SET identity_authorized_until=NULL,owner_receipts=${JSON.stringify([...retained.values()])}::jsonb WHERE dsar_id=${req.dsarId}::uuid`);
    const incomplete = (partial: typeof first) => ({
      ...partial,
      allConfirmed: false,
      requiredServices: FAMILY_ERASURE_OWNERS,
      missingServices: [...new Set([...partial.missingServices, "identity-svc"])],
    });
    if (!first.allConfirmed) {
      await checkpoint();
      return incomplete(first);
    }
    if (previous.length) {
      // A request may have waited days for a custodian, an offline device or
      // an external owner. Recheck all cached mutable stores before permitting
      // identity closure. Already-contacted processors only revalidate proof.
      const stale = new Set(previous.map((r) => r.service));
      const verified = await dispatchContentOwners(
        req,
        dependencies,
        first.results.filter((r) => !stale.has(r.service)),
        dispatch ?? createFamilyOwnerFetch(db, { reconcile: true }),
      );
      for (const fresh of verified.results) {
        if (!fresh.ok || !stale.has(fresh.service)) continue;
        const original = retained.get(fresh.service)!;
        retained.set(fresh.service, {
          ...fresh,
          counts: reconcileCounts(original.counts, fresh.counts),
          anonymizedCounts: reconcileCounts(original.anonymizedCounts, fresh.anonymizedCounts),
        });
      }
      if (!verified.allConfirmed) {
        await checkpoint();
        return incomplete(verified);
      }
    }
    const priorResults = [...retained.values()];
    // A separate connection publishes the reconciled checkpoint before the
    // identity owner reads it. The legal-hold lock remains held throughout.
    await db.execute(sql`UPDATE family_deletion_subjects SET identity_authorized_until=now()+interval '20 seconds',
        owner_receipts=${JSON.stringify(priorResults)}::jsonb WHERE dsar_id=${req.dsarId}::uuid`);
    const result = await runErasureFanout(req, {
      subscribers: subscribers.filter((s) => s.name === "identity-svc"),
      requiredServices: FAMILY_ERASURE_OWNERS,
      priorResults,
      fetchImpl,
    });
    for (const r of result.results) if (r.ok) retained.set(r.service, r);
    await checkpoint();
    return result;
  });
}
