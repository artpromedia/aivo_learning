import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { getTranslations } from "next-intl/server";
import { TeacherPageHeader, TeacherSection, TEACHER_TEXT_LINK } from "@/components/teacher/ui/TeacherPage";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProvisionLearnerWizard } from "@/components/provision/ProvisionLearnerWizard";

export const dynamic = "force-dynamic";

/**
 * Teacher learner provisioning (§24/§12). The teacher layout gates the role;
 * identity-svc re-checks role + tenant scope, enforces seats, and resolves the
 * learner's school from the teacher's own school. The guardian is invited into
 * onboarding and the learner is linked to the teacher's caseload.
 */
export default async function TeacherProvisionLearnerPage() {
  const t = await getTranslations("teacher.students.provision");
  return (
    <TeacherSurface className="max-w-4xl space-y-5">
      <Link href="/teacher/students" className={`inline-flex min-h-[44px] items-center gap-1.5 text-sm ${TEACHER_TEXT_LINK}`}>
        <ArrowLeft className="size-4" aria-hidden /> {t("back")}
      </Link>
      <TeacherPageHeader title={t("title")} description={t("description")} />
      <TeacherSection><ProvisionLearnerWizard audience="teacher" backHref="/teacher/students" /></TeacherSection>
    </TeacherSurface>
  );
}
