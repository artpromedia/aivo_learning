import { familyDeletionSubjects, familyDeletionObjects, familyIdentityErasureReceipts, learnerAdultAlerts } from "@aivo/db";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { internalServiceHeaders } from "@aivo/security";
import { PostgresDsarStore } from "./dsar-store.js";
import { ownerProofs } from "./family-owner-proof.js";
import { computeChecksum } from "../orchestrator/erasure.js";
import { FAMILY_ERASURE_OWNERS } from "./family-erasure.js";

const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

type BillingReceipt = { requestId: string; status: string; stores: string[] };
async function cancelDeletionBilling(row: any): Promise<BillingReceipt> {
  const url = process.env.BILLING_SVC_URL;
  if (!url) throw new Error("deletion_billing_unconfigured");
  const response = await fetch(
    url.replace(/\/$/, "") + "/api/billing/internal/learner-deletion/cancel",
    {
      method: "POST",
      headers: {
        ...internalServiceHeaders({
          serviceName: "data-governance-svc",
          audience: "billing-svc",
          tenantId: row.tenant_id,
          idempotencyKey: row.id,
        }),
        "content-type": "application/json",
      },
      body: JSON.stringify({
        requestId: row.id,
        tenantId: row.tenant_id,
        requesterId: row.user_id,
        learnerId: row.learner_id,
      }),
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) throw new Error("deletion_billing_unavailable");
  const body = (await response.json()) as BillingReceipt;
  if (
    body?.requestId !== row.id ||
    !["cancelled", "no_subscription", "sponsored", "store_managed"].includes(body.status) ||
    !Array.isArray(body.stores) ||
    body.stores.some((x) => !["apple", "google"].includes(x))
  ) {
    throw new Error("deletion_billing_receipt_invalid");
  }
  return { requestId: row.id, status: body.status, stores: body.stores };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * S15 staging-only deletion grace fast-path.
 *
 * Production is HARD-LOCKED to the 30-day grace window regardless of env vars.
 * In non-production (staging/test) only, when `AIVO_STAGING_DELETION_GRACE_SECONDS`
 * is explicitly set (0..2592000) and synthetic tenant UUIDs are allow-listed via
 * `AIVO_STAGING_DELETION_FAST_PATH_TENANTS` (or `AIVO_STAGING_SYNTHETIC_TENANTS`,
 * then `AIVO_TEST_BRIDGE_TENANTS`),
 * those synthetic tenants may advance past the grace hold inside a single
 * staging acceptance run while every non-listed tenant keeps the 30-day hold.
 */
export function resolveStagingDeletionFastPath(
  env: Record<string, string | undefined> = process.env,
): { graceSeconds: number; tenantIds: string[] } | null {
  const nodeEnv = String(env.NODE_ENV ?? "").trim().toLowerCase();
  const deployEnv = String(env.AIVO_DEPLOY_ENV ?? "").trim().toLowerCase();
  if (nodeEnv === "production" || deployEnv === "production") return null;
  const rawSeconds = env.AIVO_STAGING_DELETION_GRACE_SECONDS;
  if (rawSeconds === undefined || rawSeconds.trim() === "") return null;
  const graceSeconds = Number(rawSeconds);
  if (!Number.isInteger(graceSeconds) || graceSeconds < 0 || graceSeconds > 2_592_000) {
    return null;
  }
  const rawTenants =
    env.AIVO_STAGING_DELETION_FAST_PATH_TENANTS ??
    env.AIVO_STAGING_SYNTHETIC_TENANTS ??
    env.AIVO_TEST_BRIDGE_TENANTS ??
    "";
  const tenantIds = [
    ...new Set(
      rawTenants
        .split(",")
        .map((s) => s.trim())
        .filter((s) => UUID_RE.test(s)),
    ),
  ];
  if (tenantIds.length === 0) return null;
  return { graceSeconds, tenantIds };
}

/** A family request may represent several subjects. Each has an independent DSAR:
 * the established workflow verifies identity, approval, fresh operator step-up,
 * scoped storage purge and owner receipts. Never accept a partial execution job. */
export async function advanceFamilyDeletion(
  db: any,
  cancelBilling = cancelDeletionBilling,
): Promise<boolean> {
  const fastPath = resolveStagingDeletionFastPath();
  const graceCondition = fastPath
    ? sql`(requested_at + interval '30 days' <= now() OR (tenant_id::text IN (${sql.join(
        fastPath.tenantIds.map((t) => sql`${t}`),
        sql`, `,
      )}) AND requested_at + (${fastPath.graceSeconds} * interval '1 second') <= now()))`
    : sql`requested_at + interval '30 days' <= now()`;
  return db.transaction(async (tx: any) => {
    const [request] = rows(
      await tx.execute(sql`SELECT * FROM account_deletion_requests
      WHERE status IN ('pending','held','processing') AND scope IN ('learner','account')
        AND ${graceCondition} AND next_check_at <= now()
      ORDER BY next_check_at,requested_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`),
    );
    if (!request) return false;
    const { id, tenant_id: tenantId, user_id: userId } = request;
    const wait = async (status: string, code: string) => {
      await tx.execute(sql`UPDATE account_deletion_requests SET status=${status},progress_code=${code},
        next_check_at=now()+interval '5 minutes' WHERE id=${id}::uuid`);
      return true;
    };
    await tx.execute(
      sql`SELECT set_config('app.tenant_id',${tenantId},true), pg_advisory_xact_lock(hashtextextended(${"privacy-hold:" + tenantId},0))`,
    );
    const [user] = rows(
      await tx.execute(sql`SELECT u.role,u.email,u.email_verified,t.type FROM users u JOIN tenants t ON t.id=u.tenant_id
      WHERE u.id=${userId}::uuid AND u.tenant_id=${tenantId}::uuid FOR SHARE OF t`),
    );
    if (!user && !request.billing_receipt) return wait("held", "owner_verification_required");
    if (request.scope === "account" && user && !request.billing_receipt) {
      // Legacy web/identity account requests have no subject rows. Resolve the
      // owning identity in this tenant; never trust a learner supplied in notes.
      await tx.execute(
        sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type) VALUES(${id},${userId},'user') ON CONFLICT DO NOTHING`,
      );
      if (
        String(user.role) === "PARENT" &&
        request.status !== "processing" &&
        !request.billing_receipt
      ) {
        await tx.execute(sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type,district_id,disposition)
          SELECT ${id},id,'learner',district_id,CASE WHEN ${user.type}='B2C_FAMILY' THEN 'erase' ELSE 'school_retained' END
          FROM learners WHERE tenant_id=${tenantId}::uuid AND parent_id=${userId}::uuid ON CONFLICT DO NOTHING`);
      }
    }
    if (!request.billing_receipt && !user?.email_verified)
      return wait("held", "owner_verification_required");
    const subjects = rows(
      await tx.execute(sql`SELECT s.*, l.parent_id,l.tenant_id AS current_tenant,COALESCE(l.district_id,s.district_id) AS district_id,d.status AS dsar_status,d.evidence
      FROM ${familyDeletionSubjects} s LEFT JOIN learners l ON s.subject_type='learner' AND l.id=s.subject_id
      LEFT JOIN dsar_requests d ON d.id=s.dsar_id AND d.tenant_id=${tenantId}::uuid AND d.subject_id=s.subject_id
      WHERE s.request_id=${id}::uuid ORDER BY s.subject_type,s.subject_id`),
    );
    if (!subjects.length) return wait("held", "owner_verification_required");
    for (const subject of subjects) {
      if (
        subject.subject_type === "learner" &&
        subject.dsar_id &&
        subject.parent_id &&
        (subject.parent_id !== userId || subject.current_tenant !== tenantId)
      )
        return wait("held", "ownership_changed");
      if (
        subject.subject_type === "learner" &&
        !subject.dsar_id &&
        (subject.parent_id !== userId || subject.current_tenant !== tenantId)
      ) {
        if (request.scope === "learner") return wait("held", "owner_verification_required");
        await tx.execute(
          sql`UPDATE family_deletion_subjects SET disposition='transferred' WHERE request_id=${id} AND subject_id=${subject.subject_id}`,
        );
        subject.disposition = "transferred";
      }
      const holds = rows(
        await tx.execute(sql`SELECT id FROM legal_holds WHERE tenant_id=${tenantId}::uuid AND released_at IS NULL AND (expires_at IS NULL OR expires_at>now())
        AND ((scope_type='tenant' AND scope_id=${tenantId}) OR (scope_type='learner' AND scope_id=${subject.subject_id}) OR (scope_type='district' AND scope_id=${subject.district_id ?? null})) LIMIT 1`),
      );
      if (holds.length) return wait("held", "legal_hold");
    }
    if (!request.billing_receipt) {
      try {
        const receipt = await cancelBilling(request);
        await tx.execute(
          sql`UPDATE account_deletion_requests SET confirmation_email=COALESCE(confirmation_email,${user.email}),billing_receipt=${JSON.stringify(receipt)}::jsonb WHERE id=${id}::uuid`,
        );
      } catch {
        return wait("held", "billing_confirmation_pending");
      }
    }
    const digests: string[] = [];
    let review: string | null = null;
    for (const subject of subjects) {
      if (subject.disposition !== "erase") {
        digests.push(subject.disposition + ":" + subject.subject_id);
        continue;
      }
      if (!subject.dsar_id) {
        const dsar = await new PostgresDsarStore(tx).createDsar({
          tenantId,
          type: "erasure",
          subjectId: subject.subject_id,
          subjectType: subject.subject_type,
          requesterId: userId,
          requesterRole: String(user?.role ?? "parent").toLowerCase(),
          onBehalfOfMinor: subject.subject_type === "learner",
        });
        await tx.execute(
          sql`UPDATE family_deletion_subjects SET dsar_id=${dsar.id} WHERE request_id=${id} AND subject_id=${subject.subject_id} AND subject_type=${subject.subject_type}`,
        );
        review ||= "identity_verification_pending";
        continue;
      }
      if (subject.dsar_status === "rejected") return wait("held", "operator_review_required");
      if (subject.dsar_status !== "fulfilled") {
        if (subject.subject_type === "user" && subjects.some((s) => s.disposition === "school_retained"))
          return wait("held", "school_dependent_review");
        review ||= ["intake", "identity_verification"].includes(subject.dsar_status)
          ? "identity_verification_pending"
          : subject.dsar_status === "assigned"
            ? "operator_approval_pending"
            : subject.dsar_status === "approved"
              ? "operator_step_up_pending"
              : "owner_receipts_pending";
        continue;
      }
      const receipt =
        Array.isArray(subject.evidence) &&
        subject.evidence.find(
          (e: any) =>
            e.kind === "erasure_receipt" &&
            /^[0-9a-f]{64}$/.test(e.checksum) &&
            FAMILY_ERASURE_OWNERS.every((owner) => e.services?.includes(owner)),
        );
      if (
        !receipt ||
        !FAMILY_ERASURE_OWNERS.every((owner) =>
          subject.owner_receipts.some((r: any) => r.ok && r.service === owner),
        ) ||
        computeChecksum(subject.owner_receipts) !== receipt.checksum
      )
        return wait("held", "owner_receipts_pending");
      const identity = rows(
        await tx.execute(sql`SELECT dsar_id FROM ${familyIdentityErasureReceipts}
        WHERE dsar_id=${subject.dsar_id}::uuid AND subject_id=${subject.subject_id}::uuid AND tenant_id=${tenantId}::uuid`),
      );
      if (!identity.length) return wait("held", "identity_confirmation_pending");
      const offline = subject.owner_receipts.find((r: any) => r.service === "learning-svc")?.counts
        ?.offline_device_copies_unconfirmed;
      if (Number(offline) > 0) {
        try {
          await ownerProofs(tx, ["offline-device-copies"], {
            tenantId,
            subjectId: subject.subject_id,
            subjectType: subject.subject_type,
            dsarId: subject.dsar_id,
          });
        } catch {
          return wait("held", "offline_device_confirmation_pending");
        }
      }
      digests.push(receipt.checksum);
    }
    if (review) {
      await wait("processing", review);
      // The function decides which records it dates: a family record, or an
      // unknown-context one it places as family (0501: a B2C_FAMILY tenant, no
      // school, no active enrollment). A school record is left alone.
      await tx.execute(sql`SELECT public.aivo_safety_record_account_closed(s.subject_id)
        FROM ${familyDeletionSubjects} s JOIN learners l ON l.id=s.subject_id
        WHERE s.request_id=${id}::uuid AND s.subject_type='learner' AND s.disposition='erase'
          AND l.tenant_id=${tenantId}::uuid AND l.parent_id=${userId}::uuid
          AND EXISTS (SELECT 1 FROM ${learnerAdultAlerts} a WHERE a.learner_id=l.id AND a.tenant_id=l.tenant_id
            AND a.reason='safety_concern' AND a.account_closed_at IS NULL)`);
      return true;
    }
    const [objects] = rows(
      await tx.execute(sql`SELECT count(*) AS pending FROM ${familyDeletionObjects} o
      JOIN family_deletion_subjects s ON s.dsar_id=o.dsar_id
      LEFT JOIN learner_media_deletion_tasks m ON o.queue='media' AND m.id=o.task_id AND m.tenant_id=${tenantId}::uuid
      WHERE s.request_id=${id} AND ((o.queue='scratch' AND o.confirmed_at IS NULL) OR (o.queue='media' AND m.status IS DISTINCT FROM 'deleted'))`),
    );
    if (Number(objects.pending) > 0) return wait("processing", "object_deletion_pending");
    const receipt = createHash("sha256")
      .update(JSON.stringify([id, ...digests]))
      .digest("hex");
    const email = request.confirmation_email ?? user?.email;
    if (!email) return wait("held", "confirmation_address_unavailable");
    const retained = subjects.some((s) => s.disposition === "school_retained");
    let message = retained
      ? "Your deletion request has been processed. School-managed records remain with the school. Receipt: " +
        receipt
      : "Your deletion request has been completed. Receipt: " + receipt;
    const [billing] = rows(
      await tx.execute(sql`SELECT billing_receipt FROM account_deletion_requests WHERE id=${id}::uuid`),
    );
    if (billing?.billing_receipt?.status === "store_managed") {
      message +=
        " Your app-store subscription is managed separately. Check subscriptions in your Apple or Google account.";
    }
    await tx.execute(sql`INSERT INTO email_outbox(dedupe_key,send_kind,to_email,subject,text_body,tag,tenant_id)
      VALUES(${"deletion-confirmed:" + id},'raw',${email},'Your AIVO privacy request',${message},'privacy-deletion',${tenantId})
      ON CONFLICT(dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`);
    await tx.execute(sql`UPDATE account_deletion_requests SET status='completed',confirmation_email=NULL,processed_at=now(),reason=NULL,notes=NULL,
      progress_code=${retained ? "school_records_retained" : "completed"},receipt=${receipt} WHERE id=${id}::uuid`);
    return true;
  });
}

/** Alert in time for operations to act before the grace period expires. */
export async function alertFamilyDeletionDeadline(db: any, warningHours: number) {
  return db.transaction(async (tx: any) => {
    const [row] = rows(
      await tx.execute(sql`SELECT id,requested_at,(requested_at+interval '30 days'<=now()) AS overdue
      FROM account_deletion_requests WHERE status IN ('pending','processing','held') AND
        ((requested_at+interval '30 days'<=now() AND sla_overdue_alerted_at IS NULL) OR
         (requested_at+interval '30 days'>now() AND requested_at+interval '30 days'<=now()+${warningHours}*interval '1 hour' AND sla_alerted_at IS NULL))
      ORDER BY requested_at LIMIT 1 FOR UPDATE SKIP LOCKED`),
    );
    if (!row) return;
    const base = process.env.ALERTS_PROXY_SVC_URL || process.env.ALERTS_PROXY_URL || "http://alerts-proxy-svc:3000";
    const token = process.env.INTERNAL_SERVICE_TOKEN;
    if (!token) throw new Error("privacy_alert_auth_unavailable");
    const hash = createHash("sha256")
      .update(row.id + (row.overdue ? ":overdue" : ":warning"))
      .digest("hex");
    const alertId = [
      hash.slice(0, 8),
      hash.slice(8, 12),
      "5" + hash.slice(13, 16),
      "8" + hash.slice(17, 20),
      hash.slice(20, 32),
    ].join("-");
    const response = await fetch(base.replace(/\/$/, "") + "/api/alerts/page", {
      method: "POST",
      headers: { "content-type": "application/json", "x-service-token": token },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        id: alertId,
        service: "data-governance-svc",
        severity: row.overdue ? "critical" : "warning",
        title: row.overdue
          ? "Family deletion request overdue"
          : "Family deletion request approaching deadline",
        message:
          "A family privacy request is due for completion. Review legal holds and outstanding governance receipts.",
        context: { requestId: row.id },
        occurredAt: new Date().toISOString(),
        attempt: 0,
      }),
    });
    if (!response.ok) throw new Error("privacy_alert_unavailable");
    await tx.execute(
      sql`UPDATE account_deletion_requests SET ${row.overdue ? sql`sla_overdue_alerted_at=now()` : sql`sla_alerted_at=now()`} WHERE id=${row.id}::uuid`,
    );
  });
}
