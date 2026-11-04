/**
 * Who may write a learner's consent through the public `POST /consent` and
 * `POST /consent/revoke` routes (G-004). Deny-by-default; every decision is
 * made against the learner row, never against anything in the request body:
 *
 *   - parent          the guardian of record — learners.parentId or an
 *                     ACCEPTED/ACTIVE co-parent seat or guardian grant, via
 *                     the canonical resolver (always tenant-matched);
 *   - school_admin    an active assignment covering the learner's school,
 *                     and only for SCHOOL_OFFICIAL_CONSENT_TYPES;
 *   - district_admin  a learner in the admin's own tenant, and only for
 *                     SCHOOL_OFFICIAL_CONSENT_TYPES;
 *   (both school roles only while their tenant is verified — SEC-4: a
 *    self-registered district / school awaiting review is no consent
 *    authority, 403 tenant_verification_pending);
 *   - platform_admin  with an explicit `x-support-reason` (audited by the
 *                     route).
 *
 * Learners, teachers, therapists, caregivers, sponsor admins and service
 * principals can never write consent here. Parent consent mirrored by the
 * web BFF uses the separate x-service-token internal route.
 */
import type { FastifyRequest } from "fastify";
import { isTenantVerified, resolveLearnerAccess, TENANT_VERIFICATION_PENDING_CODE } from "@aivo/db";
import type { Actor } from "../context.js";

/**
 * Consent types a district or school may give as the school official
 * (FERPA school-official exception / COPPA school authorization): collection
 * and personalization for the educational service itself. Research, model
 * training, service improvement and anything else stay with the guardian.
 */
export const SCHOOL_OFFICIAL_CONSENT_TYPES: ReadonlySet<string> = new Set([
  "child_data_collection",
  "ai_personalization",
]);

export type ConsentWriteAuthority = "guardian" | "school_official" | "platform_support";

export type ConsentWriteDecision =
  | {
      allow: true;
      authority: ConsentWriteAuthority;
      /** The learner's own tenant: the only tenant a consent row is written under. */
      learnerTenantId: string;
      supportReason?: string;
    }
  | { allow: false; status: 403 | 503; code: string };

export function supportReasonFrom(request: FastifyRequest): string | undefined {
  const header = request.headers["x-support-reason"];
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

const deny = (code: string): ConsentWriteDecision => ({ allow: false, status: 403, code });

export async function authorizeConsentWrite(
  db: any,
  request: FastifyRequest,
  actor: Actor,
  subjectId: string,
  consentType: string,
): Promise<ConsentWriteDecision> {
  const role = actor.actorRole;
  if (
    role !== "parent" &&
    role !== "school_admin" &&
    role !== "district_admin" &&
    role !== "platform_admin"
  ) {
    return deny("role_cannot_write_consent");
  }
  if (!actor.actorId) return deny("actor_unverified");
  // Guardianship and school scope live in the relationship tables; without
  // them the write cannot be authorized, so fail closed.
  if (!db) return { allow: false, status: 503, code: "relationship_store_unavailable" };

  const supportReason = role === "platform_admin" ? supportReasonFrom(request) : undefined;
  const decision = await resolveLearnerAccess(db, {
    actorId: actor.actorId,
    actorRole: role,
    actorTenantId: actor.tenantId ?? undefined,
    learnerId: subjectId,
    supportReason,
  });
  const learner = decision.learner;
  if (!learner) return deny(decision.reason);

  if (role === "platform_admin") {
    if (!decision.allow || !supportReason) return deny(decision.reason);
    return {
      allow: true,
      authority: "platform_support",
      learnerTenantId: learner.tenantId,
      supportReason,
    };
  }

  if (!actor.tenantId || actor.tenantId !== learner.tenantId) return deny("cross_tenant_denied");

  if (role === "parent") {
    if (!decision.relationships.includes("guardian")) return deny("not_guardian_of_record");
    return { allow: true, authority: "guardian", learnerTenantId: learner.tenantId };
  }

  if (!SCHOOL_OFFICIAL_CONSENT_TYPES.has(consentType)) {
    return deny("consent_type_requires_guardian");
  }
  if (role === "school_admin" && !decision.relationships.includes("school_admin")) {
    return deny("learner_outside_school_scope");
  }
  // SEC-4: a district / school awaiting AIVO's verification (self-registered)
  // cannot act as the school consent authority.
  if (!(await isTenantVerified(db, learner.tenantId))) {
    return deny(TENANT_VERIFICATION_PENDING_CODE);
  }
  return { allow: true, authority: "school_official", learnerTenantId: learner.tenantId };
}
