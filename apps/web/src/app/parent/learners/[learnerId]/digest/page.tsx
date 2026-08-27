"use client";

/**
 * PARENT-DIGEST-05 — the weekly digest, WEB RENDER ONLY (email delivery is
 * not claimed by this surface).
 *
 * NEW sibling route in the existing parent learner IA; rendered inside the
 * guardianship-gated [learnerId] layout. Sections come from the real weekly
 * projection; missing dimensions render the explicit partial-data section.
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { WeeklyDigestView } from "@/components/parent-adaptive/WeeklyDigestView";

export default function ParentWeeklyDigestPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  return <WeeklyDigestView learnerId={learnerId} />;
}
