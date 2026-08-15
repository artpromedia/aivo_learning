import { ConsoleSkeleton } from "@/components/model-ops/ModelOpsBits";

/** Overview loading state — skeleton blocks only, no fabricated numbers. */
export default function ModelOpsOverviewLoading() {
  return <ConsoleSkeleton blocks={4} />;
}
