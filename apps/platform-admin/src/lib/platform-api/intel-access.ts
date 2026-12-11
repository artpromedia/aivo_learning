import { hasPermission, Permission } from "@aivo/security/permissions";
import { hasPlatformCapability } from "@aivo/security/platform";
import type { PlatformPipelineStage } from "@aivo/admin-contracts";
import type { PlatformSessionView } from "@/lib/auth/console";
import { canSee, NAV_PERMISSION } from "@/lib/rbac/roles";

export const stages = [
  "sources", "sync", "review", "licenses", "datasets", "campaigns",
  "evals", "deployments", "policy", "alerts",
] as const satisfies readonly PlatformPipelineStage[];

export function stageFromQuery(value: string | string[] | undefined): PlatformPipelineStage {
  return stages.find((stage) => value === stage) ?? "sources";
}

export function intelAccess(view: PlatformSessionView) {
  const claims = { sub: view.operatorId, role: view.wireRole, permissions: view.permissions };
  const visible = (key: string) =>
    canSee(view.role, key) && hasPermission(view.permissions, NAV_PERMISSION[key]);
  const platform = visible("intel-overview");
  const curriculum = platform && view.role === "super" && hasPlatformCapability(claims, "curriculumSources.manage");
  const licenses = curriculum && hasPermission(view.permissions, Permission.ComplianceRead);
  const models = platform && hasPlatformCapability(claims, "model_program.read");
  return {
    curriculum, licenses, models, claims,
    audit: platform && visible("audit"),
    stages: stages.filter((stage) => platform && visible(`intel-${stage}`)),
    canSummarize(stage: PlatformPipelineStage) {
      switch (stage) {
        case "sources": case "sync": case "review": return curriculum;
        case "licenses": case "alerts": return licenses;
        default: return models;
      }
    },
  };
}
