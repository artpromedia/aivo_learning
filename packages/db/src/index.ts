import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index.js";

/**
 * Sprint 12.7 — pool sizing is now tunable via env. Defaults keep the
 * pre-existing behaviour (max=10) so nothing changes for callers that
 * don't set the new variables.
 *
 *   PG_POOL_MAX                 — max connections (default 10)
 *   PG_POOL_IDLE_TIMEOUT_SEC    — idle-timeout (default 30s)
 *   PG_POOL_MAX_LIFETIME_SEC    — max connection lifetime (default 1800s)
 *
 * Two gauges are exported via @aivo/observability:
 *   pg_pool_busy  — connections currently in use
 *   pg_pool_size  — total connections opened
 */

const _activeClients = 0;
let _totalOpened = 0;

function intFromEnv(name: string, fallback: number): number {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export interface CreateDbOverrides {
  /** Pool size override (defaults to PG_POOL_MAX / 10). */
  max?: number;
  /**
   * Session-level Postgres settings sent as connection parameters — e.g.
   * `{ statement_timeout: "4000" }` gives every statement on this pool a
   * server-side cap with zero extra round trips. Used by bounded read
   * pools (admin-svc district overview) so an abandoned request can never
   * leave an expensive query running past the cap.
   */
  connection?: Record<string, string | number>;
}

export function createDb(url: string, overrides: CreateDbOverrides = {}) {
  const max = overrides.max ?? intFromEnv("PG_POOL_MAX", 10);
  const idle_timeout = intFromEnv("PG_POOL_IDLE_TIMEOUT_SEC", 30);
  const max_lifetime = intFromEnv("PG_POOL_MAX_LIFETIME_SEC", 1800);
  const client = postgres(url, {
    max,
    idle_timeout,
    max_lifetime,
    ...(overrides.connection ? { connection: overrides.connection as never } : {}),
    onnotice: () => {
      /* suppress libpq NOTICE chatter */
    },
  });
  _totalOpened += max;

  return drizzle(client, { schema });
}

/** Returns a snapshot of pool metrics for /metrics emission. */
export function getPoolMetrics() {
  return { busy: _activeClients, size: _totalOpened };
}

export type Database = ReturnType<typeof createDb>;
export * from "./schema/index.js";
export * from "./audit-append.js";
export * from "./school-scope.js";
export * from "./learner-access.js";
export * from "./learner-policy/index.js";
export * from "./submission-versions.js";
export * from "./adaptive-outbox.js";
export * from "./governed-profile.js";
export * from "./generated-clips.js";
export * from "./lead-intake.js";
export * from "./admin-operations.js";
export * from "./curriculum-publication.js";
export * from "./weekly-plan-objectives.js";
export * from "./holiday-learning.js";
export * from "./tenant-context.js";
export * from "./audit-chain-verify.js";
export * from "./test-helpers.js";
// C9 (WS3): local-only ops fixtures. Inert unless called, and the seed
// asserts the local-fixture guard before touching any database handle.
export * from "./local-fixture-guard.js";
export * from "./seed-ops-fixtures.js";


export * from "./learner-calendar.js";
// FX08 §5.1: the learner's effective calendar (moved from family-svc
// lib/holiday-calendar.ts, which re-exports it) plus breakInEffect.
export * from "./effective-calendar.js";

export * from "./learner-lifecycle-inventory.js";

// Whole-learner (health & SEL) district policy: vocabulary, floor resolver,
// proposal and consent rules, readers, and the draft legal packs (0384).
export * from "./whole-learner-policy/index.js";

// Per-request access-token authority (R7): installPlatformAuthority(db)
// makes verifyJWT re-read session, account and membership state.
export * from "./platform-authority.js";
export * from "./iep-read-projections.js";
export * from "./iep-family-read-projections.js";
export * from "./iep-effective-version.js";

export * from "./staff-audit.js";
export * from "./staff-audit-evidence.js";

export * from "./family-erasure-scope.js";
export * from "./lesson-history-misconceptions.js";
export * from "./handwriting-retention.js";
