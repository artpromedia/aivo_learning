/**
 * BX06 contract F — unit pacing on publish.
 *
 * brain-svc owns the computation (calendar resolution lives there):
 *   POST /api/brain/pacing/internal/curriculum-versions/{versionId}/unit-pacing
 *   → { units: [{ unitId, pacingStart, pacingEnd }], calendarId, skippedBreakWeeks }
 * It walks each unit's duration_weeks over the resolved calendar for the
 * version's scope (skipping break weeks) and writes the unit dates itself —
 * brain-svc is the ONE writer of curriculum_version_units.pacing_start/end
 * on this path. family-svc asks immediately, retries failures on a bounded
 * backoff, and records the outcome in version provenance so the teacher UI can
 * distinguish computed dates, pending retries, and terminal missing dates.
 * A failure never blocks publish.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { curriculumVersions } from "@aivo/db";
import { callInternalService } from "@aivo/security";
import { sendCurriculumPacingFailureNotice } from "./curriculum-notify.js";

export type PacingState = "computed" | "undated" | "degraded" | "pending" | "failed";

export interface PacingRecord {
  state: PacingState;
  requestedAt: string;
  datedUnits: number;
  totalUnits: number;
  calendarId: string | null;
  skippedBreakWeeks: unknown;
  reason: string | null;
  attempts?: number;
  nextAttemptAt?: string | null;
}

const PACING_RETRY_DELAYS_MS = [5 * 60_000, 30 * 60_000, 2 * 60 * 60_000, 12 * 60 * 60_000, 24 * 60 * 60_000];
const MAX_PACING_RETRIES = PACING_RETRY_DELAYS_MS.length;
const PACING_ATTEMPT_LEASE_MS = 10 * 60_000;

interface UnitPacingWire {
  units: Array<{ unitId: string; pacingStart: string | null; pacingEnd: string | null }>;
  calendarId?: string | null;
  skippedBreakWeeks?: unknown;
}

function parseUnitPacing(json: unknown): UnitPacingWire {
  const body = json as Record<string, unknown> | null;
  if (!body || !Array.isArray(body.units)) throw new Error("unit_pacing_malformed");
  const units = (body.units as unknown[]).map((u) => {
    const row = (u ?? {}) as Record<string, unknown>;
    if (typeof row.unitId !== "string") throw new Error("unit_pacing_malformed");
    const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
    return { unitId: row.unitId, pacingStart: date(row.pacingStart), pacingEnd: date(row.pacingEnd) };
  });
  return {
    units,
    calendarId: typeof body.calendarId === "string" ? body.calendarId : null,
    skippedBreakWeeks: body.skippedBreakWeeks ?? null,
  };
}

/** Ask brain-svc to pace the version's units; never throws. */
export async function requestUnitPacing(
  input: { versionId: string; tenantId: string | null },
  deps: { fetchImpl?: typeof fetch; now?: Date; attempt?: number } = {},
): Promise<PacingRecord> {
  const base = (process.env.BRAIN_SVC_URL || "http://localhost:8010").replace(/\/$/, "");
  const requestedAt = (deps.now ?? new Date()).toISOString();
  const result = await callInternalService<UnitPacingWire>({
    serviceName: "family-svc",
    audience: "brain-svc",
    method: "POST",
    url: `${base}/api/brain/pacing/internal/curriculum-versions/${encodeURIComponent(input.versionId)}/unit-pacing`,
    tenantId: input.tenantId ?? undefined,
    idempotencyKey: `unit-pacing|${input.versionId}|${deps.attempt ?? 0}`,
    body: {},
    timeoutMs: 6_000,
    retries: 1,
    parse: parseUnitPacing,
    fetchImpl: deps.fetchImpl,
  });
  if (!result.ok) {
    return {
      state: "degraded",
      requestedAt,
      datedUnits: 0,
      totalUnits: 0,
      calendarId: null,
      skippedBreakWeeks: null,
      reason: result.error,
    };
  }
  const dated = result.data.units.filter((u) => u.pacingStart && u.pacingEnd).length;
  return {
    state: dated > 0 ? "computed" : "undated",
    requestedAt,
    datedUnits: dated,
    totalUnits: result.data.units.length,
    calendarId: result.data.calendarId ?? null,
    skippedBreakWeeks: result.data.skippedBreakWeeks ?? null,
    // Undated = brain answered but found nothing to walk (e.g. no calendar
    // for the scope): the resolver's labelled first_unit_fallback applies.
    reason: dated > 0 ? null : "no_dated_units",
  };
}

export function initialPacingRecord(record: PacingRecord, now: Date = new Date()): PacingRecord {
  return afterPacingAttempt(record, 0, now);
}

function afterPacingAttempt(record: PacingRecord, attempts: number, now: Date): PacingRecord {
  const base = { ...record, attempts, nextAttemptAt: null };
  if (record.state === "computed" && record.totalUnits > 0 && record.datedUnits === record.totalUnits) {
    return { ...base, state: "computed", reason: null };
  }
  if (record.state === "computed" || record.state === "undated") {
    return {
      ...base,
      state: "failed",
      reason: record.state === "undated" ? record.reason ?? "no_dated_units" : "missing_unit_dates",
    };
  }
  if (attempts >= MAX_PACING_RETRIES) {
    return { ...base, state: "failed", reason: record.reason ?? "pacing_request_failed" };
  }
  const retryAt = new Date(now.getTime() + PACING_RETRY_DELAYS_MS[attempts]!);
  return {
    ...base,
    state: "pending",
    reason: record.reason ?? "pacing_request_failed",
    nextAttemptAt: retryAt.toISOString(),
  };
}

/** Merge the pacing record into the version's provenance (no clobber). */
export async function recordPacing(db: any, versionId: string, record: PacingRecord): Promise<void> {
  await db
    .update(curriculumVersions)
    .set({
      provenance: sql`coalesce(${curriculumVersions.provenance}, '{}'::jsonb) || ${JSON.stringify({ pacing: record })}::jsonb`,
    })
    .where(eq(curriculumVersions.id, versionId));
}

async function claimPacingRetry(
  db: any,
  version: { id: string; provenance: unknown },
  pacing: PacingRecord,
  attempts: number,
  now: Date,
): Promise<boolean> {
  const nextAttemptCondition = pacing.nextAttemptAt
    ? sql`${curriculumVersions.provenance}->'pacing'->>'nextAttemptAt' = ${pacing.nextAttemptAt}`
    : sql`${curriculumVersions.provenance}->'pacing'->>'nextAttemptAt' IS NULL`;
  const leaseRecord = {
    ...pacing,
    attempts,
    nextAttemptAt: new Date(now.getTime() + PACING_ATTEMPT_LEASE_MS).toISOString(),
  };
  const [claimed] = await db
    .update(curriculumVersions)
    .set({
      provenance: sql`coalesce(${curriculumVersions.provenance}, '{}'::jsonb) || ${JSON.stringify({ pacing: leaseRecord })}::jsonb`,
    })
    .where(
      and(
        eq(curriculumVersions.id, version.id),
        inArray(curriculumVersions.status, ["PUBLISHED", "SCHEDULED"]),
        sql`${curriculumVersions.provenance}->'pacing'->>'state' = 'pending'`,
        nextAttemptCondition,
      ),
    )
    .returning({ id: curriculumVersions.id });
  return !!claimed;
}

export async function sweepUnitPacing(
  db: any,
  log: { warn: (o: unknown, m?: string) => void },
  now: Date = new Date(),
  versionIds?: readonly string[],
  deps: { fetchImpl?: typeof fetch; limit?: number } = {},
): Promise<{ retried: number; completed: number; failed: number; skipped: number }> {
  const result = { retried: 0, completed: 0, failed: 0, skipped: 0 };
  if (versionIds?.length === 0) return result;
  const versions = await db
    .select({ id: curriculumVersions.id, tenantId: curriculumVersions.tenantId, provenance: curriculumVersions.provenance })
    .from(curriculumVersions)
    .where(
      and(
        inArray(curriculumVersions.status, ["PUBLISHED", "SCHEDULED"]),
        sql`${curriculumVersions.provenance}->'pacing'->>'state' = 'pending'`,
        sql`coalesce((${curriculumVersions.provenance}->'pacing'->>'nextAttemptAt')::timestamptz, '-infinity'::timestamptz) <= ${now.toISOString()}::timestamptz`,
        versionIds === undefined ? undefined : inArray(curriculumVersions.id, [...versionIds]),
      ),
    )
    .limit(deps.limit ?? 100);

  for (const version of versions) {
    const pacing = pacingFromProvenance(version.provenance) as PacingRecord;
    const dueAt = pacing.nextAttemptAt ? Date.parse(pacing.nextAttemptAt) : 0;
    if (pacing.state !== "pending" || (Number.isFinite(dueAt) && dueAt > now.getTime())) {
      result.skipped++;
      continue;
    }
    const retryNumber = (pacing.attempts ?? 0) + 1;
    try {
      if (!(await claimPacingRetry(db, version, pacing, retryNumber, now))) {
        result.skipped++;
        continue;
      }
      let attempt: PacingRecord;
      try {
        attempt = await requestUnitPacing(
          { versionId: version.id, tenantId: version.tenantId ?? null },
          { fetchImpl: deps.fetchImpl, now, attempt: retryNumber },
        );
      } catch (err) {
        attempt = {
          state: "degraded",
          requestedAt: now.toISOString(),
          datedUnits: 0,
          totalUnits: 0,
          calendarId: null,
          skippedBreakWeeks: null,
          reason: (err as Error)?.message || "pacing_request_failed",
        };
      }
      const updated = afterPacingAttempt({ ...attempt, requestedAt: pacing.requestedAt }, retryNumber, now);
      await recordPacing(db, version.id, updated);
      result.retried++;
      if (updated.state === "failed") {
        result.failed++;
        try {
          await sendCurriculumPacingFailureNotice(db, log, {
            versionId: version.id,
            reason: updated.reason ?? "pacing_failed",
            datedUnits: updated.datedUnits,
            totalUnits: updated.totalUnits,
          });
        } catch (err) {
          log.warn({ err: (err as Error)?.message, versionId: version.id }, "curriculum pacing notice failed");
        }
      } else if (updated.state === "computed") {
        result.completed++;
      }
    } catch (err) {
      log.warn({ err: (err as Error)?.message, versionId: version.id }, "curriculum pacing retry failed");
      result.skipped++;
    }
  }
  return result;
}

/** The pacing state the teacher UI renders ("not requested" when absent). */
export function pacingFromProvenance(provenance: unknown): PacingRecord | { state: "not_requested" } {
  const p = (provenance ?? {}) as Record<string, unknown>;
  const pacing = p.pacing as PacingRecord | undefined;
  return pacing && typeof pacing === "object" && typeof pacing.state === "string" ? pacing : { state: "not_requested" };
}
