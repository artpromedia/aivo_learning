/**
 * billing.google-ack-retry — durable server-side acknowledgement of Google
 * Play purchases.
 *
 * Google REVOKES any purchase that is not acknowledged within 3 days. The
 * verify path acknowledges inline right after the entitlement write, but an
 * ack failure must never fail the customer's request (the entitlement is
 * already durable) — instead the ledger row stays `ack_state = 'pending'`
 * and THIS job (every 15 minutes via startSafeCron, like the other billing
 * jobs) re-attempts until:
 *
 *   - the acknowledge succeeds            → ack_state 'acknowledged', metric
 *     `billing_google_acknowledgements_total{outcome:"retried"}`;
 *   - Play already reports it acked       → converge to 'acknowledged';
 *   - the token is older than 24h unacked → ops-alert page (warning) so a
 *     human sees the 3-day cliff approaching;
 *   - the 3-day cliff passes              → ack_state 'exhausted', CRITICAL
 *     ops-alert + audit billing.google.ack_retry_exhausted + a grep-stable
 *     log.error ("billing.google.ack_retry_exhausted").
 *
 * No-ops cleanly (status "skipped") when the Google rail is not configured —
 * exactly like the Stripe reconciliation job when Stripe is absent.
 */
import { eq } from "drizzle-orm";
import { googlePlayTransactions, focusAddonSubscriptions } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import {
  GoogleNotConfiguredError,
  createGoogleVerifier,
  GOOGLE_ACK_STATE_PENDING,
  GOOGLE_ACK_STATE_ACKNOWLEDGED,
  type GoogleVerifier,
  type GoogleVerifierFactory,
} from "../lib/google.js";
import { emitBillingAudit } from "../lib/audit.js";
import { googleAcknowledgements } from "../lib/metrics.js";

const log = createLogger("billing-svc.google-ack-retry");

/** Google revokes unacknowledged purchases after 3 days. */
export const ACK_REVOCATION_CLIFF_MS = 3 * 24 * 60 * 60 * 1000;
/** Page a human once a token has been unacked for 24h. */
export const ACK_ALERT_AGE_MS = 24 * 60 * 60 * 1000;

export interface AckAlertInput {
  severity: "warning" | "critical";
  title: string;
  message: string;
  context?: Record<string, unknown>;
}

export type AckAlertFn = (input: AckAlertInput) => Promise<unknown>;

/**
 * One acknowledge attempt for a ledger row whose ack is pending. Re-checks
 * the CURRENT Play acknowledgementState first (the client or a previous
 * crashally-successful attempt may have acked already), then calls the v1
 * acknowledge endpoint. Updates the ledger row; never throws.
 */
export async function attemptGoogleAck(
  db: any,
  verifier: GoogleVerifier,
  row: { id: string; purchaseToken: string; productId: string; ackAttempts?: number | null },
  opts: { outcomeOnSuccess: "acked" | "retried" } = { outcomeOnSuccess: "acked" },
): Promise<"acked" | "error"> {
  const attempt = {
    ackAttempts: (row.ackAttempts ?? 0) + 1,
    lastAckAttemptAt: new Date(),
  };
  try {
    const purchase = await verifier.getSubscription(row.purchaseToken);
    if (purchase.acknowledgementState !== GOOGLE_ACK_STATE_ACKNOWLEDGED) {
      await verifier.acknowledge(row.productId, row.purchaseToken);
    }
    await db
      .update(googlePlayTransactions)
      .set({ ...attempt, ackState: "acknowledged", acknowledgedAt: new Date() })
      .where(eq(googlePlayTransactions.id, row.id));
    googleAcknowledgements.increment(1, { outcome: opts.outcomeOnSuccess });
    return "acked";
  } catch (err: any) {
    googleAcknowledgements.increment(1, { outcome: "error" });
    log.warn("google acknowledge attempt failed (will retry)", {
      purchaseTokenSuffix: row.purchaseToken.slice(-8),
      productId: row.productId,
      err: err?.message ?? String(err),
    });
    await db
      .update(googlePlayTransactions)
      .set(attempt)
      .where(eq(googlePlayTransactions.id, row.id));
    return "error";
  }
}

export interface GoogleAckRetryResult {
  status: "ok" | "skipped";
  scanned?: number;
  acked?: number;
  failed?: number;
  exhausted?: number;
  alerted?: number;
  reason?: string;
}

export async function runGoogleAckRetryOnce(
  db: any,
  opts: {
    verifierFactory?: GoogleVerifierFactory;
    /** ops-alerts pager (opsAlerts.client.page). Optional in tests/dev. */
    alert?: AckAlertFn;
    now?: Date;
  } = {},
): Promise<GoogleAckRetryResult> {
  let verifier: GoogleVerifier;
  try {
    verifier = await (opts.verifierFactory ?? createGoogleVerifier)();
  } catch (err) {
    if (err instanceof GoogleNotConfiguredError) {
      return { status: "skipped", reason: "google_not_configured" };
    }
    throw err;
  }
  const now = opts.now ?? new Date();

  // Superseded rows never linger here: the supersede path flips them to
  // 'not_required' at supersede time, so ack_state = 'pending' is the whole
  // work queue. Focus ADD-ON purchases keep their ack bookkeeping on
  // focus_addon_subscriptions (the add-on domain never writes the plan
  // ledger), so both queues are scanned with the same cliff rules.
  const pending = await db
    .select()
    .from(googlePlayTransactions)
    .where(eq(googlePlayTransactions.ackState, "pending"));
  const pendingFocus = await db
    .select()
    .from(focusAddonSubscriptions)
    .where(eq(focusAddonSubscriptions.ackState, "pending"));

  let acked = 0;
  let failed = 0;
  let exhausted = 0;
  let alerted = 0;

  for (const row of pending ?? []) {
    const createdAt: Date =
      row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt ?? now);
    const ageMs = now.getTime() - createdAt.getTime();

    if (ageMs > ACK_REVOCATION_CLIFF_MS) {
      // The cliff passed: Google will revoke (or already has). Mark the row
      // exhausted, page, audit, and leave the entitlement to the REVOKED
      // RTDN — we never silently pretend the ack happened.
      await db
        .update(googlePlayTransactions)
        .set({ ackState: "exhausted", lastAckAttemptAt: now })
        .where(eq(googlePlayTransactions.id, row.id));
      googleAcknowledgements.increment(1, { outcome: "exhausted" });
      exhausted++;
      // Grep-stable failure marker for external monitors.
      log.error("billing.google.ack_retry_exhausted", {
        purchaseTokenSuffix: String(row.purchaseToken ?? "").slice(-8),
        productId: row.productId,
        tenantId: row.tenantId,
        ageHours: Math.round(ageMs / 3_600_000),
      });
      await emitBillingAudit(db, log, {
        eventType: "billing.google.ack_retry_exhausted",
        tenantId: row.tenantId ?? null,
        userId: row.userId ?? null,
        resourceId: String(row.purchaseToken ?? "").slice(-8),
        details: { productId: row.productId, plan: row.plan, ageHours: Math.round(ageMs / 3_600_000) },
      });
      if (opts.alert) {
        await opts
          .alert({
            severity: "critical",
            title: "billing-svc: Google Play acknowledgement exhausted",
            message:
              "A verified Play purchase passed the 3-day acknowledgement cliff unacked; " +
              "Google will revoke it. Investigate the Play API credentials/ack failures.",
            context: {
              purchaseTokenSuffix: String(row.purchaseToken ?? "").slice(-8),
              productId: row.productId,
              tenantId: row.tenantId,
            },
          })
          .catch(() => undefined);
      }
      continue;
    }

    const result = await attemptGoogleAck(db, verifier, row, { outcomeOnSuccess: "retried" });
    if (result === "acked") {
      acked++;
      continue;
    }
    failed++;
    if (ageMs > ACK_ALERT_AGE_MS) {
      alerted++;
      log.error("billing.google.ack_overdue", {
        purchaseTokenSuffix: String(row.purchaseToken ?? "").slice(-8),
        productId: row.productId,
        ageHours: Math.round(ageMs / 3_600_000),
      });
      if (opts.alert) {
        await opts
          .alert({
            severity: "warning",
            title: "billing-svc: Google Play acknowledgement overdue (>24h)",
            message:
              "A verified Play purchase has been unacknowledged for over 24 hours " +
              "(revocation after 3 days). The retry job keeps trying; investigate now.",
            context: {
              purchaseTokenSuffix: String(row.purchaseToken ?? "").slice(-8),
              productId: row.productId,
              tenantId: row.tenantId,
            },
          })
          .catch(() => undefined);
      }
    }
  }

  // Focus ADD-ON acknowledgements — same cliff/alert rules, own table.
  for (const row of pendingFocus ?? []) {
    if (!row.googlePurchaseToken || !row.productId) continue;
    const createdAt: Date =
      row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt ?? now);
    const ageMs = now.getTime() - createdAt.getTime();

    if (ageMs > ACK_REVOCATION_CLIFF_MS) {
      await db
        .update(focusAddonSubscriptions)
        .set({ ackState: "exhausted", lastAckAttemptAt: now, updatedAt: now })
        .where(eq(focusAddonSubscriptions.id, row.id));
      googleAcknowledgements.increment(1, { outcome: "exhausted" });
      exhausted++;
      log.error("billing.google.ack_retry_exhausted", {
        purchaseTokenSuffix: String(row.googlePurchaseToken ?? "").slice(-8),
        productId: row.productId,
        tenantId: row.tenantId,
        addOnId: row.addOnId,
        ageHours: Math.round(ageMs / 3_600_000),
      });
      await emitBillingAudit(db, log, {
        eventType: "billing.google.ack_retry_exhausted",
        tenantId: row.tenantId ?? null,
        userId: row.accountOwnerId ?? null,
        resourceId: String(row.googlePurchaseToken ?? "").slice(-8),
        details: {
          productId: row.productId,
          addOnId: row.addOnId,
          ageHours: Math.round(ageMs / 3_600_000),
        },
      });
      if (opts.alert) {
        await opts
          .alert({
            severity: "critical",
            title: "billing-svc: Google Play acknowledgement exhausted (Focus add-on)",
            message:
              "A verified Play add-on purchase passed the 3-day acknowledgement cliff unacked; " +
              "Google will revoke it. Investigate the Play API credentials/ack failures.",
            context: {
              purchaseTokenSuffix: String(row.googlePurchaseToken ?? "").slice(-8),
              productId: row.productId,
              tenantId: row.tenantId,
              addOnId: row.addOnId,
            },
          })
          .catch(() => undefined);
      }
      continue;
    }

    const attempt = {
      ackAttempts: (row.ackAttempts ?? 0) + 1,
      lastAckAttemptAt: new Date(),
      updatedAt: new Date(),
    };
    try {
      const purchase = await verifier.getSubscription(row.googlePurchaseToken);
      if (purchase.acknowledgementState !== GOOGLE_ACK_STATE_ACKNOWLEDGED) {
        await verifier.acknowledge(row.productId, row.googlePurchaseToken);
      }
      await db
        .update(focusAddonSubscriptions)
        .set({ ...attempt, ackState: "acknowledged", acknowledgedAt: new Date() })
        .where(eq(focusAddonSubscriptions.id, row.id));
      googleAcknowledgements.increment(1, { outcome: "retried" });
      acked++;
      continue;
    } catch (err: any) {
      googleAcknowledgements.increment(1, { outcome: "error" });
      log.warn("google focus acknowledge attempt failed (will retry)", {
        purchaseTokenSuffix: String(row.googlePurchaseToken ?? "").slice(-8),
        productId: row.productId,
        err: err?.message ?? String(err),
      });
      await db
        .update(focusAddonSubscriptions)
        .set(attempt)
        .where(eq(focusAddonSubscriptions.id, row.id));
      failed++;
    }
    if (ageMs > ACK_ALERT_AGE_MS) {
      alerted++;
      log.error("billing.google.ack_overdue", {
        purchaseTokenSuffix: String(row.googlePurchaseToken ?? "").slice(-8),
        productId: row.productId,
        addOnId: row.addOnId,
        ageHours: Math.round(ageMs / 3_600_000),
      });
      if (opts.alert) {
        await opts
          .alert({
            severity: "warning",
            title: "billing-svc: Google Play acknowledgement overdue (>24h, Focus add-on)",
            message:
              "A verified Play add-on purchase has been unacknowledged for over 24 hours " +
              "(revocation after 3 days). The retry job keeps trying; investigate now.",
            context: {
              purchaseTokenSuffix: String(row.googlePurchaseToken ?? "").slice(-8),
              productId: row.productId,
              tenantId: row.tenantId,
              addOnId: row.addOnId,
            },
          })
          .catch(() => undefined);
      }
    }
  }

  return {
    status: "ok",
    scanned: (pending ?? []).length + (pendingFocus ?? []).length,
    acked,
    failed,
    exhausted,
    alerted,
  };
}

/** startSafeCron adapter (index.ts wires this as billing.google-ack-retry). */
export async function runGoogleAckRetryForScheduler(
  db: any,
  opts: { alert?: AckAlertFn } = {},
): Promise<{ status: "ok"; walked?: number; sent?: number; failed?: number; errors?: number }> {
  const r = await runGoogleAckRetryOnce(db, opts);
  // "skipped" (rail unconfigured) is a healthy no-op, not a failure.
  return {
    status: "ok",
    walked: r.scanned ?? 0,
    sent: r.acked ?? 0,
    failed: r.failed ?? 0,
    errors: r.exhausted ?? 0,
  };
}
