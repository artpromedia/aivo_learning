import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PwnBuilder } from "@/components/iep-canonical/PwnBuilder";

/**
 * PWN Builder (canonical plane) — `01-information-architecture.md`
 * `/learners/:learnerId/iep/notices/:id` (id = the carrier notice's id).
 */
export default async function PwnBuilderPage({
  params,
}: {
  params: Promise<{ learnerId: string; id: string }>;
}) {
  const { learnerId, id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <PwnBuilder learnerId={learnerId} noticeId={id} />;
}
