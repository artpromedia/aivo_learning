/**
 * AIVO Pad deposit refunds — the ONE service-owned, provider-aware refund
 * operation (B05). Parent self-service (`POST /api/waitlist/reservations/:id/
 * refund`) and platform operators (admin-svc → `POST /api/internal/pad-
 * deposits/:id/refund`) both land here; there is no other code path that may
 * set a reservation to `refunded`.
 *
 * Lifecycle of one reservation's refund (`pad_deposit_refunds`, unique per
 * reservation):
 *
 *   claim    (tx, row locks)  reservation held → refund_pending;
 *                             operation → requested, attempt n, key k(n)
 *   send     (no tx)          gateway.refund(amount/currency/ref FROM THE
 *                             STORED DEPOSIT, idempotencyKey k(n))
 *   apply    (tx, row locks)  succeeded   → operation succeeded, reservation refunded
 *                             pending     → operation pending (reservation stays refund_pending)
 *                             failed      → operation failed, reservation back to held
 *                             unknown     → operation reconciling
 *   reconcile (leased)        lookupRefund → apply; not_found → resend with the
 *                             SAME key k(n) → apply; lookup unavailable → reconciling
 *
 * Guarantees:
 *  - The operation row exists before money can move, so a crash or a DB error
 *    after the PSP succeeded leaves `requested`/`reconciling`, which the
 *    reconciler resolves through provider truth — it never re-sends with a new
 *    key, so the deposit is paid back once.
 *  - Concurrent parent/operator requests serialize on the reservation row
 *    lock: the first claims, the rest read the in-flight operation back.
 *  - A timeout is `unknown` → reconciling, never failed and never refunded.
 *  - A missing/invalid payment reference blocks before any state change.
 *  - k(1) = `pad-refund:<code>` — the key the pre-B05 web path used, so a
 *    refund that path already sent is the same identity at the provider.
 */
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  derivePadDepositState,
  isPadRefundOperationStatus,
  type PadDepositState,
  type PadRefundReceipt,
} from "@aivo/admin-contracts/pad-deposit";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publicContentTenantId } from "../blog/service";
import {
  gatewayByName as realGatewayByName,
  type PaymentGateway,
  type RefundLookupResult,
  type RefundResult,
} from "../billing/gateways";
import { maskPadEmail } from "./pad-waitlist";

export type PadRefundVia = "parent" | "operator";
export interface PadRefundActor {
  id: string;
  role: string;
}

export interface PadRefundDeps {
  gatewayByName: (name: string) => Pick<PaymentGateway, "refund" | "lookupRefund"> | null;
}
const DEFAULT_DEPS: PadRefundDeps = { gatewayByName: realGatewayByName };

export type PadRefundOutcome =
  | "refunded"
  | "refund_pending"
  | "refund_reconciling"
  | "refund_failed"
  | "not_found"
  | "not_refundable"
  | "payment_reference_missing";

export interface PadRefundResponse {
  outcome: PadRefundOutcome;
  /** null only for not_found (no enumeration of other people's deposits). */
  receipt: PadRefundReceipt | null;
}

/** Statuses the reconciler owns: provider truth not yet recorded. */
const IN_FLIGHT = ["requested", "pending", "reconciling"] as const;
const RECONCILE_LEASE_MS = 2 * 60_000;

/** Provider idempotency key for attempt n. Attempt 1 keeps the pre-B05 key. */
export function padRefundIdempotencyKey(code: string, attemptNo: number): string {
  return attemptNo <= 1 ? `pad-refund:${code}` : `pad-refund:${code}:a${attemptNo}`;
}

/** A payment reference the provider can refund against. */
export function hasRefundablePaymentRef(gatewayRef: string): boolean {
  const ref = gatewayRef.trim();
  return ref.length > 0 && !ref.startsWith("failed_");
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/* ------------------------------------------------------------------ reads */

export function buildPadRefundReceipt(
  reservation: s.PadReservationRow,
  refund: s.PadDepositRefundRow | null,
): PadRefundReceipt {
  const state = derivePadDepositState(reservation.status, refund?.status ?? null);
  return {
    reservationId: reservation.id,
    refundId: refund?.id ?? null,
    state,
    operationStatus: refund && isPadRefundOperationStatus(refund.status) ? refund.status : null,
    attempt: refund?.attemptCount ?? 0,
    amountCents: refund?.amountCents ?? reservation.amountCents,
    currency: refund?.currency ?? reservation.currency,
    providerRefundId: refund?.providerRefundId || null,
    failureReason: refund?.failureReason || null,
    sandbox: refund?.sandbox ?? false,
    requestedAt: refund?.requestedAt ? refund.requestedAt.toISOString() : null,
    confirmedAt: refund?.confirmedAt ? refund.confirmedAt.toISOString() : null,
  };
}

/** Refund operations for a set of reservations, keyed by reservation id. */
export async function refundsByReservation(
  db: Db,
  reservationIds: string[],
): Promise<Map<string, s.PadDepositRefundRow>> {
  const out = new Map<string, s.PadDepositRefundRow>();
  if (reservationIds.length === 0) return out;
  const rows = await db
    .select()
    .from(s.padDepositRefunds)
    .where(
      and(
        eq(s.padDepositRefunds.tenantId, publicContentTenantId()),
        inArray(s.padDepositRefunds.reservationId, reservationIds),
      ),
    );
  for (const r of rows) out.set(r.reservationId, r);
  return out;
}

async function readReceipt(db: Db, reservationId: string): Promise<PadRefundReceipt | null> {
  const tenantId = publicContentTenantId();
  const [reservation] = await db
    .select()
    .from(s.padReservations)
    .where(and(eq(s.padReservations.tenantId, tenantId), eq(s.padReservations.id, reservationId)))
    .limit(1);
  if (!reservation) return null;
  const [refund] = await db
    .select()
    .from(s.padDepositRefunds)
    .where(and(eq(s.padDepositRefunds.tenantId, tenantId), eq(s.padDepositRefunds.reservationId, reservationId)))
    .limit(1);
  return buildPadRefundReceipt(reservation, refund ?? null);
}

/* ------------------------------------------------------------------ audit */

async function safeAudit(
  db: Db,
  actor: PadRefundActor,
  action: string,
  reservation: Pick<s.PadReservationRow, "id" | "code" | "amountCents" | "currency" | "gateway" | "email">,
  details: Record<string, unknown>,
): Promise<void> {
  // The money operation's truth lives in pad_deposit_refunds; an audit write
  // failure must not turn a recorded provider result into an error response.
  try {
    await appendAudit(db, {
      tenantId: publicContentTenantId(),
      actorId: actor.id,
      actorRole: actor.role,
      action,
      resource: `pad-reservation:${reservation.id}`,
      details: {
        code: reservation.code,
        amountCents: reservation.amountCents,
        currency: reservation.currency,
        gateway: reservation.gateway,
        email: maskPadEmail(reservation.email),
        ...details,
      },
    });
  } catch (err) {
    console.error(`[pad-refund] audit ${action} failed for ${reservation.id}:`, err);
  }
}

/* ------------------------------------------------------------------ claim */

export type PadRefundClaim =
  | { kind: "claimed"; reservation: s.PadReservationRow; refund: s.PadDepositRefundRow; attemptId: string }
  | { kind: "in_flight"; reservation: s.PadReservationRow; refund: s.PadDepositRefundRow | null }
  | { kind: "not_found" }
  | { kind: "not_refundable"; reservation: s.PadReservationRow; refund: s.PadDepositRefundRow | null }
  | { kind: "payment_reference_missing"; reservation: s.PadReservationRow; refund: s.PadDepositRefundRow | null };

export interface PadRefundRequestInput {
  reservationId: string;
  actor: PadRefundActor;
  via: PadRefundVia;
  /** Parent self-service scope: only the depositor's own reservation. null for operators. */
  ownerEmailNorm: string | null;
  /** Operator reason (required by the operator entrypoint). */
  reason?: string;
}

/**
 * Atomically claim the reservation's refund. Persists the operation (and the
 * attempt row) BEFORE any provider call. Exported for crash-window tests.
 */
export async function claimPadDepositRefund(
  db: Db,
  input: PadRefundRequestInput,
  deps: PadRefundDeps = DEFAULT_DEPS,
): Promise<PadRefundClaim> {
  const tenantId = publicContentTenantId();
  return db.transaction(async (tx: Tx) => {
    const [reservation] = await tx
      .select()
      .from(s.padReservations)
      .where(and(eq(s.padReservations.tenantId, tenantId), eq(s.padReservations.id, input.reservationId)))
      .for("update");
    if (!reservation) return { kind: "not_found" } as const;
    // Same answer as a missing row: a parent cannot learn another depositor's reservation exists.
    if (input.ownerEmailNorm !== null && reservation.emailNorm !== input.ownerEmailNorm) {
      return { kind: "not_found" } as const;
    }
    const [existing] = await tx
      .select()
      .from(s.padDepositRefunds)
      .where(eq(s.padDepositRefunds.reservationId, reservation.id))
      .for("update");
    const refund = existing ?? null;

    if (reservation.status === "refund_pending") return { kind: "in_flight", reservation, refund } as const;
    if (reservation.status !== "held") return { kind: "not_refundable", reservation, refund } as const;
    // A held row may only carry a FAILED earlier attempt; anything else is an
    // inconsistency for an operator to resolve, not something to paper over.
    if (refund && refund.status !== "failed") return { kind: "not_refundable", reservation, refund } as const;
    if (
      !deps.gatewayByName(reservation.gateway) ||
      !hasRefundablePaymentRef(reservation.gatewayRef) ||
      reservation.amountCents <= 0
    ) {
      return { kind: "payment_reference_missing", reservation, refund } as const;
    }

    const now = new Date();
    const attemptNo = (refund?.attemptCount ?? 0) + 1;
    const idempotencyKey = padRefundIdempotencyKey(reservation.code, attemptNo);
    const values = {
      amountCents: reservation.amountCents,
      currency: reservation.currency,
      gateway: reservation.gateway,
      paymentRef: reservation.gatewayRef,
      status: "requested",
      attemptCount: attemptNo,
      idempotencyKey,
      providerRefundId: "",
      failureReason: "",
      sandbox: false,
      requestedVia: input.via,
      requestedByActorId: input.actor.id,
      requestedByRole: input.actor.role,
      reason: (input.reason ?? "").slice(0, 500),
      reconcileLeaseUntil: null,
      requestedAt: now,
      lastAttemptAt: now,
      confirmedAt: null,
      updatedAt: now,
    };
    const [claimed] = refund
      ? await tx
          .update(s.padDepositRefunds)
          .set({ ...values, version: refund.version + 1 })
          .where(and(eq(s.padDepositRefunds.id, refund.id), eq(s.padDepositRefunds.version, refund.version)))
          .returning()
      : await tx
          .insert(s.padDepositRefunds)
          .values({ tenantId, reservationId: reservation.id, ...values })
          .returning();
    if (!claimed) throw new Error("pad refund claim lost its version check under a row lock");

    const [attempt] = await tx
      .insert(s.padDepositRefundAttempts)
      .values({
        refundId: claimed.id,
        attemptNo,
        idempotencyKey,
        kind: "request",
        actorId: input.actor.id,
        actorRole: input.actor.role,
        outcome: "sent",
      })
      .returning({ id: s.padDepositRefundAttempts.id });

    const [updatedReservation] = await tx
      .update(s.padReservations)
      .set({ status: "refund_pending", updatedAt: now })
      .where(and(eq(s.padReservations.id, reservation.id), eq(s.padReservations.status, "held")))
      .returning();
    return { kind: "claimed", reservation: updatedReservation, refund: claimed, attemptId: attempt.id } as const;
  });
}

/* ------------------------------------------------------------------ apply */

export type ProviderTruth =
  | Pick<RefundResult, "status" | "providerRefundId" | "failureReason" | "sandbox">
  | { status: "unknown"; sandbox: boolean; failureReason?: string; providerRefundId?: string };

export interface ApplyInput {
  refundId: string;
  attemptNo: number;
  attemptId: string;
  truth: ProviderTruth;
  confirmedBy: "provider_response" | "reconciliation";
  actor: PadRefundActor;
}

/**
 * Record provider truth for the current attempt. A no-op when the operation
 * already left the in-flight set or moved to another attempt (a reconciler and
 * the original request racing each other converge on one result).
 */
export async function applyPadRefundResult(db: Db, input: ApplyInput): Promise<PadRefundReceipt | null> {
  const now = new Date();
  const result = await db.transaction(async (tx: Tx) => {
    const [refund] = await tx
      .select()
      .from(s.padDepositRefunds)
      .where(eq(s.padDepositRefunds.id, input.refundId))
      .for("update");
    if (!refund) return null;
    const [reservation] = await tx
      .select()
      .from(s.padReservations)
      .where(eq(s.padReservations.id, refund.reservationId))
      .for("update");
    if (!reservation) return null;

    const outcome = input.truth.status;
    await tx
      .update(s.padDepositRefundAttempts)
      .set({
        outcome,
        providerRefundId: input.truth.providerRefundId ?? "",
        failureReason: input.truth.failureReason ?? "",
        finishedAt: now,
      })
      .where(eq(s.padDepositRefundAttempts.id, input.attemptId));

    const current = refund.attemptCount === input.attemptNo && (IN_FLIGHT as readonly string[]).includes(refund.status);
    if (!current) return { refund, reservation, changed: false as const };

    const nextStatus =
      outcome === "succeeded" ? "succeeded" : outcome === "pending" ? "pending" : outcome === "failed" ? "failed" : "reconciling";
    const [updatedRefund] = await tx
      .update(s.padDepositRefunds)
      .set({
        status: nextStatus,
        providerRefundId: input.truth.providerRefundId || refund.providerRefundId,
        failureReason: nextStatus === "succeeded" || nextStatus === "pending" ? "" : (input.truth.failureReason ?? ""),
        sandbox: input.truth.sandbox,
        confirmedAt: nextStatus === "succeeded" ? now : null,
        reconcileLeaseUntil: null,
        version: refund.version + 1,
        updatedAt: now,
      })
      .where(eq(s.padDepositRefunds.id, refund.id))
      .returning();

    let updatedReservation = reservation;
    if (nextStatus === "succeeded" || nextStatus === "failed") {
      const [r] = await tx
        .update(s.padReservations)
        .set(
          nextStatus === "succeeded"
            ? { status: "refunded", refundedAt: now, updatedAt: now }
            : { status: "held", updatedAt: now },
        )
        .where(and(eq(s.padReservations.id, reservation.id), eq(s.padReservations.status, "refund_pending")))
        .returning();
      if (r) updatedReservation = r;
    }
    return { refund: updatedRefund, reservation: updatedReservation, changed: true as const, previous: refund.status };
  });
  if (!result) return null;

  if (result.changed) {
    const st = result.refund.status;
    const action =
      st === "succeeded"
        ? "pad_deposit_refund" // pre-B05 name, now only ever written on provider confirmation
        : st === "failed"
          ? "pad_deposit_refund_failed"
          : st === "pending"
            ? "pad_deposit_refund_pending"
            : "pad_deposit_refund_reconciling";
    await safeAudit(db, input.actor, action, result.reservation, {
      refundId: result.refund.id,
      attempt: result.refund.attemptCount,
      operationStatus: st,
      providerRefundId: result.refund.providerRefundId || null,
      failureReason: result.refund.failureReason || null,
      confirmedBy: input.confirmedBy,
      sandbox: result.refund.sandbox,
    });
  }
  return buildPadRefundReceipt(result.reservation, result.refund);
}

/* ------------------------------------------------------------------ provider calls */

async function sendRefund(
  gateway: Pick<PaymentGateway, "refund"> | null,
  refund: s.PadDepositRefundRow,
): Promise<ProviderTruth> {
  if (!gateway) return { status: "unknown", sandbox: false, failureReason: "gateway_unavailable" };
  try {
    return await gateway.refund({
      gatewayRef: refund.paymentRef,
      amountCents: refund.amountCents,
      currency: refund.currency,
      idempotencyKey: refund.idempotencyKey,
    });
  } catch (err) {
    // An adapter that throws gives no evidence either way.
    console.error("[pad-refund] provider refund threw:", (err as Error)?.message);
    return { status: "unknown", sandbox: false, failureReason: "provider_outcome_unknown" };
  }
}

async function lookupRefund(
  gateway: Pick<PaymentGateway, "lookupRefund"> | null,
  refund: s.PadDepositRefundRow,
): Promise<RefundLookupResult> {
  if (!gateway) return { status: "unknown", sandbox: false, failureReason: "gateway_unavailable" };
  try {
    return await gateway.lookupRefund({ gatewayRef: refund.paymentRef, idempotencyKey: refund.idempotencyKey });
  } catch (err) {
    console.error("[pad-refund] provider lookup threw:", (err as Error)?.message);
    return { status: "unknown", sandbox: false, failureReason: "provider_lookup_unavailable" };
  }
}

/* ------------------------------------------------------------------ request */

function outcomeForState(state: PadDepositState): PadRefundOutcome {
  switch (state) {
    case "refunded":
      return "refunded";
    case "refund_failed":
      return "refund_failed";
    case "refund_reconciling":
      return "refund_reconciling";
    case "refund_pending":
      return "refund_pending";
    default:
      return "not_refundable";
  }
}

/**
 * Request a deposit refund (parent or operator). Re-authorizes ownership for
 * parents, binds amount/currency/payment reference to the stored deposit, and
 * reports only what the provider confirmed.
 */
export async function requestPadDepositRefund(
  db: Db,
  input: PadRefundRequestInput,
  deps: PadRefundDeps = DEFAULT_DEPS,
): Promise<PadRefundResponse> {
  const claim = await claimPadDepositRefund(db, input, deps);
  switch (claim.kind) {
    case "not_found":
      return { outcome: "not_found", receipt: null };
    case "not_refundable":
      return { outcome: "not_refundable", receipt: buildPadRefundReceipt(claim.reservation, claim.refund) };
    case "in_flight": {
      const receipt = buildPadRefundReceipt(claim.reservation, claim.refund);
      return { outcome: outcomeForState(receipt.state), receipt };
    }
    case "payment_reference_missing":
      await safeAudit(db, input.actor, "pad_deposit_refund_blocked", claim.reservation, {
        via: input.via,
        reason: "payment_reference_missing",
      });
      return {
        outcome: "payment_reference_missing",
        receipt: buildPadRefundReceipt(claim.reservation, claim.refund),
      };
    case "claimed":
      break;
  }

  const { reservation, refund, attemptId } = claim;
  await safeAudit(db, input.actor, "pad_deposit_refund_requested", reservation, {
    refundId: refund.id,
    attempt: refund.attemptCount,
    via: input.via,
    reason: input.reason || null,
  });

  const truth = await sendRefund(deps.gatewayByName(refund.gateway), refund);
  try {
    const receipt = await applyPadRefundResult(db, {
      refundId: refund.id,
      attemptNo: refund.attemptCount,
      attemptId,
      truth,
      confirmedBy: "provider_response",
      actor: input.actor,
    });
    if (receipt) return { outcome: outcomeForState(receipt.state), receipt };
  } catch (err) {
    // Provider answered but we could not record it. The operation stays
    // `requested`; the reconciler will find the provider's refund and record
    // it once. Tell the caller the truth: pending confirmation.
    console.error(`[pad-refund] recording provider result failed for ${refund.id}:`, err);
  }
  const fallback = buildPadRefundReceipt(reservation, refund);
  return { outcome: "refund_pending", receipt: { ...fallback, state: "refund_pending" } };
}

/* ------------------------------------------------------------------ reconcile */

export type PadReconcileOutcome = PadRefundOutcome | "not_in_flight" | "busy";

/**
 * Resolve one in-flight refund against provider truth. Leased, so duplicate
 * reconcilers (two pods, an operator click during a sweep) never act at once.
 * Never sends a refund under a new key: `not_found` re-sends with the SAME
 * key, which the provider deduplicates.
 */
export async function reconcilePadDepositRefund(
  db: Db,
  reservationId: string,
  actor: PadRefundActor,
  deps: PadRefundDeps = DEFAULT_DEPS,
): Promise<{ outcome: PadReconcileOutcome; receipt: PadRefundReceipt | null }> {
  const tenantId = publicContentTenantId();
  const now = new Date();
  const [leased] = await db
    .update(s.padDepositRefunds)
    .set({ reconcileLeaseUntil: new Date(now.getTime() + RECONCILE_LEASE_MS) })
    .where(
      and(
        eq(s.padDepositRefunds.tenantId, tenantId),
        eq(s.padDepositRefunds.reservationId, reservationId),
        inArray(s.padDepositRefunds.status, [...IN_FLIGHT]),
        or(isNull(s.padDepositRefunds.reconcileLeaseUntil), lt(s.padDepositRefunds.reconcileLeaseUntil, now)),
      ),
    )
    .returning();
  if (!leased) {
    const receipt = await readReceipt(db, reservationId);
    if (!receipt) return { outcome: "not_found", receipt: null };
    const inFlight = receipt.state === "refund_pending" || receipt.state === "refund_reconciling";
    return { outcome: inFlight ? "busy" : "not_in_flight", receipt };
  }

  const [attempt] = await db
    .insert(s.padDepositRefundAttempts)
    .values({
      refundId: leased.id,
      attemptNo: leased.attemptCount,
      idempotencyKey: leased.idempotencyKey,
      kind: "reconcile",
      actorId: actor.id,
      actorRole: actor.role,
      outcome: "sent",
    })
    .returning({ id: s.padDepositRefundAttempts.id });

  const gateway = deps.gatewayByName(leased.gateway);
  const lookup = await lookupRefund(gateway, leased);
  let truth: ProviderTruth;
  if (lookup.status === "succeeded" || lookup.status === "pending" || lookup.status === "failed") {
    truth = { status: lookup.status, providerRefundId: lookup.providerRefundId, failureReason: lookup.failureReason, sandbox: lookup.sandbox };
  } else if (lookup.status === "not_found") {
    // The provider holds no refund for this payment: the request never landed.
    // Re-send under the SAME key; if it did land meanwhile, the provider
    // returns that refund instead of creating a second one.
    truth = await sendRefund(gateway, leased);
  } else {
    truth = { status: "unknown", sandbox: lookup.sandbox, failureReason: lookup.failureReason ?? `provider_lookup_${lookup.status}` };
  }

  const receipt = await applyPadRefundResult(db, {
    refundId: leased.id,
    attemptNo: leased.attemptCount,
    attemptId: attempt.id,
    truth,
    confirmedBy: "reconciliation",
    actor,
  });
  if (!receipt) return { outcome: "not_found", receipt: null };
  return { outcome: outcomeForState(receipt.state), receipt };
}

export interface PadReconcileSweepResult {
  examined: number;
  refunded: number;
  failed: number;
  stillInFlight: number;
  skipped: number;
}

/**
 * Reconcile refunds that have waited on provider truth for at least
 * `minAgeMs` (default 2 min, so a request still talking to the PSP is left
 * alone). Run by the in-process scheduler and by operators.
 */
export async function reconcileStalePadDepositRefunds(
  db: Db,
  opts: { minAgeMs?: number; limit?: number } = {},
  deps: PadRefundDeps = DEFAULT_DEPS,
): Promise<PadReconcileSweepResult> {
  const minAgeMs = opts.minAgeMs ?? 120_000;
  const limit = Math.max(1, Math.min(opts.limit ?? 25, 200));
  const cutoff = new Date(Date.now() - minAgeMs);
  const now = new Date();
  const due = await db
    .select({ reservationId: s.padDepositRefunds.reservationId })
    .from(s.padDepositRefunds)
    .where(
      and(
        eq(s.padDepositRefunds.tenantId, publicContentTenantId()),
        inArray(s.padDepositRefunds.status, [...IN_FLIGHT]),
        lt(s.padDepositRefunds.updatedAt, cutoff),
        or(isNull(s.padDepositRefunds.reconcileLeaseUntil), lt(s.padDepositRefunds.reconcileLeaseUntil, now)),
      ),
    )
    .orderBy(asc(s.padDepositRefunds.updatedAt))
    .limit(limit);

  const result: PadReconcileSweepResult = { examined: due.length, refunded: 0, failed: 0, stillInFlight: 0, skipped: 0 };
  const actor = { id: "pad-refund-reconciler", role: "system" };
  for (const row of due) {
    try {
      const r = await reconcilePadDepositRefund(db, row.reservationId, actor, deps);
      if (r.outcome === "refunded") result.refunded += 1;
      else if (r.outcome === "refund_failed") result.failed += 1;
      else if (r.outcome === "refund_pending" || r.outcome === "refund_reconciling") result.stillInFlight += 1;
      else result.skipped += 1;
    } catch (err) {
      result.skipped += 1;
      console.error(`[pad-refund] reconcile ${row.reservationId} failed:`, err);
    }
  }
  return result;
}

/* ------------------------------------------------------------------ historical audit */

export type PadHistoricalRefundFinding =
  | "provider_confirmed"
  | "provider_pending"
  | "provider_refund_failed"
  | "no_provider_refund"
  | "sandbox_reference"
  | "missing_payment_reference"
  | "lookup_unavailable";

export interface PadHistoricalRefundRow {
  reservationId: string;
  code: string;
  amountCents: number;
  currency: string;
  gateway: string;
  refundedAt: string | null;
  finding: PadHistoricalRefundFinding;
  providerRefundId: string | null;
  detail: string | null;
  proposedRepair: string;
  /** True when `apply` recorded provider evidence on the operation. */
  evidenceRecorded: boolean;
}

const PROPOSED_REPAIR: Record<PadHistoricalRefundFinding, string> = {
  provider_confirmed: "None: provider evidence matches. Record it with --apply.",
  provider_pending: "Re-run the audit after the provider settles the refund; do not refund again.",
  provider_refund_failed:
    "Discrepancy: the provider's refund failed but the row says refunded. Confirm in the PSP dashboard, then follow the runbook's manual-repair steps. Do not send another refund automatically.",
  no_provider_refund:
    "Discrepancy: marked refunded with no provider refund. Confirm in the PSP dashboard and with the depositor before any manual repair. Do not send a refund automatically.",
  sandbox_reference: "Sandbox payment reference: no money moved; no provider evidence exists. Close as sandbox.",
  missing_payment_reference: "No payment reference recorded: reconcile manually from PSP records.",
  lookup_unavailable: "Provider lookup unavailable for this gateway; verify in the PSP dashboard.",
};

/**
 * Audit reservations already marked `refunded` whose refund was never
 * provider-confirmed (the `unverified` legacy operations). READ-ONLY toward
 * the provider: this function never calls `refund`. With `apply`, it records
 * provider evidence on operations the provider confirms, and nothing else.
 */
export async function auditHistoricalPadRefunds(
  db: Db,
  opts: { apply?: boolean; actor?: PadRefundActor } = {},
  deps: PadRefundDeps = DEFAULT_DEPS,
): Promise<PadHistoricalRefundRow[]> {
  const tenantId = publicContentTenantId();
  const rows = await db
    .select({ refund: s.padDepositRefunds, reservation: s.padReservations })
    .from(s.padDepositRefunds)
    .innerJoin(s.padReservations, eq(s.padReservations.id, s.padDepositRefunds.reservationId))
    .where(
      and(
        eq(s.padDepositRefunds.tenantId, tenantId),
        eq(s.padDepositRefunds.status, "unverified"),
        eq(s.padReservations.status, "refunded"),
      ),
    )
    .orderBy(asc(s.padReservations.createdAt));

  const actor = opts.actor ?? { id: "pad-refund-audit", role: "system" };
  const report: PadHistoricalRefundRow[] = [];
  for (const { refund, reservation } of rows) {
    let finding: PadHistoricalRefundFinding;
    let providerRefundId: string | null = null;
    let detail: string | null = null;
    if (!hasRefundablePaymentRef(refund.paymentRef)) {
      finding = "missing_payment_reference";
    } else if (refund.paymentRef.startsWith("sbx_")) {
      finding = "sandbox_reference";
    } else {
      const lookup = await lookupRefund(deps.gatewayByName(refund.gateway), refund);
      providerRefundId = lookup.providerRefundId ?? null;
      detail = lookup.failureReason ?? null;
      finding =
        lookup.status === "succeeded"
          ? "provider_confirmed"
          : lookup.status === "pending"
            ? "provider_pending"
            : lookup.status === "failed"
              ? "provider_refund_failed"
              : lookup.status === "not_found"
                ? "no_provider_refund"
                : "lookup_unavailable";
    }

    let evidenceRecorded = false;
    if (opts.apply && finding === "provider_confirmed" && providerRefundId) {
      const now = new Date();
      const [updated] = await db
        .update(s.padDepositRefunds)
        .set({ status: "succeeded", providerRefundId, confirmedAt: now, version: refund.version + 1, updatedAt: now })
        .where(and(eq(s.padDepositRefunds.id, refund.id), eq(s.padDepositRefunds.version, refund.version)))
        .returning({ id: s.padDepositRefunds.id });
      if (updated) {
        evidenceRecorded = true;
        await safeAudit(db, actor, "pad_deposit_refund_evidence_recorded", reservation, {
          refundId: refund.id,
          providerRefundId,
        });
      }
    }

    report.push({
      reservationId: reservation.id,
      code: reservation.code,
      amountCents: reservation.amountCents,
      currency: reservation.currency,
      gateway: reservation.gateway,
      refundedAt: reservation.refundedAt ? reservation.refundedAt.toISOString() : null,
      finding,
      providerRefundId,
      detail,
      proposedRepair: PROPOSED_REPAIR[finding],
      evidenceRecorded,
    });
  }
  return report;
}

/** Count of refunds waiting on provider truth (ops readiness / admin KPI). */
export async function countInFlightPadRefunds(db: Db): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(s.padDepositRefunds)
    .where(and(eq(s.padDepositRefunds.tenantId, publicContentTenantId()), inArray(s.padDepositRefunds.status, [...IN_FLIGHT])));
  return Number(row?.n ?? 0);
}
