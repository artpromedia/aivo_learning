import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { oneProductFamilyEnabled } from "@/lib/one-product/area-flags";
import { FamilyPlanWorkspace } from "@/components/family/FamilyWorkspace";

// Leave role refusals and each guardian/consent decision to its existing page
// and service. No roster, learner profile, or new IEP read in this wrapper.
export default async function FamilyLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ learnerId: string }>;
}) {
  if (!(await oneProductFamilyEnabled())) return children;
  const user = await getCurrentUser();
  if (user?.role !== "parent") return children;
  const { learnerId } = await params;
  return (
    <FamilyPlanWorkspace name={user.name} initials={user.initials} learnerId={learnerId}>
      {children}
    </FamilyPlanWorkspace>
  );
}
