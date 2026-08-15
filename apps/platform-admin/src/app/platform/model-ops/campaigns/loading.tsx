import { ConsoleSkeleton } from "@/components/model-ops/ModelOpsBits";

/** Loading state: skeleton blocks only — no fabricated run metrics. */
export default function ModelOpsCampaignsLoading() {
  return <ConsoleSkeleton blocks={4} />;
}
