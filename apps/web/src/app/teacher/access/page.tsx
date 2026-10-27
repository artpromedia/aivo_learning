import { EmptyState } from "@/components/states/EmptyState";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

export default async function TeacherAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ learner?: string; grant?: string }>;
}) {
  const params = await searchParams;
  const t = await getTranslations("d1Routes.teacherAccess");
  const common = await getTranslations("common");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <EmptyState
        title={common("states.deniedTitle")}
        body={t("body", { learner: params.learner ?? common("aLearner"), grant: params.grant ?? common("aLearner") })}
      />
      <Link href="/teacher/students" className="font-bold text-primary">{t("recovery")}</Link>
    </div>
  );
}
