import { requireConsole, mayManage } from "@/lib/auth/console";
import { AccessConsole } from "@/components/consoles/access";
import { buildCapabilityMatrix } from "@/lib/rbac/capability-matrix";

export default async function Page() {
  const { actor } = await requireConsole("access");
  // The capability matrix is computed from the REAL server permission policy
  // (@aivo/security), not a hand-maintained client map.
  return <AccessConsole matrix={buildCapabilityMatrix()} canManage={mayManage(actor, "access")} />;
}
