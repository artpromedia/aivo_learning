import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { PrivacyRequestsClient } from "./PrivacyRequestsClient";

/** /platform/privacy/requests — DSAR/erasure queue (D06/R14). */
export default async function PlatformPrivacyRequestsPage() {
  await requireConsole("compliance");
  return (
    <>
      <PageHeader
        title="Privacy requests"
        subtitle="DSAR and erasure requests — deletion is claimed only when every owner, export storage included, confirms."
      />
      <PrivacyRequestsClient />
    </>
  );
}
