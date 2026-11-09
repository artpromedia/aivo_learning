"use client";

import { useParams } from "next/navigation";
import { ParentContinuityDetailView } from "@/components/parent/Continuity";

export default function ParentContinuityDetailPage() {
  const { learnerId, transitionId } = useParams<{ learnerId: string; transitionId: string }>();
  return <ParentContinuityDetailView learnerId={learnerId} transitionId={transitionId} />;
}
