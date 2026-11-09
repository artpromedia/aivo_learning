"use client";

/**
 * PARENT-TIMELINE-04 — "Why AIVO changed the plan".
 *
 * NEW sibling route in the existing parent learner IA; rendered inside the
 * guardianship-gated [learnerId] layout. Rows come from the real event
 * projection (/api/family/adaptive/.../plan-changes).
 */
import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import * as React from "react";
import { useParams } from "next/navigation";
import { PlanChangesTimeline } from "@/components/parent-adaptive/PlanChangesTimeline";

export default function ParentPlanChangesPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  return <ParentPageSurface><PlanChangesTimeline learnerId={learnerId} /></ParentPageSurface>;
}
