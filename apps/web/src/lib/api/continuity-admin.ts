import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

import { checkedContinuity, matchesTransition } from "./continuity-response";
import type { ContinuityDecision, ContinuityEnvelope, ContinuityReceipt } from "../contracts/continuity";
import { CONTINUITY_DECISION_PARTIES } from "../contracts/continuity";
export type { ContinuityDecision } from "../contracts/continuity";

export type ContinuityTransitionRead = ContinuityEnvelope & { decisions: ContinuityDecision[] };

export type ContinuityInboxRow = ContinuityTransitionRead & {
  receipts: ContinuityReceipt[];
  pendingDecision: { party: string; role: string } | null;
  requestedAt: string;
};

function validRead(value: ContinuityTransitionRead, transitionId?: string) {
  return matchesTransition(value, { transitionId }) && Array.isArray(value.decisions) &&
    value.decisions.every(d => Number.isSafeInteger(d.previewVersion) && d.previewVersion > 0) &&
    Array.isArray(value.transition.requiredDecisions) &&
    value.transition.requiredDecisions.every(r => r && CONTINUITY_DECISION_PARTIES.includes(r.party) &&
      (r.alternatives == null || (Array.isArray(r.alternatives) && r.alternatives.every(p => CONTINUITY_DECISION_PARTIES.includes(p)))) &&
      (r.satisfiedBy == null || CONTINUITY_DECISION_PARTIES.includes(r.satisfiedBy)));
}

const unavailable = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: { code: "CONTINUITY_UNAVAILABLE", message: "Continuity requests are unavailable.", ref: "AIVO-CONTINUITY-503" },
  });

export const getContinuityInbox = (status?: "authorized" | "committed" | "cancelled") =>
  checkedContinuity(viaService<{ transitions: ContinuityInboxRow[] }, ContinuityInboxRow[]>(
    "family",
    `/api/family/continuity/inbox${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    (wire) => wire?.transitions,
    unavailable,
  ), rows => Array.isArray(rows) && new Set(rows.map(r => r?.transition?.id)).size === rows.length &&
    rows.every(row => validRead(row) && Array.isArray(row.receipts) &&
      typeof row.requestedAt === "string" && Number.isFinite(Date.parse(row.requestedAt)) &&
      (status ? row.transition.status === status && row.pendingDecision === null :
        ["previewed", "awaiting_decisions"].includes(row.transition.status) &&
        row.pendingDecision?.party === "destination_admin")));

export const getContinuityTransition = (transitionId: string) =>
  checkedContinuity(viaService<ContinuityTransitionRead, ContinuityTransitionRead>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}`,
    (wire) => wire,
    unavailable,
  ), value => validRead(value, transitionId) && Array.isArray(value.receipts));

export const decideContinuityTransition = (
  transitionId: string,
  body: {
    expectedVersion: number;
    party: "destination_admin";
    decision: "approve" | "reject";
    previewVersion: number;
    verification?: { method: "guardian_verification" | "admin_review"; ref: string };
  },
) =>
  checkedContinuity(viaServiceWrite<ContinuityTransitionRead, ContinuityTransitionRead>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}/decisions`,
    { method: "POST", body },
    (wire) => wire,
    unavailable,
  ), value => validRead(value, transitionId) &&
    value.transition.version > body.expectedVersion &&
    value.transition.previewVersion === body.previewVersion &&
    value.decisions.some(d => d.party === body.party && d.decision === body.decision &&
      d.previewVersion === body.previewVersion && d.transitionId === transitionId));

export const continuityDecisionErrorCode = (result: Result<unknown>): string => {
  if (result.status !== "error") return "";
  const details = result.error?.details as { code?: unknown; error?: { code?: unknown } } | undefined;
  if (typeof details?.error?.code === "string") return details.error.code;
  if (typeof details?.code === "string") return details.code;
  return result.error?.code ?? "";
};
