import type { Deal, Order } from "@/lib/platform-api/commercial/deals";

export const REGISTER = "/platform/leads/district-launch";

export function orderHref(dealId: string, orderId: string) {
  return REGISTER + "/" + encodeURIComponent(dealId) + "/" + encodeURIComponent(orderId);
}

export const milestones = [
  ["contract", "Contract signed", "Finance"],
  ["provision", "Customer district provisioned", "Implementation"],
  ["daInvite", "District administrator invitation delivered", "Implementation"],
  ["daAccept", "District administrator accepted", "District administrator"],
  ["config", "Sign-in and district policies confirmed", "District administrator"],
  ["school", "School and school administrator assigned", "District administrator"],
  ["saAccept", "School administrator accepted and set up the school", "School administrator"],
  ["teacherInv", "Teacher invitation delivered", "School administrator"],
  ["roster", "Roster reconciled and class assigned", "School administrator"],
  ["tAccept", "Teacher accepted and signed in", "Teacher"],
  ["classConfirm", "Teacher verified the assigned roster", "Teacher"],
  ["ready", "A learner can begin discovery", "Teacher"],
  ["started", "First learner started discovery", "Assessment service"],
] as const;

export type MilestoneId = (typeof milestones)[number][0];
export type EvidenceState = "confirmed" | "pending" | "blocked" | "unavailable";
export type Receipt = { id: MilestoneId; status: EvidenceState; asOf?: string; sourceRef?: string; ownerRole?: string };
export type Projection = { kind: "available"; receipts: Receipt[] } | { kind: "unavailable" } | { kind: "denied" };

export function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

/** A separate tenant/district mapping is required. A tenant ID cannot stand in for a district ID. */
export function readDistrictKey(wire: unknown): string | null {
  const id = record(record(record(wire).deal).order).districtId;
  return nonempty(id) ? id : null;
}


export type AdminInvitation = {
  recipient: string;
  delivery: "queued" | "delivered" | "failed" | "unknown";
  claim: "pending" | "accepted" | "expired" | "revoked" | "declined" | "unknown";
  expiresAt: string | null;
};

/** B01/B03 optional receipt. The current order view does not publish this subrecord. */
export function readAdminInvitation(wire: unknown): AdminInvitation | null {
  const data = record(record(record(record(wire).deal).order).firstAdminInvite);
  if (!nonempty(data.receiptId) || !nonempty(data.maskedRecipient)) return null;
  const delivery = data.delivery === "queued" || data.delivery === "delivered" || data.delivery === "failed"
    ? data.delivery : "unknown";
  const claim = data.claim === "pending" || data.claim === "accepted" || data.claim === "expired" ||
    data.claim === "revoked" || data.claim === "declined" ? data.claim : "unknown";
  return { recipient: data.maskedRecipient, delivery, claim,
    expiresAt: nonempty(data.expiresAt) && Number.isFinite(Date.parse(data.expiresAt)) ? data.expiresAt : null };
}

export function readProjection(wire: unknown, districtId: string): Projection {
  const body = record(wire);
  if ((body.districtId !== undefined && body.districtId !== districtId) ||
      !Array.isArray(body.milestones) || !nonempty(body.currentRevision)) {
    return { kind: "unavailable" };
  }
  const receipts: Receipt[] = [];
  for (const [id] of milestones) {
    const matches = body.milestones.map(record).filter(row => row.id === id);
    if (matches.length !== 1) continue;
    const row = matches[0]!;
    const asOf = nonempty(row.asOf) && Number.isFinite(Date.parse(row.asOf)) ? row.asOf : undefined;
    const sourceRef = nonempty(row.sourceRef) ? row.sourceRef : undefined;
    let status: EvidenceState = "unavailable";
    if (row.status === "pending" || row.status === "blocked") status = row.status;
    if (row.status === "confirmed" && asOf && sourceRef) status = "confirmed";
    receipts.push({ id, status, asOf, sourceRef, ownerRole: nonempty(row.ownerRole) ? row.ownerRole : undefined });
  }
  return { kind: "available", receipts };
}

export function signedQuote(deal: Deal, order: Order) {
  return deal.quotes.find(quote => quote.id === order.quoteId && quote.status === "accepted") ?? null;
}

export function maySubmitNewDistrict(deal: Deal, order: Order, canCreate: boolean) {
  return canCreate && deal.recipients.some(recipient => recipient.kind === "district") &&
    deal.capabilities.includes("sales.fulfillment.request") &&
    order.status === "commercially_authorized" && !!order.authorization.kind &&
    nonempty(order.authorization.at) && order.kind === "new" && !order.customerTenantId &&
    !!signedQuote(deal, order);
}
