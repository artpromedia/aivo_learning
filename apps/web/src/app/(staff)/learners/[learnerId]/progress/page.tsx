import { getCurrentUser } from "@/lib/auth/session";
import { StandardsProgress } from "@/components/progress/StandardsProgress";
import { OversightPanel } from "@/components/oversight/OversightPanel";
import { LessonShellSummariesSection } from "@/components/parent/views/LessonShellSummaryCard";

export default async function StaffProgressPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  return (
    <>
      <StandardsProgress learnerId={learnerId} readOnly={user?.role === "parent"} />
      {/* Completed adaptive-lesson summaries — same specs/05 payload the parent card renders. */}
      <div className="px-6 pb-4">
        <OversightPanel learnerId={learnerId} />
      </div>
      <div className="px-6 pb-10">
        <LessonShellSummariesSection learnerId={learnerId} />
      </div>
    </>
  );
}
