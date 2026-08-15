import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { SourceLine } from "@/components/ui/FreshnessBadge";
import { utcTime } from "@/lib/dashboard/provenance";
import { ConsoleFooter } from "@/components/intel/IntelChrome";
import { ModelOpsReadPanel } from "@/components/model-ops/ModelOpsBits";
import { ArtifactTable } from "@/components/model-ops/ArtifactRegistry";
import {
  artifactServingStage,
  getModelOpsArtifacts,
  getModelOpsDeployments,
} from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Model Artifact Registry (screen 09). Versioned AIVO-owned artifacts —
 * every artifact displays its exact foundation lineage; every serving
 * response is attributable to one artifact digest. The Stage column is a
 * tri-state join over the deployments read: a failed serving read renders
 * "stage unavailable" (unknown, never "not deployed"). Rows link to the
 * artifact detail route (digests, registry record, 6-step lineage chain).
 */
export default async function ModelOpsArtifactsPage() {
  const view = await requireConsole("model-ops-artifacts");
  const canManage = mayManage(view, "model-ops-artifacts");
  const [read, deploymentsRead] = await Promise.all([
    getModelOpsArtifacts(),
    getModelOpsDeployments(),
  ]);
  const rows = read.data ?? [];

  return (
    <>
      <PageHeader
        title="Model artifact registry"
        subtitle="Versioned AIVO-owned artifacts. Every artifact displays its exact foundation lineage; every serving response is attributable to one artifact digest."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Artifacts", value: read.data == null ? null : String(rows.length) },
          {
            label: "Active",
            value: read.data == null ? null : String(rows.filter((a) => a.retirementState === "active").length),
            tone: "ok",
          },
          {
            label: "Retired",
            value: read.data == null ? null : String(rows.filter((a) => a.retirementState === "retired").length),
          },
          {
            label: "Revoked",
            value: read.data == null ? null : String(rows.filter((a) => a.retirementState === "revoked").length),
            tone: "danger",
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <ModelOpsReadPanel
        read={read}
        emptyText="No artifacts registered. The name “AIVO EduCore” is earned by a complete lineage — the registry refuses partial artifacts."
      >
        {(artifacts) => (
          <ArtifactTable
            artifacts={artifacts}
            serving={(a) => artifactServingStage(a, deploymentsRead.data)}
          />
        )}
      </ModelOpsReadPanel>

      <div className="mt-3">
        <SourceLine
          source={deploymentsRead.source}
          updated={`read ${utcTime(deploymentsRead.readAt)} UTC${
            deploymentsRead.data == null
              ? ` · failed (${(deploymentsRead.reasonCode ?? "unavailable").toUpperCase()}) — ${COPY.modelOps.artifactStageUnread}`
              : ""
          }`}
        />
      </div>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>Revoke and retire are guarded — campaign/deployment impact shown before the confirm.</span>
          <span>{COPY.modelOps.lineageFailClosed}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
