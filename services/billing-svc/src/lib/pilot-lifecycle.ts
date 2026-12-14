import { sql } from "drizzle-orm";
import {
  platformPilotStateSchema, type PlatformPilotDecision, type PlatformPilotParams,
} from "@aivo/admin-contracts";
import { digest, readEnvelope, replay, rows, type CommandContext, type Store } from "./billing-control.js";

const source = "billing-svc.pilot-lifecycle";
type Candidate = { id: string; origin: string; verified: boolean; expiry: string | Date | null;
  expired: boolean; terminal: "ended" | "converted" | null; revision: string };

/** Provisioning writes an ACTIVE subscription and an incremented PROVISIONING
 * coupon, not a coupon_redemptions row. A paid plan may have the same name. */
export async function readPilot(db: Store, {tenantId}: PlatformPilotParams) {
  const found = await rows<Candidate>(db, sql`
    SELECT s.id, s.metadata->>'provisionedBy' AS origin, s.current_period_end AS expiry,
      s.current_period_end <= now() AS expired, l.decision AS terminal,
      (s.stripe_subscription_id IS NULL AND s.apple_original_transaction_id IS NULL
       AND s.google_purchase_token IS NULL AND s.stripe_customer_id IS NULL
       AND s.current_period_end IS NOT NULL AND s.canceled_at IS NULL
       AND c.coupon_type='PROVISIONING' AND c.redemptions=1 AND c.max_redemptions=1
       AND c.grants_plan=s.plan AND c.grants_tier=t.licensing_tier
       AND c.grants_seat_limit IS NOT DISTINCT FROM t.seat_limit
       AND c.grants_duration_days > 0 AND NOT EXISTS (
         SELECT 1 FROM subscriptions other WHERE other.id <> s.id
           AND other.metadata->>'couponCode'=c.code)) AS verified,
      jsonb_build_array(s.updated_at,s.current_period_end,s.status,c.code,c.grants_tier,
        c.redemptions,c.grants_plan,t.seat_limit,l.operation_id)::text AS revision
    FROM subscriptions s JOIN tenants t ON t.id=s.tenant_id
    LEFT JOIN billing_coupons c ON c.code=s.metadata->>'couponCode'
    LEFT JOIN pilot_transition_ledger l ON l.subscription_id=s.id AND l.tenant_id=s.tenant_id
    WHERE s.tenant_id=${tenantId}::uuid AND (s.status='ACTIVE' OR l.operation_id IS NOT NULL)
    LIMIT 2`);
  const row = found[0];
  if (!row || (found.length === 1 && row.origin !== "pilot"))
    return platformPilotStateSchema.parse(readEnvelope(source, "empty"));
  if (found.length !== 1 || (!row.terminal && !row.verified))
    return platformPilotStateSchema.parse(readEnvelope(source, "unavailable", null, "pilot_origin_unverified"));
  return platformPilotStateSchema.parse(readEnvelope(source, "ok", {
    subscriptionId: row.id, version: digest(row.revision),
    expiresAt: row.expiry ? new Date(row.expiry).toISOString() : null,
    state: row.terminal ?? (row.expired ? "expired" : "active"),
  }));
}

export async function checkPilotDecision(db: Store, params: PlatformPilotParams,
  command: PlatformPilotDecision, ctx: CommandContext) {
  const [prior] = await rows<{ request_digest: string; receipt: unknown }>(db, sql`
    SELECT request_digest, receipt FROM pilot_transition_ledger
    WHERE actor_id=${ctx.actor.sub}::uuid AND request_key=${ctx.proof.idempotencyKey}`);
  if (prior) return replay(ctx, prior, command.subscriptionId);
  const state = await readPilot(db, params);
  if (state.state !== "ok" || !state.data || state.data.subscriptionId !== command.subscriptionId ||
      state.data.state !== "active" || state.data.version !== ctx.proof.expectedVersion)
    return { status: 409, code: "pilot_evidence_changed" };
  if (command.action === "convert") {
    const order = await rows(db, sql`SELECT id FROM sales_orders
      WHERE id=${command.orderId}::uuid AND customer_tenant_id=${params.tenantId}::uuid
      AND status IN ('commercially_authorized','active') AND authorized_at IS NOT NULL
      AND authorized_by IS NOT NULL AND authorization_kind IN ('payment','net_terms')
      AND authorization_reference IS NOT NULL AND term_start <= current_date
      AND term_end >= current_date AND seats > 0 FOR SHARE`);
    if (order.length !== 1) return { status: 409, code: "order_evidence_required" };
  }
  // verify-internal binds caller + config:update, but cannot attest this
  // decision, environment, tenant and body digest. Do not consume an
  // unrelated grant or change the customer's licensing tier.
  return { status: 503, code: "action_bound_proof_not_configured" };
}
