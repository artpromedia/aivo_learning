import { getSession } from "@/lib/auth/session";
import { LearnerImport } from "@/components/admin/LearnerImport";

/**
 * School learner-import page. A school admin's tenantId IS their school id; pass
 * it to the school-scoped import endpoints (the backend pins non-platform admins
 * to their own school).
 */
export default async function SchoolLearnerImportPage() {
  const session = await getSession();
  return <LearnerImport schoolId={session?.tenantId ?? null} />;
}
