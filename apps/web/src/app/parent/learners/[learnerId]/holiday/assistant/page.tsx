import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { EmptyState } from "@/components/states/EmptyState";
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
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  if (!flags.holidayPlans || !flags.planningAssistant || !flags.holidayLearningAssistant) {
    const t = await getTranslations("parent.holidayAssistant");
    return <EmptyState title={t("disabledTitle")} body={t("disabledBody")} variant="feature" />;
  }
  return (
    <div className="h-[calc(100vh-4rem)]">
      <ParentHolidayAssistantClient learnerId={learnerId} />
    </div>
  );
}
