import { ConsoleSkeleton } from "@/components/model-ops/ModelOpsBits";

/** Loading state: skeleton blocks only — no fabricated manifest counts. */
export default function ModelOpsDatasetsLoading() {
  return <ConsoleSkeleton blocks={4} />;
}
