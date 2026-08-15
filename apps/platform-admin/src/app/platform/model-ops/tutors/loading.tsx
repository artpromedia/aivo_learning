import { ConsoleSkeleton } from "@/components/model-ops/ModelOpsBits";

/** Tutor Readiness loading state — skeleton only, no fabricated rows. */
export default function ModelOpsTutorsLoading() {
  return <ConsoleSkeleton blocks={4} />;
}
