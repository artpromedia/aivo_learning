import { callServerLoader } from "@/next-compat/server-action";
export type * from "@/server/services/billing/publicCatalog";
type Svc = typeof import("@/server/services/billing/publicCatalog");
export const readServedBillingCatalog = ((_opts?: unknown) =>
  callServerLoader("readServedBillingCatalog")) as unknown as Svc["readServedBillingCatalog"];
