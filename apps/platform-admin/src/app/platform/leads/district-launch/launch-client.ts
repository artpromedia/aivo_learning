import { bffGet } from "@/lib/platform-api/client";
import { adaptDeal, listOrdersQueue, requestFulfillment, type Deal } from "@/lib/platform-api/commercial/deals";
import type { Result } from "@/lib/platform-api/types";
import { readAdminInvitation, readDistrictKey, readProjection, type AdminInvitation, type Projection } from "./launch-model";

export type ScopedDeal = { deal: Deal; districtId: string | null; invitation: AdminInvitation | null };

export function fetchSignedDeal(dealId: string, orderId: string): Promise<Result<ScopedDeal>> {
  return bffGet("admin/api/admin-svc/deals/" + encodeURIComponent(dealId), () => null, (wire: unknown) => {
    const raw = (wire as { deal?: unknown } | null)?.deal;
    const deal = adaptDeal(raw);
    if (deal.id !== dealId || deal.order?.id !== orderId) throw new Error("order_scope_changed");
    return { deal, districtId: readDistrictKey(wire), invitation: readAdminInvitation(wire) };
  });
}

/** B04 is a proposed server contract. An absent route, scope mapping or evidence stays unavailable. */
export async function fetchReadiness(districtId: string | null): Promise<Projection> {
  if (!districtId) return { kind: "unavailable" };
  const result = await bffGet(
    "admin/api/admin-svc/deployments/" + encodeURIComponent(districtId) + "/readiness",
    () => null,
    wire => readProjection(wire, districtId),
  );
  if (result.status === "success") return result.data;
  if (result.status === "error" && ["HTTP_401", "HTTP_403"].includes(result.error)) return { kind: "denied" };
  return { kind: "unavailable" };
}


export interface LaunchGateway {
  orders: typeof listOrdersQueue;
  deal: typeof fetchSignedDeal;
  readiness: typeof fetchReadiness;
  fulfill: typeof requestFulfillment;
}

export const liveLaunchGateway: LaunchGateway = {
  orders: listOrdersQueue,
  deal: fetchSignedDeal,
  readiness: fetchReadiness,
  fulfill: requestFulfillment,
};
