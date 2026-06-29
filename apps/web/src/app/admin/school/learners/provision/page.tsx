import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProvisionLearnerWizard } from "@/components/provision/ProvisionLearnerWizard";

export const dynamic = "force-dynamic";

/**
 * School-admin learner provisioning (§24/§12). The school-admin layout gates the
 * role; identity-svc re-checks role + tenant scope and resolves the learner's
 * school from the acting admin when not supplied.
 */
export default function SchoolProvisionLearnerPage() {
  return (
    <div>
      <Link href="/admin/school/staff" className="mb-3 inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Staff
      </Link>
      <h1 className="font-heading text-[28px] font-bold text-ink">Provision a learner</h1>
      <p className="mb-6 text-sm text-muted-faint">
        Add a learner to your school and invite their guardian to complete onboarding — the parent
        assessment and the child&apos;s first activities.
      </p>
      <ProvisionLearnerWizard audience="school" backHref="/admin/school/staff" />
    </div>
  );
}
