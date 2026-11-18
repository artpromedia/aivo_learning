import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { resolveParentLearnerAccess } from "@/server/services/family/access";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { HolidayPlanClient } from "@/components/parent/holiday/HolidayPlanClient";

/**
 * Parent holiday-learning plan (syllabus-sync S4/S5, holidayPlans flag).
 * Parents own the plan: nothing activates without explicit approval. Flag
 * off → the tab is absent (layout) and a direct URL gets the honest
 * disabled state — never a dead surface.
 */
export default async function HolidayPlanPage({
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
  if (!holidayPlansEnabled) {
    const t = await getTranslations("parent.holiday");
    return <EmptyState title={t("disabledTitle")} body={t("disabledBody")} variant="feature" />;
  }
  const planningEnabled = await isWebTenantFlagEnabled(tenantId, "planningAssistant");
  const holidayAssistantEnabled =
    planningEnabled && (await isWebTenantFlagEnabled(tenantId, "holidayLearningAssistant"));
  return (
    <HolidayPlanClient
      learnerId={learnerId}
      assistantEnabled={Boolean(holidayAssistantEnabled)}
    />
  );
}
