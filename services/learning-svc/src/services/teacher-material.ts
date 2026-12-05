/**
 * CC6 (audit U1, U2): the teacher's uploaded material for the unit and
 * objective a Lesson Shell lesson teaches, from family-svc's internal route
 * (DV1: GET /api/family/internal/curriculum/units/:unitId/material).
 *
 * The excerpts travel to ai-svc as `curriculum_context.teacher_material`
 * (quoted there as inert data, CX3), and their content hashes join the
 * script grounding key, so a lesson written from one version of the material
 * is never served for another. The parser's key vocabulary arrives as a
 * `vocabulary` excerpt from the same route.
 *
 * Only for a lesson that teaches the unit's objective: no class-objective
 * binding (the resolver's own unit target) or a `bound` one. A bridge or an
 * unbound practice lesson gets none, so the material never makes a lesson
 * look like the class objective it does not teach (CC7 and D1 decide that
 * case).
 *
 * Off unless LEARNING_TEACHER_MATERIAL is `on`. Any failure (no URL or key,
 * a refusal, a timeout, a body that does not parse) is no material: the
 * lesson is generated as before.
 */
import {
  TEACHER_MATERIAL_KINDS,
  capTeacherMaterial,
  type TeacherMaterialExcerpt,
} from "@aivo/aivo-intelligence-contracts";
import type { LessonInstructionContract } from "@aivo/pedagogy";

export const TEACHER_MATERIAL_ENV = "LEARNING_TEACHER_MATERIAL";
const FETCH_TIMEOUT_MS = 1500;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function teacherMaterialEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env[TEACHER_MATERIAL_ENV] ?? "").trim().toLowerCase() === "on";
}

/**
 * The unit and objective to ask for, or null when this lesson gets no
 * material (no class unit, or a bridge or unbound practice lesson).
 */
export function teacherMaterialRequestFor(
  contract: Pick<LessonInstructionContract, "curriculum"> | null | undefined,
): { unitId: string; objectiveId: string | null } | null {
  const curriculum = contract?.curriculum;
  if (!curriculum?.unitId || !UUID_RE.test(curriculum.unitId)) return null;
  const binding = curriculum.objectiveBinding ?? null;
  if (binding && binding.state !== "bound") return null;
  const objectiveId = binding?.objectiveId ?? curriculum.objectiveId ?? null;
  return { unitId: curriculum.unitId, objectiveId: objectiveId && UUID_RE.test(objectiveId) ? objectiveId : null };
}

function excerptOf(raw: unknown): TeacherMaterialExcerpt | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  const anchor = (e.anchor ?? null) as Record<string, unknown> | null;
  if (!(TEACHER_MATERIAL_KINDS as readonly string[]).includes(String(e.kind))) return null;
  if (typeof e.text !== "string" || !e.text.trim()) return null;
  if (typeof e.contentHash !== "string" || !/^[0-9a-f]{64}$/i.test(e.contentHash)) return null;
  if (!anchor || typeof anchor.documentId !== "string") return null;
  return {
    kind: e.kind as TeacherMaterialExcerpt["kind"],
    text: e.text,
    anchor: {
      documentId: anchor.documentId,
      page: typeof anchor.page === "number" && Number.isInteger(anchor.page) ? anchor.page : null,
      section: typeof anchor.section === "string" ? anchor.section : null,
    },
    unitId: typeof e.unitId === "string" ? e.unitId : "",
    objectiveId: typeof e.objectiveId === "string" ? e.objectiveId : null,
    contentHash: e.contentHash.toLowerCase(),
  };
}

/** The capped excerpts for this lesson; [] when off, not applicable or unavailable. */
export async function fetchTeacherMaterial(input: {
  tenantId: string;
  contract: Pick<LessonInstructionContract, "curriculum"> | null | undefined;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<TeacherMaterialExcerpt[]> {
  const env = input.env ?? process.env;
  if (!teacherMaterialEnabled(env) || !UUID_RE.test(input.tenantId)) return [];
  const ask = teacherMaterialRequestFor(input.contract);
  const baseUrl = (env.FAMILY_SVC_URL ?? "").replace(/\/+$/, "");
  const key = env.INTERNAL_SERVICE_KEY ?? env.INTERNAL_SERVICE_TOKEN;
  if (!ask || !baseUrl || !key) return [];
  const query = new URLSearchParams({ tenantId: input.tenantId });
  if (ask.objectiveId) query.set("objectiveId", ask.objectiveId);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await (input.fetchImpl ?? fetch)(
      `${baseUrl}/api/family/internal/curriculum/units/${encodeURIComponent(ask.unitId)}/material?${query.toString()}`,
      { headers: { "x-internal-key": key }, signal: controller.signal },
    );
    if (!res.ok) return [];
    const body = (await res.json()) as { excerpts?: unknown };
    const excerpts = Array.isArray(body.excerpts) ? body.excerpts.map(excerptOf).filter((e): e is TeacherMaterialExcerpt => e !== null) : [];
    return capTeacherMaterial(excerpts);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
