import Link from "next/link";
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
  // audited step-up downloads). Rendered for compliance MANAGERS — per doc-03
  // that is Platform Super Admin and Security & Trust, and admin-svc's
  // evidence routes now enforce exactly those two wire roles, so the UX gate
  // and the backend gate agree by construction. (The data-governance
  // export-job path still has no platform.compliance generator — that route
  // stays absent.)
  const showEvidence = canManage;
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
        actions={
          <span className="flex items-center gap-3">
            {/* DSAR/erasure queue with honest completion evidence (D06/R14). */}
            <Link
              href="/platform/privacy/requests"
              className="text-[12.5px] font-bold text-aivo-primary hover:underline"
            >
              Privacy requests →
            </Link>
            {canManage ? null : <ReadOnlyPill />}
          </span>
        }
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
