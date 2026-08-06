import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readLearnersSource } from "@/lib/platform-api/server";
import { LearnersClient } from "./LearnersClient";

/**
 * /platform/learners — cross-tenant directory (minimised PII). Opening a profile
 * performs an audited, field-scoped read; the record is read-only except via the
 * gated, step-up impersonation flow (super-admin only).
 */
export default async function LearnersPage() {
  const session = await requireConsole("learners");
  const canImpersonate = mayManage(session, "learners");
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
        title="Learners"
        subtitle="Cross-tenant learner directory. PII is FERPA/COPPA Tier-1 — minimised here, field-scoped and audited on view."
        actions={<ReadOnlyPill />}
      />
      <StatStrip
        provenance={src}
        items={[
          { label: "Learners", value: v(learners.length.toLocaleString()) },
          { label: "Needs review", value: v(String(review)), tone: review ? "warn" : "ok" },
          { label: "Level 4–5", value: v(String(lv45)), tone: "info" },
          { label: "Tenants", value: v(String(new Set(learners.map((l) => l.tenant)).size)) },
        ]}
      />
      <LearnersClient canImpersonate={canImpersonate} operator={operatorOf(session)} />
    </>
  );
}
