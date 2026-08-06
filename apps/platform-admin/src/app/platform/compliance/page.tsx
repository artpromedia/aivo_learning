import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readComplianceSource, readEvidenceSource } from "@/lib/platform-api/server";
import { ComplianceClient } from "./ComplianceClient";
import { EvidencePanel } from "./EvidencePanel";

export default async function CompliancePage() {
  const session = await requireConsole("compliance");
  const canManage = mayManage(session, "compliance");
  // Evidence export is the REAL admin-svc bundle workflow (list / generate /
  // audited step-up downloads) — surfaced only for wire-role PLATFORM_ADMIN,
  // because that is exactly who the backend routes accept; any other family
  // would render controls that 403. (The data-governance export-job path
  // still has no platform.compliance generator — that route stays absent.)
  const showEvidence = session.wireRole === "PLATFORM_ADMIN";
  // Server-side read feeds the stat strip only; the list itself is fetched by
  // the grid through the cursor endpoint one page at a time.
  const [src, evidence] = await Promise.all([
    readComplianceSource(),
    showEvidence ? readEvidenceSource() : Promise.resolve(null),
  ]);
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const met = rows.filter((r) => r.status === "met").length;
  const inProgress = rows.filter((r) => r.status === "in_progress").length;
  const gaps = rows.filter((r) => r.status === "gap").length;

  return (
    <>
      <PageHeader
        title="Compliance"
        subtitle="Frameworks, controls, and evidence."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Controls", value: v(rows.length) },
          { label: "Met", value: v(met), tone: "ok" },
          { label: "In progress", value: v(inProgress), tone: "warn" },
          { label: "Gaps", value: v(gaps), tone: "danger" },
        ]}
      />
      <ComplianceClient canManage={canManage} />
      {showEvidence && evidence ? (
        <EvidencePanel
          bundles={evidence.data ?? []}
          state={evidence.state}
          source={evidence.source}
          readAt={evidence.readAt}
          operator={operatorOf(session)}
        />
      ) : null}
    </>
  );
}
