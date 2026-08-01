/**
 * Billing→web Focus add-on projector bridge (Phase 19).
 *
 * The web BFF's `focus_addon_entitlements` projection is fed by the durable
 * in-process consumer for WEB-Stripe events (focusAddons.ts). Apple ASN /
 * Play RTDN / enterprise-contract lifecycles, however, land in billing-svc's
 * append-only `focus_addon_events` table — its internal poll API
 * (GET /api/internal/focus-addons/events?afterSeq=, bearer
 * INTERNAL_SERVICE_TOKEN) IS the publication seam. This module pulls that
 * seam into the local projection:
 *
 *  - persisted monotone cursor (focus_addon_event_cursor row "billing-svc");
 *  - each event applies through the SAME idempotent upsert the durable
 *    consumer uses (applyFocusAddonLifecycle) — redelivery/overlap across
 *    instances is a no-op, so no leader election is needed (the cursor
 *    advance is guarded `WHERE last_seq < :next`, IEP-worker convention);
 *  - unreachable/misconfigured upstream is QUIET-BUT-LOGGED: the projection
 *    keeps its last-known state and the entitlement resolver keeps reporting
 *    `reconciliationDelayed` truthfully — nothing is invented on error.
 *
 * Config: BILLING_SVC_URL (via lib/services/registry, the same base-URL
 * convention every viaService BFF call uses) + INTERNAL_SERVICE_TOKEN.
 */
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { serviceBaseUrl } from "@/lib/services/registry";
import { applyFocusAddonLifecycle } from "./focusAddons";
import type { FocusAddonLifecyclePayload } from "../../events/types";

const CURSOR_ID = "billing-svc";
const ACTOR = "focus-addon-billing-poller";
const DEFAULT_BATCH = 200;

/** One lifecycle event as the billing-svc poll API serves it. */
export interface BillingFocusAddonEvent {
  seq: number;
  eventType: string;
  tenantId: string;
  learnerId: string;
  addOnId: string;
  provider: string | null;
  status: string;
  granted: boolean;
  occurredAt: string;
  payload: Record<string, unknown>;
}

export interface FocusAddonPollResult {
  /** false = upstream unreachable/unconfigured — projection left untouched. */
  polled: boolean;
  fetched: number;
  applied: number;
  blocked: number;
  cursor: number;
}

/** Read the persisted high-water mark (0 before the first successful pull). */
export async function getFocusAddonCursor(db: Db): Promise<number> {
  const [row] = await db.select().from(s.focusAddonEventCursor).where(eq(s.focusAddonEventCursor.id, CURSOR_ID));
  return row ? Number(row.lastSeq) : 0;
}

/** Guarded monotone advance — a concurrent poller that got further wins. */
async function advanceCursor(db: Db, seq: number): Promise<void> {
  await db
    .insert(s.focusAddonEventCursor)
    .values({ id: CURSOR_ID, lastSeq: seq, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: s.focusAddonEventCursor.id,
      set: { lastSeq: seq, updatedAt: new Date() },
      setWhere: sql`${s.focusAddonEventCursor.lastSeq} < ${seq}`,
    });
}

/** Billing wire event → the lifecycle payload the projection upsert expects. */
export function lifecyclePayloadFromEvent(
  ev: BillingFocusAddonEvent,
  existingExternalRef?: string,
): FocusAddonLifecyclePayload {
  const p = ev.payload ?? {};
  const externalRef =
    typeof p.externalRef === "string" && p.externalRef
      ? p.externalRef
      : (existingExternalRef ?? "");
  return {
    learnerId: ev.learnerId,
    addOnId: ev.addOnId || "focus",
    status: ev.status as FocusAddonLifecyclePayload["status"],
    // provider null = enterprise-contract provisioning (no purchase rail).
    origin: ev.provider ?? "contract",
    externalRef,
    currentPeriodEnd: typeof p.currentPeriodEnd === "string" ? p.currentPeriodEnd : null,
    graceExpiresAt: typeof p.graceExpiresAt === "string" ? p.graceExpiresAt : null,
    cancelAtPeriodEnd: Boolean(p.cancelAtPeriodEnd),
    catalogVersion: typeof p.catalogVersion === "string" ? p.catalogVersion : "",
    effectiveAt: ev.occurredAt,
  };
}

export interface PollOptions {
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  baseUrl?: string | null;
  token?: string | null;
  batchSize?: number;
}

/**
 * One idempotent poll pass: pull events after the persisted cursor, apply
 * each through the replay-safe projection upsert, advance the cursor to the
 * last seq actually processed. Safe to run concurrently across instances.
 */
export async function runFocusAddonPollOnce(db: Db, opts: PollOptions = {}): Promise<FocusAddonPollResult> {
  const base = opts.baseUrl !== undefined ? opts.baseUrl : serviceBaseUrl("billing");
  const token = opts.token !== undefined ? opts.token : (process.env.INTERNAL_SERVICE_TOKEN ?? null);
  const cursor = await getFocusAddonCursor(db);
  if (!base || !token) {
    // Not configured in this topology (e.g. PGlite dev without billing-svc).
    // The projection keeps last-known state; the resolver stays truthful.
    return { polled: false, fetched: 0, applied: 0, blocked: 0, cursor };
  }

  const doFetch = opts.fetchImpl ?? fetch;
  const limit = Math.max(1, Math.min(500, opts.batchSize ?? DEFAULT_BATCH));
  let wire: { events?: BillingFocusAddonEvent[]; nextAfterSeq?: number };
  try {
    const res = await doFetch(`${base}/api/internal/focus-addons/events?afterSeq=${cursor}&limit=${limit}`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    wire = (await res.json()) as typeof wire;
  } catch (err) {
    // Quiet-but-logged: entitlements stay last-known; the resolver already
    // reports reconciliationDelayed for pending rows. Never throw from here.
    console.error("[focus-addon-poller] billing-svc unreachable (projection untouched):", err instanceof Error ? err.message : err);
    return { polled: false, fetched: 0, applied: 0, blocked: 0, cursor };
  }

  const events = Array.isArray(wire.events) ? wire.events : [];
  let applied = 0;
  let blocked = 0;
  let high = cursor;
  for (const ev of events) {
    // Malformed rows are skipped (and never advance the cursor past them).
    if (!ev || typeof ev.seq !== "number" || !ev.tenantId || !ev.learnerId) continue;
    // Preserve a previously projected external ref when the polled event
    // carries none (the web-Stripe path writes real refs; a lifecycle poll
    // must not blank them out).
    const [existing] = await db
      .select({ origin: s.focusAddonEntitlements.origin, externalRef: s.focusAddonEntitlements.externalRef })
      .from(s.focusAddonEntitlements)
      .where(sql`${s.focusAddonEntitlements.tenantId} = ${ev.tenantId} and ${s.focusAddonEntitlements.learnerId} = ${ev.learnerId} and ${s.focusAddonEntitlements.addOnId} = ${ev.addOnId || "focus"}`);
    const keepRef = existing && existing.origin === (ev.provider ?? "contract") ? existing.externalRef : "";
    const payload = lifecyclePayloadFromEvent(ev, keepRef);
    const result = await applyFocusAddonLifecycle(db, ev.tenantId, payload);
    if (result === "applied") applied += 1;
    else blocked += 1;
    await appendAudit(db, {
      tenantId: ev.tenantId,
      actorId: ACTOR,
      actorRole: "system",
      action:
        ev.eventType === "focus.addon.activated"
          ? "focus_addon_activated"
          : ev.eventType === "focus.addon.deactivated"
            ? "focus_addon_deactivated"
            : "focus_addon_lifecycle_changed",
      resource: "billing/focus-addon",
      subjectId: ev.learnerId,
      outcome: result === "blocked" ? "Blocked" : "OK",
      details: {
        seq: ev.seq,
        status: payload.status,
        origin: payload.origin,
        source: "billing-svc-poll",
        ...(result === "blocked" ? { reason: "cross_rail_duplicate_or_invalid" } : {}),
      },
    });
    if (ev.seq > high) high = ev.seq;
  }

  if (high > cursor) await advanceCursor(db, high);
  return { polled: true, fetched: events.length, applied, blocked, cursor: high };
}

let armed = false;

/**
 * Arm the interval poller once per process (bootstrap). Disable with
 * FOCUS_ADDON_POLLER=off; interval via FOCUS_ADDON_POLLER_INTERVAL_MS
 * (default 30s) with ±20% jitter so instances spread out. No-op in tests.
 * The timer never keeps the process alive (unref), mirroring the IEP worker.
 */
export function registerFocusAddonEventPoller(getDb: () => Promise<Db>): void {
  if (armed) return;
  if ((process.env.FOCUS_ADDON_POLLER ?? "on").toLowerCase() === "off") return;
  if (process.env.NODE_ENV === "test") return;
  armed = true;
  const baseMs = Math.max(5_000, Number(process.env.FOCUS_ADDON_POLLER_INTERVAL_MS ?? 30_000));
  const schedule = () => {
    const jitter = baseMs * 0.2 * (Math.random() * 2 - 1);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const db = await getDb();
          await runFocusAddonPollOnce(db);
        } catch (err) {
          console.error("[focus-addon-poller] pass failed:", err);
        } finally {
          schedule();
        }
      })();
    }, baseMs + jitter);
    if (typeof timer.unref === "function") timer.unref();
  };
  schedule();
}

/** Test-only: clear the registration guard. */
export function _resetFocusAddonPollerForTests(): void {
  armed = false;
}
