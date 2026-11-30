import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { emailOutbox, type Database } from '@aivo/db';
import { and, inArray, sql } from 'drizzle-orm';
import { authenticateRequest, type AuthUser } from '../auth.js';
import { emitFamilyAudit, type FamilyAuditEventType } from '../lib/audit.js';
import { familyRouteLog } from '../lib/route-log.js';
import { sendTeamInviteEmail, TeamInviteEmailError, type TeamInviteEmailDelivery } from './learner-team.js';
import {
  acceptAdultInvitation,
  cancelHouseholdOwnershipCase,
  confirmDistrictGuardianRequest,
  createHouseholdOwnershipCase,
  createTeacherGuardianContactRequest,
  decideGuardianNominee,
  decideHouseholdOwnershipCase,
  declineAdultInvitation,
  getAdultPersonalSettings,
  getFamilyOnboarding,
  importDistrictGuardianRosterContact,
  issueFamilyInvitation,
  listAdultJourneyContexts,
  loadAdultInvitationDelivery,
  recordAdultInvitationDelivery,
  promoteSecondParentAuthority,
  readHouseholdOwnershipState,
  readInvitationActivity,
  readLearnerFamilyTeam,
  removeTeamMembership,
  requestFamilyOnboarding,
  requestInvitationReplacement,
  requestStopOwnAccess,
  resendFamilyInvitation,
  resolveAdultInvitation,
  saveAdultPersonalSettings,
  updateTeacherGuardianContactRequest,
  updateTeamMembership,
  withdrawFamilyInvitation,
  type AuthorityError,
  type InvitationFlowKind,
  type JourneySource,
} from '../lib/adult-journeys.js';

const uuid = { type: 'string', format: 'uuid' } as const;
const sourceSchema = { type: 'string', enum: ['family', 'district'] } as const;
const revisionSchema = { type: 'string', pattern: '^[0-9]{1,10}$' } as const;

const errorPayload = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const;

const journeyResponse = {
  200: { type: 'object', additionalProperties: true },
  400: errorPayload,
  401: errorPayload,
  403: errorPayload,
  404: errorPayload,
  409: errorPayload,
} as const;

function sendResult(reply: FastifyReply, result: { ok: true; value: unknown } | AuthorityError) {
  if (result.ok) return reply.send(result.value);
  return reply.code(result.status).send({ error: result.error, code: result.code });
}

async function emitAudited(
  db: Database,
  request: FastifyRequest,
  actor: AuthUser,
  eventType: FamilyAuditEventType,
  learnerId: string,
  resourceId: string | null,
  details?: Record<string, unknown>,
) {
  await emitFamilyAudit({
    db,
    request,
    eventType,
    tenantId: actor.tenantId,
    learnerId,
    resourceId,
    actor: { userId: actor.sub, role: actor.role },
    details,
  });
}

/**
 * BE-06 — hand a freshly minted family-team invitation link to the durable
 * team-invite mail path (email_outbox + comms-svc, fail-loud) and record the
 * real outcome on the invitation's delivery entry.
 *
 * On a resend, earlier outbox rows for the same invitation that comms-svc has
 * not yet accepted (pending / failed / not_sent) are superseded first: their
 * links were invalidated by the token rotation, and the comms drain must not
 * retry a dead link after the new one goes out.
 *
 * A failed send is returned as `emailDelivery.status = "failed"` with
 * `retryable: true` (the invitation stays pending and the comms drain retries
 * the failed outbox row; the parent can also resend). Never thrown: the
 * invitation itself committed and must be reported as such.
 */
export async function deliverAdultInvitationLink(
  app: FastifyInstance,
  db: Database,
  actor: AuthUser,
  invitationId: string,
  revision: number,
  token: string,
  opts: { supersedePrevious: boolean },
): Promise<TeamInviteEmailDelivery & { retryable: boolean }> {
  let delivery: TeamInviteEmailDelivery;
  try {
    const ctx = await loadAdultInvitationDelivery(db, actor, invitationId);
    if (!ctx || ctx.status !== 'pending') {
      delivery = { status: 'not_sent', reason: 'invitation_not_pending' };
    } else {
      if (opts.supersedePrevious) {
        await db
          .update(emailOutbox)
          .set({ status: 'superseded', lastError: 'superseded_by_resend', updatedAt: new Date() } as any)
          .where(
            and(
              sql`${emailOutbox.metadata}->>'invitationId' = ${invitationId}`,
              inArray(emailOutbox.status, ['pending', 'failed', 'not_sent']),
            ),
          );
      }
      delivery = await sendTeamInviteEmail(db as any, app, {
        to: ctx.to,
        role: ctx.role,
        learnerName: ctx.learnerName,
        inviterName: ctx.inviterName,
        token,
        tenantId: ctx.tenantId,
        learnerId: ctx.learnerId,
        invitationId,
      });
    }
  } catch (err) {
    delivery = {
      status: 'failed',
      reason: err instanceof TeamInviteEmailError ? err.reason : 'delivery_error',
    };
    familyRouteLog.logger.error(
      { invitationId, revision, reason: delivery.reason },
      'adult-journey invitation email was not delivered',
    );
  }
  const retryable = delivery.status === 'failed' || delivery.status === 'not_sent';
  try {
    await recordAdultInvitationDelivery(db, actor, invitationId, revision, delivery);
  } catch (err) {
    familyRouteLog.logger.error(
      { invitationId, revision, err: err instanceof Error ? err.message : String(err) },
      'adult-journey invitation delivery outcome could not be recorded',
    );
  }
  return { ...delivery, retryable };
}

export async function registerAdultJourneyRoutes(app: FastifyInstance) {
  await app.register(async (scope) => {
    scope.addHook('onRequest', async (_request, reply) => {
      reply.header('cache-control', 'private, no-store');
    });
    await installRoutes(scope);
  });
}

async function installRoutes(app: FastifyInstance) {
  const db = (app as FastifyInstance & { db: Database }).db;
  const base = '/api/family/adult-journeys';

  // ── 1. Source-bound contexts (AC1, AC3) ──────────────────────────────────
  app.get(`${base}/contexts`, { schema: { response: journeyResponse } }, async (request, reply) => {
    const actor = await authenticateRequest(request, reply);
    if (actor) return sendResult(reply, await listAdultJourneyContexts(db, actor));
  });

  // ── 2. Family onboarding (A2) ────────────────────────────────────────────
  app.get(`${base}/onboarding`, { schema: { response: journeyResponse } }, async (request, reply) => {
    const actor = await authenticateRequest(request, reply);
    if (actor) return sendResult(reply, await getFamilyOnboarding(db, actor));
  });

  app.post<{ Body: { learnerName: string; declared: boolean } }>(
    `${base}/onboarding`,
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['learnerName', 'declared'],
          properties: {
            learnerName: { type: 'string', minLength: 1, maxLength: 120 },
            declared: { type: 'boolean' },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await requestFamilyOnboarding(db, actor, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_GRANT_CREATED', result.value.learnerId, result.value.membershipId, {
          action: 'family_onboarding',
        });
      }
      return sendResult(reply, result);
    },
  );

  // ── 3. Account-scoped personal settings (S1) ─────────────────────────────
  app.get(`${base}/settings`, { schema: { response: journeyResponse } }, async (request, reply) => {
    const actor = await authenticateRequest(request, reply);
    if (actor) return sendResult(reply, await getAdultPersonalSettings(db, actor));
  });

  app.put<{ Body: { email: boolean; push: boolean; revision?: string } }>(
    `${base}/settings`,
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['email', 'push'],
          properties: {
            email: { type: 'boolean' },
            push: { type: 'boolean' },
            revision: revisionSchema,
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await saveAdultPersonalSettings(db, actor, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'PARENT_PREFERENCES_UPDATED', actor.sub, actor.sub, {
          email: result.value.email,
          push: result.value.push,
        });
      }
      return sendResult(reply, result);
    },
  );

  // ── 4. Verified-parent learner team & membership lifecycle (TM1, AC2) ────
  app.get<{ Params: { learnerId: string }; Querystring: { source: JourneySource } }>(
    `${base}/learners/:learnerId/team`,
    {
      schema: {
        params: { type: 'object', required: ['learnerId'], properties: { learnerId: uuid } },
        querystring: { type: 'object', required: ['source'], properties: { source: sourceSchema } },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (actor) {
        return sendResult(
          reply,
          await readLearnerFamilyTeam(db, actor, request.params.learnerId, request.query.source),
        );
      }
    },
  );

  app.post<{
    Params: { learnerId: string };
    Body: {
      source: JourneySource;
      flow: InvitationFlowKind;
      recipientEmail: string;
      recipientLabel?: string;
      scopes: string[];
      duration?: string;
      operationId?: string;
    };
  }>(
    `${base}/learners/:learnerId/invitations`,
    {
      schema: {
        params: { type: 'object', required: ['learnerId'], properties: { learnerId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['source', 'flow', 'recipientEmail', 'scopes'],
          properties: {
            source: sourceSchema,
            flow: {
              type: 'string',
              enum: ['parent-teacher', 'parent-second', 'parent-caregiver', 'parent-therapist'],
            },
            recipientEmail: { type: 'string', minLength: 3, maxLength: 320 },
            recipientLabel: { type: 'string', maxLength: 160 },
            scopes: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20 },
            duration: { type: 'string', maxLength: 32 },
            operationId: { type: 'string', maxLength: 96 },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const { source, ...rest } = request.body;
      const result = await issueFamilyInvitation(db, actor, request.params.learnerId, source, rest);
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_INVITATION_CREATED', request.params.learnerId, result.value.recordId, {
          source,
          flow: rest.flow,
        });
        // BE-06: only a newly minted link is delivered; an idempotent replay
        // of the same operation carries no token and sends nothing twice.
        if (result.value.receipt === 'created' && 'token' in result.value && result.value.token) {
          const emailDelivery = await deliverAdultInvitationLink(
            app,
            db,
            actor,
            result.value.recordId,
            Number(result.value.revision),
            result.value.token,
            { supersedePrevious: false },
          );
          return reply.send({ ...result.value, emailDelivery });
        }
      }
      return sendResult(reply, result);
    },
  );

  app.patch<{
    Params: { learnerId: string; memberId: string };
    Body: { source: JourneySource; scopes: string[]; duration?: string; revision: string };
  }>(
    `${base}/learners/:learnerId/memberships/:memberId`,
    {
      schema: {
        params: {
          type: 'object',
          required: ['learnerId', 'memberId'],
          properties: { learnerId: uuid, memberId: uuid },
        },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['source', 'scopes', 'revision'],
          properties: {
            source: sourceSchema,
            scopes: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20 },
            duration: { type: 'string', maxLength: 32 },
            revision: revisionSchema,
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const { source, ...rest } = request.body;
      const result = await updateTeamMembership(
        db,
        actor,
        request.params.learnerId,
        source,
        request.params.memberId,
        rest,
      );
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_GRANT_PERMISSIONS_UPDATED', request.params.learnerId, request.params.memberId, {
          source,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.delete<{
    Params: { learnerId: string; memberId: string };
    Body: { source: JourneySource; revision: string };
  }>(
    `${base}/learners/:learnerId/memberships/:memberId`,
    {
      schema: {
        params: {
          type: 'object',
          required: ['learnerId', 'memberId'],
          properties: { learnerId: uuid, memberId: uuid },
        },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['source', 'revision'],
          properties: { source: sourceSchema, revision: revisionSchema },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await removeTeamMembership(
        db,
        actor,
        request.params.learnerId,
        request.body.source,
        request.params.memberId,
        request.body.revision,
      );
      if (result.ok) {
        await emitAudited(db, request, actor, 'TEAM_MEMBER_REMOVED', request.params.learnerId, request.params.memberId, {
          source: request.body.source,
          removedKind: result.value.removedKind,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Params: { learnerId: string }; Body: { source: JourneySource } }>(
    `${base}/learners/:learnerId/stop-own-access`,
    {
      schema: {
        params: { type: 'object', required: ['learnerId'], properties: { learnerId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['source'],
          properties: { source: sourceSchema },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await requestStopOwnAccess(db, actor, request.params.learnerId, request.body.source);
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_GRANT_REVOKED', request.params.learnerId, result.value.recordId, {
          action: 'stop_own_access_requested',
          source: request.body.source,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{
    Params: { learnerId: string; memberId: string };
    Body: { source: JourneySource; revision: string; step: 'request' | 'confirm' };
  }>(
    `${base}/learners/:learnerId/memberships/:memberId/parent-authority`,
    {
      schema: {
        params: {
          type: 'object',
          required: ['learnerId', 'memberId'],
          properties: { learnerId: uuid, memberId: uuid },
        },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['source', 'revision', 'step'],
          properties: {
            source: sourceSchema,
            revision: revisionSchema,
            step: { type: 'string', enum: ['request', 'confirm'] },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await promoteSecondParentAuthority(
        db,
        actor,
        request.params.learnerId,
        request.body.source,
        request.params.memberId,
        request.body.revision,
        request.body.step,
      );
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_GRANT_PERMISSIONS_UPDATED', request.params.learnerId, result.value.recordId, {
          source: request.body.source,
          step: request.body.step,
        });
      }
      return sendResult(reply, result);
    },
  );

  // ── 5. Invitation activity & recipient actions (INV2-INV6) ───────────────
  app.get<{ Params: { invitationId: string } }>(
    `${base}/invitations/:invitationId`,
    {
      schema: {
        params: { type: 'object', required: ['invitationId'], properties: { invitationId: uuid } },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (actor) return sendResult(reply, await readInvitationActivity(db, actor, request.params.invitationId));
    },
  );

  app.post<{ Params: { invitationId: string }; Body: { revision: string } }>(
    `${base}/invitations/:invitationId/resend`,
    {
      schema: {
        params: { type: 'object', required: ['invitationId'], properties: { invitationId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['revision'],
          properties: { revision: revisionSchema },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await resendFamilyInvitation(db, actor, request.params.invitationId, request.body.revision);
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_INVITATION_RESENT', actor.sub, request.params.invitationId, {
          revision: result.value.revision,
        });
        const emailDelivery = await deliverAdultInvitationLink(
          app,
          db,
          actor,
          result.value.recordId,
          Number(result.value.revision),
          result.value.token,
          { supersedePrevious: true },
        );
        return reply.send({ ...result.value, emailDelivery });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Params: { invitationId: string }; Body: { revision: string } }>(
    `${base}/invitations/:invitationId/withdraw`,
    {
      schema: {
        params: { type: 'object', required: ['invitationId'], properties: { invitationId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['revision'],
          properties: { revision: revisionSchema },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await withdrawFamilyInvitation(db, actor, request.params.invitationId, request.body.revision);
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_INVITATION_CANCELLED', actor.sub, request.params.invitationId, {
          revision: result.value.revision,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Body: { token?: string; recordId?: string } }>(
    `${base}/invitations/resolve`,
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            token: { type: 'string', minLength: 1, maxLength: 256 },
            recordId: uuid,
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await resolveAdultInvitation(db, actor, request.body ?? {});
      if (result.ok) {
        await emitAudited(db, request, actor, 'CAREGIVER_INVITE_RESPONDED', actor.sub, result.value.recordId, {
          action: 'resolve',
          kind: result.value.kind,
          link: result.value.link,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Params: { invitationId: string }; Body: { revision: string; token?: string } }>(
    `${base}/invitations/:invitationId/accept`,
    {
      schema: {
        params: { type: 'object', required: ['invitationId'], properties: { invitationId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['revision'],
          properties: {
            revision: revisionSchema,
            token: { type: 'string', minLength: 1, maxLength: 256 },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await acceptAdultInvitation(db, actor, request.params.invitationId, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_GRANT_ACCEPTED', result.value.learnerId, result.value.membershipId, {
          invitationId: request.params.invitationId,
          source: result.value.source,
          role: result.value.role,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Params: { invitationId: string }; Body: { revision: string; token?: string } }>(
    `${base}/invitations/:invitationId/decline`,
    {
      schema: {
        params: { type: 'object', required: ['invitationId'], properties: { invitationId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['revision'],
          properties: {
            revision: revisionSchema,
            token: { type: 'string', minLength: 1, maxLength: 256 },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await declineAdultInvitation(db, actor, request.params.invitationId, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_INVITATION_DECLINED', actor.sub, request.params.invitationId, {
          revision: result.value.revision,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Params: { invitationId: string }; Body: { revision: string } }>(
    `${base}/invitations/:invitationId/request-replacement`,
    {
      schema: {
        params: { type: 'object', required: ['invitationId'], properties: { invitationId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['revision'],
          properties: { revision: revisionSchema },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await requestInvitationReplacement(db, actor, request.params.invitationId, request.body.revision);
      if (result.ok) {
        await emitAudited(db, request, actor, 'ACCESS_INVITATION_RESENT', actor.sub, request.params.invitationId, {
          action: 'request_replacement',
        });
      }
      return sendResult(reply, result);
    },
  );

  // ── 6. District guardian roster import, contact requests & confirmation ──
  app.post<{
    Body: {
      schoolId: string;
      learnerId: string;
      guardianEmail: string;
      guardianUserId?: string;
      standing?: 'verified' | 'pending' | 'withdrawn' | 'declined' | 'expired';
      rosterRevision: string;
      sourceSystem?: string;
      issuedAt?: string;
      validUntil: string;
    };
  }>(
    `${base}/district/guardian-roster/import`,
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['schoolId', 'learnerId', 'guardianEmail', 'rosterRevision', 'validUntil'],
          properties: {
            schoolId: uuid,
            learnerId: uuid,
            guardianEmail: { type: 'string', minLength: 3, maxLength: 320 },
            guardianUserId: uuid,
            standing: { type: 'string', enum: ['verified', 'pending', 'withdrawn', 'declined', 'expired'] },
            rosterRevision: { type: 'string', minLength: 1, maxLength: 64 },
            sourceSystem: { type: 'string', maxLength: 64 },
            issuedAt: { type: 'string', maxLength: 64 },
            validUntil: { type: 'string', minLength: 1, maxLength: 64 },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await importDistrictGuardianRosterContact(db, actor, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'TRANSITION_PLAN_UPDATED', request.body.learnerId, result.value.id, {
          action: 'district_guardian_roster_import',
          rosterRevision: result.value.rosterRevision,
          standing: result.value.standing,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{
    Params: { learnerId: string };
    Body: { recipientEmail: string; recipientLabel?: string; operationId?: string };
  }>(
    `${base}/learners/:learnerId/guardian-requests`,
    {
      schema: {
        params: { type: 'object', required: ['learnerId'], properties: { learnerId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['recipientEmail'],
          properties: {
            recipientEmail: { type: 'string', minLength: 3, maxLength: 320 },
            recipientLabel: { type: 'string', maxLength: 160 },
            operationId: { type: 'string', maxLength: 96 },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await createTeacherGuardianContactRequest(db, actor, request.params.learnerId, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'PARENT_INVITED', request.params.learnerId, result.value.recordId, {
          action: 'guardian_contact_request',
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Params: { requestId: string }; Body: { revision: string } }>(
    `${base}/guardian-requests/:requestId/resend`,
    {
      schema: {
        params: { type: 'object', required: ['requestId'], properties: { requestId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['revision'],
          properties: { revision: revisionSchema },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await updateTeacherGuardianContactRequest(
        db,
        actor,
        request.params.requestId,
        'resend',
        request.body.revision,
      );
      if (result.ok) {
        await emitAudited(db, request, actor, 'TEAM_INVITE_RESENT', actor.sub, request.params.requestId, {
          action: 'guardian_request_resend',
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Params: { requestId: string }; Body: { revision: string } }>(
    `${base}/guardian-requests/:requestId/withdraw`,
    {
      schema: {
        params: { type: 'object', required: ['requestId'], properties: { requestId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['revision'],
          properties: { revision: revisionSchema },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await updateTeacherGuardianContactRequest(
        db,
        actor,
        request.params.requestId,
        'withdraw',
        request.body.revision,
      );
      if (result.ok) {
        await emitAudited(db, request, actor, 'TEAM_INVITE_REVOKED', actor.sub, request.params.requestId, {
          action: 'guardian_request_withdraw',
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{
    Params: { learnerId: string; requestId: string };
    Body: { decision: 'approve' | 'decline'; revision: string };
  }>(
    `${base}/learners/:learnerId/guardian-requests/:requestId/decision`,
    {
      schema: {
        params: {
          type: 'object',
          required: ['learnerId', 'requestId'],
          properties: { learnerId: uuid, requestId: uuid },
        },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['decision', 'revision'],
          properties: {
            decision: { type: 'string', enum: ['approve', 'decline'] },
            revision: revisionSchema,
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await decideGuardianNominee(db, actor, request.params.learnerId, request.params.requestId, request.body);
      if (result.ok) {
        await emitAudited(
          db,
          request,
          actor,
          request.body.decision === 'approve' ? 'TEAM_INVITE_ACCEPTED' : 'TEAM_INVITE_DECLINED',
          request.params.learnerId,
          request.params.requestId,
          { decision: request.body.decision },
        );
      }
      return sendResult(reply, result);
    },
  );

  app.post<{
    Params: { requestId: string };
    Body: { revision: string; rosterRevision?: string; token?: string };
  }>(
    `${base}/guardian-requests/:requestId/confirm`,
    {
      schema: {
        params: { type: 'object', required: ['requestId'], properties: { requestId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['revision'],
          properties: {
            revision: revisionSchema,
            rosterRevision: { type: 'string', maxLength: 64 },
            token: { type: 'string', minLength: 1, maxLength: 256 },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await confirmDistrictGuardianRequest(db, actor, request.params.requestId, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'TEAM_INVITE_ACCEPTED', result.value.learnerId, result.value.membershipId, {
          requestId: request.params.requestId,
          source: 'district',
        });
      }
      return sendResult(reply, result);
    },
  );

  // ── 7. Reviewed household ownership transfer / closure (S1, B1) ──────────
  app.get(`${base}/ownership`, { schema: { response: journeyResponse } }, async (request, reply) => {
    const actor = await authenticateRequest(request, reply);
    if (actor) return sendResult(reply, await readHouseholdOwnershipState(db, actor));
  });

  app.post<{ Body: { kind: 'transfer' | 'closure'; successorId?: string; confirmed: boolean } }>(
    `${base}/ownership/cases`,
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['kind', 'confirmed'],
          properties: {
            kind: { type: 'string', enum: ['transfer', 'closure'] },
            successorId: uuid,
            confirmed: { type: 'boolean' },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await createHouseholdOwnershipCase(db, actor, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'TRANSITION_PLAN_UPDATED', actor.sub, result.value.id, {
          action: 'household_ownership_case_submitted',
          kind: result.value.kind,
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{ Params: { caseId: string }; Body: { revision?: string } }>(
    `${base}/ownership/cases/:caseId/cancel`,
    {
      schema: {
        params: { type: 'object', required: ['caseId'], properties: { caseId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          properties: { revision: revisionSchema },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await cancelHouseholdOwnershipCase(db, actor, request.params.caseId, request.body?.revision);
      if (result.ok) {
        await emitAudited(db, request, actor, 'TRANSITION_PLAN_UPDATED', actor.sub, request.params.caseId, {
          action: 'household_ownership_case_canceled',
        });
      }
      return sendResult(reply, result);
    },
  );

  app.post<{
    Params: { caseId: string };
    Body: { decision: 'approve' | 'decline'; revision: string; note?: string };
  }>(
    `${base}/ownership/cases/:caseId/decide`,
    {
      schema: {
        params: { type: 'object', required: ['caseId'], properties: { caseId: uuid } },
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['decision', 'revision'],
          properties: {
            decision: { type: 'string', enum: ['approve', 'decline'] },
            revision: revisionSchema,
            note: { type: 'string', maxLength: 1000 },
          },
        },
        response: journeyResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (!actor) return;
      const result = await decideHouseholdOwnershipCase(db, actor, request.params.caseId, request.body);
      if (result.ok) {
        await emitAudited(db, request, actor, 'TRANSITION_PLAN_UPDATED', actor.sub, request.params.caseId, {
          action: 'household_ownership_case_decided',
          decision: request.body.decision,
        });
      }
      return sendResult(reply, result);
    },
  );
}
