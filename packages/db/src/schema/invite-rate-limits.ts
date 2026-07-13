import { integer, index, pgTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

/**
 * Durable, multi-replica-safe token bucket for invitation endpoints
 * (family-svc collaboration invites, identity-svc district invitations).
 *
 * Replaces the process-local `Map` buckets in family-svc (and adds the
 * missing per-inviter throttle in identity-svc) so invite spam protection
 * actually holds across replicas — same design as `billingRateLimits`.
 *
 * One row per `(scope, subject)` window. Hourly and daily windows are two
 * separate rows, distinguished by a `:h` / `:d` scope suffix (e.g.
 * `family_invite:h` / `family_invite:d`). The limiter resets a row when its
 * window expires via a single atomic `INSERT … ON CONFLICT DO UPDATE …
 * RETURNING` (see each service's `lib/invite-rate-limit.ts`).
 *
 * `windowStart` records when the current window opened (observability /
 * debugging); `resetAt` is authoritative for expiry. The `resetAt` index
 * keeps the opportunistic expiry sweep (DELETE … WHERE reset_at < now() -
 * interval '7 days') cheap.
 */
export const inviteRateLimits = pgTable(
  "invite_rate_limits",
  {
    scope: varchar("scope", { length: 64 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    count: integer("count").notNull().default(0),
    windowStart: timestamp("window_start", { withTimezone: true }),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
  },
  (t) => ({
    pk: uniqueIndex("invite_rate_limits_pk").on(t.scope, t.subject),
    resetIdx: index("invite_rate_limits_reset_idx").on(t.resetAt),
  }),
);
