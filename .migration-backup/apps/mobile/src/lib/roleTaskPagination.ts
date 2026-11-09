import { api } from "@mobile/shared";
import type { RoleTask, RoleTaskFeed, RoleTaskRole } from "@aivo/role-tasks";
import type { Result } from "@mobile/shared";

export async function getCompleteRoleTaskFeed(
  role: RoleTaskRole,
  learnerId?: string,
): Promise<Result<RoleTaskFeed>> {
  const base = learnerId ? { learnerId, limit: 50 } : { limit: 50 };
  const first = await api.getRoleTasks(role, base);
  if (first.status !== "success" || !first.data) return first;
  const tasks = new Map<string, RoleTask>(first.data.tasks.map((task) => [task.id, task]));
  const coverage = new Map(first.data.coverage.map((item) => [item.kind, item]));
  for (const kindCoverage of first.data.coverage) {
    if (kindCoverage.verdict !== "available" || !kindCoverage.nextCursor) continue;
    let cursor: string | null = kindCoverage.nextCursor;
    let restarted = false;
    let failed = false;
    while (cursor) {
      let page = await api.getRoleTasks(role, { ...base, kind: kindCoverage.kind, cursor });
      if (page.status !== "success" && page.error?.code === "SVC_400" && !restarted) {
        restarted = true;
        page = await api.getRoleTasks(role, { ...base, kind: kindCoverage.kind });
        for (const [id, task] of tasks) if (task.kind === kindCoverage.kind) tasks.delete(id);
      }
      if (page.status !== "success" || !page.data) {
        coverage.set(kindCoverage.kind, { ...kindCoverage, verdict: "unavailable", complete: false, nextCursor: null, reason: "continuation_failed" });
        failed = true;
        break;
      }
      for (const task of page.data.tasks) tasks.set(task.id, task);
      const next = page.data.coverage.find((item) => item.kind === kindCoverage.kind);
      cursor = next?.nextCursor ?? null;
      if (next) coverage.set(kindCoverage.kind, next);
    }
    if (!failed) {
      const totalCount = [...tasks.values()].filter((task) => task.kind === kindCoverage.kind).length;
      coverage.set(kindCoverage.kind, {
        ...(coverage.get(kindCoverage.kind) ?? kindCoverage),
        complete: true,
        nextCursor: null,
        totalCount,
      });
    }
  }
  return {
    ...first,
    data: { ...first.data, tasks: [...tasks.values()], coverage: [...coverage.values()] },
  };
}
