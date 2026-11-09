import { callServerLoader } from "@/next-compat/server-action";
/** Tenant comes from the session server-side. */
export async function isIepCanonicalEnabledForTenant(_tenantId?: string | null): Promise<boolean> {
  return callServerLoader<boolean>("isIepCanonicalEnabledForTenant");
}
