"use client";

import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { useFamilyChoice } from "@/components/parent/FamilyChoice";
import { FamilyProfileProgress } from "@/components/parent/views/FamilyProgress";
import { useParams } from "next/navigation";
import { ParentProgressPanel } from "@/components/parent/views/ProgressView";

/** Progress tab of a learner's profile. The panel is shared with /parent/progress. */
export default function ProgressTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  if (useFamilyChoice()) return <FamilyProfileProgress key={learnerId} learnerId={learnerId} />;
  return <ParentPageSurface><ParentProgressPanel learnerId={learnerId} /></ParentPageSurface>;
}
