"use client";

import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";


import { useParams } from "next/navigation";
import { CorrectionNoticeClient } from "@/components/corrections/CorrectionNotice";

export default function TeacherCorrectionNoticePage() {
  const { learnerId, incidentId } = useParams<{
    learnerId: string;
    incidentId: string;
  }>();
  return <TeacherSurface><CorrectionNoticeClient learnerId={learnerId} incidentId={incidentId} /></TeacherSurface>;
}
