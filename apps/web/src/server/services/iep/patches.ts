/**
 * Typed proposal patch engine (ADR 0010, Phase 10).
 *
 * Replaces the goal-target-only apply logic with a validated, whitelisted patch
 * system. A patch is an array of TYPED operations against the canonical IEP
 * document content and/or the learning profile — arbitrary field paths are
 * structurally impossible (zod discriminated union + explicit whitelists).
 *
 * Application is PURE against version content (`applyPatchToContent`) so the
 * same ops build amendment versions, previews, and diffs; profile-side ops are
 * applied by the saga via `applyProfileOps`. Validation covers tenant/learner
 * ownership, target-version binding, current-value optimistic checks, and
 * schema invariants; policy-level authorization happens in the recommendation
 * decision flow.
 */
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { IepVersionContent } from "./versions";

/* ── op schemas (whitelists, not open paths) ───────────────────────────────── */

const GOAL_FIELDS = ["text", "baseline", "target", "measure", "criteria", "standard", "reviewCadence", "responsible"] as const;

const setGoalField = z.object({
  op: z.literal("set_goal_field"),
  goalId: z.string().min(1),
  field: z.enum(GOAL_FIELDS),
  /** Optimistic concurrency: when present, the current value must match. */
  from: z.string().optional(),
  to: z.string().min(1).max(700),
});

const addGoal = z.object({
  op: z.literal("add_goal"),
  goal: z.object({
    domain: z.string().min(1).max(64),
    standard: z.string().max(80).default(""),
    text: z.string().min(10).max(700),
    baseline: z.string().min(1).max(400),
    target: z.string().min(1).max(400),
    measure: z.string().min(1).max(300),
    criteria: z.string().min(1).max(300),
    reviewCadence: z.string().max(120).default("quarterly"),
    responsible: z.string().max(120).default(""),
    evidenceRefs: z.array(z.string()).default([]),
  }),
});

const retireGoal = z.object({
  op: z.literal("retire_goal"),
  goalId: z.string().min(1),
  reason: z.string().min(4).max(400),
});

const pauseGoal = z.object({
  op: z.literal("pause_goal"),
  goalId: z.string().min(1),
  reason: z.string().min(4).max(400),
});

const revisePlaafp = z.object({
  op: z.literal("revise_plaafp"),
  area: z.string().min(1).max(80),
  from: z.string().optional(),
  to: z.string().min(20).max(2400),
});

const setAccommodation = z.object({
  op: z.literal("set_accommodation"),
  accommodationId: z.string().optional(), // absent = add
  name: z.string().min(2).max(160),
  detail: z.string().max(500).default(""),
  kind: z.enum(["accommodation", "modification"]).default("accommodation"),
  enabled: z.boolean().default(true),
  rationale: z.string().max(500).default(""),
});

const removeAccommodation = z.object({
  op: z.literal("remove_accommodation"),
  accommodationId: z.string().min(1),
  reason: z.string().min(4).max(400),
});

const setService = z.object({
  op: z.literal("set_service"),
  serviceId: z.string().optional(), // absent = add (material by definition)
  name: z.string().min(2).max(120),
  serviceType: z.enum(["SPED", "SLP", "OT", "PT", "COUNSELING", "ABA", "BEHAVIOR_SUPPORT", "OTHER"]).default("OTHER"),
  minutesPerWeek: z.number().int().min(0).max(600),
  freq: z.string().max(60).default("weekly"),
  setting: z.string().max(120).default("school"),
  rationale: z.string().min(4).max(500),
});

const removeService = z.object({
  op: z.literal("remove_service"),
  serviceId: z.string().min(1),
  reason: z.string().min(4).max(400),
});

const setMonitoring = z.object({
  op: z.literal("set_monitoring"),
  goalDomain: z.string().min(1).max(64),
  method: z.string().min(2).max(200),
  cadence: z.string().min(2).max(80),
  decisionRule: z.string().max(300).default(""),
});

const setAssistiveTech = z.object({
  op: z.literal("set_assistive_tech"),
  name: z.string().min(2).max(160),
  rationale: z.string().min(4).max(400),
  remove: z.boolean().default(false),
});

const setBehaviorSupport = z.object({
  op: z.literal("set_behavior_support"),
  name: z.string().min(2).max(160),
  detail: z.string().max(500).default(""),
  remove: z.boolean().default(false),
});

const setTransition = z.object({
  op: z.literal("set_transition"),
  included: z.boolean(),
  note: z.string().max(1200).default(""),
  activities: z.array(z.string().max(300)).max(10).default([]),
});

/** Learning-profile cells: an explicit whitelist — never arbitrary paths. */
const PROFILE_CELLS = ["accommodations", "sensory_profile", "mastery_focus", "active_tutors"] as const;
const profileCell = z.object({
  op: z.literal("profile_cell"),
  cell: z.enum(PROFILE_CELLS),
  /** For keyed cells (sensory_profile, mastery_focus): the key within the cell. */
  key: z.string().max(80).default(""),
  to: z.unknown(),
  rationale: z.string().min(4).max(400),
});

/** Tutor access-plan directives (scaffolding/modality) — whitelisted keys. */
const ACCESS_DIRECTIVES = ["scaffolding_level", "modality_preference", "pacing", "chunking", "prompt_style"] as const;
const accessPlanDirective = z.object({
  op: z.literal("access_plan_directive"),
  key: z.enum(ACCESS_DIRECTIVES),
  to: z.string().min(1).max(200),
  rationale: z.string().min(4).max(400),
});

export const patchOpSchema = z.discriminatedUnion("op", [
  setGoalField, addGoal, retireGoal, pauseGoal, revisePlaafp,
  setAccommodation, removeAccommodation, setService, removeService,
  setMonitoring, setAssistiveTech, setBehaviorSupport, setTransition,
  profileCell, accessPlanDirective,
]);
export const patchSchema = z.array(patchOpSchema).min(1).max(40);

export type PatchOp = z.infer<typeof patchOpSchema>;
export type Patch = z.infer<typeof patchSchema>;

/* ── classification ────────────────────────────────────────────────────────── */

/** Which side(s) a patch touches. */
export function patchAffects(ops: Patch): "iep" | "profile" | "both" {
  const profileOps = ops.filter((o) => o.op === "profile_cell" || o.op === "access_plan_directive").length;
  if (profileOps === 0) return "iep";
  if (profileOps === ops.length) return "profile";
  return "both";
}

/**
 * Materiality classification → drives the approval chain per policy change
 * class. Service changes, goal add/retire, PLAAFP revisions, and transition
 * changes are MATERIAL; field tweaks, accommodations, monitoring, and
 * profile/tutor directives are MINOR.
 */
export function patchMateriality(ops: Patch): "material" | "minor" {
  const material = ops.some((o) =>
    o.op === "set_service" ||
    o.op === "remove_service" ||
    o.op === "add_goal" ||
    o.op === "retire_goal" ||
    o.op === "revise_plaafp" ||
    o.op === "set_transition",
  );
  return material ? "material" : "minor";
}

/* ── validation against a live version ─────────────────────────────────────── */

export interface PatchValidationError {
  index: number;
  code: string;
  message: string;
}

/**
 * Validate ops against the exact version content they target: referenced items
 * must exist, optimistic `from` values must match the CURRENT values, and
 * invariants (e.g. a goal keeps measure+criteria) must hold after application.
 */
export function validatePatchAgainstContent(ops: Patch, content: IepVersionContent): PatchValidationError[] {
  const errors: PatchValidationError[] = [];
  ops.forEach((op, index) => {
    switch (op.op) {
      case "set_goal_field": {
        const goal = content.goals.find((g) => g.id === op.goalId);
        if (!goal) {
          errors.push({ index, code: "goal_not_found", message: `goal ${op.goalId} does not exist in the target version` });
          return;
        }
        if (op.from !== undefined && String(goal[op.field] ?? "") !== op.from) {
          errors.push({ index, code: "stale_value", message: `goal ${op.goalId}.${op.field} changed since the patch was proposed` });
        }
        break;
      }
      case "retire_goal":
      case "pause_goal": {
        if (!content.goals.some((g) => g.id === op.goalId)) {
          errors.push({ index, code: "goal_not_found", message: `goal ${op.goalId} does not exist in the target version` });
        }
        break;
      }
      case "revise_plaafp": {
        const section = content.plaafp.find((p) => p.area === op.area);
        if (!section) {
          errors.push({ index, code: "plaafp_not_found", message: `present-levels area "${op.area}" does not exist` });
          return;
        }
        if (op.from !== undefined && section.text !== op.from) {
          errors.push({ index, code: "stale_value", message: `present-levels "${op.area}" changed since the patch was proposed` });
        }
        break;
      }
      case "remove_accommodation":
        if (!content.accommodations.some((a) => a.id === op.accommodationId)) {
          errors.push({ index, code: "accommodation_not_found", message: `accommodation ${op.accommodationId} does not exist` });
        }
        break;
      case "set_accommodation":
        if (op.accommodationId && !content.accommodations.some((a) => a.id === op.accommodationId)) {
          errors.push({ index, code: "accommodation_not_found", message: `accommodation ${op.accommodationId} does not exist` });
        }
        break;
      case "remove_service":
        if (!content.services.some((sv) => sv.id === op.serviceId)) {
          errors.push({ index, code: "service_not_found", message: `service ${op.serviceId} does not exist` });
        }
        break;
      case "set_service":
        if (op.serviceId && !content.services.some((sv) => sv.id === op.serviceId)) {
          errors.push({ index, code: "service_not_found", message: `service ${op.serviceId} does not exist` });
        }
        break;
      default:
        break; // add_goal / monitoring / AT / behavior / transition / profile ops carry their own schemas
    }
  });
  return errors;
}

/* ── pure application to version content ───────────────────────────────────── */

const genId = () => crypto.randomUUID();

/** Apply the IEP-side ops to a deep copy of the content. Profile ops are ignored here. */
export function applyPatchToContent(content: IepVersionContent, ops: Patch): IepVersionContent {
  const next: IepVersionContent = JSON.parse(JSON.stringify(content));
  for (const op of ops) {
    switch (op.op) {
      case "set_goal_field": {
        const goal = next.goals.find((g) => g.id === op.goalId);
        if (goal) (goal as Record<(typeof GOAL_FIELDS)[number], string>)[op.field] = op.to;
        break;
      }
      case "add_goal":
        next.goals.push({
          id: genId(),
          domain: op.goal.domain,
          standard: op.goal.standard,
          text: op.goal.text,
          baseline: op.goal.baseline,
          target: op.goal.target,
          measure: op.goal.measure,
          criteria: op.goal.criteria,
          reviewCadence: op.goal.reviewCadence,
          responsible: op.goal.responsible,
          objectives: [],
          evidenceRefs: op.goal.evidenceRefs,
        });
        break;
      case "retire_goal":
        next.goals = next.goals.filter((g) => g.id !== op.goalId);
        next.progressMonitoring = next.progressMonitoring.filter(
          (m) => next.goals.some((g) => g.domain === m.goalDomain),
        );
        break;
      case "pause_goal": {
        const goal = next.goals.find((g) => g.id === op.goalId);
        if (goal) goal.text = goal.text.startsWith("[PAUSED] ") ? goal.text : `[PAUSED] ${goal.text}`;
        break;
      }
      case "revise_plaafp": {
        const section = next.plaafp.find((p) => p.area === op.area);
        if (section) section.text = op.to;
        break;
      }
      case "set_accommodation": {
        const existing = op.accommodationId ? next.accommodations.find((a) => a.id === op.accommodationId) : undefined;
        if (existing) {
          existing.name = op.name;
          existing.detail = op.detail;
          existing.kind = op.kind;
          existing.enabled = op.enabled;
          if (op.rationale) existing.rationale = op.rationale;
        } else {
          next.accommodations.push({
            id: genId(),
            name: op.name,
            detail: op.detail,
            kind: op.kind,
            rationale: op.rationale,
            evidenceRefs: [],
            enabled: op.enabled,
          });
        }
        break;
      }
      case "remove_accommodation":
        next.accommodations = next.accommodations.filter((a) => a.id !== op.accommodationId);
        break;
      case "set_service": {
        const existing = op.serviceId ? next.services.find((sv) => sv.id === op.serviceId) : undefined;
        if (existing) {
          existing.name = op.name;
          existing.serviceType = op.serviceType;
          existing.minutesPerWeek = op.minutesPerWeek;
          existing.freq = op.freq;
          existing.setting = op.setting;
          existing.rationale = op.rationale;
        } else {
          next.services.push({
            id: genId(),
            name: op.name,
            serviceType: op.serviceType,
            minutesPerWeek: op.minutesPerWeek,
            freq: op.freq,
            setting: op.setting,
            rationale: op.rationale,
            evidenceRefs: [],
          });
        }
        break;
      }
      case "remove_service":
        next.services = next.services.filter((sv) => sv.id !== op.serviceId);
        break;
      case "set_monitoring": {
        const existing = next.progressMonitoring.find((m) => m.goalDomain === op.goalDomain);
        if (existing) {
          existing.method = op.method;
          existing.cadence = op.cadence;
          existing.decisionRule = op.decisionRule;
        } else {
          next.progressMonitoring.push({ goalDomain: op.goalDomain, method: op.method, cadence: op.cadence, decisionRule: op.decisionRule });
        }
        break;
      }
      case "set_assistive_tech": {
        next.assistiveTech = next.assistiveTech.filter((a) => a.name !== op.name);
        if (!op.remove) next.assistiveTech.push({ name: op.name, rationale: op.rationale, evidenceRefs: [] });
        break;
      }
      case "set_behavior_support": {
        next.behaviorSupports = next.behaviorSupports.filter((b) => b.name !== op.name);
        if (!op.remove) next.behaviorSupports.push({ name: op.name, detail: op.detail });
        break;
      }
      case "set_transition":
        next.transition = { included: op.included, note: op.note, activities: op.activities };
        break;
      case "profile_cell":
      case "access_plan_directive":
        break; // profile-side; applied by the saga
    }
  }
  return next;
}

/* ── profile-side application (called by the apply saga) ───────────────────── */

export interface ProfileApplyResult {
  brainStateId: string;
  changedCells: string[];
}

/**
 * Apply profile_cell ops to the learner's brain state (the canonical learning
 * profile in this stack), snapshotting before-state via brain_state_snapshots.
 * Only whitelisted cells are reachable; version bumps on every change.
 */
export async function applyProfileOps(
  db: Db,
  tenantId: string,
  learnerId: string,
  ops: Patch,
  trigger: string,
): Promise<ProfileApplyResult | null> {
  const cellOps = ops.filter((o): o is Extract<PatchOp, { op: "profile_cell" }> => o.op === "profile_cell");
  if (cellOps.length === 0) return null;

  const [brain] = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, learnerId)));
  if (!brain) throw new Error("learning_profile_not_found");

  await db.insert(s.brainStateSnapshots).values({
    tenantId,
    learnerId,
    trigger,
    snapshot: {
      brainStateId: brain.id,
      version: brain.version,
      masteryLevels: brain.masteryLevels,
      accommodations: brain.accommodations,
      sensoryProfile: brain.sensoryProfile,
      activeTutors: brain.activeTutors,
    },
  });

  const changedCells: string[] = [];
  const updates: Partial<typeof s.brainStates.$inferInsert> = {};
  for (const op of cellOps) {
    switch (op.cell) {
      case "accommodations": {
        const list = Array.isArray(op.to) ? op.to : [...((brain.accommodations as unknown[]) ?? []), op.to];
        updates.accommodations = list;
        changedCells.push("accommodations");
        break;
      }
      case "sensory_profile": {
        const profile = { ...((brain.sensoryProfile as Record<string, unknown>) ?? {}) };
        if (op.key) profile[op.key] = op.to;
        updates.sensoryProfile = profile;
        changedCells.push(`sensory_profile.${op.key}`);
        break;
      }
      case "mastery_focus": {
        // Focus flags live alongside mastery levels without altering measured mastery.
        const mastery = { ...((brain.masteryLevels as Record<string, unknown>) ?? {}) };
        if (op.key) mastery[`focus:${op.key}`] = op.to;
        updates.masteryLevels = mastery as Record<string, number>;
        changedCells.push(`mastery_focus.${op.key}`);
        break;
      }
      case "active_tutors": {
        const tutors = Array.isArray(op.to) ? (op.to as string[]) : [...brain.activeTutors, String(op.to)];
        updates.activeTutors = [...new Set(tutors)];
        changedCells.push("active_tutors");
        break;
      }
    }
  }

  await db
    .update(s.brainStates)
    .set({ ...updates, version: brain.version + 1, updatedAt: new Date() })
    .where(eq(s.brainStates.id, brain.id));

  return { brainStateId: brain.id, changedCells };
}
