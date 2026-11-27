import { sql } from "drizzle-orm";
import type { Caller } from "../lib/learning-experience.js";
import { UUID_RE } from "../lib/learning-experience.js";
import { classroomRoster, resolveClassroomAuthority } from "./classroom/authority.js";

/** The signed-in lead/co-teacher's current class, including active group members who are still enrolled. */
export async function assignmentClassTargets(db: any, caller: Caller, classroomId: string) {
  const access = await resolveClassroomAuthority(db, caller, classroomId);
  if (!access.ok) return null;
  const learners = (await classroomRoster(db, access.classroom)).map(
    ({ learnerId, displayName }) => ({ id: learnerId, name: displayName }),
  );
  const rows = await db.execute(sql`SELECT g.id,g.display_name AS name,m.learner_id
    FROM instructional_groups g LEFT JOIN instructional_group_members m
      ON m.group_id=g.id AND m.tenant_id=g.tenant_id AND m.removed_at IS NULL
    WHERE g.classroom_id=${classroomId}::uuid AND g.tenant_id=${access.classroom.tenantId}::uuid AND g.status='active'
    ORDER BY g.display_name,g.id,m.learner_id`);
  const enrolled = new Set(learners.map((learner) => learner.id));
  const groups = new Map<string, { id: string; name: string; learnerIds: string[] }>();
  for (const row of rows.rows ?? rows) {
    const group = groups.get(row.id) ?? { id: row.id, name: row.name, learnerIds: [] as string[] };
    if (enrolled.has(row.learner_id)) group.learnerIds.push(row.learner_id);
    groups.set(row.id, group);
  }
  return { learners, groups: [...groups.values()].filter((group) => group.learnerIds.length) };
}

export function assignmentRecipients(
  options: NonNullable<Awaited<ReturnType<typeof assignmentClassTargets>>>,
  targetType: unknown,
  groupId: unknown,
  learnerIds: string[],
): string[] {
  if (targetType === "class" && !groupId && !learnerIds.length)
    return options.learners.map((l) => l.id);
  if (
    targetType === "group" &&
    typeof groupId === "string" &&
    UUID_RE.test(groupId) &&
    !learnerIds.length
  ) {
    return options.groups.find((group) => group.id === groupId)?.learnerIds ?? [];
  }
  if (
    ((targetType === "learner" && learnerIds.length === 1) ||
      (targetType === "group" && learnerIds.length > 1)) &&
    !groupId &&
    learnerIds.every((id) => options.learners.some((l) => l.id === id))
  )
    return learnerIds;
  return [];
}
