import { ConsoleSkeleton } from "@/components/model-ops/ModelOpsBits";

/** Incidents loading state — skeleton rows only, no fabricated numbers. */
export default function ModelOpsIncidentsLoading() {
  return <ConsoleSkeleton blocks={4} />;
}
