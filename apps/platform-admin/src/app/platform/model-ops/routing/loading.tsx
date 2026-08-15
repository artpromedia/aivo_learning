import { ConsoleSkeleton } from "@/components/model-ops/ModelOpsBits";

/** Routing loading state — pulsing blocks only, no fabricated numbers. */
export default function RoutingLoading() {
  return <ConsoleSkeleton blocks={4} />;
}
