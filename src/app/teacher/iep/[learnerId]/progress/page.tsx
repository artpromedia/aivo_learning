import { StandardsProgress } from "@/components/progress/StandardsProgress";

// Standards & progress monitoring (StandardsProgress.dc.html). Sub-route of the
// living IEP; staff-gated by the teacher layout, permission-checked in-component.
export default async function TeacherProgressPage({
  params,
}: {
  params: Promise<{ learnerId: string }>;
}) {
  const { learnerId } = await params;
  return <StandardsProgress learnerId={learnerId} />;
}
