import Link from "next/link";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readEvidenceSource } from "@/lib/platform-api/server";
import { readComplianceEvidenceSource } from "@/lib/platform-api/compliance-evidence-server";
import {
  classifyComplianceControl,
  summarizeComplianceEvidence,
} from "@/lib/platform-api/compliance-evidence";
import { ComplianceClient } from "./ComplianceClient";
import { EvidencePanel } from "./EvidencePanel";
import { ReleaseEvidence } from "./ReleaseEvidence";
import { PolicyDependencies } from "./PolicyDependencies";
import { readAdjustmentPolicies } from "@/lib/platform-api/d05-dependencies-server";
import { d05MayView } from "@/lib/platform-api/d05-console-links";
import {
  readReleaseBlockers,
  readReleaseCandidates,
} from "@/lib/platform-api/release-evidence-server";

export default async function CompliancePage({
  searchParams,
}: {
  searchParams: Promise<{ candidate?: string | string[] }>;
}) {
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
  const [src, evidence, billing, candidates, query] = await Promise.all([
    readComplianceEvidenceSource(),
    showEvidence ? readEvidenceSource() : Promise.resolve(null),
    readAdjustmentPolicies(),
    readReleaseCandidates(),
    searchParams,
  ]);
  const selected =
    candidates.state === "ok" && typeof query.candidate === "string"
      ? candidates.data.candidates.find(
          (candidate) => candidate.id === query.candidate,
        )
      : undefined;
  const blockers = selected
    ? await readReleaseBlockers(selected.id)
    : undefined;
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const counts = summarizeComplianceEvidence(
    rows.map((r) => classifyComplianceControl(r, Date.parse(src.readAt))),
  );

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
          { label: "Verified", value: v(counts.verified) },
          { label: "Observed", value: v(counts.observed) },
          { label: "Configured only", value: v(counts.configured) },
          {
            label: "Stale or unknown",
            value: v(counts.stale + counts.unknown),
            tone: "warn",
          },
        ]}
      />
      <ComplianceClient source={src} />
      <ReleaseEvidence
        candidates={candidates}
        selected={selected}
        blockers={blockers}
      />
      <PolicyDependencies
        billing={billing}
        canModels={d05MayView(session, "model-readiness")}
        canStatus={d05MayView(session, "intel-campaigns")}
        canRights={d05MayView(session, "intel-licenses")}
        canSessions={d05MayView(session, "impersonation")}
      />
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
