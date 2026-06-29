import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProvisionLearnerWizard } from "@/components/provision/ProvisionLearnerWizard";

export const dynamic = "force-dynamic";

/**
 * District learner provisioning (§24/§12). The district-admin layout already
 * gates the role; identity-svc re-checks the role + tenant scope on every write.
 */
export default function ProvisionLearnerPage() {
  return (
    <div>
      <Link href="/admin/district/learners" className="mb-3 inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Learners
      </Link>
      <h1 className="font-heading text-[28px] font-bold text-ink">Provision a learner</h1>
      <p className="mb-6 text-sm text-muted-faint">
        Create a learner and invite their guardian to complete onboarding — the parent assessment and
        the child&apos;s first activities.
      </p>
      <ProvisionLearnerWizard audience="district" backHref="/admin/district/learners" />
    </div>
  );
}
