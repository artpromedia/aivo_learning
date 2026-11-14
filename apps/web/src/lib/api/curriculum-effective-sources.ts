/**
 * Parent effective curriculum sources (contract §4) — typed client for
 * family-svc `GET /api/family/learners/:learnerId/curriculum/effective-sources`.
 *
 * One server-resolved source per subject for the requested week, from the
 * same resolver that serves lessons. The client never picks a source
 * itself. `kind` and `reason` stay plain strings: a value this client does
 * not know is rendered neutral by the display layer, never as success.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService } from "./wire/transport";

const unavailable = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: {
      code: "SERVICE_UNCONFIGURED",
      message: "This week's sources are not available right now",
      ref: "AIVO-EFFSRC-503",
    },
  });

export type EffectiveSourceKind = "class_source" | "parent_weekly_plan" | "none";

export type EffectiveSourceReason =
  | "class_assignment_active"
  | "parent_plan_this_week"
  | "class_overrides_parent_plan"
  | "no_published_source"
  | "plan_needs_correction"
  | "plan_in_conflict"
  | "outside_effective_window";

export interface EffectiveSourceUpcoming {
  /** `EffectiveSourceKind` minus "none" when recognised. */
  kind: string;
  versionId: string | null;
  weeklyPlanId: string | null;
  title: string | null;
  effectiveFrom: string;
}

export interface EffectiveSource {
  subject: string;
  /** `EffectiveSourceKind` when recognised. */
  kind: string;
  /** `EffectiveSourceReason` when recognised. */
  reason: string;
  versionId: string | null;
  weeklyPlanId: string | null;
  title: string | null;
  classroomName: string | null;
  unit: { id: string | null; title: string } | null;
  objectives: Array<{ id: string; text: string }>;
  comingNext: EffectiveSourceUpcoming[];
}

export interface EffectiveSourcesResponse {
  learnerId: string;
  weekStart: string;
  weekEnd: string;
  /** The resolver could not answer for some subject. */
  degraded: boolean;
  /** The viewer may not mutate. */
  readOnly: boolean;
  sources: EffectiveSource[];
}

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function adaptSource(raw: unknown): EffectiveSource | null {
  const w = record(raw);
  const subject = str(w?.subject);
  if (!w || !subject) return null;
  const unit = record(w.unit);
  const unitTitle = str(unit?.title);
  return {
    subject,
    kind: str(w.kind) ?? "",
    reason: str(w.reason) ?? "",
    versionId: str(w.versionId),
    weeklyPlanId: str(w.weeklyPlanId),
    title: str(w.title),
    classroomName: str(w.classroomName),
    unit: unit && unitTitle ? { id: str(unit.id), title: unitTitle } : null,
    objectives: (Array.isArray(w.objectives) ? w.objectives : []).flatMap((o, index) => {
      const row = record(o);
      const text = str(row?.text);
      return text ? [{ id: str(row?.id) ?? `objective-${index}`, text }] : [];
    }),
    comingNext: (Array.isArray(w.comingNext) ? w.comingNext : []).flatMap((n) => {
      const row = record(n);
      const effectiveFrom = str(row?.effectiveFrom);
      return row && effectiveFrom
        ? [
            {
              kind: str(row.kind) ?? "",
              versionId: str(row.versionId),
              weeklyPlanId: str(row.weeklyPlanId),
              title: str(row.title),
              effectiveFrom,
            },
          ]
        : [];
    }),
  };
}

/**
 * Wire → client. Fails closed on absent fields: a body without the week
 * window or a `sources` array is not an answer (`null`, shown as
 * unavailable); an absent `degraded` is treated as degraded and an absent
 * `readOnly` as read-only, so a partial answer can neither look complete
 * nor unlock a mutation control.
 */
export function adaptEffectiveSources(raw: unknown): EffectiveSourcesResponse | null {
  const w = record(raw);
  const learnerId = str(w?.learnerId);
  const weekStart = str(w?.weekStart);
  const weekEnd = str(w?.weekEnd);
  if (!w || !learnerId || !weekStart || !weekEnd || !Array.isArray(w.sources)) return null;
  const sources = w.sources.flatMap((s) => {
    const source = adaptSource(s);
    return source ? [source] : [];
  });
  return {
    learnerId,
    weekStart,
    weekEnd,
    degraded: w.degraded !== false || sources.length !== w.sources.length,
    readOnly: w.readOnly !== false,
    sources,
  };
}

/** `weekOf` is any date (YYYY-MM-DD) inside the week being asked about. */
export const getEffectiveSources = (learnerId: string, weekOf: string) =>
  viaService<unknown, EffectiveSourcesResponse | null>(
    "family",
    `/api/family/learners/${encodeURIComponent(learnerId)}/curriculum/effective-sources?weekOf=${encodeURIComponent(weekOf)}`,
    adaptEffectiveSources,
    unavailable,
  );
