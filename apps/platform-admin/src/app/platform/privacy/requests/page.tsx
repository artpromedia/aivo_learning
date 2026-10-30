import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { PrivacyRequestsClient } from "./PrivacyRequestsClient";
import Link from "next/link";

/** /platform/privacy/requests — DSAR/erasure queue (D06/R14). */
export default async function PlatformPrivacyRequestsPage() {
  await requireConsole("compliance");
  return (
    <>
      <PageHeader
        title="Privacy requests"
        subtitle="DSAR and erasure requests — scoped completion is not full request fulfillment."
        actions={<Link href="/platform/privacy/jobs" className="font-bold text-aivo-primary underline">Privacy execution inspector →</Link>}
      />
      <PrivacyRequestsClient />
    </>
  );
}
