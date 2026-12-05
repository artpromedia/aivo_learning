/**
 * Curriculum provenance of a Lesson Studio session (CC4, audit finding I1).
 *
 * A Studio assignment made from a Today occurrence carries the occurrence's
 * objective id, which is a `curriculum_unit_objectives` id when the occurrence
 * came from a curriculum. Before CC4 the Studio session row recorded none of
 * it, so the teacher's objective coverage view (which reads
 * `curriculum_provenance -> 'objectiveBinding'` and `curriculum_objective_ids`)
 * never counted a Studio lesson.
 *
 * The binding follows the rule `bindObjective` in @aivo/pedagogy applies to a
 * Shell lesson, with what Studio knows:
 *   - the objective's skill refs steer only when its mapping steers
 *     (`mappingSteers`: confirmed always, proposed only under the tenant key);
 *   - bound (basis skill_ref) only when the Studio skill is one of them;
 *   - unbound `walk_outside_objective` when the mapping steers elsewhere;
 *   - unbound `teacher_objective_unbound` when nothing steers.
 * There is no bridge: a Studio plan computes no prerequisite path. An unbound
 * session never lets learner copy claim the class goal (classClaimAllowed
 * false), and its objective id still identifies the objective it was made for.
 *
 * Returns null when the objective id is not a curriculum objective visible to
 * the tenant (its version belongs to the tenant or is a shared one).
 */
import { and, eq, isNull, or } from "drizzle-orm";
import { curriculumUnitObjectives, curriculumVersionUnits, curriculumVersions } from "@aivo/db";
import type { CurriculumObjectiveBinding } from "@aivo/pedagogy";
import { flattenSkillRefs, mappingSteers, normalizeMappingStatus, readTeacherAlignmentPolicy } from "./objective-skill-mapping.js";
import type { StudioObjective } from "./lesson-studio-plan.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const STUDIO_CURRICULUM_SOURCE = "lesson_studio_assignment";

export interface StudioCurriculumColumns {
  curriculumSource: string;
  curriculumVersionId: string;
  curriculumUnitId: string;
  curriculumObjectiveIds: string[];
  curriculumProvenance: Record<string, unknown>;
}

/** The binding of a Studio session to its curriculum objective (pure). */
export function studioObjectiveBinding(input: {
  objectiveId: string;
  objectiveText: string | null;
  unitTitle: string | null;
  skillRefs: unknown;
  mappingStatus: unknown;
  proposedMappingsSteer: boolean;
  graphSkillId: string | null;
}): CurriculumObjectiveBinding {
  const refs = flattenSkillRefs(input.skillRefs);
  const status = normalizeMappingStatus(input.mappingStatus, refs);
  const steering = mappingSteers(status, input.proposedMappingsSteer) ? refs : [];
  const bound = input.graphSkillId !== null && steering.includes(input.graphSkillId);
  const reason: CurriculumObjectiveBinding["reason"] = bound ? null : steering.length > 0 ? "walk_outside_objective" : "teacher_objective_unbound";
  return {
    state: bound ? "bound" : "unbound",
    basis: bound ? "skill_ref" : null,
    reason,
    objectiveId: input.objectiveId,
    objectiveText: input.objectiveText,
    unitTitle: input.unitTitle,
    sourceType: null,
    mappingStatus: status,
    mappedSkillIds: steering,
    destinationSkillId: null,
    pathDistance: null,
    walkedSkillId: input.graphSkillId ?? input.objectiveId,
    classClaimAllowed: bound,
  };
}

/** The curriculum columns of a Studio session, or null when the objective is not a tenant-visible curriculum objective. */
export async function studioCurriculumColumns(
  db: DbLike,
  args: { tenantId: string; learnerId: string; objective: StudioObjective },
): Promise<StudioCurriculumColumns | null> {
  const objectiveId = args.objective.id;
  if (!UUID_RE.test(objectiveId)) return null;
  const [found] = await db
    .select({
      objectiveText: curriculumUnitObjectives.objectiveText,
      skillRefs: curriculumUnitObjectives.skillRefs,
      mappingStatus: curriculumUnitObjectives.mappingStatus,
      unitId: curriculumVersionUnits.id,
      unitTitle: curriculumVersionUnits.title,
      versionId: curriculumVersions.id,
    })
    .from(curriculumUnitObjectives)
    .innerJoin(curriculumVersionUnits, eq(curriculumVersionUnits.id, curriculumUnitObjectives.unitId))
    .innerJoin(curriculumVersions, eq(curriculumVersions.id, curriculumVersionUnits.versionId))
    .where(and(
      eq(curriculumUnitObjectives.id, objectiveId),
      or(eq(curriculumVersions.tenantId, args.tenantId), isNull(curriculumVersions.tenantId)),
    ))
    .limit(1);
  if (!found) return null;
  const policy = await readTeacherAlignmentPolicy(db, { tenantId: args.tenantId, learnerId: args.learnerId });
  const objectiveBinding = studioObjectiveBinding({
    objectiveId,
    objectiveText: found.objectiveText ?? null,
    unitTitle: found.unitTitle ?? null,
    skillRefs: found.skillRefs,
    mappingStatus: found.mappingStatus,
    proposedMappingsSteer: policy.proposedMappingsSteer,
    graphSkillId: args.objective.graphSkillId ?? null,
  });
  return {
    curriculumSource: STUDIO_CURRICULUM_SOURCE,
    curriculumVersionId: found.versionId,
    curriculumUnitId: found.unitId,
    curriculumObjectiveIds: [objectiveId],
    curriculumProvenance: {
      curriculumSource: STUDIO_CURRICULUM_SOURCE,
      unitTitle: found.unitTitle ?? null,
      objectiveBinding,
    },
  };
}
