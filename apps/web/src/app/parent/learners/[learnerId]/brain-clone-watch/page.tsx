"use client";

import { useParams } from "next/navigation";
import { BrainCloneWatch } from "@/components/brain-clone/BrainCloneWatch";

/**
 * Parent Brain Clone watch route. The experience reads real backend state (readiness + profile +
 * approval status) and presents a truthful live build or an explanatory replay — see
 * components/brain-clone/BrainCloneWatch.tsx and docs/brain-clone-experience.md.
 */
export default function BrainCloneWatchPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  return (
    <main>
      <BrainCloneWatch learnerId={learnerId} />
    </main>
  );
}
