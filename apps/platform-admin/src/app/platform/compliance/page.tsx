import { getTranslations } from "next-intl/server";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
import Link from "next/link";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readEvidenceSource } from "@/lib/platform-api/server";
import { readComplianceEvidenceSource } from "@/lib/platform-api/compliance-evidence-server";
import {
  COMPLIANCE_SOURCE,
  classifyComplianceControl,
  summarizeComplianceEvidence,
} from "@/lib/platform-api/compliance-evidence";
import { ComplianceClient } from "./ComplianceClient";
import { EvidencePanel } from "./EvidencePanel";
import { ReleaseEvidence } from "./ReleaseEvidence";
import { TutorReleaseEvidence } from "./TutorReleaseEvidence";
import {
  readTutorCertification,
  readTutorCoverage,
} from "@/lib/platform-api/tutor-release-evidence-server";
import { PolicyDependencies } from "./PolicyDependencies";
import { readAdjustmentPolicies } from "@/lib/platform-api/d05-dependencies-server";
import { d05MayView } from "@/lib/platform-api/d05-console-links";
export default async function CompliancePage() {
  const t = await getTranslations("platformB.compliance");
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
  const [src, evidence, billing, certification, coverage] = await Promise.all([
    readComplianceEvidenceSource(),
    showEvidence ? readEvidenceSource() : Promise.resolve(null),
    readAdjustmentPolicies(),
    readTutorCertification(),
    readTutorCoverage(),
  ]);
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const counts = summarizeComplianceEvidence(
    rows.map((r) => classifyComplianceControl(r, Date.parse(src.readAt))),
  );

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <span className="flex items-center gap-3">
            {/* DSAR/erasure queue with honest completion evidence (D06/R14). */}
            <Link
              href="/platform/privacy/requests"
              className="text-xs font-bold text-aivo-primary hover:underline"
            >
              {t("privacyRequestsLink")} →
            </Link>
            {canManage ? null : <ReadOnlyPill />}
          </span>
        }
      />
      <StatStrip
        sourceId={COMPLIANCE_SOURCE}
        provenance={src}
        items={[
          { label: t("verified"), value: v(counts.verified) },
          { label: t("observed"), value: v(counts.observed) },
          { label: t("configured"), value: v(counts.configured) },
          {
            label: t("unknown"),
            value: v(counts.stale + counts.unknown),
            tone: "warn",
          },
        ]}
      />
      <ComplianceClient source={src} />
      <TutorReleaseEvidence certification={certification} coverage={coverage} />
      <ReleaseEvidence />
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
      <UnavailablePanel title={t("gapTitle")} reason={t("gapBody")} />
    </>
  );
}
