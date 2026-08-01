/**
 * Billing→web Focus add-on projector cursor (Phase 19).
 *
 * Apple/Google (and contract) Focus add-on purchases land in billing-svc's
 * append-only `focus_addon_events` table; the web BFF pulls them through the
 * internal poll API (GET /api/internal/focus-addons/events?afterSeq=) and
 * applies them to the local `focus_addon_entitlements` projection via the
 * SAME idempotent upsert the durable web-Stripe consumer uses
 * (services/billing/focusAddons.ts applyFocusAddonLifecycle).
 *
 * One row per upstream source holds the monotone `seq` high-water mark. The
 * advance is guarded (`WHERE last_seq < :next`), so concurrent pollers across
 * instances are safe without a lock — the underlying apply is replay-safe,
 * matching the IEP-worker "idempotent pass, no leader election" convention.
 */
import { pgTable, text, bigint, timestamp } from "drizzle-orm/pg-core";

export const focusAddonEventCursor = pgTable("focus_addon_event_cursor", {
  /** Upstream source id — "billing-svc" today. */
  id: text("id").primaryKey(),
  lastSeq: bigint("last_seq", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type FocusAddonEventCursorRow = typeof focusAddonEventCursor.$inferSelect;
