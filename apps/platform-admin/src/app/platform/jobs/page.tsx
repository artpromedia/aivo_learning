import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getJobs } from "@/lib/platform-api/server";
import { JobsClient } from "./JobsClient";

export default async function JobsPage() {
  const session = await requireConsole("jobs");
  const canManage = mayManage(session, "jobs");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time (D20).
  const jobs = await getJobs();

  const running = jobs.filter((r) => r.status === "running").length;
  const failed = jobs.filter((r) => r.status === "failed").length;
  const healthy = jobs.filter((r) => r.status === "ok").length;

  return (
    <>
      {/* No "New job" CTA: job definitions live in the code-defined
          JOB_REGISTRY (packages/scheduling) — there is no create-job backend,
          so there is no create-job affordance. Run-now lives on each row. */}
      <PageHeader
        title="Background jobs"
        subtitle="Platform schedules and runners."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Jobs", value: String(jobs.length) },
          { label: "Running", value: String(running), tone: "warn" },
          { label: "Failed", value: String(failed), tone: "danger" },
          { label: "Healthy", value: String(healthy), tone: "ok" },
        ]}
      />
      <JobsClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
