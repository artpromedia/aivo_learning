/**
 * E2 → the ONE workload path. Each active project contributes at most its
 * next open milestone to the day planner, under a stable identity
 * `project-milestone:<projectId>:<milestoneId>`, so allocateDayWorkload's id
 * merge keeps it single and it never doubles as an assignment or a second
 * Today task. Project work is never `required` (school obligations stay with
 * the assignment owner); unknown durations stay null (never invented).
 *
 * family-svc's learner day-context read model applies the same query
 * (services/family-svc/src/services/learner-day-context.ts → projectWork);
 * keep the two in step.
 */
import { and, asc, eq, inArray } from "drizzle-orm";
import { learnerProjectMilestones as milestones, learnerProjects as projects } from "@aivo/db";

export interface ProjectWorkItem {
  id: string;
  projectId: string;
  milestoneId: string;
  projectTitle: string;
  title: string;
  minutes: number | null;
  dueAt: string | null;
  required: false;
}

export function projectWorkItemId(projectId: string, milestoneId: string): string {
  return `project-milestone:${projectId}:${milestoneId}`;
}

export async function listProjectWorkItems(db: any, learnerId: string, tenantId: string, _now: Date = new Date()): Promise<ProjectWorkItem[]> {
  const active = await db
    .select({ id: projects.id, title: projects.title })
    .from(projects)
    .where(and(eq(projects.tenantId, tenantId), eq(projects.learnerId, learnerId), eq(projects.status, "active")))
    .limit(50);
  if (!active.length) return [];
  const open = await db
    .select()
    .from(milestones)
    .where(and(inArray(milestones.projectId, active.map((p: any) => p.id)), inArray(milestones.status, ["planned", "in_progress"])))
    .orderBy(asc(milestones.position));
  const items: ProjectWorkItem[] = [];
  for (const p of active) {
    const next = open.find((m: any) => m.projectId === p.id);
    if (!next) continue;
    items.push({
      id: projectWorkItemId(p.id, next.id),
      projectId: p.id,
      milestoneId: next.id,
      projectTitle: p.title,
      title: next.title,
      minutes: Number.isInteger(next.estimatedMinutes) && next.estimatedMinutes > 0 ? next.estimatedMinutes : null,
      dueAt: next.dueAt ? new Date(next.dueAt).toISOString() : null,
      required: false,
    });
  }
  return items;
}
