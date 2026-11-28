/**
 * D-08: an approved difficulty variation (recommendation-svc writes it to the
 * learner's `curriculum_alignment.delivery_level_variations[subject]`) changes
 * the lesson /prepare serves:
 *   - later_start: the learner keeps `fromBand` until `afterDate` passes or
 *     `afterLessons` lessons are done, then is served `targetBand`;
 *   - smaller_step: the learner stays at `fromBand`, served in chunked steps;
 *   - narrower_scope: the band change reaches only the named subject;
 *   - same_level_with_supports: the band stays and the supports turn on
 *     render flags.
 * Supports recorded with any variation turn on their render flags too.
 */
import { and, eq, gte, sql } from "drizzle-orm";
import { lessonSessions } from "@aivo/db";
import { graphsForSubject } from "./serving-subject-graphs.js";

export type AppliedVariationKind = "smaller_step" | "later_start" | "narrower_scope" | "same_level_with_supports";

export interface ActiveAppliedVariation {
  kind: AppliedVariationKind;
  subjectKey: string;
  recommendationId: string | null;
  fromBand: string | null;
  targetBand: string | null;
  /** The band this lesson is served at. */
  servedBand: string | null;
  /** later_start only: true while the change is still waiting. */
  deferred: boolean;
  presentationStep: string | null;
  skillStrand: string | null;
  supports: string[];
  /** The render flags the variation turned on. */
  renderFlags: string[];
}

const KINDS = new Set<string>(["smaller_step", "later_start", "narrower_scope", "same_level_with_supports"]);

const SUPPORT_RENDER_FLAGS: Record<string, readonly string[]> = {
  more_visual_support: ["visualsFirst"],
  shorter_sessions: ["chunking"],
  slower_pacing: ["extraWaitTime"],
  extra_worked_examples: ["chunking"],
  read_aloud_emphasis: ["readAloudAuto"],
  fewer_items_per_page: ["chunking"],
  check_in_breaks: ["extraWaitTime"],
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function activeAppliedVariation(
  learnerAlignment: unknown,
  subjectKey: string | null,
  now: Date,
  lessonsSinceApplied: number | null,
): ActiveAppliedVariation | null {
  if (!subjectKey || !learnerAlignment || typeof learnerAlignment !== "object") return null;
  const all = (learnerAlignment as Record<string, unknown>).delivery_level_variations;
  if (!all || typeof all !== "object") return null;
  const entry = (all as Record<string, unknown>)[subjectKey];
  if (!entry || typeof entry !== "object") return null;
  const e = entry as Record<string, unknown>;
  const kind = str(e.kind);
  if (!kind || !KINDS.has(kind)) return null;
  const scoped = str(e.subjectKey);
  if (kind === "narrower_scope" && scoped && scoped !== subjectKey) return null;
  const fromBand = str(e.fromBand);
  const targetBand = str(e.targetBand);
  let deferred = false;
  if (kind === "later_start") {
    const afterDate = str(e.afterDate);
    const afterLessons = typeof e.afterLessons === "number" ? e.afterLessons : null;
    const dateDue = afterDate ? !(Date.parse(afterDate) > now.getTime()) : null;
    const lessonsDue = afterLessons !== null ? (lessonsSinceApplied ?? 0) >= afterLessons : null;
    deferred = !(dateDue === true || lessonsDue === true);
  }
  const servedBand =
    kind === "later_start" ? (deferred ? fromBand : targetBand) : kind === "narrower_scope" ? targetBand : fromBand;
  const supports = [...new Set([...strList(e.addedSupports), ...strList(e.structuredSupports)])];
  const flags = new Set<string>();
  if (kind === "smaller_step") flags.add("chunking");
  for (const s of supports) for (const f of SUPPORT_RENDER_FLAGS[s] ?? []) flags.add(f);
  return {
    kind: kind as AppliedVariationKind,
    subjectKey,
    recommendationId: str(e.recommendationId),
    fromBand,
    targetBand,
    servedBand,
    deferred,
    presentationStep: str(e.presentationStep),
    skillStrand: str(e.skillStrand),
    supports,
    renderFlags: [...flags].sort(),
  };
}

/** When the variation was recorded, for counting later_start lessons. */
export function appliedVariationRecordedAt(learnerAlignment: unknown, subjectKey: string | null): Date | null {
  if (!subjectKey || !learnerAlignment || typeof learnerAlignment !== "object") return null;
  const entry = ((learnerAlignment as Record<string, any>).delivery_level_variations ?? {})[subjectKey];
  const at = entry && typeof entry === "object" ? Date.parse(String(entry.recordedAt ?? "")) : NaN;
  return Number.isFinite(at) ? new Date(at) : null;
}

/** D-08 later_start: lessons of this subject the learner completed since the variation was applied. */
export async function completedLessonsSince(db: any, learnerId: string, subject: string, since: Date): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.subject, subject),
        eq(lessonSessions.status, "COMPLETED"),
        gte(lessonSessions.completedAt, since),
      ),
    );
  return Number(row?.n ?? 0);
}

/** The alignment the planner reads: this subject's delivery level is the variation's served band. */
export function alignmentWithAppliedVariation<T extends Record<string, unknown>>(
  alignment: T,
  variation: ActiveAppliedVariation | null,
): T {
  if (!variation?.servedBand) return alignment;
  const levels =
    alignment.delivery_levels && typeof alignment.delivery_levels === "object"
      ? (alignment.delivery_levels as Record<string, unknown>)
      : {};
  return { ...alignment, delivery_levels: { ...levels, [variation.subjectKey]: variation.servedBand } };
}

/** The render profile with the variation's flags turned on (never turned off). */
export function renderProfileWithAppliedVariation<T extends object | null | undefined>(
  profile: T,
  variation: ActiveAppliedVariation | null,
): T {
  if (!variation || variation.renderFlags.length === 0) return profile;
  const on = Object.fromEntries(variation.renderFlags.map((f) => [f, true]));
  return { ...(profile ?? {}), ...on } as T;
}

const strandToken = (value: string): string => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/**
 * D-08: the subject's graph skills in a named strand — the skill's sub-domain
 * (e.g. "fractions") or a dotted segment of its id (e.g. "NF" in
 * "ccss-math.3.NF.A.1"). Empty when nothing matches, so the walk is unchanged.
 */
export function skillIdsInStrand(subject: string, strand: string): Set<string> {
  const want = strandToken(strand);
  const out = new Set<string>();
  if (!want) return out;
  for (const g of graphsForSubject(subject)) {
    for (const sk of g.skills) {
      const subDomain = sk.subDomain ? strandToken(sk.subDomain) : null;
      if (subDomain === want || sk.id.split(".").some((part) => strandToken(part) === want)) out.add(sk.id);
    }
  }
  return out;
}
