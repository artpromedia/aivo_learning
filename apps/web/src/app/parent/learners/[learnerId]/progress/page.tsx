"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { ParentProgressPanel } from "@/components/parent/views/ProgressView";

/** Progress tab of a learner's profile. The panel is shared with /parent/progress. */
export default function ProgressTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  return <ParentProgressPanel learnerId={learnerId} />;
}
