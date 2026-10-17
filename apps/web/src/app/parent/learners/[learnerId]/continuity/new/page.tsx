"use client";

import { useParams, useSearchParams } from "next/navigation";
import { ParentContinuityDraftView } from "@/components/parent/Continuity";

export default function ParentContinuityDraftPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const searchParams = useSearchParams();
  return <ParentContinuityDraftView learnerId={learnerId} kind={searchParams.get("kind")} />;
}
