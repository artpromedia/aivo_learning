import { SupportCaseQueue } from "@/components/admin/SupportCaseQueue";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";

export default async function SupportCasesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, tenantId } = await resolveSchoolPageScope(searchParams);
  return <SupportCaseQueue tenantId={tenantId ?? ""} actorId={session?.userId ?? ""} />;
}
