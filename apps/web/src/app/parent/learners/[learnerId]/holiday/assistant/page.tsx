import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveParentLearnerAccess } from "@/server/services/family/access";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { ParentHolidayAssistantClient } from "@/components/planning-assistant/ParentHolidayAssistantClient";

/**
 * AIVO Holiday Learning Planner (planningAssistant +
 * holidayLearningAssistant flags, on top of holidayPlans). Flag off →
 * honest labeled disabled state; the manual holiday-plan page keeps
 * working either way. Approval and activation stay on the manual page —
 * this surface only proposes and applies parent-confirmed draft changes.
 */
export default async function ParentHolidayAssistantPage({
  params,
}: {
  params: Promise<{ learnerId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { learnerId } = await params;
  const access = await resolveParentLearnerAccess(user, learnerId);
  if (!access.allowed) {
    const tProfile = await getTranslations("parent.learnerProfile");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied actionLabel={tProfile("back")} actionHref="/parent/home" />
      </div>
    );
  }
  const rawTenantId =
    (access.learner as { tenantId?: string | null } | null)?.tenantId || user.tenantId;
  const tenantId = rawTenantId && rawTenantId !== "tenant-demo" ? rawTenantId : null;
  const holidayPlansEnabled = await isWebTenantFlagEnabled(tenantId, "holidayPlans");
  const planningEnabled =
    holidayPlansEnabled && (await isWebTenantFlagEnabled(tenantId, "planningAssistant"));
  const holidayAssistantEnabled =
    planningEnabled && (await isWebTenantFlagEnabled(tenantId, "holidayLearningAssistant"));
  if (!holidayPlansEnabled || !planningEnabled || !holidayAssistantEnabled) {
    const t = await getTranslations("parent.holidayAssistant");
    return <EmptyState title={t("disabledTitle")} body={t("disabledBody")} variant="feature" />;
  }
  return (
    <div className="h-[calc(100vh-4rem)]">
      <ParentHolidayAssistantClient learnerId={learnerId} />
    </div>
  );
}
