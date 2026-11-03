import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readJobsSource } from "@/lib/platform-api/server";
import { JobsClient } from "./JobsClient";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { getTranslations } from "next-intl/server";

export default async function JobsPage() {
  const t = await getTranslations("platformB.jobs");
  const session = await requireConsole("jobs");
  const canManage = mayManage(session, "jobs");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time (D20).
  const src = await readJobsSource();
  const jobs = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const running = jobs.filter((r) => r.status === "running").length;
  const failed = jobs.filter((r) => r.status === "failed").length;
  const healthy = jobs.filter((r) => r.status === "ok").length;

  return (
    <>
      {/* No "New job" CTA: job definitions live in the code-defined
          JOB_REGISTRY (packages/scheduling) — there is no create-job backend,
          so there is no create-job affordance. Run-now lives on each row. */}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        sourceId={SOURCE_IDS.jobs}
        provenance={src}
        items={[
          { label: t("stats.jobs"), value: v(jobs.length) },
          { label: t("stats.running"), value: v(running), tone: "warn" },
          { label: t("stats.failed"), value: v(failed), tone: "danger" },
          { label: t("stats.healthy"), value: v(healthy), tone: "ok" },
        ]}
      />
      <JobsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
