/**
 * Two parent-shortcut routes back-filling psc-* regression gaps in the
 * web data layer:
 *
 *  - POST /api/family/invite-guardian
 *      DEPRECATED in favor of the canonical seat-checked flow
 *      (`POST /api/learners/:learnerId/team/parents/invite`, spec §19) —
 *      kept until the web settings panel migrates. Per-parent shortcut
 *      surfaced from /settings → "Invite a co-parent / caregiver". Distinct
 *      from the learner-scoped access-grants flow
 *      (`/api/access/learner/:learnerId/invite/caregiver`) because the
 *      settings panel has no learner picker — the parent's children come
 *      from their own roster (`learners.parent_id`). One `access_invitations`
 *      row is persisted per learner the caller owns, with the appropriate
 *      RelationshipKind (`guardian` for co-parent, `caregiver` for
 *      caregiver). A co-parent invite ALSO reserves a canonical
 *      `learner_parents` seat transactionally (same plan limits and
 *      duplicate guards as the /team route) — this legacy path may no
 *      longer bypass seat enforcement. Audit + comms-svc invite email
 *      follow the same pattern as the learner-scoped invites.
 *
 *  - POST /api/family/pin-gate/help-requested
 *      Learner-stage PIN gate "Ask a grown-up". The PIN gate runs under
 *      the parent's session (the parent has selected a learner to log into,
 *      but the kid is the one in front of the device). Verifies the caller
 *      parents the named learner, then drops a notification into the
 *      parent's inbox so a parent who has wandered off can still see the
 *      kid is stuck. Optionally pings comms-svc so the parent's email gets
 *      a quick "your child needs help" nudge.
 *
 * Both endpoints emit a family-svc audit row via `emitFamilyAudit` so the
 * action is recorded on the hash-chained audit timeline. Failures of the
 * best-effort email/notification side-channels never block the persisted
 * write — the audit + the row are the source of truth.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance } from "fastify";
import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  accessInvitations,
  learnerParents,
  learners,
  parentNotifications,
  users,
} from "@aivo/db";
import {
  defaultPermissionsForRelationship,
  emailLogHash,
  type RelationshipKind,
} from "@aivo/security";
import { toCollaborationLimitError } from "@aivo/billing-entitlements";
import { authenticateRequest, isUuid, runScoped, verifyParentOwnership } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { withSeatReservation, SeatLimitError } from "../lib/collaboration-seats.js";
import { familyRouteLog } from "../lib/route-log.js";

const INVITE_TTL_HOURS = 72;
const PUBLIC_REF_BYTES = 6;

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`family-svc: ${name} must be set in production`);
  return devDefault;
}
const COMMS_URL = requireUrl("COMMS_SVC_URL", "http://localhost:3010");
const APP_URL = requireUrl("APP_URL", "http://localhost:5000");
const INTERNAL_KEY = internalSenderSecret("INTERNAL_SERVICE_KEY");

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}
function newToken(): { raw: string; hash: string; publicRef: string } {
  const raw = crypto.randomBytes(32).toString("base64url");
  const publicRef = crypto.randomBytes(PUBLIC_REF_BYTES).toString("base64url");
  return { raw, hash: hashToken(raw), publicRef };
}
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Map the role string surfaced from the settings UI to the
 * RelationshipKind the access-grants model speaks. The UI sends
 * `parent` | `co-parent` | `caregiver`; `parent` is treated as a co-parent
 * alias (the legacy SettingsView control labels the option "parent" but
 * semantically it is a co-parent grant).
 */
function relationshipForRole(role: string): RelationshipKind | null {
  const r = role.trim().toLowerCase();
  if (r === "caregiver") return "caregiver";
  if (r === "co-parent" || r === "coparent" || r === "parent") return "guardian";
  return null;
}

/**
 * Best-effort dispatch of the team-invite email via comms-svc. Mirrors
 * `sendTeamInviteEmail` in collaboration.ts (kept inline to honour the
 * minimal-change rule — no shared helper extraction).
 */
async function sendGuardianInviteEmail(
  app: FastifyInstance,
  payload: {
    to: string;
    inviterName: string;
    learnerName: string;
    role: string;
    token: string;
    message?: string;
  },
): Promise<void> {
  try {
    const acceptUrl = `${APP_URL}/accept-invite?token=${encodeURIComponent(payload.token)}&email=${encodeURIComponent(payload.to)}`;
    const res = await fetch(`${COMMS_URL}/api/comms/internal/team-invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": INTERNAL_KEY },
      body: JSON.stringify({
        to: payload.to,
        inviterName: payload.inviterName,
        learnerName: payload.learnerName,
        role: payload.role,
        acceptUrl,
        message: payload.message ?? undefined,
      }),
    });
    if (!res.ok) {
      familyRouteLog.logger.warn(
        { toHash: emailLogHash(payload.to), role: payload.role, status: res.status },
        "guardian-invite email dispatch returned non-2xx",
      );
    }
  } catch (err: any) {
    familyRouteLog.logger.warn(
      { toHash: emailLogHash(payload.to), err: err?.message },
      "guardian-invite email dispatch failed",
    );
  }
}

/**
 * Best-effort dispatch of a "your child is stuck at the PIN gate" email so a
 * parent who has stepped away still gets a nudge. Reuses the team-invite
 * channel as a generic transactional surface — comms-svc renders it through
 * the same gates as other internal mails.
 */
async function sendPinHelpEmail(
  app: FastifyInstance,
  payload: { to: string; parentName: string; learnerName: string },
): Promise<void> {
  try {
    const helpUrl = `${APP_URL}/parent/home`;
    const res = await fetch(`${COMMS_URL}/api/comms/internal/team-invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": INTERNAL_KEY },
      body: JSON.stringify({
        to: payload.to,
        inviterName: payload.parentName,
        learnerName: payload.learnerName,
        role: "pin-help",
        acceptUrl: helpUrl,
      }),
    });
    if (!res.ok) {
      familyRouteLog.logger.warn(
        { toHash: emailLogHash(payload.to), status: res.status },
        "pin-help email dispatch returned non-2xx",
      );
    }
  } catch (err: any) {
    familyRouteLog.logger.warn(
      { toHash: emailLogHash(payload.to), err: err?.message },
      "pin-help email dispatch failed",
    );
  }
}

interface InviteGuardianBody {
  email?: string;
  role?: string;
  message?: string;
}

interface PinHelpBody {
  learnerId?: string;
}

export async function registerGuardianAndPinHelpRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  // ──────────────────────────────────────────────────────────────────────
  // POST /api/family/invite-guardian
  // DEPRECATED in favor of POST /api/learners/:learnerId/team/parents/invite
  // (the canonical seat-checked surface). Per-parent shortcut: invite a
  // co-parent or caregiver across every learner the caller owns. Persists
  // one access_invitations row per learner so the existing
  // /api/access/invitations/:id/accept flow resolves cleanly into a
  // per-learner grant on accept; a co-parent additionally reserves the
  // canonical learner_parents seat under the same plan limits as /team.
  // ──────────────────────────────────────────────────────────────────────
  app.post("/api/family/invite-guardian", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const body = (request.body ?? {}) as InviteGuardianBody;
    if (!body.email || typeof body.email !== "string") {
      return reply.code(400).send({ error: "email is required" });
    }
    if (!body.role || typeof body.role !== "string") {
      return reply.code(400).send({ error: "role is required" });
    }
    const relationship = relationshipForRole(body.role);
    if (!relationship) {
      return reply
        .code(400)
        .send({ error: "role must be one of: co-parent, caregiver" });
    }
    const email = normalizeEmail(body.email);
    const message =
      typeof body.message === "string" && body.message.trim().length > 0
        ? body.message.trim().slice(0, 2000)
        : undefined;

    // Resolve the caller's learners under their tenant via the same RLS
    // seam every parent-scoped read uses. A parent with zero learners has
    // nothing to invite onto and the call is rejected — the SettingsView
    // already restricts the dialog to authenticated parents.
    const parentLearners = await runScoped(db, claims, (tx) =>
      tx
        .select({
          id: learners.id,
          tenantId: learners.tenantId,
          name: learners.name,
        })
        .from(learners)
        .where(eq(learners.parentId, claims.sub))
        .orderBy(desc(learners.createdAt)),
    );
    if (parentLearners.length === 0) {
      return reply
        .code(404)
        .send({ error: "No learner found for this account" });
    }

    // Resolve the inviter's display name once for the email body — the
    // helper takes a string fallback so a missing row just means the
    // generic "A parent" greeting.
    let inviterName = "A parent";
    try {
      const [inviter] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, claims.sub))
        .limit(1);
      if (inviter?.name) inviterName = inviter.name;
    } catch {
      /* best-effort */
    }

    // Look up any existing user with this email so the accept flow can
    // bind directly without an extra match step. Same intent as the
    // access-grants invite path.
    let recipientUserId: string | null = null;
    try {
      const [u] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      recipientUserId = u?.id ?? null;
    } catch {
      /* best-effort */
    }

    const seedPermissions = defaultPermissionsForRelationship(relationship);
    const created: Array<{ id: string; learnerId: string; publicRef: string; token: string }> = [];
    const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

    for (const learner of parentLearners) {
      const tok = newToken();
      const inviteValues = {
        tenantId: learner.tenantId,
        learnerId: learner.id,
        relationship,
        invitationSource: "parent_invited",
        invitedBy: claims.sub,
        recipientEmail: email,
        recipientUserId,
        preset: null,
        permissions: seedPermissions,
        status: "PENDING",
        tokenHash: tok.hash,
        publicRef: tok.publicRef,
        expiresAt,
      };

      let invite;
      if (relationship === "guardian") {
        // A co-parent occupies a canonical parent seat, so the invitation may
        // only exist alongside a learner_parents PENDING row reserved under
        // the plan limit (spec §19 — this legacy route must not bypass the
        // /team seat checks). The seat row shares the invitation's single-use
        // token so the collaboration accept-invite flow claims both at once.
        const [activeSeat] = await db
          .select({ id: learnerParents.id, status: learnerParents.status })
          .from(learnerParents)
          .where(
            and(
              eq(learnerParents.learnerId, learner.id),
              eq(learnerParents.parentEmail, email),
              inArray(learnerParents.status, ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"]),
            ),
          )
          .limit(1);
        if (!activeSeat) {
          try {
            invite = await withSeatReservation(
              db,
              learner.tenantId,
              learner.id,
              "parent",
              async ({ tx, planCtx }) => {
                await tx.insert(learnerParents).values({
                  tenantId: learner.tenantId,
                  learnerId: learner.id,
                  parentEmail: email,
                  isPrimary: false,
                  source: "family_invitation",
                  status: "PENDING",
                  invitedBy: claims.sub,
                  countsTowardPlan: true,
                  planIdAtCreation: planCtx.planId,
                  enterpriseContractId: planCtx.enterpriseContractId,
                  tokenHash: tok.hash,
                  expiresAt,
                } as any);
                const [row] = await tx.insert(accessInvitations).values(inviteValues).returning();
                return row;
              },
              { source: "family_invitation", action: "invite", userId: claims.sub },
            );
          } catch (e) {
            if (e instanceof SeatLimitError) {
              // Same denial mapping as the canonical /team invite: 402 "must
              // upgrade/pay", 422 org-routed (enterprise), 409 seat full.
              const err = toCollaborationLimitError(e.entitlement);
              const status =
                e.entitlement.denialReason === "subscription_inactive"
                  ? 402
                  : e.entitlement.denialReason === "contract_limit_reached" ||
                      e.entitlement.denialReason === "organization_assignment_required"
                    ? 422
                    : 409;
              return reply.code(status).send({
                error: `Cannot add parent: ${e.entitlement.denialReason}`,
                ...err,
                entitlement: e.entitlement,
              });
            }
            throw e;
          }
        } else {
          if (activeSeat.status === "PENDING") {
            // Re-invite of a still-pending seat: rotate the single-use token
            // + TTL onto the existing row (resend semantics) so THIS email's
            // accept link claims the seat — no second seat is reserved.
            await db
              .update(learnerParents)
              .set({ tokenHash: tok.hash, expiresAt, updatedAt: new Date() })
              .where(eq(learnerParents.id, activeSeat.id));
          }
          const [row] = await db.insert(accessInvitations).values(inviteValues).returning();
          invite = row;
        }
      } else {
        const [row] = await db.insert(accessInvitations).values(inviteValues).returning();
        invite = row;
      }

      created.push({
        id: invite.id,
        learnerId: learner.id,
        publicRef: tok.publicRef,
        token: tok.raw,
      });

      await emitFamilyAudit({
        db,
        request,
        eventType: "GUARDIAN_INVITED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceId: invite.id,
        actor: { userId: claims.sub, role: claims.role },
        details: {
          relationship,
          recipientEmail: email,
          existingUser: !!recipientUserId,
          hasMessage: !!message,
        },
      });
    }

    // One email per invite (each carries a distinct accept token), so the
    // recipient can accept per-learner the same way every other access-
    // grant invitation works.
    for (const c of created) {
      const learner = parentLearners.find((l) => l.id === c.learnerId);
      void sendGuardianInviteEmail(app, {
        to: email,
        inviterName,
        learnerName: learner?.name ?? "their child",
        role: relationship === "guardian" ? "co-parent" : "caregiver",
        token: c.token,
        message,
      });
    }

    const primary = created[0];
    return reply.code(201).send({
      invitationId: primary.id,
      status: "PENDING",
      // The full set is returned so the UI can render the per-learner
      // accept tokens (rarely needed — most parents only have one learner —
      // but it costs nothing to surface and keeps the contract honest).
      invitations: created.map((c) => ({
        id: c.id,
        learnerId: c.learnerId,
        publicRef: c.publicRef,
      })),
    });
  });

  // ──────────────────────────────────────────────────────────────────────
  // POST /api/family/pin-gate/help-requested
  // The kid clicked "Ask a grown-up" before entering their PIN. The active
  // session is the parent's (the parent has chosen the learner to log
  // into), so we use that to scope ownership; the inbox row goes to the
  // parent's own notifications spine so a parent on another device gets
  // the signal.
  // ──────────────────────────────────────────────────────────────────────
  app.post("/api/family/pin-gate/help-requested", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const body = (request.body ?? {}) as PinHelpBody;
    if (!body.learnerId || !isUuid(body.learnerId)) {
      return reply.code(400).send({ error: "learnerId is required" });
    }
    const learnerId = body.learnerId;

    const owns = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!owns) {
      return reply.code(403).send({ error: "Only the parent may request PIN help for this learner" });
    }

    // Resolve learner + parent contact for the notification body / email.
    let learnerName = "your child";
    try {
      const [l] = await db
        .select({ name: learners.name })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (l?.name) learnerName = l.name;
    } catch {
      /* best-effort */
    }

    let parentName = "Parent";
    let parentEmail: string | null = null;
    try {
      const [u] = await db
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, claims.sub))
        .limit(1);
      if (u?.name) parentName = u.name;
      if (u?.email) parentEmail = u.email;
    } catch {
      /* best-effort */
    }

    // Persist the parent-side notification so the help-center / parent
    // inbox has context. parent_notifications is the same spine the
    // parent-dashboard `getInboxByParentId` route reads from.
    const [row] = await db
      .insert(parentNotifications)
      .values({
        parentId: claims.sub,
        learnerId,
        type: "pin_gate_help_requested",
        title: `${learnerName} needs help with their PIN`,
        body: `${learnerName} clicked "Ask a grown-up" at the learner sign-in. They may have forgotten their PIN or need a hand.`,
        actionUrl: `/parent/learners/${learnerId}`,
        urgency: "high",
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "PIN_GATE_HELP_REQUESTED",
      tenantId: claims.tenantId,
      learnerId,
      resourceId: row.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { source: "learner_pin_gate" },
    });

    // Best-effort email to the parent so a parent away from the device
    // still gets a nudge. Same fire-and-forget pattern the team-invite
    // emails use.
    if (parentEmail) {
      void sendPinHelpEmail(app, { to: parentEmail, parentName, learnerName });
    }

    return reply.code(201).send({ requestId: row.id, eta: "immediate" });
  });
}
