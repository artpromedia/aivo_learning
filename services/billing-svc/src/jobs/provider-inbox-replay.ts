/**
 * billing.provider-inbox-replay — recovers payment events that were received
 * but never applied (GL-F04).
 *
 * WHY A JOB AT ALL
 *
 * The durable inbox makes a failed event `retryable` and leaves a crashed
 * worker's event `processing` with an expiring lease. Provider redelivery
 * would eventually pick most of those up — but only while the provider is
 * still retrying, and each provider gives up (Stripe after ~3 days of
 * attempts, Pub/Sub at its subscription's retention, Apple after its own
 * schedule). Anything still unapplied after that has nobody left to trigger
 * it. This job is that trigger, and it keeps working after the provider has
 * stopped.
 *
 * HOW REPLAY GETS THE PAYLOAD
 *
 * It does not store one. Each rail re-fetches the authoritative state from
 * the provider using the reference already on the inbox row:
 *
 *   stripe  events.retrieve(event.id) — re-verified by construction, since
 *           it comes from Stripe's own API rather than a replayed body.
 *           Bounded by Stripe's 30-day event retention; past that the row is
 *           reported as unrecoverable-by-replay and the reconciliation
 *           sweep is the remaining path.
 *   apple   the notification UUID is recorded, but Apple's notification
 *           history API is not wired in this service, so an Apple row is
 *           handed to reconciliation rather than replayed here. Reported
 *           honestly as `unsupported`, never as recovered.
 *   google  the purchase token on the row is all that is needed: the RTDN
 *           handler already VERIFIES-THEN-WRITES from a fresh
 *           purchases.subscriptionsv2.get, so re-running it from the token
 *           reaches the same state the notification would have.
 *
 * Nothing here invents provider state. A row it cannot recover stays in the
 * inbox, visible to the health report, rather than being marked applied.
 */
import type { JobOutcome } from "@aivo/scheduling";
import { createLogger } from "@aivo/observability";
import { getStripe, StripeNotConfiguredError } from "../lib/stripe.js";
import { dispatchStripeEvent } from "../routes/webhooks.js";
import {
  claimEvent,
  dueForReplay,
  markApplied,
  markFailed,
  sanitizeError,
  type InboxConfig,
  type InboxTable,
} from "../lib/provider-inbox.js";
import { APPLE_INBOX, GOOGLE_INBOX, STRIPE_INBOX } from "../lib/provider-inbox-rails.js";
import { getAppleReplayHook, getGoogleReplayHook, type ReplayOne } from "../lib/replay-hooks.js";

const log = createLogger("billing-svc.provider-inbox-replay");

export interface ReplayRailResult {
  rail: string;
  /** Rows eligible for replay this tick. */
  due: number;
  /** Rows whose durable applied transition THIS worker committed. */
  replayed: number;
  /** Rows whose replay failed again (still retryable, or dead-lettered). */
  failed: number;
  /**
   * Rows this rail cannot replay from a reference: the provider no longer
   * has the event, or the rail has no history API wired. NOT a success and
   * NOT a silent drop — reconciliation owns these.
   */
  unrecoverable: number;
  /**
   * B15: rows whose domain effect ran here but whose lease was stolen before
   * the applied transition committed — the durable state is another
   * worker's to report. NOT counted as replayed; the row's authoritative
   * status decides what happens next.
   */
  leaseLost: number;
  skipped?: string;
}

export interface ReplayResult extends JobOutcome {
  rails: ReplayRailResult[];
  replayed: number;
  failed: number;
  unrecoverable: number;
  leaseLost: number;
}

// Per-rail replay contract — defined next to the hook registry so the rail
// route modules can register theirs without importing this job module.
export type { ReplayOne } from "../lib/replay-hooks.js";

async function replayRail(
  db: any,
  spec: InboxTable,
  replayOne: ReplayOne | null,
  limit: number,
  config: InboxConfig,
): Promise<ReplayRailResult> {
  const result: ReplayRailResult = {
    rail: spec.rail,
    due: 0,
    replayed: 0,
    failed: 0,
    unrecoverable: 0,
    leaseLost: 0,
  };
  if (!replayOne) {
    result.skipped = "no replay path wired for this rail — reconciliation owns these rows";
    const due = await dueForReplay(db, spec, limit, config);
    result.due = due.length;
    result.unrecoverable = due.length;
    if (due.length > 0) {
      log.warn("inbox rows are due but this rail cannot replay from a reference", {
        rail: spec.rail,
        due: due.length,
      });
    }
    return result;
  }

  const due = await dueForReplay(db, spec, limit, config);
  result.due = due.length;
  for (const row of due) {
    const key = row[spec.keyColumn.name === "id" ? "id" : keyPropertyFor(spec)];
    if (!key) {
      result.unrecoverable += 1;
      continue;
    }
    // Re-claim so two replay workers (or a replay and a live delivery)
    // cannot both dispatch the same event.
    const claim = await claimEvent(db, spec, key, { ...rowIdentity(spec, row) }, config);
    if (claim.decision !== "process") {
      // already_applied / in_progress / dead_letter — nothing to do here.
      continue;
    }
    try {
      const outcome = await replayOne(db, row);
      if (outcome === "unrecoverable") {
        // Release the lease WITHOUT claiming success: mark it failed so the
        // attempt counter advances toward the dead-letter cap and an
        // operator eventually sees it, rather than spinning forever.
        await markFailed(
          db,
          spec,
          key,
          claim.leaseOwner,
          new Error("provider no longer has this event — replay cannot recover it"),
          claim.attempt,
          config,
        );
        result.unrecoverable += 1;
        continue;
      }
      // B15: markApplied is lease-guarded — a false return means the lease
      // was stolen mid-flight and the durable applied transition did NOT
      // commit here. Lease loss is not confirmed recovery: count it
      // separately and leave the row to its current owner (or the next
      // sweep). Only a committed transition counts as replayed.
      const applied = await markApplied(db, spec, key, claim.leaseOwner, config);
      if (applied) {
        result.replayed += 1;
        log.info("replayed provider event", { rail: spec.rail, key, attempt: claim.attempt });
      } else {
        result.leaseLost += 1;
        log.warn("replay domain effect ran but the lease was stolen before markApplied — not counted as replayed", {
          rail: spec.rail,
          key,
          attempt: claim.attempt,
        });
      }
    } catch (err) {
      const failure = await markFailed(
        db,
        spec,
        key,
        claim.leaseOwner,
        err,
        claim.attempt,
        config,
      );
      result.failed += 1;
      log.error("replay failed", {
        rail: spec.rail,
        key,
        attempt: claim.attempt,
        status: failure.status,
        err: sanitizeError(err),
      });
    }
  }
  return result;
}

/** The camelCase property that holds this rail's provider key. */
function keyPropertyFor(spec: InboxTable): string {
  if (spec.rail === "stripe") return "id";
  if (spec.rail === "apple") return "notificationUUID";
  return "messageId";
}

/** The descriptive columns re-claiming must not blank out. */
function rowIdentity(spec: InboxTable, row: Record<string, any>): Record<string, unknown> {
  const keyProp = keyPropertyFor(spec);
  if (spec.rail === "stripe") return { id: row.id, type: row.type };
  if (spec.rail === "apple") {
    return {
      notificationUUID: row.notificationUUID,
      notificationType: row.notificationType,
      subtype: row.subtype ?? null,
      signedDate: row.signedDate ?? null,
    };
  }
  return {
    messageId: row[keyProp],
    notificationType: row.notificationType ?? null,
    subscriptionId: row.subscriptionId ?? null,
    purchaseToken: row.purchaseToken ?? null,
    eventTime: row.eventTime ?? null,
  };
}

/**
 * Stripe replay: re-fetch the event from Stripe's API and re-dispatch it.
 *
 * The fetched event is authoritative by construction — it comes from Stripe,
 * not from a stored body we would have to re-verify.
 */
export function makeStripeReplay(): ReplayOne | null {
  let stripe;
  try {
    stripe = getStripe();
  } catch (err) {
    if (err instanceof StripeNotConfiguredError) return null;
    throw err;
  }
  return async (db, row) => {
    let event;
    try {
      event = await stripe.events.retrieve(row.id);
    } catch (err: any) {
      // Past Stripe's 30-day event retention (or the event never existed).
      if (err?.code === "resource_missing" || err?.statusCode === 404) return "unrecoverable";
      throw err;
    }
    await dispatchStripeEvent(db, event as any, log);
    return "replayed";
  };
}

export interface RunReplayInput {
  db: any;
  /** Max rows per rail per tick. */
  limit?: number;
  config?: InboxConfig;
  /**
   * Apple replay hook (R15). Registered by registerAppleIapRoutes (it holds
   * the rail's verifier): re-verifies the STORED signed payload through the
   * cert chain before dispatching. Absent → Apple rows are reported as
   * reconciliation's to own rather than silently passed.
   */
  appleReplay?: ReplayOne | null;
  /**
   * Google replay hook. Registered by registerGooglePlayRoutes; re-runs the
   * verify-then-write from the row's purchase token, so Google stays the
   * authority on its own state.
   */
  googleReplay?: ReplayOne | null;
  /** Test seam. */
  stripeReplay?: ReplayOne | null;
}

export async function runProviderInboxReplay(input: RunReplayInput): Promise<ReplayResult> {
  const limit = input.limit ?? 50;
  const config = input.config ?? {};
  const stripeReplay =
    input.stripeReplay !== undefined ? input.stripeReplay : makeStripeReplay();
  const appleReplay =
    input.appleReplay !== undefined ? input.appleReplay : getAppleReplayHook();
  const googleReplay =
    input.googleReplay !== undefined ? input.googleReplay : getGoogleReplayHook();

  const rails: ReplayRailResult[] = [];
  rails.push(await replayRail(input.db, STRIPE_INBOX, stripeReplay, limit, config));
  rails.push(await replayRail(input.db, APPLE_INBOX, appleReplay, limit, config));
  rails.push(await replayRail(input.db, GOOGLE_INBOX, googleReplay, limit, config));

  const replayed = rails.reduce((s, r) => s + r.replayed, 0);
  const failed = rails.reduce((s, r) => s + r.failed, 0);
  const unrecoverable = rails.reduce((s, r) => s + r.unrecoverable, 0);
  const leaseLost = rails.reduce((s, r) => s + r.leaseLost, 0);
  // R15: unresolved due work can NEVER aggregate to a clean ok — the
  // pre-fix status ignored unrecoverable rows, so a tick that recovered
  // nothing on a backlogged rail still read `ok`. B15: a lost lease is
  // pending work owned elsewhere, not this tick's success — it also keeps
  // the tick from reading `ok`.
  const status: "ok" | "partial" | "failed" =
    failed === 0 && unrecoverable === 0 && leaseLost === 0
      ? "ok"
      : replayed === 0 && failed > 0 && unrecoverable === 0 && leaseLost === 0
        ? "failed"
        : "partial";
  log.info("provider inbox replay complete", { replayed, failed, unrecoverable, leaseLost, status });
  return { status, rails, replayed, failed, unrecoverable, leaseLost };
}

/**
 * Scheduler-friendly wrapper. The rail hooks come from the registry the
 * route registrars populate at boot (R15) — the actual boot-scheduled entry
 * point now dispatches real Apple and Google recovery, not just Stripe.
 */
export async function runProviderInboxReplayForScheduler(db: any): Promise<JobOutcome> {
  const r = await runProviderInboxReplay({ db });
  // JobOutcome carries `status` plus free-form counters; spread the tallies
  // so the ledger row records what the tick actually did.
  return {
    status: r.status,
    ...{ replayed: r.replayed, failed: r.failed, unrecoverable: r.unrecoverable, leaseLost: r.leaseLost },
  } as JobOutcome;
}
