"use client";

/**
 * PARENT-OVERVIEW-01 — "{name}'s learning, this week".
 *
 * NEW sibling route in the existing parent learner IA (the docs forbid
 * duplicating or editing the existing overview tab): the guardianship-gated
 * [learnerId] layout wraps this page, and the self-contained
 * FamilyAdaptiveOverview cluster mounts here. The API it reads re-enforces
 * guardianship server-side (assertCanReadLearner).
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { FamilyAdaptiveOverview } from "@/components/parent-adaptive/FamilyAdaptiveOverview";

export default function ParentAdaptiveThisWeekPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  return <FamilyAdaptiveOverview learnerId={learnerId} />;
}
