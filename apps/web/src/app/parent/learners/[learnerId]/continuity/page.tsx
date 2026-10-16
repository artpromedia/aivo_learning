"use client";

import { useParams } from "next/navigation";
import { ParentContinuityOverviewView } from "@/components/parent/Continuity";

export default function ParentContinuityPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  return <ParentContinuityOverviewView learnerId={learnerId} />;
}
