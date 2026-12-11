import { controlPlaneEnabled } from "@/lib/control-plane";
import { LearnerBoundary } from "@/components/control-records/records";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readLearnersSource } from "@/lib/platform-api/server";
import { LearnersClient } from "./LearnersClient";
import { getTranslations } from "next-intl/server";

/**
 * /platform/learners — cross-tenant directory (minimised PII). Opening a profile
 * performs an audited, field-scoped read; the record is read-only except via the
 * gated, step-up impersonation flow (super-admin only) and the step-up-gated
 * profile-revision placement review (learner:profile_review).
 */
export default async function LearnersPage() {
  const session = await requireConsole("learners");
  if (controlPlaneEnabled()) return <LearnerBoundary />;
  const t = await getTranslations("platformB.learners");
  const canImpersonate = mayManage(session, "learners");
  const canReviewProfile = hasPermission(session.permissions, Permission.LearnerProfileReview);
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time, so the
  // full directory never crosses to the browser (D20).
  const src = await readLearnersSource();
  const learners = src.data ?? [];
  const v = (s: string) => (src.data == null ? null : s);

  const review = learners.filter((l) => l.status === "review").length;
  const lv45 = learners.filter((l) => l.level >= 4).length;

  return (
    <>
      <PageHeader
        title={t("learners")}
        subtitle={t("directoryDescription")}
        actions={<ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: t("learners"), value: v(learners.length.toLocaleString()) },
          { label: t("needsReview"), value: v(String(review)), tone: review ? "warn" : "ok" },
          { label: t("level45"), value: v(String(lv45)), tone: "info" },
          { label: t("tenants"), value: v(String(new Set(learners.map((l) => l.tenant)).size)) },
        ]}
      />
      <LearnersClient canImpersonate={canImpersonate} canReviewProfile={canReviewProfile} operator={operatorOf(session)} />
    </>
  );
}
