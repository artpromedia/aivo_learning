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
export default function TeacherProvisionLearnerPage() {
  return (
    <div>
      <Link href="/teacher/students" className="mb-3 inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Students
      </Link>
      <h1 className="font-heading text-[28px] font-bold text-ink">Add a learner</h1>
      <p className="mb-6 text-sm text-muted-faint">
        Provision a learner and invite their guardian to complete onboarding. The learner joins your
        caseload automatically.
      </p>
      <ProvisionLearnerWizard audience="teacher" backHref="/teacher/students" />
    </div>
  );
}
