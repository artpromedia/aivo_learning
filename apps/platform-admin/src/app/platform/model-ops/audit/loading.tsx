import { ConsoleSkeleton } from "@/components/model-ops/ModelOpsBits";

/** Audit loading state — skeleton rows only, no fabricated numbers. */
export default function ModelOpsAuditLoading() {
  return <ConsoleSkeleton blocks={4} />;
}
