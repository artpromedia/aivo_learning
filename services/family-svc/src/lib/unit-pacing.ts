/**
 * BX06 contract F — unit pacing on publish.
 *
 * brain-svc owns the computation (calendar resolution lives there):
 *   POST /api/brain/pacing/internal/curriculum-versions/{versionId}/unit-pacing
 *   → { units: [{ unitId, pacingStart, pacingEnd }], calendarId, skippedBreakWeeks }
 * It walks each unit's duration_weeks over the resolved calendar for the
 * version's scope (skipping break weeks) and writes the unit dates itself —
 * brain-svc is the ONE writer of curriculum_version_units.pacing_start/end
 * on this path. family-svc only asks, best-effort, and records what
 * happened on the version's provenance so the teacher UI can say whether
 * the syllabus will move with the calendar or (degraded) stays pinned to
 * the first unit. A failure never blocks publish.
 */
import { sql, eq } from "drizzle-orm";
import { curriculumVersions } from "@aivo/db";
import { callInternalService } from "@aivo/security";

export type PacingState = "computed" | "undated" | "degraded";

export interface PacingRecord {
  state: PacingState;
  requestedAt: string;
  datedUnits: number;
  totalUnits: number;
  calendarId: string | null;
  skippedBreakWeeks: unknown;
  reason: string | null;
}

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
  deps: { fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<PacingRecord> {
  const base = (process.env.BRAIN_SVC_URL || "http://localhost:8010").replace(/\/$/, "");
  const requestedAt = (deps.now ?? new Date()).toISOString();
  const result = await callInternalService<UnitPacingWire>({
    serviceName: "family-svc",
    audience: "brain-svc",
    method: "POST",
    url: `${base}/api/brain/pacing/internal/curriculum-versions/${encodeURIComponent(input.versionId)}/unit-pacing`,
    tenantId: input.tenantId ?? undefined,
    idempotencyKey: `unit-pacing|${input.versionId}`,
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

/** Merge the pacing record into the version's provenance (no clobber). */
export async function recordPacing(db: any, versionId: string, record: PacingRecord): Promise<void> {
  await db
    .update(curriculumVersions)
    .set({
      provenance: sql`coalesce(${curriculumVersions.provenance}, '{}'::jsonb) || ${JSON.stringify({ pacing: record })}::jsonb`,
    })
    .where(eq(curriculumVersions.id, versionId));
}

/** The pacing state the teacher UI renders ("not requested" when absent). */
export function pacingFromProvenance(provenance: unknown): PacingRecord | { state: "not_requested" } {
  const p = (provenance ?? {}) as Record<string, unknown>;
  const pacing = p.pacing as PacingRecord | undefined;
  return pacing && typeof pacing === "object" && typeof pacing.state === "string" ? pacing : { state: "not_requested" };
}
