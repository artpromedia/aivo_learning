/**
 * BX06 — objective → skill mapping and teacher-alignment policy, learning-svc
 * side (cross-area contract A/B/C/G).
 *
 *   A. curriculum_unit_objectives.skill_refs ([{graph, skillId}]) and the
 *      weekly-plan objective objects carry the mapped graph skills plus a
 *      mapping status (proposed | confirmed | unmapped).
 *   B. Which mappings STEER: confirmed always; proposed only when the tenant
 *      policy key tenants.settings.teacherObjectiveProposedMappingsSteer is
 *      strictly true (default false); unmapped never.
 *   C. brain-svc already flattens and filters objectiveDetails[].skillRefs
 *      to the steering ids; learning-svc re-applies B on the rows it reads
 *      itself (B08 objective enrichment, weekly plans).
 *   G. teacherAlignment: learner_settings.alignment_preferences
 *      .teacherAlignment ('on' | 'off'); absent → the tenant default
 *      tenants.settings.teacherAlignmentDefault; absent → 'on' (D-28). 'off'
 *      stops teacher-sourced targets (weekly plan, teacher-published
 *      syllabus) from steering; the teacher target stays visible.
 *
 * Twin of services/brain-svc/.../curriculum_resolver.py flatten_skill_refs /
 * objective_mapping_status / mapping_steers — keep the rules identical.
 */
import { eq } from "drizzle-orm";
import { learnerSettings, tenants } from "@aivo/db";

export type MappingStatus = "proposed" | "confirmed" | "unmapped";

export const PROPOSED_MAPPINGS_STEER_KEY = "teacherObjectiveProposedMappingsSteer";
export const TEACHER_ALIGNMENT_DEFAULT_KEY = "teacherAlignmentDefault";

/**
 * Bare graph skill ids from a stored skill_refs value. Tolerates both shapes
 * — `[{graph, skillId}]` (schema shape; `skill_id` accepted) and plain
 * strings — plus a JSON-encoded string of either. Blank ids are dropped
 * (the wire contract requires non-empty strings); order kept, de-duplicated.
 */
export function flattenSkillRefs(value: unknown): string[] {
  let refs: unknown = value;
  if (typeof refs === "string") {
    const trimmed = refs.trim();
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        refs = JSON.parse(trimmed);
      } catch {
        refs = [trimmed];
      }
    } else {
      refs = trimmed ? [trimmed] : [];
    }
  }
  if (refs && typeof refs === "object" && !Array.isArray(refs)) refs = [refs];
  if (!Array.isArray(refs)) return [];
  const out: string[] = [];
  for (const r of refs) {
    let id = "";
    if (typeof r === "string") id = r.trim();
    else if (r && typeof r === "object") {
      const raw = (r as Record<string, unknown>).skillId ?? (r as Record<string, unknown>).skill_id;
      id = typeof raw === "string" ? raw.trim() : "";
    }
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * The objective's mapping status. A value that predates migration 0346
 * (absent) mirrors its backfill: refs present → confirmed, else unmapped.
 * Unknown values never steer (→ unmapped).
 */
export function normalizeMappingStatus(raw: unknown, refs: readonly string[] = []): MappingStatus {
  if (raw === null || raw === undefined || raw === "") return refs.length > 0 ? "confirmed" : "unmapped";
  const v = String(raw).trim().toLowerCase();
  return v === "proposed" || v === "confirmed" || v === "unmapped" ? v : "unmapped";
}

/** Contract B. */
export function mappingSteers(status: MappingStatus | string | null | undefined, proposedMappingsSteer: boolean): boolean {
  if (status === "confirmed") return true;
  if (status === "proposed") return proposedMappingsSteer === true;
  return false;
}

export type TeacherAlignment = "on" | "off";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TeacherAlignmentPolicy {
  /** Contract B tenant key — strictly true turns proposal steering on. */
  proposedMappingsSteer: boolean;
  /** Contract G — the effective switch for this learner. */
  teacherAlignment: TeacherAlignment;
  /** Where the effective switch came from. */
  teacherAlignmentSource: "learner_setting" | "tenant_default" | "platform_default" | "no_db" | "unreadable";
}

function asSettings(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function alignmentValue(v: unknown): TeacherAlignment | null {
  return v === "on" || v === "off" ? v : null;
}

/**
 * Read the tenant + learner policy that decides whether (and through which
 * mappings) a teacher's objective steers. Fails CLOSED in the riskier
 * direction: an unreadable policy lets no proposal steer and does not steer
 * against a parent's possible 'off' (teacherAlignment 'off', source
 * 'unreadable' — recorded, never silent). No db handle (callers that resolve
 * without one) keeps the platform default.
 */
export async function readTeacherAlignmentPolicy(
  db: any,
  args: { tenantId: string | null; learnerId: string },
): Promise<TeacherAlignmentPolicy> {
  if (!db) return { proposedMappingsSteer: false, teacherAlignment: "on", teacherAlignmentSource: "no_db" };
  // Non-UUID ids (synthetic callers) have no rows to read — not a failure.
  if (!UUID_RE.test(args.learnerId)) {
    return { proposedMappingsSteer: false, teacherAlignment: "on", teacherAlignmentSource: "platform_default" };
  }
  try {
    let tenantSettings: Record<string, unknown> = {};
    if (args.tenantId && UUID_RE.test(args.tenantId)) {
      const [t] = await db.select({ settings: tenants.settings }).from(tenants).where(eq(tenants.id, args.tenantId)).limit(1);
      tenantSettings = asSettings(t?.settings);
    }
    const [ls] = await db
      .select({ alignmentPreferences: learnerSettings.alignmentPreferences })
      .from(learnerSettings)
      .where(eq(learnerSettings.learnerId, args.learnerId))
      .limit(1);
    const learnerChoice = alignmentValue(asSettings(ls?.alignmentPreferences).teacherAlignment);
    const tenantDefault = alignmentValue(tenantSettings[TEACHER_ALIGNMENT_DEFAULT_KEY]);
    return {
      proposedMappingsSteer: tenantSettings[PROPOSED_MAPPINGS_STEER_KEY] === true,
      teacherAlignment: learnerChoice ?? tenantDefault ?? "on",
      teacherAlignmentSource: learnerChoice ? "learner_setting" : tenantDefault ? "tenant_default" : "platform_default",
    };
  } catch {
    return { proposedMappingsSteer: false, teacherAlignment: "off", teacherAlignmentSource: "unreadable" };
  }
}
