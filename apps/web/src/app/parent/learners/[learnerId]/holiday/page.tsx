import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { EmptyState } from "@/components/states/EmptyState";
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
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  if (!flags.holidayPlans) {
    const t = await getTranslations("parent.holiday");
    return <EmptyState title={t("disabledTitle")} body={t("disabledBody")} variant="feature" />;
  }
  return (
    <HolidayPlanClient
      learnerId={learnerId}
      assistantEnabled={Boolean(flags.planningAssistant && flags.holidayLearningAssistant)}
    />
  );
}
