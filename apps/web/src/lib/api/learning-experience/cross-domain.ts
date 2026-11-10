/**
 * Cross-domain learning support — the learner/adult controls client
 * (learning-svc /api/learning/learners/:learnerId/cross-domain).
 */
import type { Result } from "@/lib/contracts/types";
import { learningRead, learningWrite, newIdempotencyKey } from "./transport";

export type CrossDomainReason =
  | "granted"
  | "no_consent_record"
  | "consent_declined_or_revoked"
  | "consent_expired"
  | "declined_by_learner_or_adult"
  | "error";

export interface CrossDomainControl {
  id: string;
  scope: "all" | "relation" | "support";
  target: string | null;
  reason: string | null;
  decidedBy: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface CrossDomainView {
  permitted: boolean;
  reason: CrossDomainReason;
  controls: CrossDomainControl[];
  offerable: {
    relations: Array<{ id: string; kind: string; sourceSubject: string; targetSubject: string; title: string | null; supports: string[] }>;
    presentationSupports: string[];
  };
  note: string;
}

const base = (learnerId: string) => `/api/learning/learners/${encodeURIComponent(learnerId)}/cross-domain`;

export function getCrossDomain(learnerId: string): Promise<Result<CrossDomainView>> {
  return learningRead<CrossDomainView>(base(learnerId));
}

export function declineCrossDomain(
  learnerId: string,
  input: { scope: CrossDomainControl["scope"]; target?: string | null; reason?: string | null },
): Promise<Result<{ control: CrossDomainControl; replayed: boolean }>> {
  return learningWrite(`${base(learnerId)}/controls`, "POST", {
    clientRequestId: newIdempotencyKey(),
    scope: input.scope,
    ...(input.target ? { target: input.target } : {}),
    ...(input.reason ? { reason: input.reason } : {}),
  });
}

export function withdrawCrossDomainDecline(learnerId: string, controlId: string): Promise<Result<{ control: CrossDomainControl }>> {
  return learningWrite(`${base(learnerId)}/controls/${encodeURIComponent(controlId)}/revoke`, "POST", {});
}
