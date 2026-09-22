/**
 * Family IEP decide surfaces (W5 §6.8–§6.11, §6.13) — tiny shared helpers.
 *
 * SEAM NOTE (recorded): these screens compose over the SAME canonical-plane
 * machinery the rest of the app already uses, never a parallel transport:
 *   - consent reads/decisions — `@/lib/api/iepCanonical` `listConsents` /
 *     `decideConsent` / `revokeConsent` (the exact calls `ConsentControl` is
 *     wired to in `FamilyIepCanonical`), plus the `ConsentControl` component
 *     itself for the equal-weight grant/decline pair;
 *   - signature status read — `@/lib/api/iepCanonical` `getSignatureStatus`
 *     (the read `StaffSignaturesView` uses);
 *   - signature capture — `createVersionSignature` from the W4 staff module
 *     `@/components/staff-iep/decide/canonicalWire` (the one existing client
 *     for `POST /versions/:id/signatures`; iep-svc authorizes a
 *     `parent_guardian` signer off the verified guardian relationship).
 *
 * AUTHORIZATION FACTS these screens are built against (verified in
 * `services/iep-svc/src/routes/{consents,signatures,versions}.ts` and
 * `src/lib/authz.ts`, read-only for this task):
 *   - `GET /learners/:id/consents`, `GET /consents/:id`, and
 *     `GET /family/:id/overview` admit the guardian (and the learner's own
 *     `self`) — the consent screens run entirely on guardian-readable rows.
 *   - `POST /consents/:id/decision` (grant and decline are the SAME route,
 *     no extra friction on decline; body accepts NO reason field) and
 *     `POST /consents/:id/revoke` require consent-DECISION authority:
 *     guardian until the plan's rights transfer, then the eligible student.
 *   - `POST /versions/:id/signatures` admits a guardian for their OWN
 *     `parent_guardian` line (`requireGuardianOnLearner`), 409s on any hash
 *     drift, and hashes ip/user-agent before storing.
 *   - `GET /versions/:id/signature-status` and `GET /versions/:id/signatures`
 *     are `requireStaffOnLearner`-gated — a bare guardian gets 403 TODAY.
 *     The signature screen attempts the status read anyway (so it lights up
 *     the day the server admits families) and renders the honest
 *     not-available state on the denial — it never fabricates a hash, and
 *     without the server-served hash there is no sign control at all.
 */
import type { ConsentWire } from "@/lib/api/iepCanonical";

/** First 12 chars of a content hash — enough to compare, short enough to read. */
export function shortHash(hash: string): string {
  return hash.length > 12 ? `${hash.slice(0, 12)}…` : hash;
}

export function fmtDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString();
}

export function fmtDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString();
}

/**
 * The consent REST route returns raw `sped_consents` rows, which carry a
 * `versionId` column the shared `ConsentWire` interface does not declare.
 * Read it defensively — never assume presence or type.
 */
export function consentVersionId(consent: ConsentWire): string | null {
  const v = (consent as ConsentWire & { versionId?: unknown }).versionId;
  return typeof v === "string" && v.length > 0 ? v : null;
}

/** Newest-first by an ISO date field, tolerating null/garbage dates. */
export function newestFirst<T>(rows: T[], iso: (row: T) => string | null | undefined): T[] {
  return [...rows].sort((a, b) => {
    const ta = Date.parse(iso(a) ?? "");
    const tb = Date.parse(iso(b) ?? "");
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });
}

/**
 * A REAL permission denial from the canonical plane (iep-svc's raw
 * `{ error: "Forbidden" }` 403 arrives here as code `SVC_403`). Distinct
 * from "canonical not enabled", which is not a denial.
 */
export function isPermissionDenied(error: { code: string; ref?: string } | undefined): boolean {
  if (!error) return false;
  if (error.code === "IEP_CANONICAL_NOT_ENABLED") return false;
  // C07: a consent decision / revoke by an actor without CURRENT decision
  // authority answers 403 `CONSENT_DECISION_DENIED` (iep-svc CONSENT_REFUSALS).
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "CONSENT_DECISION_DENIED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

/**
 * sessionStorage key for handing the signature POST response to the
 * confirmation screen. The confirmation renders ONLY facts from that server
 * response; family accounts cannot re-read the signature record from the
 * server today (staff-only read), so this per-tab handoff is the one
 * truthful source the `/signature/done` screen has.
 */
export function signatureHandoffKey(learnerId: string): string {
  return `aivo:family-signature:${learnerId}`;
}
