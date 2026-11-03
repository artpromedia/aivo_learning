import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TeacherPageHeader, TeacherStatePanel, TEACHER_SECONDARY_BUTTON } from "@/components/teacher/ui/TeacherPage";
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
    <TeacherSurface className="max-w-3xl space-y-5 py-6">
      <TeacherPageHeader title={common("states.deniedTitle")} />
      <TeacherStatePanel kind="denied"
        title={common("states.deniedTitle")}
        body={t("body", { learner: params.learner ?? common("aLearner"), grant: params.grant ?? common("aLearner") })}
        action={<Link href="/teacher/students" className={TEACHER_SECONDARY_BUTTON}>{t("recovery")}</Link>}
      />
    </TeacherSurface>
  );
}
