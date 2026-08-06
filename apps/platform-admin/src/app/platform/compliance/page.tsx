import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getComplianceRows } from "@/lib/platform-api/server";
import { ComplianceClient } from "./ComplianceClient";

export default async function CompliancePage() {
  const session = await requireConsole("compliance");
  const canManage = mayManage(session, "compliance");
  // Server-side read feeds the stat strip only; the list itself is fetched by
  // the grid through the cursor endpoint one page at a time.
  const rows = await getComplianceRows();

  const met = rows.filter((r) => r.status === "met").length;
  const inProgress = rows.filter((r) => r.status === "in_progress").length;
  const gaps = rows.filter((r) => r.status === "gap").length;

  return (
    <>
      {/* No "Export evidence" CTA: the governed export-job workflow's
          platform.compliance dataset has no generator in data-governance-svc
          (jobs would always fail with generator_unavailable), so the CTA was
          removed rather than routed into a guaranteed-failing flow. */}
      <PageHeader
        title="Compliance"
        subtitle="Frameworks, controls, and evidence."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Controls", value: String(rows.length) },
          { label: "Met", value: String(met), tone: "ok" },
          { label: "In progress", value: String(inProgress), tone: "warn" },
          { label: "Gaps", value: String(gaps), tone: "danger" },
        ]}
      />
      <ComplianceClient canManage={canManage} />
    </>
  );
}
