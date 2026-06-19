import { LivingIEP } from "@/components/iep/LivingIEP";

// Living IEP deep page (IEPLifecycle.dc.html). Staff-gated by the teacher layout;
// the component additionally renders PermissionDenied for learners off the caseload.
export default async function TeacherIepLearnerPage({
  params,
}: {
  params: Promise<{ learnerId: string }>;
}) {
  const { learnerId } = await params;
  return <LivingIEP learnerId={learnerId} />;
}
