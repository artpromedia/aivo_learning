import { getCurrentUser } from "@/lib/auth/session";
import { StandardsProgress } from "@/components/progress/StandardsProgress";
import { OversightPanel } from "@/components/oversight/OversightPanel";
import { LessonShellSummariesSection } from "@/components/parent/views/LessonShellSummaryCard";
import { StaffSection } from "@/components/staff-iep/ui/StaffPage";
import { AdultStampComposer } from "@/components/learner/stage/AdultStampComposer";

export default async function StaffProgressPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  return (
    <>
      {user?.role === "teacher" && <AdultStampComposer learnerId={learnerId} />}
      <StandardsProgress learnerId={learnerId} readOnly={user?.role === "parent"} />
      {/* Completed adaptive-lesson summaries — same specs/05 payload the parent card renders. */}
      <div className="mx-auto w-full max-w-7xl space-y-4 px-4 pb-4 min-[834px]:px-6">
        <StaffSection>
        <OversightPanel learnerId={learnerId} />
        </StaffSection>
        <StaffSection>
        <LessonShellSummariesSection learnerId={learnerId} />
        </StaffSection>
      </div>
    </>
  );
}
