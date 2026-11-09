import { SupportCaseDetail } from "@/components/admin/SupportCaseDetail";
import { getSession } from "@/lib/auth/session";

export default async function SupportCaseDetailPage({
  params,
}: {
  params: Promise<{ caseId: string }>;
}) {
  const [{ caseId }, session] = await Promise.all([params, getSession()]);
  const role = session?.role === "sped_lead" ? "sped_lead" : "school_admin";
  return <SupportCaseDetail caseId={caseId} actorId={session?.userId ?? ""} role={role} />;
}
