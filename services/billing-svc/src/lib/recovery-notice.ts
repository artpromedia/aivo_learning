import { sql } from "drizzle-orm";
import {
  platformRecoveryStateSchema, type PlatformRecoveryParams, type PlatformRecoveryCommand,
} from "@aivo/admin-contracts";
import { digest, readEnvelope, replay, rows, type CommandContext, type Store } from "./billing-control.js";

const source = "billing-svc.recovery-notice";
type BillingFacts = { eligible: boolean; revision: string; draft_id: string | null; template: string | null;
  state: string | null; delivered_at: string | Date | null; provider_event_id: string | null };

export async function readNotice(db: Store, {tenantId, subscriptionId}: PlatformRecoveryParams) {
  const [facts] = await rows<BillingFacts>(db, sql`
    SELECT (s.provider='stripe' AND s.stripe_status='past_due' AND s.canceled_at IS NULL
      AND s.stripe_customer_id IS NOT NULL AND s.stripe_subscription_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM subscriptions other WHERE other.id <> s.id
        AND other.stripe_subscription_id=s.stripe_subscription_id)
      AND arrears.bills IS NOT NULL) AS eligible,
      jsonb_build_array(s.id,s.updated_at,s.stripe_status,arrears.bills,n.draft_id,n.updated_at)::text AS revision,
      n.draft_id,n.template,n.state,n.delivered_at,n.provider_event_id
    FROM subscriptions s
    LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_array(i.id,i.updated_at,i.amount_due,i.amount_paid)
      ORDER BY i.id) AS bills FROM invoices i
      WHERE i.tenant_id=s.tenant_id AND i.stripe_subscription_id=s.stripe_subscription_id
      AND i.stripe_customer_id=s.stripe_customer_id AND i.status='open'
      AND i.amount_due > i.amount_paid AND i.paid_at IS NULL) arrears ON true
    LEFT JOIN LATERAL (SELECT * FROM billing_recovery_notices r
      WHERE r.tenant_id=s.tenant_id AND r.subscription_id=s.id
      ORDER BY r.created_at DESC, r.draft_id DESC LIMIT 1) n ON true
    WHERE s.tenant_id=${tenantId}::uuid AND s.id=${subscriptionId}::uuid`);
  if (!facts) return platformRecoveryStateSchema.parse(readEnvelope(source, "empty"));
  // A parent webhook template and an HTTP acknowledgement from comms are
  // neither a verified operator notice recipient nor a delivery receipt.
  if (facts.state === "delivered" && (!facts.provider_event_id || !facts.delivered_at))
    return platformRecoveryStateSchema.parse(readEnvelope(source, "unavailable", null, "provider_evidence_missing"));
  if (facts.eligible && !facts.state)
    return platformRecoveryStateSchema.parse(readEnvelope(source, "not_configured", null, "notice_provider_unavailable"));
  const state = facts.state === "draft" && !facts.eligible ? "ineligible" : facts.state ?? "ineligible";
  return platformRecoveryStateSchema.parse(readEnvelope(source, "ok", {
    version: digest(facts.revision), draftId: facts.draft_id, template: facts.template, state,
    deliveryAt: facts.delivered_at ? new Date(facts.delivered_at).toISOString() : null,
  }));
}

export async function checkNoticeCommand(db: Store, params: PlatformRecoveryParams,
  command: PlatformRecoveryCommand, ctx: CommandContext) {
  const draft = command.action === "draft";
  const [prior] = await rows<{ request_digest: string; receipt: unknown }>(db, sql`
    SELECT ${draft ? sql`draft_digest` : sql`send_digest`} AS request_digest,
      ${draft ? sql`draft_receipt` : sql`send_receipt`} AS receipt
    FROM billing_recovery_notices WHERE
      ${draft ? sql`draft_actor_id` : sql`send_actor_id`}=${ctx.actor.sub}::uuid
      AND ${draft ? sql`draft_request_key` : sql`send_request_key`}=${ctx.proof.idempotencyKey}`);
  if (prior) return replay(ctx, prior);
  const current = await readNotice(db, params);
  if (current.state === "not_configured") return { status: 503, code: "notice_provider_unavailable" };
  if (current.state !== "ok" || !current.data || current.data.state === "ineligible" ||
      current.data.version !== ctx.proof.expectedVersion ||
      (command.action === "send" && (current.data.state !== "draft" || current.data.draftId !== command.draftId)))
    return { status: 409, code: "notice_evidence_changed" };
  // No approved operator template registry, preference-checked recipient
  // or reconciled notice provider. No draft, outbox row or invented send.
  return { status: 503, code: draft ? "notice_template_not_configured" : "action_bound_proof_not_configured" };
}
