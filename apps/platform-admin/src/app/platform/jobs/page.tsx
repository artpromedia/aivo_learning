import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader, Button } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getJobs } from "@/lib/platform-api/server";
import { JobsClient } from "./JobsClient";

export default async function JobsPage() {
  const session = await requireConsole("jobs");
  const canManage = mayManage(session, "jobs");
  const rows = await getJobs();

  const running = rows.filter((r) => r.status === "running").length;
  const failed = rows.filter((r) => r.status === "failed").length;
  const healthy = rows.filter((r) => r.status === "ok").length;

  return (
    <>
      <PageHeader
        title="Background jobs"
        subtitle="Platform schedules and runners."
        actions={canManage ? <Button>New job</Button> : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Jobs", value: String(rows.length) },
          { label: "Running", value: String(running), tone: "warn" },
          { label: "Failed", value: String(failed), tone: "danger" },
          { label: "Healthy", value: String(healthy), tone: "ok" },
        ]}
      />
      <JobsClient rows={rows} canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
