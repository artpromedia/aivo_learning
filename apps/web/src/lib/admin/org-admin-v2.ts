import "server-only";
import { cache } from "react";
import { districtEnterpriseModeEnabled } from "@aivo/feature-flags";
import { getSession } from "@/lib/auth/session";
import { readService } from "@/lib/admin-dashboard/sources/server";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";
import { isCustomerAdminRole } from "./access";

type Membership = {
  tenantId?: string;
  tenantName?: string;
  type?: string;
  current?: boolean;
};

// Request-local only. Sponsor administrators share district_admin, so a role
// check alone cannot opt an organization into this workspace. The terminology
// helper defaults unknown types to district. Do not use that display fallback
// as proof of eligibility. No client-selected tenant or role is accepted.
export const orgAdminContext = cache(async () => {
  const session = await getSession();
  if (!session?.tenantId || !isCustomerAdminRole(session.role)) return null;
  if (session.role === "district_admin" &&
      !districtEnterpriseModeEnabled(process.env as Record<string, string | undefined>)) return null;
  const flags = await resolveWebTenantFlags(session.tenantId);
  if (flags.orgAdminV2 !== true) return null;
  const result = await readService<{ workspaces?: Membership[] }>(
    "identity", "/api/auth/memberships", session,
  );
  if (result.kind !== "ok" || !Array.isArray(result.body?.workspaces)) return null;
  const matches = result.body.workspaces.filter((w) =>
    w?.tenantId === session.tenantId && w.current === true);
  const workspace = matches[0];
  if (matches.length !== 1 || !workspace ||
      (workspace.type !== "B2B_DISTRICT" && workspace.type !== "B2B_SCHOOL") ||
      typeof workspace.tenantName !== "string" || !workspace.tenantName.trim()) return null;
  return { session, identity: { name: workspace.tenantName.trim() } };
});
