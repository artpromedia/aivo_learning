/**
 * Map known IEP domain errors to proper HTTP results (ADR 0010). Service
 * functions throw coded Error messages; routes translate the known codes to
 * 403/404/409/400 instead of letting guard() blanket them as 500s.
 */
import { NextResponse } from "next/server";
import { fail } from "../../core/http";
import { IepLifecycleError } from "./lifecycle";

const FORBIDDEN = new Set([
  "forbidden", "not_team_member", "no_review_authority", "no_approval_authority",
  "no_consent_authority", "advisory_members_cannot_decide", "advisory_members_cannot_block",
  "self_approval_prohibited", "signature_must_be_own", "no_resolution_authority",
  "no_decision_authority", "cannot_accept_own_edit",
]);

export function iepDomainResponse(err: unknown): NextResponse | null {
  if (err instanceof IepLifecycleError) {
    if (err.code === "profile_not_found") return fail("NOT_FOUND", err.message, 404);
    if (err.code === "conflict") return fail("CONFLICT", err.message, 409);
    return fail("INVALID_TRANSITION", err.message, 409);
  }
  if (!(err instanceof Error)) return null;
  const code = err.message.split(":")[0].trim();
  if (FORBIDDEN.has(code)) return fail("FORBIDDEN", err.message, 403);
  if (code.endsWith("_not_found")) return fail("NOT_FOUND", err.message, 404);
  if (code === "activation_blocked") return fail("ACTIVATION_BLOCKED", err.message, 409);
  if (code.endsWith("_required") || code.endsWith("_invalid") || code.startsWith("recommendation_not_decidable") || code === "recommendation_expired" || code.startsWith("suggested_patch") || code === "not_an_open_suggested_edit" || code === "comment_not_open" || code === "decision_invalid_for_authority" || code === "no_version_to_sign") {
    return fail("INVALID", err.message, 400);
  }
  return null;
}
