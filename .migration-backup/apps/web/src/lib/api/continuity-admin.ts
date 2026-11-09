import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export interface ContinuityTransition {
  id: string;
  kind: string;
  status: string;
  learnerId: string;
  version: number;
  previewVersion: number;
  createdAt: string;
  requiredDecisions?: Array<{ party: string }>;
  preview?: {
    willLink?: string[];
    willTransfer?: string[];
    staysPrivate?: string[];
    requiresReview?: string[];
    unavailable?: string[];
  } | null;
}

export interface ContinuityDecision {
  id: string;
  transitionId?: string;
  party: string;
  decision: string;
  actorId?: string;
  actorRole?: string;
  actorTenantId?: string | null;
  verificationMethod?: string;
  previewVersion: number;
  note?: string | null;
  createdAt?: string;
}

export interface ContinuityInboxRow {
  transition: ContinuityTransition;
  decisions: ContinuityDecision[];
  receipts: Array<Record<string, unknown>>;
  pendingDecision: { party: string; role: string } | null;
  requestedAt: string;
}

export interface ContinuityTransitionRead {
  transition: ContinuityTransition;
  decisions: ContinuityDecision[];
  receipts: Array<Record<string, unknown>>;
}

const unavailable = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: { code: "CONTINUITY_UNAVAILABLE", message: "Continuity requests are unavailable.", ref: "AIVO-CONTINUITY-503" },
  });

export const getContinuityInbox = (status?: "authorized" | "committed" | "cancelled") =>
  viaService<{ transitions?: ContinuityInboxRow[] }, ContinuityInboxRow[]>(
    "family",
    `/api/family/continuity/inbox${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    (wire) => wire.transitions ?? [],
    unavailable,
  );

export const getContinuityTransition = (transitionId: string) =>
  viaService<ContinuityTransitionRead, ContinuityTransitionRead>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}`,
    (wire) => wire,
    unavailable,
  );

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
  viaServiceWrite<ContinuityTransitionRead, ContinuityTransitionRead>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}/decisions`,
    { method: "POST", body },
    (wire) => wire,
    unavailable,
  );

export const continuityDecisionErrorCode = (result: Result<unknown>): string => {
  if (result.status !== "error") return "";
  const details = result.error?.details as { code?: unknown; error?: { code?: unknown } } | undefined;
  if (typeof details?.error?.code === "string") return details.error.code;
  if (typeof details?.code === "string") return details.code;
  return result.error?.code ?? "";
};
