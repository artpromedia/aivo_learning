import { ConsoleSkeleton } from "@/components/model-ops/ModelOpsBits";

/** Ladder loading state — pulsing blocks only, no fabricated numbers. */
export default function DeploymentsLoading() {
  return <ConsoleSkeleton blocks={5} />;
}
