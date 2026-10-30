import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { PrivacyJobsClient } from "./PrivacyJobsClient";

export default async function PrivacyJobsPage() {
  const session = await requireConsole("compliance");
  return (
    <>
      <PageHeader
        title="Privacy execution inspector"
        subtitle="Inspect a known job and tenant. No job list endpoint exists; completion is scoped, not full DSAR fulfillment."
      />
      <PrivacyJobsClient
        canManage={
          mayManage(session, "compliance") &&
          session.wireRole === "PLATFORM_ADMIN"
        }
        operator={operatorOf(session)}
        operatorId={session.operatorId}
      />
    </>
  );
}
