"use client";

import { useParams } from "next/navigation";
import { CorrectionNotice } from "@/components/corrections/CorrectionNotice";

export default function TeacherCorrectionNoticePage() {
  const { learnerId, incidentId } = useParams<{
    learnerId: string;
    incidentId: string;
  }>();
  return <CorrectionNotice learnerId={learnerId} incidentId={incidentId} />;
}
