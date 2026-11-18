/**
 * AIVO Focus add-on API (per-learner, canonical add-on domain).
 *
 *   GET  /api/billing/learners/:learnerId/addons/focus          entitlement resolution
 *   POST /api/billing/learners/:learnerId/addons/focus/checkout Stripe checkout (web rail)
 *   POST /api/billing/learners/:learnerId/addons/focus/cancel   cancel at period end (Stripe origin)
 *   POST /api/billing/learners/:learnerId/addons/focus/resume   undo a scheduled cancel (Stripe origin)
 *   POST /api/billing/learners/:learnerId/addons/focus/portal   Stripe billing portal (origin-routed)
 *
 *   GET  /api/internal/focus-addons/events                      lifecycle poll (web BFF projector)
 *   POST /api/internal/focus-addons/contract-entitlements       provision enterprise inclusion
 *   DELETE /api/internal/focus-addons/contract-entitlements     remove enterprise inclusion
 *
 * Role model mirrors routes/learner-billing.ts scopeLearner: admin | parent
 * | tenant may manage; a learner may READ their own entitlement but never
 * purchase or cancel. Store-origin subscriptions are managed ON THEIR RAIL
 * (cancel/resume/portal answer 409 with managedOn) — cancelling Focus never
 * touches the base plan and vice versa.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { requireBillingSupportReason } from "../lib/support-read.js";
import { asc, eq, gt } from "drizzle-orm";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  matchesLegacyInternalSecret,
} from "@aivo/security";
import {
  focusAddonEvents,
  enterpriseContracts,
  enterpriseContractEntitlements,
  districtSettings,
} from "@aivo/db";
import {
  createTenantFlagResolver,
  isFocusGloballyKilled,
  killSwitchEnvVar,
  readBooleanFromSource,
} from "@aivo/feature-flags";
import {
  authorizeEnrollment,
  certificationRequestContext,
  hasEnrollmentPolicy,
  UnsupportedEnrollmentError,
} from "../lib/enrollment-qualification.js";
import {
  ADDON_CATALOG,
  getAddOnDisplayPrice,
  isAddOnEligibleForBasePlan,
  isAddOnId,
  type AddOnId,
} from "@aivo/billing-entitlements";
import { createLogger } from "@aivo/observability";
import {
  createAddOnCheckoutSession,
  createBillingPortalSession,
  cancelStripeSubscriptionAtPeriodEnd,
  stripeUnixToDate,
  StripeNotConfiguredError,
} from "../lib/stripe.js";
import {
  addOnStatusFromStripe,
  applyFocusAddonState,
  recordFocusAddonAudit,
  crossRailConflictMessage,
  loadLiveFocusAddonRow,
  resolveLearnerFocusAddon,
  ADDON_ALREADY_ACTIVE_OTHER_ORIGIN,
} from "../lib/focus-addons.js";
import { loadLearnerRow, loadLearnerEffectivePlan } from "../lib/learner-assignments.js";
import { checkoutSessionsCreated, portalSessionsCreated } from "../lib/metrics.js";

const log = createLogger("billing-svc.focus-addons");

// PLATFORM_ADMIN is the only GLOBAL authority. District/sponsor roles are
// tenant-scoped, never global (audit A02).
const PLATFORM_ADMIN_ROLE = "PLATFORM_ADMIN";
const DISTRICT_AUTHORITY_ROLES = new Set([
  "DISTRICT_ADMIN",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
  "SCHOOL_ADMIN",
  "SPED_LEAD",
]);

// "district" is a tenant-matched district/sponsor admin (read-only for
// consumer add-ons). Bare same-tenant membership is NOT a scope.
type ScopeRole = "admin" | "district" | "parent" | "learner";

async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<JWTPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header", code: "missing_bearer_token" });
    return null;
  }
  let user: JWTPayload;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    reply.status(401).send({ error: "Invalid token", code: "invalid_token" });
    return null;
  }
  const activeRole = checkActiveRole(user.role, req.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: user.availableRoles,
  });
  if (!activeRole.ok) {
    reply.status(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
    return null;
  }
  return user;
}

interface Scope {
  user: JWTPayload;
  learner: {
    id: string;
    tenantId: string | null;
    parentId: string | null;
    userId: string | null;
    name: string | null;
  };
  role: ScopeRole;
}

/** Resolve + authorize the caller against a learner (learner-billing.ts model). */
async function scopeLearner(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
): Promise<Scope | null> {
  const user = await requireAuth(req, reply);
  if (!user) return null;
  const learner = await loadLearnerRow(db, learnerId);
  if (!learner) {
    reply.status(404).send({ error: "Learner not found" });
    return null;
  }
  let role: ScopeRole | null = null;
  if (user.role === PLATFORM_ADMIN_ROLE) role = "admin";
  else if (user.sub && user.sub === learner.parentId) role = "parent";
  else if (user.sub && user.sub === learner.userId) role = "learner";
  // A district/sponsor admin is authority only over learners in their OWN
  // tenant — not a bare same-tenant membership, and never global.
  else if (
    DISTRICT_AUTHORITY_ROLES.has(user.role) &&
    user.tenantId &&
    learner.tenantId &&
    user.tenantId === learner.tenantId
  ) {
    role = "district";
  }
  if (!role) {
    reply.status(403).send({ error: "Access denied" });
    return null;
  }
  return { user, learner, role };
}

function canManageAddOn(role: ScopeRole): boolean {
  // Only the account-owner parent or platform admin may purchase or cancel a
  // paid consumer add-on. A learner cannot self-manage, and a district admin
  // does not manage a family's private consumer add-on.
  return role === "admin" || role === "parent";
}

function handleStripeError(err: unknown, reply: FastifyReply) {
  if (err instanceof StripeNotConfiguredError) {
    return reply.code(503).send({ error: err.message });
  }
  throw err;
}

async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ") || !matchesLegacyInternalSecret(auth.slice(7), expected)) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

const FOCUS: AddOnId = "focus";

async function isFocusCheckoutAllowedForTenant(db: any, tenantId: string): Promise<boolean> {
  if (isFocusGloballyKilled(process.env)) return false;
  if (readBooleanFromSource(process.env, killSwitchEnvVar("focusSessions"), false)) return false;
  const resolver = createTenantFlagResolver({
    loadOverrides: async (tid: string) => {
      try {
        const [row] = await db
          .select()
          .from(districtSettings)
          .where(eq(districtSettings.tenantId, tid))
          .limit(1);
        return (row?.featureOverrides as Record<string, boolean> | null | undefined) ?? null;
      } catch {
        return null;
      }
    },
    env: process.env,
    cacheTtlMs: 0,
  });
  const flags = await resolver.resolveForTenant(tenantId);
  return Boolean(flags.focusSessions);
}

export function registerFocusAddonRoutes(app: FastifyInstance, db: any): void {
  // GET entitlement resolution ----------------------------------------------
  app.get<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/addons/focus",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      // X27: a PLATFORM_ADMIN read of another tenant's learner billing states an audited reason.
      if (
        !(await requireBillingSupportReason(db, req, reply, scope.user, {
          tenantId: scope.learner.tenantId,
          resource: "learner_focus_addon",
          learnerId: scope.learner.id,
        }))
      )
        return;
      const tenantId = scope.learner.tenantId;
      if (!tenantId) {
        // No tenant → nothing can be resolved; fail closed, never granted.
        return {
          learnerId: scope.learner.id,
          addOnId: FOCUS,
          resolution: (await resolveLearnerFocusAddon(db, "", scope.learner.id, FOCUS)).resolution,
          manageOrigin: null,
          cancelAtPeriodEnd: false,
          currentPeriodEnd: null,
          graceExpiresAt: null,
          pendingPurchase: false,
          priceLabel: getAddOnDisplayPrice(FOCUS),
        };
      }
      const { resolution, extras } = await resolveLearnerFocusAddon(
        db,
        tenantId,
        scope.learner.id,
        FOCUS,
      );
      return {
        learnerId: scope.learner.id,
        addOnId: FOCUS,
        resolution,
        manageOrigin: extras.manageOrigin,
        cancelAtPeriodEnd: extras.cancelAtPeriodEnd,
        currentPeriodEnd: extras.currentPeriodEnd,
        graceExpiresAt: extras.graceExpiresAt,
        pendingPurchase: extras.pendingPurchase,
        catalogVersion: extras.catalogVersion,
        // WEB display only — mobile shows the store-localized price.
        priceLabel: getAddOnDisplayPrice(FOCUS),
      };
    },
  );

  // POST Stripe checkout ----------------------------------------------------
  app.post<{
    Params: { learnerId: string };
    Body: { termsAccepted?: boolean; successUrl?: string; cancelUrl?: string };
  }>("/api/billing/learners/:learnerId/addons/focus/checkout", async (req, reply) => {
    const scope = await scopeLearner(db, req, reply, req.params.learnerId);
    if (!scope) return;
    if (!canManageAddOn(scope.role)) {
      return reply.status(403).send({ error: "Only a parent or admin may purchase add-ons" });
    }
    const tenantId = scope.learner.tenantId;
    if (!tenantId) return reply.status(422).send({ error: "Learner has no tenant" });
    const body = req.body ?? {};
    // Same explicit-consent rule as plan checkout: the parent agrees to the
    // per-learner monthly price before a paid subscription starts.
    if (body.termsAccepted !== true) {
      return reply
        .code(400)
        .send({ error: "Subscription terms must be accepted (termsAccepted: true)" });
    }
    if (!ADDON_CATALOG[FOCUS].active || !ADDON_CATALOG[FOCUS].selfServeCheckout) {
      return reply.code(409).send({ error: "The Focus add-on is not available for purchase" });
    }
    // Consumer eligibility: Free/Pro/Premium may buy; enterprise learners
    // are contract-provisioned, never self-serve.
    const eff = await loadLearnerEffectivePlan(db, scope.learner.id, tenantId);
    if (!isAddOnEligibleForBasePlan(FOCUS, eff.planId)) {
      return reply.code(409).send({
        error:
          "AIVO Focus for enterprise learners is included by the organization's contract — it is not purchased per learner.",
        code: "ADDON_NOT_ELIGIBLE_FOR_PLAN",
        planId: eff.planId,
      });
    }
    if (!(await isFocusCheckoutAllowedForTenant(db, tenantId))) {
      return reply.code(409).send({
        error: "AIVO Focus is not enabled for this tenant",
        code: "FOCUS_SESSIONS_DISABLED",
      });
    }
    if (hasEnrollmentPolicy(db) || req.headers["x-aivo-certification-token"]) {
      try {
        await authorizeEnrollment(db, {
          operation: "checkout",
          paymentProvider: "stripe",
          tenantId,
          learnerId: scope.learner.id,
          planId: FOCUS,
          ...certificationRequestContext(scope.user, req.headers, "focus-addon-checkout"),
        });
      } catch (err) {
        if (err instanceof UnsupportedEnrollmentError) {
          return reply.code(err.statusCode).send({ error: err.message, code: err.code });
        }
        throw err;
      }
    }
    // One live paid entitlement per (tenant, learner, add-on) across ALL
    // rails. Same-origin duplicates are also refused — the live Stripe
    // subscription is managed via cancel/resume/portal, not re-purchased.
    const live = await loadLiveFocusAddonRow(db, tenantId, scope.learner.id, FOCUS);
    if (live) {
      const managedOn = live.provider as "stripe" | "apple" | "google";
      await recordFocusAddonAudit(db, {
        eventType: "billing.focus.cross_origin_blocked",
        tenantId,
        userId: scope.user.sub,
        resourceId: scope.learner.id,
        details: { managedOn, attemptedOn: "stripe", status: live.status },
      });
      return reply.code(409).send({
        error:
          managedOn === "stripe"
            ? "This learner already has an AIVO Focus subscription. Manage it from billing instead of purchasing again."
            : crossRailConflictMessage(managedOn),
        code: ADDON_ALREADY_ACTIVE_OTHER_ORIGIN,
        managedOn,
      });
    }
    try {
      const session = await createAddOnCheckoutSession({
        tenantId,
        userId: scope.user.sub,
        customerEmail: scope.user.email ?? null,
        addOnId: FOCUS,
        learnerId: scope.learner.id,
        successUrl: body.successUrl,
        cancelUrl: body.cancelUrl,
        termsAcceptedAt: new Date(),
      });
      if (!session.url) {
        return reply.code(503).send({ error: "Stripe did not return a checkout URL" });
      }
      checkoutSessionsCreated.increment(1, { plan: `addon:${FOCUS}` });
      await recordFocusAddonAudit(db, {
        eventType: "billing.focus.checkout_created",
        tenantId,
        userId: scope.user.sub,
        resourceId: session.id,
        details: { addOnId: FOCUS, learnerId: scope.learner.id, termsAccepted: true },
      });
      return { checkoutUrl: session.url, sessionId: session.id };
    } catch (err) {
      return handleStripeError(err, reply);
    }
  });

  // POST cancel at period end (Stripe origin only) --------------------------
  app.post<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/addons/focus/cancel",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      if (!canManageAddOn(scope.role)) {
        return reply.status(403).send({ error: "Only a parent or admin may cancel add-ons" });
      }
      const tenantId = scope.learner.tenantId;
      if (!tenantId) return reply.status(422).send({ error: "Learner has no tenant" });
      const live = await loadLiveFocusAddonRow(db, tenantId, scope.learner.id, FOCUS);
      if (!live) return reply.code(404).send({ error: "No active Focus subscription" });
      if (live.provider !== "stripe" || !live.stripeSubscriptionId) {
        // Store-origin subscriptions are cancelled on their own rail (F7).
        return reply.code(409).send({
          error: crossRailConflictMessage(live.provider),
          code: ADDON_ALREADY_ACTIVE_OTHER_ORIGIN,
          managedOn: live.provider,
        });
      }
      let refreshed: { periodEnd: Date | null; status: string } | null = null;
      try {
        const sub = await cancelStripeSubscriptionAtPeriodEnd(live.stripeSubscriptionId, true);
        refreshed = {
          periodEnd: stripeUnixToDate(sub.current_period_end),
          status: sub.status as string,
        };
      } catch (err) {
        return handleStripeError(err, reply);
      }
      // Persist the authoritative state Stripe returned (the webhook
      // confirms moments later). Cancelling keeps access to period end —
      // the entitlement stays GRANTED until then.
      await applyFocusAddonState(db, {
        tenantId,
        learnerId: scope.learner.id,
        accountOwnerId: live.accountOwnerId ?? null,
        addOnId: FOCUS,
        provider: "stripe",
        status: addOnStatusFromStripe(refreshed.status),
        identity: { column: "stripeSubscriptionId", value: live.stripeSubscriptionId },
        currentPeriodEnd: refreshed.periodEnd ?? live.currentPeriodEnd ?? null,
        cancelAtPeriodEnd: true,
        eventTime: new Date(),
        eventPayload: { via: "cancel_endpoint" },
      });
      await recordFocusAddonAudit(db, {
        eventType: "billing.focus.cancel_scheduled",
        tenantId,
        userId: scope.user.sub,
        resourceId: live.stripeSubscriptionId,
        details: {
          learnerId: scope.learner.id,
          currentPeriodEnd: refreshed.periodEnd?.toISOString() ?? null,
        },
      });
      return {
        status: "cancelled",
        learnerId: scope.learner.id,
        addOnId: FOCUS,
        cancelAtPeriodEnd: true,
        currentPeriodEnd: refreshed.periodEnd?.toISOString() ?? null,
      };
    },
  );

  // POST resume (undo a scheduled cancel; Stripe origin only) ---------------
  app.post<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/addons/focus/resume",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      if (!canManageAddOn(scope.role)) {
        return reply.status(403).send({ error: "Only a parent or admin may manage add-ons" });
      }
      const tenantId = scope.learner.tenantId;
      if (!tenantId) return reply.status(422).send({ error: "Learner has no tenant" });
      const live = await loadLiveFocusAddonRow(db, tenantId, scope.learner.id, FOCUS);
      if (!live) return reply.code(404).send({ error: "No active Focus subscription" });
      if (live.provider !== "stripe" || !live.stripeSubscriptionId) {
        return reply.code(409).send({
          error: crossRailConflictMessage(live.provider),
          code: ADDON_ALREADY_ACTIVE_OTHER_ORIGIN,
          managedOn: live.provider,
        });
      }
      if (!live.cancelAtPeriodEnd) {
        return {
          status: "active",
          learnerId: scope.learner.id,
          addOnId: FOCUS,
          cancelAtPeriodEnd: false,
        };
      }
      let refreshed: { periodEnd: Date | null; status: string } | null = null;
      try {
        const sub = await cancelStripeSubscriptionAtPeriodEnd(live.stripeSubscriptionId, false);
        refreshed = {
          periodEnd: stripeUnixToDate(sub.current_period_end),
          status: sub.status as string,
        };
      } catch (err) {
        return handleStripeError(err, reply);
      }
      await applyFocusAddonState(db, {
        tenantId,
        learnerId: scope.learner.id,
        accountOwnerId: live.accountOwnerId ?? null,
        addOnId: FOCUS,
        provider: "stripe",
        status: addOnStatusFromStripe(refreshed.status),
        identity: { column: "stripeSubscriptionId", value: live.stripeSubscriptionId },
        currentPeriodEnd: refreshed.periodEnd ?? live.currentPeriodEnd ?? null,
        cancelAtPeriodEnd: false,
        eventTime: new Date(),
        eventPayload: { via: "resume_endpoint" },
      });
      await recordFocusAddonAudit(db, {
        eventType: "billing.focus.resumed",
        tenantId,
        userId: scope.user.sub,
        resourceId: live.stripeSubscriptionId,
        details: { learnerId: scope.learner.id },
      });
      return {
        status: "resumed",
        learnerId: scope.learner.id,
        addOnId: FOCUS,
        cancelAtPeriodEnd: false,
      };
    },
  );

  // POST billing portal (origin-routed) -------------------------------------
  app.post<{ Params: { learnerId: string }; Body: { returnUrl?: string } }>(
    "/api/billing/learners/:learnerId/addons/focus/portal",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      if (!canManageAddOn(scope.role)) {
        return reply.status(403).send({ error: "Only a parent or admin may manage add-ons" });
      }
      const tenantId = scope.learner.tenantId;
      if (!tenantId) return reply.status(422).send({ error: "Learner has no tenant" });
      const live = await loadLiveFocusAddonRow(db, tenantId, scope.learner.id, FOCUS);
      if (!live) return reply.code(404).send({ error: "No active Focus subscription" });
      if (live.provider !== "stripe" || !live.externalCustomerId) {
        // Origin routing: Apple → StoreKit manage sheet, Google → Play
        // subscriptions — the client renders the hand-off from managedOn.
        return reply.code(409).send({
          error: crossRailConflictMessage(live.provider),
          code: ADDON_ALREADY_ACTIVE_OTHER_ORIGIN,
          managedOn: live.provider,
        });
      }
      try {
        const portal = await createBillingPortalSession({
          customerId: live.externalCustomerId,
          returnUrl: (req.body ?? {}).returnUrl,
        });
        portalSessionsCreated.increment(1);
        await recordFocusAddonAudit(db, {
          eventType: "billing.focus.portal_opened",
          tenantId,
          userId: scope.user.sub,
          resourceId: scope.learner.id,
          details: { provider: "stripe" },
        });
        return { portalUrl: portal.url };
      } catch (err) {
        return handleStripeError(err, reply);
      }
    },
  );

  // ── internal seam: lifecycle poll + enterprise provisioning ──────────────

  /**
   * Lifecycle event poll for the web BFF projector. billing-svc has no
   * in-process bus shared with apps/web, so the append-only
   * focus_addon_events table + this cursor API IS the focus.addon.*
   * publication seam (see docs/billing/focus-addon.md).
   */
  app.get<{ Querystring: { afterSeq?: string; limit?: string } }>(
    "/api/internal/focus-addons/events",
    { preHandler: requireServiceToken },
    async (req) => {
      const afterSeq = Number(req.query.afterSeq ?? 0) || 0;
      const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 100) || 100));
      const rows = await db
        .select()
        .from(focusAddonEvents)
        .where(gt(focusAddonEvents.seq, afterSeq))
        .orderBy(asc(focusAddonEvents.seq))
        .limit(limit);
      return {
        events: rows.map((r: any) => ({
          seq: Number(r.seq),
          eventType: r.eventType,
          tenantId: r.tenantId,
          learnerId: r.learnerId,
          addOnId: r.addOnId,
          provider: r.provider,
          status: r.status,
          granted: Boolean(r.granted),
          occurredAt: r.occurredAt instanceof Date ? r.occurredAt.toISOString() : r.occurredAt,
          payload: r.payload ?? {},
        })),
        nextAfterSeq: rows.length > 0 ? Number(rows[rows.length - 1].seq) : afterSeq,
      };
    },
  );

  /**
   * EXPLICIT enterprise-contract Focus inclusion. Inclusion is a contract
   * entitlement row (entitlement_type='addon'), never inferred from
   * plan=enterprise — this endpoint is the minimal provisioning mechanism
   * (called by contract-ops tooling with the internal service token).
   */
  app.post<{ Body: { contractId?: string; addOnId?: string } }>(
    "/api/internal/focus-addons/contract-entitlements",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      const { contractId, addOnId } = req.body ?? {};
      if (!contractId || !addOnId || !isAddOnId(addOnId)) {
        return reply.code(400).send({ error: "contractId and a valid addOnId are required" });
      }
      if (!ADDON_CATALOG[addOnId].enterpriseContractEligible) {
        return reply
          .code(409)
          .send({ error: `Add-on "${addOnId}" is not enterprise-contract eligible` });
      }
      const [contract] = await db
        .select()
        .from(enterpriseContracts)
        .where(eq(enterpriseContracts.id, contractId))
        .limit(1);
      if (!contract) return reply.code(404).send({ error: "Contract not found" });
      const existing = await db
        .select()
        .from(enterpriseContractEntitlements)
        .where(eq(enterpriseContractEntitlements.contractId, contractId));
      const already = existing.some(
        (e: any) => e.entitlementType === "addon" && e.addOnId === addOnId,
      );
      if (!already) {
        await db
          .insert(enterpriseContractEntitlements)
          .values({ contractId, entitlementType: "addon", addOnId })
          .onConflictDoNothing();
        await recordFocusAddonAudit(db, {
          eventType: "billing.focus.contract_entitlement_provisioned",
          tenantId: contract.tenantId ?? null,
          resourceId: contractId,
          details: { addOnId },
        });
      }
      return { contractId, addOnId, provisioned: true, alreadyProvisioned: already };
    },
  );

  app.delete<{ Body: { contractId?: string; addOnId?: string } }>(
    "/api/internal/focus-addons/contract-entitlements",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      const { contractId, addOnId } = (req.body ?? {}) as {
        contractId?: string;
        addOnId?: string;
      };
      if (!contractId || !addOnId || !isAddOnId(addOnId)) {
        return reply.code(400).send({ error: "contractId and a valid addOnId are required" });
      }
      const rows = await db
        .select()
        .from(enterpriseContractEntitlements)
        .where(eq(enterpriseContractEntitlements.contractId, contractId));
      const target = rows.find((e: any) => e.entitlementType === "addon" && e.addOnId === addOnId);
      if (target) {
        await db
          .delete(enterpriseContractEntitlements)
          .where(eq(enterpriseContractEntitlements.id, target.id));
        await recordFocusAddonAudit(db, {
          eventType: "billing.focus.contract_entitlement_removed",
          resourceId: contractId,
          details: { addOnId },
        });
      }
      return { contractId, addOnId, removed: Boolean(target) };
    },
  );
}
