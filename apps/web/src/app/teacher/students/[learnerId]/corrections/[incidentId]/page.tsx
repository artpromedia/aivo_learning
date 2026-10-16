"use client";

import { useParams } from "next/navigation";
import { CorrectionNoticeClient } from "@/components/corrections/CorrectionNotice";

export default function TeacherCorrectionNoticePage() {
  const { learnerId, incidentId } = useParams<{
    learnerId: string;
    incidentId: string;
  }>();
  return <CorrectionNoticeClient learnerId={learnerId} incidentId={incidentId} />;
}
