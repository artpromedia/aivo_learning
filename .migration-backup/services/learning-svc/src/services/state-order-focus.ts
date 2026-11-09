/**
 * BX10 phase 2 item 5 — the planner follows the state's order.
 *
 * When brain-svc's ZIP-jurisdiction tier won (`curriculumSourceTier ===
 * "zip_jurisdiction"`) for a state whose own standards are ingested
 * (`zipJurisdiction.provenance === "state_standards"`), the resolver serves
 * that state's standards for the child's ENROLLED grade in the state's
 * published order (`zipJurisdiction.stateOrder`, contract B.2). The
 * sequencer's focus is then the state's NEXT standard: the first entry (by
 * `order`) whose CCSS crosswalk names skill-graph skills the learner has not
 * all mastered. The window stays [deliveryLevel .. gradeTarget] and BX06's
 * prerequisite-path / bridge rules apply unchanged — this module only picks
 * the focus codes.
 *
 * Proxy states (`ccss_proxy_for_<st>`) carry no state order and keep the
 * normal walk. A teacher syllabus, school or district curriculum, weekly plan
 * or LMS alignment always beats the ZIP (the instructional-target plane only
 * hands a state order to the planner when none of them shaped the target).
 * Pure and deterministic.
 */
import { graphsForSubject } from "./skill-sequencer.js";

export interface StateOrderStandard {
  /** The state's own standard code (e.g. "ZZ.M.2.1"). */
  code: string;
  order: number;
  /** Catalogue skill id (the state skill), not a graph id. */
  skillId: string | null;
  label: string | null;
  /** Catalogue CCSS skill ids the state standard crosswalks to. */
  crosswalk: string[];
  /** Short CCSS codes ("2.NBT.A.1") matched against graph frameworkRefs. */
  crosswalkCodes: string[];
}

export interface StateOrder {
  stateCode: string | null;
  framework: string | null;
  subject: string | null;
  gradeBand: string | null;
  provenance: "state_standards";
  standards: StateOrderStandard[];
}

/** Persisted as `curriculumProvenance.stateStandard` (contract E.3). */
export interface StateStandardFocus {
  stateCode: string | null;
  code: string;
  order: number;
  framework: string | null;
  provenance: "state_standards";
  /** The focus codes handed to the sequencer. */
  crosswalkCodes: string[];
  /** Graph skills the focus names (unmastered first-class destinations). */
  matchedSkillIds: string[];
}

function asStr(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

/**
 * Twin of brain-svc next_grade.crosswalk_code: catalogue CCSS skill id →
 * short CCSS code. "ccss.math.1.oa.a.1" → "1.OA.A.1"; "ccss.ela.rf.k.1" →
 * "RF.K.1"; anything else → null. Used only when the resolver omits
 * `crosswalkCodes`.
 */
export function crosswalkCode(catalogueSkillId: string): string | null {
  const parts = catalogueSkillId.trim().toLowerCase().split(".");
  if (parts[0] !== "ccss") return null;
  if (parts[1] === "math" && parts.length === 6) {
    const [, , g, d, c, n] = parts;
    return `${g!.toUpperCase()}.${d!.toUpperCase()}.${c!.toUpperCase()}.${n}`;
  }
  if (parts[1] === "ela" && parts.length === 5) {
    const [, , strand, g, n] = parts;
    return `${strand!.toUpperCase()}.${g!.toUpperCase()}.${n}`;
  }
  return null;
}

/**
 * The state order the resolver served, or null when the ZIP tier did not
 * win, the state is a CCSS proxy, or the block is malformed. Sorted by
 * `order` ascending (the resolver sorts too; this never trusts it).
 */
export function stateOrderFromContext(context: Record<string, unknown> | null): StateOrder | null {
  if (!context || context.curriculumSourceTier !== "zip_jurisdiction") return null;
  const zj = context.zipJurisdiction;
  if (!zj || typeof zj !== "object") return null;
  const block = zj as Record<string, unknown>;
  if (block.status !== "resolved" || block.provenance !== "state_standards") return null;
  const raw = block.stateOrder;
  if (!raw || typeof raw !== "object") return null;
  const so = raw as Record<string, unknown>;
  const standards: StateOrderStandard[] = (Array.isArray(so.standards) ? so.standards : [])
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .map((s) => {
      const crosswalk = Array.isArray(s.crosswalk)
        ? (s.crosswalk as unknown[]).filter((c): c is string => typeof c === "string" && c.length > 0)
        : [];
      const given = Array.isArray(s.crosswalkCodes)
        ? (s.crosswalkCodes as unknown[]).filter((c): c is string => typeof c === "string" && c.length > 0)
        : null;
      return {
        code: asStr(s.code) ?? "",
        order: typeof s.order === "number" && Number.isFinite(s.order) ? s.order : Number.NaN,
        skillId: asStr(s.skillId),
        label: asStr(s.label),
        crosswalk,
        crosswalkCodes: given ?? crosswalk.map(crosswalkCode).filter((c): c is string => c !== null),
      };
    })
    .filter((s) => s.code.length > 0 && Number.isFinite(s.order))
    .sort((a, b) => a.order - b.order);
  if (standards.length === 0) return null;
  return {
    stateCode: asStr(so.stateCode),
    framework: asStr(so.framework) ?? asStr(block.framework),
    subject: asStr(so.subject),
    gradeBand: asStr(so.gradeBand),
    provenance: "state_standards",
    standards,
  };
}

/**
 * The state's NEXT standard for this learner: the first entry (by order)
 * with crosswalk codes whose matching graph skills are not all mastered. A
 * standard whose crosswalk names no graph skill cannot be taught yet and is
 * passed over (never invented). Null when every standard is covered.
 */
export function selectStateStandardFocus(
  stateOrder: StateOrder | null,
  subject: string,
  masteredSkillIds: ReadonlySet<string>,
): StateStandardFocus | null {
  if (!stateOrder) return null;
  const skills = graphsForSubject(subject).flatMap((g) => g.skills);
  for (const std of stateOrder.standards) {
    if (std.crosswalkCodes.length === 0) continue;
    const codes = new Set(std.crosswalkCodes);
    const matched = skills.filter((s) => (s.frameworkRefs ?? []).some((r) => codes.has(r.code))).map((s) => s.id);
    if (matched.length === 0) continue;
    if (matched.every((id) => masteredSkillIds.has(id))) continue;
    return {
      stateCode: stateOrder.stateCode,
      code: std.code,
      order: std.order,
      framework: stateOrder.framework,
      provenance: "state_standards",
      crosswalkCodes: [...std.crosswalkCodes],
      matchedSkillIds: [...new Set(matched)],
    };
  }
  return null;
}
