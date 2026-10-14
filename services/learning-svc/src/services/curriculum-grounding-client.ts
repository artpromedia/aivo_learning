import { createHash } from "node:crypto";
import type { LessonInstructionContract } from "@aivo/aivo-intelligence-contracts";
import { canonicalSubjectKey } from "@aivo/scoring";

export interface CurriculumGroundingBundle {
  assignmentRefs: string[];
  tenantId: string; learnerId: string; versionId: string; sourceId: string;
  unitId: string; objectiveId: string; objective: string; subject: string; grade: string;
  standards: string[];
  chunks: { sourceId: string; contentHash: string; text: string; kind: string }[];
}

export function verifyGroundingBundle(c: LessonInstructionContract, b: CurriculumGroundingBundle): boolean {
  const s = c.scope.curriculum;
  return Array.isArray(b.assignmentRefs) && b.assignmentRefs.length > 0 && b.assignmentRefs.every(id => typeof id === "string" && id.length > 0) &&
    b.tenantId === c.tenantId && b.learnerId === c.learnerId && b.versionId === s.versionId &&
    c.scope.requiredSources.some(x => x.id === b.sourceId) && b.unitId === s.unitId && b.objectiveId === s.objectiveId &&
    b.objective === c.target.objective && canonicalSubjectKey(b.subject) === canonicalSubjectKey(c.subject) && b.grade === c.target.grade &&
    Array.isArray(b.standards) && s.standardCodes.every(code => b.standards.includes(code)) &&
    Array.isArray(b.chunks) && b.chunks.length > 0 && b.chunks.every(x =>
      typeof x.text === "string" && x.text.trim().length > 0 &&
      x.contentHash === `sha256:${createHash("sha256").update(x.text).digest("hex")}`) &&
    b.chunks.some(x => x.sourceId === `objective:${s.objectiveId}` && x.text === c.target.objective);
}

/** No fallback to snapshot IDs or invented excerpts. Reauthorize even on a cache hit. */
export async function fetchCurriculumGrounding(c: LessonInstructionContract): Promise<CurriculumGroundingBundle> {
  const base = process.env.CURRICULUM_SVC_URL ?? (process.env.NODE_ENV === "production" ? null : "http://localhost:3013");
  if (!base) throw new Error("CURRICULUM_SVC_URL required");
  const res = await fetch(`${base}/api/curriculum/grounding-bundle`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Service-Token": process.env.INTERNAL_SERVICE_TOKEN ?? "" },
    body: JSON.stringify({ tenantId: c.tenantId, learnerId: c.learnerId,
      versionId: c.scope.curriculum.versionId, unitId: c.scope.curriculum.unitId, objectiveId: c.scope.curriculum.objectiveId }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`curriculum grounding unavailable (${res.status})`);
  const b = await res.json() as CurriculumGroundingBundle;
  if (!verifyGroundingBundle(c, b)) throw new Error("curriculum grounding identity mismatch");
  return b;
}
