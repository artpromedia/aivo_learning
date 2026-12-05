import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { ObjectiveCoverageClient } from "@/components/teacher/objective-coverage/ObjectiveCoverageClient";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Teacher Objective Coverage screen (AG2 / I2).
 * Role gating is inherited from the teacher segment layout; classroom
 * authority is re-derived on every read by learning-svc.
 */
export default async function TeacherObjectiveCoveragePage({
  searchParams,
}: {
  searchParams?: Promise<{ classId?: string; subject?: string; week?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const initialClassId = typeof params?.classId === "string" && params.classId.trim() ? params.classId.trim() : undefined;
  const initialSubject = typeof params?.subject === "string" && params.subject.trim() ? params.subject.trim() : undefined;
  const initialWeek = typeof params?.week === "string" && ISO_DATE_RE.test(params.week) ? params.week : undefined;

  return (
    <TeacherSurface>
      <ObjectiveCoverageClient
        initialClassId={initialClassId}
        initialSubject={initialSubject}
        initialWeek={initialWeek}
      />
    </TeacherSurface>
  );
}
