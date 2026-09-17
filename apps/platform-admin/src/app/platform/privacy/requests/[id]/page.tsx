import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { RequestDetailClient } from "./RequestDetailClient";

/** /platform/privacy/requests/[id] — completion timeline + export cleanup (D06/R14). */
export default async function PlatformPrivacyRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireConsole("compliance");
  const { id } = await params;
  return (
    <>
      <PageHeader
        title="Privacy request"
        subtitle="Owner receipts, holds and export cleanup — 'hard deleted' only when the canonical service confirms all of it."
      />
      <RequestDetailClient requestId={id} />
    </>
  );
}
