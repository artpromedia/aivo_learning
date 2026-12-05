/**
 * CC6 part two (audit U1, U2, S6): a Lesson Studio lesson grounded in the
 * class source the way a Lesson Shell lesson is.
 *
 * A Studio assignment made for a curriculum objective already records its
 * unit and binding when it is published (CC4, `studioCurriculumColumns`).
 * Generation now uses the same facts:
 *
 *   - `curriculum_context` (what ai-svc records with the call) carries the
 *     Shell's blocks: the active unit, the class-objective block (binding and
 *     the lesson's role), the objective's teacher constraints and source
 *     anchor, and `teacher_material` in the wire shape.
 *   - The Studio model reads only the kit's request context. Its one channel
 *     for teacher text is `sourceMaterials`, which the kit's system prompt
 *     treats as quoted source with no authority over tools, policy, scoring
 *     or output. The teacher constraints and the material excerpts go there,
 *     after the passages the assignment brought itself.
 *
 * As in the Shell (SG08, CC6 part one), only a lesson that teaches the class
 * objective (binding `bound`) gets the class source's constraints, anchor and
 * material. An unbound Studio lesson gets the unit and the practice-only
 * role, and nothing that could make it pass for the class objective.
 *
 * Off unless LEARNING_STUDIO_CLASS_GROUNDING is `on`. The material also needs
 * LEARNING_TEACHER_MATERIAL=on and family-svc's URL and internal key; without
 * them the constraints and anchor still apply.
 */
import { and, eq, sql } from "drizzle-orm";
import { curriculumUnitObjectives, lessonStudioGenerations } from "@aivo/db";
import {
  normalizeSourceAnchor,
  normalizeTeacherConstraints,
  type CurriculumObjectiveBinding,
  type CurriculumSourceAnchor,
} from "@aivo/pedagogy";
import {
  sha256Hex,
  stableStringify,
  teacherMaterialKeyPart,
  teacherMaterialWire,
  type TeacherMaterialExcerpt,
} from "@aivo/aivo-intelligence-contracts";
import { fetchTeacherMaterialOutcome } from "./teacher-material.js";
import { studioCurriculumColumns } from "./lesson-studio-provenance.js";
import { classObjectiveBlockFor, classSourceBlockFor } from "./lesson-script-generator.js";
import { studioScopeOf, type ResolvedStudioPlan, type StudioAssignmentRow, type StudioObjective } from "./lesson-studio-plan.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

export const STUDIO_CLASS_GROUNDING_ENV = "LEARNING_STUDIO_CLASS_GROUNDING";

export function studioClassGroundingEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env[STUDIO_CLASS_GROUNDING_ENV] ?? "").trim().toLowerCase() === "on";
}

export interface StudioClassGrounding {
  curriculumVersionId: string;
  unitId: string;
  unitTitle: string | null;
  objectiveId: string;
  binding: CurriculumObjectiveBinding;
  /** Empty unless the binding is `bound`. */
  teacherConstraints: string[];
  /** Null unless the binding is `bound`. */
  sourceAnchor: CurriculumSourceAnchor | null;
  /** Empty unless the binding is `bound` and the material is switched on. */
  teacherMaterial: TeacherMaterialExcerpt[];
  /** False when family-svc did not answer, so the material is unknown rather than absent. */
  materialComplete: boolean;
}

/** The class source of a Studio assignment's objective, or null (off, or not a tenant-visible curriculum objective). */
export async function studioClassGroundingFor(
  db: DbLike,
  input: { tenantId: string; learnerId: string; objective: StudioObjective; env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch },
): Promise<StudioClassGrounding | null> {
  const env = input.env ?? process.env;
  if (!studioClassGroundingEnabled(env)) return null;
  const columns = await studioCurriculumColumns(db, { tenantId: input.tenantId, learnerId: input.learnerId, objective: input.objective });
  if (!columns) return null;
  const binding = columns.curriculumProvenance.objectiveBinding as CurriculumObjectiveBinding;
  const unitTitle = (columns.curriculumProvenance.unitTitle as string | null | undefined) ?? null;
  const grounding: StudioClassGrounding = {
    curriculumVersionId: columns.curriculumVersionId,
    unitId: columns.curriculumUnitId,
    unitTitle,
    objectiveId: input.objective.id,
    binding,
    teacherConstraints: [],
    sourceAnchor: null,
    teacherMaterial: [],
    materialComplete: true,
  };
  if (binding.state !== "bound") return grounding;
  const [row] = await db
    .select({ teacherConstraints: curriculumUnitObjectives.teacherConstraints, sourceAnchor: curriculumUnitObjectives.sourceAnchor })
    .from(curriculumUnitObjectives)
    .where(eq(curriculumUnitObjectives.id, input.objective.id))
    .limit(1);
  grounding.teacherConstraints = normalizeTeacherConstraints(row?.teacherConstraints);
  grounding.sourceAnchor = normalizeSourceAnchor(row?.sourceAnchor);
  const material = await fetchTeacherMaterialOutcome({
    tenantId: input.tenantId,
    unitId: grounding.unitId,
    objectiveId: grounding.objectiveId,
    env,
    fetchImpl: input.fetchImpl,
  });
  grounding.teacherMaterial = material.excerpts;
  grounding.materialComplete = material.complete;
  return grounding;
}

/** The Shell's curriculum_context blocks for this grounding ({} when none). */
export function studioClassGroundingContext(g: StudioClassGrounding | null): Record<string, unknown> {
  if (!g) return {};
  return {
    curriculumVersionId: g.curriculumVersionId,
    activeUnit: { id: g.unitId, title: g.unitTitle },
    classObjective: classObjectiveBlockFor(g.binding),
    ...classSourceBlockFor(g.teacherConstraints, g.sourceAnchor),
    ...(g.teacherMaterial.length > 0 ? { teacher_material: teacherMaterialWire(g.teacherMaterial) } : {}),
  };
}

/**
 * What the lesson was grounded in, as one digest: the unit, the objective,
 * the binding, the constraints, the anchor and the material's content
 * hashes. Null when there is no grounding. A Studio reserve lesson is served
 * only under the digest it was made with.
 */
export function studioClassGroundingDigest(g: StudioClassGrounding | null): string | null {
  return g ? groundingDigest(g, true) : null;
}

/**
 * The same without the material: what a reserve lesson is compared on when
 * family-svc does not answer at serve time, so an outage does not withdraw
 * the lessons that stand in for a failed generation.
 */
export function studioClassSourceDigest(g: StudioClassGrounding | null): string | null {
  return g ? groundingDigest(g, false) : null;
}

function groundingDigest(g: StudioClassGrounding, withMaterial: boolean): string {
  return `sha256:${sha256Hex(
    stableStringify({
      v: 1,
      unitId: g.unitId,
      objectiveId: g.objectiveId,
      binding: g.binding.state,
      teacherConstraints: g.teacherConstraints,
      sourceAnchor: g.sourceAnchor,
      ...(withMaterial ? { teacherMaterial: teacherMaterialKeyPart(g.teacherMaterial) } : {}),
    }),
  )}`;
}

/** The content-free record a generation's provenance carries. */
export function studioClassGroundingProvenance(g: StudioClassGrounding | null): Record<string, unknown> | null {
  if (!g) return null;
  return {
    digest: studioClassGroundingDigest(g),
    sourceDigest: studioClassSourceDigest(g),
    materialComplete: g.materialComplete,
    curriculumVersionId: g.curriculumVersionId,
    unitId: g.unitId,
    objectiveId: g.objectiveId,
    binding: g.binding.state,
    teacherConstraints: g.teacherConstraints.length,
    sourceAnchored: g.sourceAnchor !== null,
    teacherMaterial: g.teacherMaterial.map((e) => ({ kind: e.kind, contentHash: e.contentHash })),
  };
}

/* ------------------------------ Source passages ---------------------------- */

/** The kit's limits on `sourceMaterials` (generate.ts `sourceMaterialsAllowed`; ai-svc enforces the same). */
const PASSAGES_MAX = 8;
const PASSAGE_LABEL_MAX = 160;
const PASSAGE_TEXT_MAX = 4000;
const PASSAGES_TOTAL_MAX = 12000;
/**
 * The kit's refusal rule for model text (generate.ts `denySensitive`, which
 * it does not export). The kit refuses the whole request when one passage
 * matches, so a passage that matches is dropped here instead. The test runs
 * the result through the kit's own builder, so a change there fails it.
 */
const KIT_SENSITIVE =
  /[\w.+-]+@[\w.-]+\.[\p{L}]{2,}|\b\d{3}-\d{2}-\d{4}\b|\b[a-z][a-z0-9+.-]{0,31}:\/\/|\bwww\.|\b(?:mailto:[^\s]+@|data:[\w.+-]+\/|file:\/)|\b[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\b|\b(?:telephone|student[ _-]?id|learner[ _-]?id|email address)\s*[:=]/iu;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_BUT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f]/g;

export interface StudioSourcePassage {
  label: string;
  text: string;
}

function passageLabel(raw: string): string | null {
  const one = raw.replace(CONTROL, " ").replace(/\s+/g, " ").trim();
  const label = one.length > PASSAGE_LABEL_MAX ? one.slice(0, PASSAGE_LABEL_MAX - 1).trimEnd() + "…" : one;
  return label && !KIT_SENSITIVE.test(label) ? label : null;
}

function passageText(raw: string): string | null {
  const lines = raw
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_BUT_NEWLINE, " ")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0);
  let text = lines.join("\n");
  if (text.length > PASSAGE_TEXT_MAX) text = text.slice(0, PASSAGE_TEXT_MAX - 1).trimEnd() + "…";
  if (!text || KIT_SENSITIVE.test(text.replace(/\n/g, " "))) return null;
  return text;
}

function anchorWords(anchor: { label: string; page: number | null } | null): string {
  if (!anchor) return "";
  return anchor.page ? `${anchor.label}, p. ${anchor.page}` : anchor.label;
}

const KIND_WORDS: Readonly<Record<TeacherMaterialExcerpt["kind"], string>> = {
  passage: "passage",
  worked_example: "worked example",
  practice_item: "practice item",
  vocabulary: "key vocabulary",
  method: "method",
};

/**
 * The class source as Studio source passages: the teacher's required methods
 * and materials (one passage), then each material excerpt. [] unless bound.
 * A passage the kit would refuse is left out.
 */
export function studioGroundingPassages(g: StudioClassGrounding | null): StudioSourcePassage[] {
  if (!g || g.binding.state !== "bound") return [];
  const out: StudioSourcePassage[] = [];
  const push = (label: string, text: string) => {
    const l = passageLabel(label);
    const t = passageText(text);
    if (l && t) out.push({ label: l, text: t });
  };
  if (g.teacherConstraints.length > 0) {
    const where = anchorWords(g.sourceAnchor);
    push(`Teacher's required methods and materials${where ? ` (${where})` : ""}`, g.teacherConstraints.join("\n"));
  }
  for (const item of teacherMaterialWire(g.teacherMaterial)) {
    const kind = KIND_WORDS[item.kind as TeacherMaterialExcerpt["kind"]] ?? "material";
    push(`Teacher's ${kind}${item.anchor_label ? ` (${item.anchor_label})` : ""}`, item.text);
  }
  return out;
}

/**
 * The assignment's own passages first, then the class-source passages that
 * still fit the kit's limits (8 passages, 12000 characters of labels and
 * text). A duplicate of a passage already there is not added twice.
 */
export function mergeStudioSourceMaterials(
  own: readonly StudioSourcePassage[] | undefined,
  added: readonly StudioSourcePassage[],
): StudioSourcePassage[] {
  const out = (own ?? []).map((m) => ({ label: m.label, text: m.text }));
  let total = out.reduce((n, m) => n + m.label.length + m.text.length, 0);
  for (const m of added) {
    if (out.length >= PASSAGES_MAX) break;
    const size = m.label.length + m.text.length;
    if (total + size > PASSAGES_TOTAL_MAX) continue;
    if (out.some((o) => o.label === m.label && o.text === m.text)) continue;
    out.push({ label: m.label, text: m.text });
    total += size;
  }
  return out;
}

/**
 * The resolved plan generation runs with, and its grounding. When the
 * occurrence already has a generation (a reopen), nothing is fetched: the
 * runtime reopens what the scope holds.
 */
export async function groundStudioResolution(
  db: DbLike,
  assignment: StudioAssignmentRow,
  resolved: ResolvedStudioPlan,
  opts: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; reopenCheck?: boolean } = {},
): Promise<{ resolved: ResolvedStudioPlan; grounding: StudioClassGrounding | null }> {
  const env = opts.env ?? process.env;
  if (!studioClassGroundingEnabled(env)) return { resolved, grounding: null };
  if (opts.reopenCheck !== false) {
    const [held] = await db
      .select({ one: sql<number>`1` })
      .from(lessonStudioGenerations)
      .where(and(eq(lessonStudioGenerations.scope, studioScopeOf(resolved.plan.request)), eq(lessonStudioGenerations.tenantId, assignment.tenantId)))
      .limit(1);
    if (held) return { resolved, grounding: null };
  }
  const grounding = await studioClassGroundingFor(db, {
    tenantId: assignment.tenantId,
    learnerId: assignment.learnerId,
    objective: assignment.objective as StudioObjective,
    env,
    fetchImpl: opts.fetchImpl,
  });
  const passages = studioGroundingPassages(grounding);
  if (passages.length === 0) return { resolved, grounding };
  const sourceMaterials = mergeStudioSourceMaterials(resolved.context.sourceMaterials, passages);
  return { resolved: { ...resolved, context: { ...resolved.context, sourceMaterials } }, grounding };
}

/**
 * Whether a Studio reserve lesson made under `stored` (its provenance's
 * `classGrounding`) may stand for the grounding as it is now. Both absent
 * matches (grounding off then and now, or no curriculum objective). When the
 * material is unknown now, the lesson is compared without it.
 */
export function studioReserveGroundingMatches(stored: unknown, current: StudioClassGrounding | null): boolean {
  const rec = (stored && typeof stored === "object" ? stored : null) as { digest?: unknown; sourceDigest?: unknown } | null;
  if (!current) return !rec;
  if (!rec) return false;
  return current.materialComplete ? rec.digest === studioClassGroundingDigest(current) : rec.sourceDigest === studioClassSourceDigest(current);
}
