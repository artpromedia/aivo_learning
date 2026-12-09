/**
 * F2 — learner continuity routes (`/api/family/continuity`).
 *
 * The single controlled path for a learner record to gain/lose a school
 * programme link, change school, change payer, resolve a duplicate, or
 * recover account management. Contract:
 * docs/product-success/feature-contracts.md § F2.
 *
 * Authorization is server-owned: every party (source_guardian,
 * destination_admin, platform_reviewer, second_guardian, destination_guardian)
 * is derived from the verified JWT subject against the live rows
 * (services/continuity/parties.ts); UI visibility is never authority, and a
 * tenant-scoped caller never learns a foreign learner exists (404, audited).
 *
 * State machine, preview, decisions, commit (idempotent receipts, resumable),
 * cancel and compensate live in services/continuity/*; this file validates
 * input, resolves authority, drives the machine and audits every mutation.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  learnerContinuityDecisions,
  learnerContinuityTransitions,
  learnerDuplicateCandidates,
  learnerRecordLinks,
  notificationTasks,
  users,
  type LearnerContinuityTransition,
  type LearnerContinuityTransitionKind,
  type LearnerContinuityTransitionStatus,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyParentOwnership, type AuthUser } from "../auth.js";
import { emitFamilyAudit, type FamilyAuditEventType } from "../lib/audit.js";
import {
  cancelContinuityTransitionSchema,
  commitContinuityTransitionSchema,
  compensateContinuityTransitionSchema,
  createContinuityTransitionSchema,
  decideContinuityTransitionSchema,
  discoverContinuityDuplicatesSchema,
  getContinuityTransitionSchema,
  listContinuityDestinationsSchema,
  listContinuityInboxSchema,
  listContinuityLinksSchema,
  listContinuityTransitionsSchema,
  previewContinuityTransitionSchema,
  resolveContinuityDuplicateSchema,
} from "./schemas.js";
import {
  loadActiveSeats,
  loadActorUser,
  loadLearnerSummary,
  loadLinks,
  loadStaffUsers,
  loadTenantSummary,
  loadTransitionContext,
  type Db,
  type LearnerSummary,
  type TransitionContext,
} from "../services/continuity/context.js";
import { computePreview, type ContinuityPreview } from "../services/continuity/preview.js";
import { actorStillHoldsParty, resolveParties } from "../services/continuity/parties.js";
import {
  executeCommit,
  executeCompensation,
  listReceipts,
  type ReceiptView,
} from "../services/continuity/effects.js";
import { discoverDuplicates, normalizeSignals } from "../services/continuity/duplicates.js";
import {
  DESTINATION_PAGE_MAX,
  DESTINATION_QUERY_MAX,
  DESTINATION_QUERY_MIN,
  LINKABLE_TENANT_TYPES,
  decodeDestinationCursor,
  isDestinationLookupKind,
  searchDestinations,
} from "../services/continuity/destinations.js";
import {
  createDefaultContinuityTransport,
  type ContinuityTransport,
} from "../services/continuity/transport.js";
import {
  ADMIN_ROLES,
  CANCELLABLE_STATUSES,
  CONTINUITY_SOURCE,
  ContinuityError,
  DEFAULT_DUPLICATE_LINK_SCOPE,
  DEFAULT_LINK_SCOPE,
  PLATFORM_ROLES,
  assertDecisionVerification,
  assertTransition,
  evaluateDecisions,
  isTransitionKind,
  normalizeRole,
  partiesRequired,
  requiredDecisionsFor,
  validateLinkScope,
  type ContinuityParty,
  type RequiredDecision,
} from "../services/continuity/state.js";

export interface ContinuityRouteDeps {
  /** External effect transport (billing / identity / recommendation). Tests stub it. */
  transport?: ContinuityTransport;
}

type Transition = LearnerContinuityTransition;
type Decision = typeof learnerContinuityDecisions.$inferSelect;
type Candidate = typeof learnerDuplicateCandidates.$inferSelect;

const PROVIDER_OWNERSHIP_RE = /^(aivo:household|sponsor:[a-z][a-z0-9_-]{1,40})$/;
const MAX_STAFF = 50;
const ACTIVE_INBOX_STATUSES: Transition["status"][] = ["previewed", "awaiting_decisions"];

function json<T>(row: T): T {
  return JSON.parse(JSON.stringify(row)) as T;
}

function envelope<T extends Record<string, unknown>>(body: T) {
  return { ...body, source: CONTINUITY_SOURCE, asOf: new Date().toISOString() };
}

function sendError(reply: FastifyReply, err: ContinuityError) {
  return reply.code(err.status).send(err.toBody());
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return String(e?.code ?? e?.cause?.code ?? "") === "23505";
}

/** Only caller-selected fields identify a draft. Derived IDs (e.g. the sole
 * programme selected for an exit) remain pinned to the original draft, even
 * after a commit removes the link or changes the account manager. */
function matchesDraftIntent(t: Transition, body: Record<string, unknown>): boolean {
  if (t.learnerId !== body.learnerId || t.kind !== body.kind) return false;
  const incoming = (body.request ?? {}) as Record<string, unknown>;
  const saved = (t.request ?? {}) as Record<string, unknown>;
  const dest = body.destinationTenantId ?? null;
  const school = body.destinationSchoolId ?? null;
  const sameSet = (a: unknown, b: unknown): boolean => {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    const x = new Set(a), y = new Set(b);
    return x.size === y.size && [...x].every(value => y.has(value));
  };
  switch (t.kind) {
    case "family_to_school_link":
      return dest === t.destinationTenantId && school === t.destinationSchoolId &&
        sameSet(incoming.scope ?? DEFAULT_LINK_SCOPE, saved.scope) &&
        sameSet(incoming.staffUserIds ?? [], saved.staffUserIds) &&
        (typeof incoming.programmeRef === "string" ? incoming.programmeRef.slice(0, 200) : null) === saved.programmeRef;
    case "school_programme_exit":
      return (dest === null || dest === t.destinationTenantId) && school === t.destinationSchoolId;
    case "school_change":
      return dest === t.destinationTenantId && (incoming.toSchoolId ?? school) === t.destinationSchoolId &&
        (dest === t.sourceTenantId || sameSet(incoming.scope ?? DEFAULT_LINK_SCOPE, saved.scope));
    case "payer_change":
      return incoming.toProviderOwnership === saved.toProviderOwnership && school === t.destinationSchoolId &&
        (saved.toProviderOwnership === "aivo:household" || dest === t.destinationTenantId);
    case "duplicate_review":
      return incoming.candidateId === saved.candidateId && sameSet(incoming.scope ?? DEFAULT_DUPLICATE_LINK_SCOPE, saved.scope);
    case "account_manager_recovery":
      return incoming.newManagerUserId === saved.newManagerUserId;
    default:
      return false;
  }
}

interface Loaded {
  transition: Transition;
  learner: LearnerSummary;
  ctx: TransitionContext;
  candidateLearner: LearnerSummary | null;
  staff: Awaited<ReturnType<typeof loadStaffUsers>>;
}

export async function registerContinuityRoutes(
  app: FastifyInstance,
  deps: ContinuityRouteDeps = {},
): Promise<void> {
  const db = (app as any).db as Db;
  const transport = deps.transport ?? createDefaultContinuityTransport();

  const audit = (
    request: FastifyRequest,
    eventType: FamilyAuditEventType,
    claims: AuthUser | null,
    tenantId: string | null,
    learnerId: string,
    resourceId: string | null,
    details: Record<string, unknown>,
  ) =>
    emitFamilyAudit({
      db,
      request,
      eventType,
      tenantId,
      learnerId,
      resourceId,
      actor: { userId: claims?.sub ?? null, role: claims?.role ?? null },
      details,
    });

  async function refused(
    request: FastifyRequest,
    claims: AuthUser,
    learnerId: string,
    transitionId: string | null,
    err: ContinuityError,
    extra: Record<string, unknown> = {},
  ): Promise<ContinuityError> {
    await audit(request, "CONTINUITY_TRANSITION_REFUSED", claims, claims.tenantId ?? null, learnerId, transitionId, {
      code: err.code,
      status: err.status,
      ...extra,
    });
    return err;
  }

  // ── loading ────────────────────────────────────────────────────────────
  async function loadTransition(id: string): Promise<Transition | null> {
    if (!isUuid(id)) return null;
    const [row] = await db
      .select()
      .from(learnerContinuityTransitions)
      .where(eq(learnerContinuityTransitions.id, id))
      .limit(1);
    return row ?? null;
  }

  async function loadDecisions(transitionId: string): Promise<Decision[]> {
    return db
      .select()
      .from(learnerContinuityDecisions)
      .where(eq(learnerContinuityDecisions.transitionId, transitionId))
      .orderBy(learnerContinuityDecisions.createdAt);
  }

  async function loadFull(transition: Transition): Promise<Loaded | null> {
    const learner = await loadLearnerSummary(db, transition.learnerId);
    if (!learner) return null;
    const ctx = await loadTransitionContext(db, learner, transition);
    const request = (transition.request ?? {}) as Record<string, unknown>;
    const candidateLearner =
      transition.kind === "duplicate_review" && isUuid(request.candidateLearnerId)
        ? await loadLearnerSummary(db, request.candidateLearnerId)
        : null;
    const staff =
      transition.kind === "family_to_school_link" && Array.isArray(request.staffUserIds)
        ? await loadStaffUsers(db, (request.staffUserIds as string[]).filter(isUuid))
        : [];
    return { transition, learner, ctx, candidateLearner, staff };
  }

  /** Resolve the caller's parties; 403/404 when they hold none. */
  async function requireAnyParty(
    request: FastifyRequest,
    claims: AuthUser,
    loaded: Loaded,
  ): Promise<Set<ContinuityParty>> {
    const { parties, inScope } = await resolveParties(
      db,
      claims,
      loaded.transition,
      loaded.ctx,
      loaded.candidateLearner,
    );
    // The requester is a party at draft time; a requester who has since lost
    // that authority (moved parent_id, removed assignment) is refused too.
    if (parties.size === 0) {
      throw await refused(
        request,
        claims,
        loaded.learner.id,
        loaded.transition.id,
        inScope
          ? new ContinuityError(403, "FORBIDDEN", "You are not a party to this transition")
          : new ContinuityError(404, "NOT_FOUND", "Transition not found"),
      );
    }
    return parties;
  }

  function requireVersion(transition: Transition, expectedVersion: unknown): number {
    const v = Number(expectedVersion);
    if (!Number.isInteger(v) || v < 1) {
      throw new ContinuityError(400, "VALIDATION_FAILED", "expectedVersion is required", false, [
        { field: "expectedVersion", message: "positive integer required" },
      ]);
    }
    if (v !== transition.version) {
      throw new ContinuityError(409, "STALE_VERSION", `expectedVersion ${v} does not match version ${transition.version}`);
    }
    return v;
  }

  /** Guarded update: bumps version iff the row still carries `expectedVersion`. */
  async function updateGuarded(
    tx: Db,
    id: string,
    expectedVersion: number,
    set: Partial<typeof learnerContinuityTransitions.$inferInsert>,
  ): Promise<Transition> {
    const [row] = await tx
      .update(learnerContinuityTransitions)
      .set({ ...set, version: expectedVersion + 1, updatedAt: new Date() })
      .where(
        and(eq(learnerContinuityTransitions.id, id), eq(learnerContinuityTransitions.version, expectedVersion)),
      )
      .returning();
    if (!row) throw new ContinuityError(409, "STALE_VERSION", "The transition changed; reload and retry");
    return row;
  }

  async function computeAndStorePreview(
    loaded: Loaded,
    expectedVersion: number,
    nextStatus: LearnerContinuityTransitionStatus,
  ): Promise<{ transition: Transition; preview: ContinuityPreview }> {
    const preview = computePreview({
      transition: loaded.transition,
      ctx: loaded.ctx,
      staff: loaded.staff,
      candidateLearner: loaded.candidateLearner,
    });
    const request = (loaded.transition.request ?? {}) as Record<string, unknown>;
    const required = requiredDecisionsFor({
      kind: loaded.transition.kind as LearnerContinuityTransitionKind,
      toProviderOwnership: (request.toProviderOwnership as string | undefined) ?? null,
      duplicateResolution: (request.resolution as "link" | undefined) ?? null,
      secondGuardianSeatExists: loaded.ctx.seats.some((s) => !s.isPrimary && !!s.userId),
    });
    const transition = await db.transaction(async (tx: Db) => {
      // A newer preview invalidates every earlier decision (STALE_PREVIEW for
      // anyone citing the old version); the audit chain keeps the record.
      await tx
        .delete(learnerContinuityDecisions)
        .where(eq(learnerContinuityDecisions.transitionId, loaded.transition.id));
      const updated = await updateGuarded(tx, loaded.transition.id, expectedVersion, {
        status: nextStatus,
        preview: preview as unknown as Record<string, unknown>,
        previewVersion: loaded.transition.previewVersion + 1,
        requiredDecisions: required as unknown as Record<string, unknown>[],
      });
      await enqueueDestinationAdminNotifications(tx, updated);
      return updated;
    });
    return { transition, preview };
  }

  function decisionStillPending(
    required: RequiredDecision[],
    decisions: Array<Pick<Decision, "party" | "decision" | "previewVersion">>,
    previewVersion: number,
    party: ContinuityParty,
  ): boolean {
    const approved = new Set(
      decisions
        .filter((decision) => decision.previewVersion === previewVersion && decision.decision === "approve")
        .map((decision) => decision.party as ContinuityParty),
    );
    return required.some((requirement) => {
      const candidates = [requirement.party, ...(requirement.alternatives ?? [])];
      return (
        candidates.includes(party) &&
        !candidates.some((candidate) => approved.has(candidate)) &&
        (!requirement.satisfiedBy || !candidates.includes(requirement.satisfiedBy))
      );
    });
  }

  async function enqueueDestinationAdminNotifications(tx: Db, transition: Transition): Promise<void> {
    if (!transition.destinationTenantId || transition.previewVersion < 1) return;
    const required = (transition.requiredDecisions ?? []) as unknown as RequiredDecision[];
    const decisions: Decision[] = await tx
      .select()
      .from(learnerContinuityDecisions)
      .where(eq(learnerContinuityDecisions.transitionId, transition.id));
    if (
      !decisionStillPending(
        required,
        decisions,
        transition.previewVersion,
        "destination_admin",
      )
    ) {
      return;
    }

    const admins: Array<{ id: string; role: string }> = await tx
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(
        and(
          eq(users.tenantId, transition.destinationTenantId),
          inArray(users.role, ["DISTRICT_ADMIN", "SCHOOL_ADMIN"]),
          isNull(users.deactivatedAt),
        ),
      );
    if (admins.length === 0) return;

    await tx
      .insert(notificationTasks)
      .values(
        admins.map((admin) => ({
          tenantId: transition.destinationTenantId!,
          learnerId: transition.learnerId,
          audienceUserId: admin.id,
          audienceRole: admin.role,
          kind: "continuity_decision_required",
          title: "Family school link requested",
          body: "A family has requested a school link. Review the request.",
          deepLink: `/admin/continuity/${transition.id}`,
          dedupeKey: `continuity:${transition.id}:v${transition.previewVersion}:${admin.id}`,
        })),
      )
      .onConflictDoNothing();
  }

  // ── POST /transitions ──────────────────────────────────────────────────
  app.post(
    "/api/family/continuity/transitions",
    { schema: createContinuityTransitionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const body = (request.body ?? {}) as Record<string, unknown>;
      try {
        const idempotencyKey = String(body.idempotencyKey ?? "").trim();
        const learnerId = String(body.learnerId ?? "");
        if (!idempotencyKey) throw new ContinuityError(400, "VALIDATION_FAILED", "idempotencyKey is required");
        if (!isTransitionKind(body.kind)) throw new ContinuityError(400, "VALIDATION_FAILED", "Unknown kind");
        if (!isUuid(learnerId)) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
        const kind = body.kind;

        const findByKey = async (): Promise<Transition | undefined> => {
          const [row] = await db.select().from(learnerContinuityTransitions)
            .where(eq(learnerContinuityTransitions.idempotencyKey, idempotencyKey)).limit(1);
          return row;
        };
        const returnReplay = async (row: Transition) => {
          if (row.requestedBy !== claims.sub) {
            throw new ContinuityError(409, "IDEMPOTENCY_KEY_REUSED", "This key was already used for another request");
          }
          const loaded = await loadFull(row);
          if (!loaded) throw new ContinuityError(404, "NOT_FOUND", "Transition not found");
          await requireAnyParty(request, claims, loaded);
          if (!matchesDraftIntent(row, body)) throw new ContinuityError(409, "IDEMPOTENCY_KEY_REUSED", "This key was already used for another request");
          reply.header("cache-control", "private, no-store");
          return reply.code(200).send(envelope({
            transition: json(row), decisions: json(await loadDecisions(row.id)),
            receipts: json(await listReceipts(db, row.id)), replayed: true,
          }));
        };

        const prior = await findByKey();
        if (prior) return await returnReplay(prior);

        const learner = await loadLearnerSummary(db, learnerId);
        if (!learner) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
        const seats = await loadActiveSeats(db, learnerId);
        const role = normalizeRole(claims.role);
        const rawRequest = (body.request && typeof body.request === "object" ? body.request : {}) as Record<
          string,
          unknown
        >;
        let destinationTenantId = typeof body.destinationTenantId === "string" ? body.destinationTenantId : null;
        let destinationSchoolId = typeof body.destinationSchoolId === "string" ? body.destinationSchoolId : null;
        let storedRequest: Record<string, unknown> = {};
        let candidateLearner: LearnerSummary | null = null;
        const needDestination = () => {
          if (!isUuid(destinationTenantId)) {
            throw new ContinuityError(400, "VALIDATION_FAILED", "destinationTenantId is required", false, [
              { field: "destinationTenantId", message: "uuid required" },
            ]);
          }
        };

        switch (kind) {
          case "family_to_school_link": {
            needDestination();
            const scope = validateLinkScope(rawRequest.scope, DEFAULT_LINK_SCOPE);
            const staffUserIds = Array.isArray(rawRequest.staffUserIds) ? rawRequest.staffUserIds : [];
            if (staffUserIds.length > MAX_STAFF || staffUserIds.some((s) => !isUuid(s))) {
              throw new ContinuityError(400, "VALIDATION_FAILED", "staffUserIds must be up to 50 user ids", false, [
                { field: "request.staffUserIds", message: "uuid[] required" },
              ]);
            }
            storedRequest = {
              scope,
              staffUserIds: [...new Set(staffUserIds as string[])],
              programmeRef: typeof rawRequest.programmeRef === "string" ? rawRequest.programmeRef.slice(0, 200) : null,
            };
            break;
          }
          case "school_programme_exit": {
            const links = (await loadLinks(db, learnerId)).filter((l) => l.status === "active");
            if (!destinationTenantId) {
              if (links.length !== 1) {
                throw new ContinuityError(
                  links.length === 0 ? 409 : 400,
                  links.length === 0 ? "ILLEGAL_TRANSITION" : "VALIDATION_FAILED",
                  links.length === 0 ? "The learner has no active programme link" : "destinationTenantId is required when more than one link is active",
                );
              }
              destinationTenantId = links[0].linkedTenantId;
            } else if (!links.some((l) => l.linkedTenantId === destinationTenantId)) {
              throw new ContinuityError(409, "ILLEGAL_TRANSITION", "The learner has no active link to that tenant");
            }
            storedRequest = {};
            break;
          }
          case "school_change": {
            needDestination();
            const toSchoolId = typeof rawRequest.toSchoolId === "string" ? rawRequest.toSchoolId : destinationSchoolId;
            if (toSchoolId && !isUuid(toSchoolId)) {
              throw new ContinuityError(400, "VALIDATION_FAILED", "toSchoolId must be a uuid");
            }
            destinationSchoolId = toSchoolId ?? null;
            const sameTenant = destinationTenantId === learner.tenantId;
            if (sameTenant && !destinationSchoolId) {
              throw new ContinuityError(400, "VALIDATION_FAILED", "toSchoolId is required for a same-tenant school change");
            }
            storedRequest = {
              toSchoolId: destinationSchoolId,
              scope: sameTenant ? [] : validateLinkScope(rawRequest.scope, DEFAULT_LINK_SCOPE),
            };
            break;
          }
          case "payer_change": {
            const to = String(rawRequest.toProviderOwnership ?? "");
            if (!PROVIDER_OWNERSHIP_RE.test(to)) {
              throw new ContinuityError(400, "VALIDATION_FAILED", 'toProviderOwnership must be "aivo:household" or "sponsor:<source>"', false, [
                { field: "request.toProviderOwnership", message: "invalid" },
              ]);
            }
            if (to.startsWith("sponsor:")) needDestination();
            else destinationTenantId = null;
            storedRequest = { toProviderOwnership: to };
            break;
          }
          case "duplicate_review": {
            if (!PLATFORM_ROLES.has(role)) {
              throw await refused(request, claims, learnerId, null, new ContinuityError(403, "FORBIDDEN", "Only a platform reviewer opens a duplicate review"));
            }
            const candidateId = String(rawRequest.candidateId ?? "");
            if (!isUuid(candidateId)) throw new ContinuityError(400, "VALIDATION_FAILED", "request.candidateId is required");
            const [cand] = await db
              .select()
              .from(learnerDuplicateCandidates)
              .where(eq(learnerDuplicateCandidates.id, candidateId))
              .limit(1);
            if (!cand) throw new ContinuityError(404, "NOT_FOUND", "Candidate not found");
            if (cand.status !== "open") throw new ContinuityError(409, "ILLEGAL_TRANSITION", `Candidate is ${cand.status}`);
            const otherId = cand.learnerAId === learnerId ? cand.learnerBId : cand.learnerBId === learnerId ? cand.learnerAId : null;
            if (!otherId) throw new ContinuityError(400, "VALIDATION_FAILED", "learnerId is not part of the candidate pair");
            candidateLearner = await loadLearnerSummary(db, otherId);
            if (!candidateLearner) throw new ContinuityError(404, "NOT_FOUND", "Candidate record not found");
            destinationTenantId = candidateLearner.tenantId;
            destinationSchoolId = null;
            storedRequest = {
              candidateId,
              candidateLearnerId: otherId,
              resolution: "link",
              scope: validateLinkScope(rawRequest.scope, DEFAULT_DUPLICATE_LINK_SCOPE),
            };
            break;
          }
          case "account_manager_recovery": {
            if (!PLATFORM_ROLES.has(role)) {
              throw await refused(request, claims, learnerId, null, new ContinuityError(403, "FORBIDDEN", "Only a platform reviewer opens an account-manager recovery"));
            }
            const newManagerUserId = String(rawRequest.newManagerUserId ?? "");
            if (!isUuid(newManagerUserId)) throw new ContinuityError(400, "VALIDATION_FAILED", "request.newManagerUserId is required");
            const u = await loadActorUser(db, newManagerUserId);
            if (!u || u.deactivatedAt || u.tenantId !== learner.tenantId || normalizeRole(u.role) !== "PARENT") {
              throw new ContinuityError(400, "VALIDATION_FAILED", "newManagerUserId must be an active PARENT in the learner's tenant");
            }
            if (newManagerUserId === learner.parentId) {
              throw new ContinuityError(409, "ILLEGAL_TRANSITION", "That adult already manages this learner");
            }
            destinationTenantId = null;
            destinationSchoolId = null;
            storedRequest = { newManagerUserId };
            break;
          }
        }

        if (destinationTenantId) {
          const dest = await loadTenantSummary(db, destinationTenantId);
          if (!dest) throw new ContinuityError(400, "VALIDATION_FAILED", "destinationTenantId is unknown");
          if (kind === "family_to_school_link" || kind === "school_change") {
            // B16 — only a school / district programme can receive a learner
            // link; a family or sponsor tenant named as the destination is a
            // typed refusal, never a silently useless row.
            if (!(LINKABLE_TENANT_TYPES as readonly string[]).includes(dest.type)) {
              throw await refused(
                request,
                claims,
                learnerId,
                null,
                new ContinuityError(400, "VALIDATION_FAILED", "destinationTenantId cannot receive a school programme link", false, [
                  { field: "destinationTenantId", message: "tenant is not a school or district" },
                ]),
                { destinationTenantId, destinationTenantType: dest.type },
              );
            }
            if (dest.status && dest.status !== "active") {
              throw new ContinuityError(400, "VALIDATION_FAILED", "destination tenant is not active", false, [
                { field: "destinationTenantId", message: `tenant status is ${dest.status}` },
              ]);
            }
          }
        }
        if (kind === "family_to_school_link") {
          // B16 — staff named for programme grants must be ACTIVE members of
          // the destination tenant. Anything else is CROSS_TENANT_DENIED at
          // draft time (the preview would otherwise only list them as
          // unavailable, and a grant into a foreign tenant must never be
          // drafted at all).
          const named = storedRequest.staffUserIds as string[];
          if (named.length > 0) {
            const staff = await loadStaffUsers(db, named);
            const foreign = named.filter((id) => {
              const u = staff.find((row) => row.id === id);
              return !u || !!u.deactivatedAt || u.tenantId !== destinationTenantId;
            });
            if (foreign.length > 0) {
              throw await refused(
                request,
                claims,
                learnerId,
                null,
                new ContinuityError(
                  403,
                  "CROSS_TENANT_DENIED",
                  "request.staffUserIds must name active members of the destination tenant",
                  false,
                  foreign.map((id) => ({ field: "request.staffUserIds", message: `${id} is not an active member of the destination tenant` })),
                ),
                { destinationTenantId, foreignStaffCount: foreign.length },
              );
            }
          }
        }
        if (destinationSchoolId) {
          if (!isUuid(destinationSchoolId)) throw new ContinuityError(400, "VALIDATION_FAILED", "destinationSchoolId must be a uuid");
          const { schools } = await import("@aivo/db");
          const [school] = await db
            .select({ id: schools.id, tenantId: schools.tenantId })
            .from(schools)
            .where(eq(schools.id, destinationSchoolId))
            .limit(1);
          if (!school || school.tenantId !== destinationTenantId) {
            throw await refused(request, claims, learnerId, null, new ContinuityError(403, "CROSS_TENANT_DENIED", "destinationSchoolId is not in the destination tenant"));
          }
        }

        // Drafting authority (server-resolved parties).
        const draftShape = { destinationTenantId, kind, request: storedRequest, requestedBy: "" };
        const { parties, inScope } = await resolveParties(db, claims, draftShape, { learner, seats }, candidateLearner);
        const mayDraft =
          parties.has("platform_reviewer") ||
          (kind !== "duplicate_review" &&
            kind !== "account_manager_recovery" &&
            (parties.has("source_guardian") || parties.has("destination_admin")));
        if (!mayDraft) {
          const adminNamingForeignTenant =
            ADMIN_ROLES.has(role) && destinationTenantId && claims.tenantId !== destinationTenantId && claims.tenantId === learner.tenantId;
          throw await refused(
            request,
            claims,
            learnerId,
            null,
            adminNamingForeignTenant
              ? new ContinuityError(403, "CROSS_TENANT_DENIED", "An admin may only name their own tenant as the destination")
              : inScope
                ? new ContinuityError(403, "FORBIDDEN", "You may not open this transition")
                : new ContinuityError(404, "NOT_FOUND", "Learner not found"),
          );
        }

        const required = requiredDecisionsFor({
          kind,
          toProviderOwnership: (storedRequest.toProviderOwnership as string | undefined) ?? null,
          duplicateResolution: (storedRequest.resolution as "link" | undefined) ?? null,
          secondGuardianSeatExists: seats.some((s) => !s.isPrimary && !!s.userId),
        });

        let created: Transition;
        try {
          [created] = await db
            .insert(learnerContinuityTransitions)
            .values({
              idempotencyKey,
              kind,
              status: "drafted",
              learnerId,
              sourceTenantId: learner.tenantId,
              destinationTenantId,
              destinationSchoolId,
              request: storedRequest,
              preview: {},
              previewVersion: 0,
              requiredDecisions: required as unknown as Record<string, unknown>[],
              verification: {},
              version: 1,
              requestedBy: claims.sub,
              requestedByRole: role,
            })
            .returning();
        } catch (err) {
          if (isUniqueViolation(err)) {
            // A parallel retry can collide with either the key or the active
            // learner constraint. Return the same authorized result in both cases.
            const prior = await findByKey();
            if (prior) return await returnReplay(prior);
            throw await refused(request, claims, learnerId, null, new ContinuityError(409, "TRANSITION_IN_FLIGHT", "Another transition for this learner is in flight"));
          }
          throw err;
        }
        await audit(request, "CONTINUITY_TRANSITION_DRAFTED", claims, learner.tenantId, learnerId, created.id, {
          kind,
          destinationTenantId,
          destinationSchoolId,
          requiredDecisions: required,
          parties: [...parties],
        });
        return reply.code(201).send(envelope({ transition: json(created), decisions: [], receipts: [], replayed: false }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  // ── POST /transitions/:id/preview ──────────────────────────────────────
  app.post(
    "/api/family/continuity/transitions/:id/preview",
    { schema: previewContinuityTransitionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };
      const body = (request.body ?? {}) as Record<string, unknown>;
      try {
        const t = await loadTransition(id);
        const loaded = t ? await loadFull(t) : null;
        if (!t || !loaded) throw new ContinuityError(404, "NOT_FOUND", "Transition not found");
        await requireAnyParty(request, claims, loaded);
        const expectedVersion = requireVersion(t, body.expectedVersion);
        const next: LearnerContinuityTransitionStatus = t.status === "awaiting_decisions" ? "awaiting_decisions" : "previewed";
        assertTransition(t.status, next);
        const { transition, preview } = await computeAndStorePreview(loaded, expectedVersion, next);
        await audit(request, "CONTINUITY_TRANSITION_PREVIEWED", claims, loaded.learner.tenantId, loaded.learner.id, t.id, {
          previewVersion: transition.previewVersion,
          willLink: preview.willLink,
          unavailable: preview.unavailable,
          reassessmentRouted: preview.reassessmentRouted,
          irreversibleExternal: preview.irreversibleExternal.length,
        });
        return reply.send(envelope({ transition: json(transition), preview, previewVersion: transition.previewVersion }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  // ── POST /transitions/:id/decisions ────────────────────────────────────
  app.post(
    "/api/family/continuity/transitions/:id/decisions",
    { schema: decideContinuityTransitionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };
      const body = (request.body ?? {}) as Record<string, unknown>;
      try {
        const t = await loadTransition(id);
        const loaded = t ? await loadFull(t) : null;
        if (!t || !loaded) throw new ContinuityError(404, "NOT_FOUND", "Transition not found");
        const parties = await requireAnyParty(request, claims, loaded);
        const party = String(body.party ?? "") as ContinuityParty;
        const decision = body.decision === "reject" ? "reject" : body.decision === "approve" ? "approve" : null;
        if (!decision) throw new ContinuityError(400, "VALIDATION_FAILED", "decision must be approve or reject");
        const required = (t.requiredDecisions ?? []) as unknown as RequiredDecision[];
        if (!partiesRequired(required).has(party)) {
          throw await refused(request, claims, loaded.learner.id, t.id, new ContinuityError(409, "PARTY_NOT_REQUIRED", `This transition does not require a ${party || "(unnamed)"} decision`), { party });
        }
        if (!parties.has(party)) {
          throw await refused(request, claims, loaded.learner.id, t.id, new ContinuityError(403, "FORBIDDEN", `You do not hold the ${party} party for this learner`), { party });
        }
        const cited = Number(body.previewVersion);
        // B16 — idempotent replay: the SAME actor re-sending the SAME decision
        // for the SAME preview gets the recorded state back (200, replayed),
        // whatever the transition has moved to since (a retried last approval
        // finds the row `authorized`; a retried decline finds it `cancelled`),
        // and whatever expectedVersion the retry still carries. Anything else
        // that collides with the recorded decision is 409
        // DECISION_ALREADY_RECORDED. Authorization above runs first: a
        // non-party never learns a decision exists.
        const priorDecisions = await loadDecisions(t.id);
        const recorded = priorDecisions.find((d) => d.party === party);
        if (recorded) {
          const identical =
            recorded.actorId === claims.sub &&
            recorded.decision === decision &&
            recorded.previewVersion === t.previewVersion &&
            cited === recorded.previewVersion;
          if (identical) {
            return reply.send(envelope({ transition: json(t), decisions: json(priorDecisions), replayed: true }));
          }
          throw new ContinuityError(409, "DECISION_ALREADY_RECORDED", `A ${party} decision is already recorded`);
        }
        assertTransition(t.status, "awaiting_decisions");
        if (t.previewVersion < 1) throw new ContinuityError(409, "ILLEGAL_TRANSITION", "Preview the transition before deciding");
        const expectedVersion = requireVersion(t, body.expectedVersion);
        if (!Number.isInteger(cited) || cited !== t.previewVersion) {
          throw new ContinuityError(409, "STALE_PREVIEW", `The decision cites preview ${cited}; the current preview is ${t.previewVersion}`);
        }
        const verification = assertDecisionVerification(t.kind as LearnerContinuityTransitionKind, body.verification as any);
        const note = typeof body.note === "string" ? body.note.slice(0, 1000) : null;

        const result = await db.transaction(async (tx: Db) => {
          try {
            await tx.insert(learnerContinuityDecisions).values({
              transitionId: t.id,
              party,
              decision,
              actorId: claims.sub,
              actorRole: normalizeRole(claims.role),
              actorTenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
              verificationMethod: verification.method,
              previewVersion: t.previewVersion,
              note,
            });
          } catch (err) {
            if (isUniqueViolation(err)) {
              throw new ContinuityError(409, "DECISION_ALREADY_RECORDED", `A ${party} decision is already recorded`);
            }
            throw err;
          }
          const decisions: Decision[] = await tx
            .select()
            .from(learnerContinuityDecisions)
            .where(eq(learnerContinuityDecisions.transitionId, t.id));
          const evaluated = evaluateDecisions(required, decisions, t.previewVersion);
          // The first decision moves previewed → awaiting_decisions; when it is
          // also the last one required, the row passes through that state in
          // this same transaction (awaiting_decisions → authorized | cancelled).
          assertTransition("awaiting_decisions", evaluated.status);
          const transition = await updateGuarded(tx, t.id, expectedVersion, {
            status: evaluated.status,
            requiredDecisions: evaluated.required as unknown as Record<string, unknown>[],
            verification: { ...(t.verification as Record<string, unknown>), [party]: { method: verification.method, ref: verification.ref } },
            ...(evaluated.status === "cancelled" ? { cancelledBy: claims.sub, cancelReason: `rejected_by_${party}` } : {}),
          });
          await enqueueDestinationAdminNotifications(tx, transition);
          return { transition, decisions };
        });
        await audit(request, "CONTINUITY_TRANSITION_DECIDED", claims, loaded.learner.tenantId, loaded.learner.id, t.id, {
          party,
          decision,
          previewVersion: t.previewVersion,
          verificationMethod: verification.method,
          verificationRef: verification.ref,
          status: result.transition.status,
        });
        if (result.transition.status === "authorized") {
          await audit(request, "CONTINUITY_TRANSITION_AUTHORIZED", claims, loaded.learner.tenantId, loaded.learner.id, t.id, { kind: t.kind });
        } else if (result.transition.status === "cancelled") {
          await audit(request, "CONTINUITY_TRANSITION_CANCELLED", claims, loaded.learner.tenantId, loaded.learner.id, t.id, { reason: `rejected_by_${party}` });
        }
        return reply.send(envelope({ transition: json(result.transition), decisions: json(result.decisions), replayed: false }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  // ── POST /transitions/:id/commit ───────────────────────────────────────
  app.post(
    "/api/family/continuity/transitions/:id/commit",
    { schema: commitContinuityTransitionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };
      const body = (request.body ?? {}) as Record<string, unknown>;
      try {
        const t = await loadTransition(id);
        const loaded = t ? await loadFull(t) : null;
        if (!t || !loaded) throw new ContinuityError(404, "NOT_FOUND", "Transition not found");
        const parties = await requireAnyParty(request, claims, loaded);
        assertTransition(t.status, "committing");
        const expectedVersion = requireVersion(t, body.expectedVersion);
        const decisions = await loadDecisions(t.id);
        const approvals = decisions.filter((d) => d.decision === "approve" && d.previewVersion === t.previewVersion);
        const callerApproved = approvals.some((d) => d.actorId === claims.sub);
        if (!callerApproved && !parties.has("platform_reviewer")) {
          throw await refused(request, claims, loaded.learner.id, t.id, new ContinuityError(403, "FORBIDDEN", "Only a party that approved, or a platform reviewer, may commit"));
        }
        // B3 — every approval must STILL be backed by live authority at commit
        // time: a removed admin assignment or a moved parent_id refuses the
        // commit and cancels the transition (the decision cannot carry
        // authority its holder lost).
        for (const d of approvals) {
          const holds = await actorStillHoldsParty(
            db,
            d.party as ContinuityParty,
            { actorId: d.actorId, actorRole: d.actorRole, actorTenantId: d.actorTenantId },
            t,
            loaded.ctx,
            loaded.candidateLearner,
          );
          if (!holds) {
            const cancelled = await updateGuarded(db, t.id, expectedVersion, {
              status: "cancelled",
              cancelledBy: claims.sub,
              cancelReason: `authority_revoked:${d.party}`,
              lastError: `authority_revoked:${d.party}:${d.actorId}`,
            });
            await audit(request, "CONTINUITY_TRANSITION_CANCELLED", claims, loaded.learner.tenantId, loaded.learner.id, t.id, { reason: cancelled.cancelReason, party: d.party });
            throw await refused(request, claims, loaded.learner.id, t.id, new ContinuityError(409, "AUTHORITY_REVOKED", `The ${d.party} who approved no longer holds that authority; the transition was cancelled`), { party: d.party });
          }
        }
        if ((t.kind === "family_to_school_link" || t.kind === "school_change") && t.destinationSchoolId &&
          (loaded.ctx.destinationSchool?.id !== t.destinationSchoolId || loaded.ctx.destinationSchool.tenantId !== t.destinationTenantId)) {
          throw new ContinuityError(409, "STALE_PREVIEW", "The selected school no longer belongs to the approved destination");
        }
        const committing = await updateGuarded(db, t.id, expectedVersion, { status: "committing", lastError: null });
        const preview = (t.preview ?? {}) as unknown as ContinuityPreview;
        const adminApproval = approvals.find((d) => d.party === "destination_admin");
        const outcome = await executeCommit({
          db,
          transport,
          transition: committing,
          ctx: loaded.ctx,
          preview,
          candidateLearner: loaded.candidateLearner,
          actor: { userId: claims.sub, role: normalizeRole(claims.role) },
          grantIssuerUserId: adminApproval?.actorId ?? claims.sub,
        });
        const final = await updateGuarded(db, t.id, committing.version, {
          status: outcome.status,
          lastError: outcome.lastError,
          ...(outcome.status === "committed" ? { committedAt: new Date() } : {}),
        });
        await audit(
          request,
          outcome.status === "committed" ? "CONTINUITY_TRANSITION_COMMITTED" : "CONTINUITY_TRANSITION_FAILED",
          claims,
          loaded.learner.tenantId,
          loaded.learner.id,
          t.id,
          { kind: t.kind, receipts: outcome.receipts.map((r) => ({ effectKind: r.effectKind, outcome: r.outcome, targetId: r.targetId })), lastError: outcome.lastError },
        );
        await auditEffects(request, claims, loaded, outcome.receipts);
        return reply.code(202).send(envelope({ transition: json(final), receipts: json(outcome.receipts) }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  async function auditEffects(request: FastifyRequest, claims: AuthUser, loaded: Loaded, receipts: ReceiptView[]) {
    for (const r of receipts) {
      if (r.outcome !== "applied" && r.outcome !== "compensated") continue;
      const base = { transitionId: loaded.transition.id, receiptId: r.id, effectKind: r.effectKind, outcome: r.outcome };
      if (r.effectKind === "record_link_created" || (r.effectKind === "duplicate_linked")) {
        await audit(request, "RECORD_LINK_CREATED", claims, loaded.learner.tenantId, loaded.learner.id, String(r.detail.linkId ?? r.targetId ?? ""), { ...base, scope: r.detail.scope ?? null, links: r.detail.links ?? null });
      } else if (r.effectKind === "record_link_ended") {
        await audit(request, "RECORD_LINK_ENDED", claims, loaded.learner.tenantId, loaded.learner.id, String(r.detail.linkId ?? r.targetId ?? ""), base);
      } else if (r.effectKind === "manager_recovered" && r.outcome === "applied") {
        await audit(request, "ACCOUNT_MANAGER_RECOVERED", claims, loaded.learner.tenantId, loaded.learner.id, loaded.learner.id, { ...base, previousParentId: r.detail.previousParentId, newParentId: r.detail.newParentId });
      }
      if (r.effectKind === "duplicate_linked" || r.effectKind === "duplicate_dismissed") {
        await audit(request, "DUPLICATE_CANDIDATE_RESOLVED", claims, loaded.learner.tenantId, loaded.learner.id, r.targetId, { ...base, resolution: r.effectKind === "duplicate_linked" ? "link" : "dismiss", merged: false });
      }
    }
  }

  // ── POST /transitions/:id/cancel ───────────────────────────────────────
  app.post(
    "/api/family/continuity/transitions/:id/cancel",
    { schema: cancelContinuityTransitionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };
      const body = (request.body ?? {}) as Record<string, unknown>;
      try {
        const t = await loadTransition(id);
        const loaded = t ? await loadFull(t) : null;
        if (!t || !loaded) throw new ContinuityError(404, "NOT_FOUND", "Transition not found");
        const parties = await requireAnyParty(request, claims, loaded);
        const required = partiesRequired((t.requiredDecisions ?? []) as unknown as RequiredDecision[]);
        const mayCancel =
          t.requestedBy === claims.sub || parties.has("platform_reviewer") || [...parties].some((p) => required.has(p));
        if (!mayCancel) throw await refused(request, claims, loaded.learner.id, t.id, new ContinuityError(403, "FORBIDDEN", "Only the requester or a required party may cancel"));
        if (!CANCELLABLE_STATUSES.includes(t.status)) {
          throw new ContinuityError(409, "ILLEGAL_TRANSITION", `A transition in state ${t.status} cannot be cancelled`);
        }
        assertTransition(t.status, "cancelled");
        const expectedVersion = requireVersion(t, body.expectedVersion);
        const reason = String(body.reason ?? "").slice(0, 1000);
        const transition = await updateGuarded(db, t.id, expectedVersion, { status: "cancelled", cancelledBy: claims.sub, cancelReason: reason });
        await audit(request, "CONTINUITY_TRANSITION_CANCELLED", claims, loaded.learner.tenantId, loaded.learner.id, t.id, { reason, from: t.status });
        return reply.send(envelope({ transition: json(transition) }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  // ── POST /transitions/:id/compensate ───────────────────────────────────
  app.post(
    "/api/family/continuity/transitions/:id/compensate",
    { schema: compensateContinuityTransitionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };
      const body = (request.body ?? {}) as Record<string, unknown>;
      try {
        const t = await loadTransition(id);
        const loaded = t ? await loadFull(t) : null;
        if (!t || !loaded) throw new ContinuityError(404, "NOT_FOUND", "Transition not found");
        const parties = await requireAnyParty(request, claims, loaded);
        if (!parties.has("platform_reviewer") && !parties.has("source_guardian")) {
          throw await refused(request, claims, loaded.learner.id, t.id, new ContinuityError(403, "FORBIDDEN", "Only a platform reviewer or the source guardian may compensate"));
        }
        if (t.status !== "committed") {
          throw new ContinuityError(409, t.status === "compensated" ? "NOT_COMPENSABLE" : "ILLEGAL_TRANSITION", `A transition in state ${t.status} cannot be compensated`);
        }
        assertTransition(t.status, "compensated");
        const expectedVersion = requireVersion(t, body.expectedVersion);
        const reason = String(body.reason ?? "").slice(0, 1000);
        const guarded = await updateGuarded(db, t.id, expectedVersion, { compensationReason: reason });
        const { receipts } = await executeCompensation({
          db,
          transport,
          transition: guarded,
          ctx: loaded.ctx,
          preview: (t.preview ?? {}) as unknown as ContinuityPreview,
          candidateLearner: loaded.candidateLearner,
          actor: { userId: claims.sub, role: normalizeRole(claims.role) },
          grantIssuerUserId: claims.sub,
          reason,
        });
        const transition = await updateGuarded(db, t.id, guarded.version, { status: "compensated", compensatedAt: new Date() });
        await audit(request, "CONTINUITY_TRANSITION_COMPENSATED", claims, loaded.learner.tenantId, loaded.learner.id, t.id, {
          reason,
          receipts: receipts.map((r) => ({ effectKind: r.effectKind, outcome: r.outcome, targetId: r.targetId })),
        });
        await auditEffects(request, claims, loaded, receipts);
        return reply.send(envelope({ transition: json(transition), receipts: json(receipts) }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  // ── GET /transitions/:id ───────────────────────────────────────────────
  app.get(
    "/api/family/continuity/transitions/:id",
    { schema: getContinuityTransitionSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };
      try {
        const t = await loadTransition(id);
        const loaded = t ? await loadFull(t) : null;
        if (!t || !loaded) throw new ContinuityError(404, "NOT_FOUND", "Transition not found");
        await requireAnyParty(request, claims, loaded);
        reply.header("cache-control", "private, no-store");
        return reply.send(
          envelope({ transition: json(t), decisions: json(await loadDecisions(t.id)), receipts: json(await listReceipts(db, t.id)) }),
        );
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  /** Reader classes for learner-scoped lists: guardian / platform see all; an admin sees their tenant's slice. */
  async function readerFor(
    request: FastifyRequest,
    claims: AuthUser,
    learner: LearnerSummary,
  ): Promise<{ kind: "all" } | { kind: "tenant"; tenantId: string }> {
    const role = normalizeRole(claims.role);
    const live = await loadActorUser(db, claims.sub);
    const liveRole = live && !live.deactivatedAt ? normalizeRole(live.role) : "";
    if (PLATFORM_ROLES.has(role) && PLATFORM_ROLES.has(liveRole)) return { kind: "all" };
    if (claims.tenantId === learner.tenantId) {
      if (learner.parentId === claims.sub) return { kind: "all" };
      const seats = await loadActiveSeats(db, learner.id);
      if (seats.some((s) => s.userId === claims.sub)) return { kind: "all" };
    }
    if (ADMIN_ROLES.has(role) && ADMIN_ROLES.has(liveRole) && live?.tenantId && live.tenantId === claims.tenantId) {
      return { kind: "tenant", tenantId: live.tenantId };
    }
    throw await refused(
      request,
      claims,
      learner.id,
      null,
      claims.tenantId === learner.tenantId
        ? new ContinuityError(403, "FORBIDDEN", "You are not a guardian of this learner")
        : new ContinuityError(404, "NOT_FOUND", "Learner not found"),
    );
  }

  // ── GET /transitions?learnerId= ────────────────────────────────────────
  app.get(
    "/api/family/continuity/transitions",
    { schema: listContinuityTransitionsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId } = request.query as { learnerId?: string };
      try {
        if (!isUuid(learnerId)) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
        const learner = await loadLearnerSummary(db, learnerId);
        if (!learner) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
        const reader = await readerFor(request, claims, learner);
        let rows: Transition[] = await db
          .select()
          .from(learnerContinuityTransitions)
          .where(eq(learnerContinuityTransitions.learnerId, learnerId))
          .orderBy(desc(learnerContinuityTransitions.createdAt));
        if (reader.kind === "tenant") {
          rows = rows.filter((r) => r.destinationTenantId === reader.tenantId);
          if (rows.length === 0) throw await refused(request, claims, learnerId, null, new ContinuityError(404, "NOT_FOUND", "Learner not found"));
        }
        const transitions = [];
        for (const t of rows) {
          transitions.push({ transition: json(t), decisions: json(await loadDecisions(t.id)), receipts: json(await listReceipts(db, t.id)) });
        }
        reply.header("cache-control", "private, no-store");
        return reply.send(envelope({ transitions }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  // ── GET /inbox ─────────────────────────────────────────────────────────
  app.get(
    "/api/family/continuity/inbox",
    { schema: listContinuityInboxSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const query = request.query as { status?: LearnerContinuityTransitionStatus; kind?: string; limit?: number };
      const role = normalizeRole(claims.role);
      const live = await loadActorUser(db, claims.sub);
      const liveRole = live && !live.deactivatedAt ? normalizeRole(live.role) : "";
      const isPlatformReviewer = PLATFORM_ROLES.has(role) && PLATFORM_ROLES.has(liveRole);
      const isTenantAdmin =
        ADMIN_ROLES.has(role) &&
        ADMIN_ROLES.has(liveRole) &&
        !!live?.tenantId &&
        live.tenantId === claims.tenantId;

      if (!isPlatformReviewer && !isTenantAdmin) {
        return sendError(reply, new ContinuityError(403, "FORBIDDEN", "Only live tenant admins and platform admins can read this inbox"));
      }
      if (query.kind && !isTransitionKind(query.kind)) {
        return sendError(reply, new ContinuityError(400, "VALIDATION_FAILED", "Unknown transition kind"));
      }

      const historyStatuses = new Set(["authorized", "committed", "cancelled"]);
      const requestedStatuses = query.status ? [query.status] : ACTIVE_INBOX_STATUSES;
      const conditions = [
        inArray(learnerContinuityTransitions.status, requestedStatuses as LearnerContinuityTransitionStatus[]),
      ];
      if (query.kind) conditions.push(eq(learnerContinuityTransitions.kind, query.kind as LearnerContinuityTransitionKind));
      if (isTenantAdmin) {
        conditions.push(eq(learnerContinuityTransitions.destinationTenantId, live!.tenantId!));
      } else {
        conditions.push(
          inArray(learnerContinuityTransitions.kind, ["account_manager_recovery", "duplicate_review"]),
        );
      }

      const rows: Transition[] = await db
        .select()
        .from(learnerContinuityTransitions)
        .where(and(...conditions))
        .orderBy(asc(learnerContinuityTransitions.createdAt));
      const decisions = rows.length
        ? await db
            .select()
            .from(learnerContinuityDecisions)
            .where(inArray(learnerContinuityDecisions.transitionId, rows.map((row) => row.id)))
        : [];
      const decisionsByTransition = new Map<string, Decision[]>();
      for (const decision of decisions) {
        const list = decisionsByTransition.get(decision.transitionId) ?? [];
        list.push(decision);
        decisionsByTransition.set(decision.transitionId, list);
      }

      const includeHistory = isTenantAdmin && !!query.status && historyStatuses.has(query.status);
      const pendingParty: ContinuityParty = isPlatformReviewer ? "platform_reviewer" : "destination_admin";
      const transitions = [];
      for (const transition of rows) {
        const rowDecisions = decisionsByTransition.get(transition.id) ?? [];
        const pending =
          ACTIVE_INBOX_STATUSES.includes(transition.status) &&
          decisionStillPending(
            (transition.requiredDecisions ?? []) as unknown as RequiredDecision[],
            rowDecisions,
            transition.previewVersion,
            pendingParty,
          );
        if (!pending && !includeHistory) continue;
        if (isPlatformReviewer && !pending) continue;
        transitions.push({
          transition: json(transition),
          decisions: json(rowDecisions),
          receipts: json(await listReceipts(db, transition.id)),
          pendingDecision: pending ? { party: pendingParty, role: liveRole } : null,
          requestedAt: transition.createdAt,
        });
        if (transitions.length >= Math.min(100, Math.max(1, Number(query.limit) || 50))) break;
      }

      reply.header("cache-control", "private, no-store");
      return reply.send(envelope({ transitions }));
    },
  );

  // ── GET /destinations?learnerId=&q=&kind= ──────────────────────────────
  // B16 — the destination-school lookup a guardian needs to draft a
  // family_to_school_link / school_change. Readers: the learner's primary
  // guardian (parent ownership), an ACCEPTED/ACTIVE co-parent seat, or a live
  // platform reviewer. Nobody else — a stranger in the tenant is 403, a
  // caller from another tenant never learns the learner exists (404).
  app.get(
    "/api/family/continuity/destinations",
    { schema: listContinuityDestinationsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const query = request.query as { learnerId?: string; q?: string; kind?: string; limit?: number; cursor?: string };
      try {
        if (!isUuid(query.learnerId)) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
        const learner = await loadLearnerSummary(db, query.learnerId);
        if (!learner) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
        const kind = query.kind ?? "family_to_school_link";
        if (!isDestinationLookupKind(kind)) {
          throw new ContinuityError(400, "VALIDATION_FAILED", "kind must be family_to_school_link or school_change", false, [
            { field: "kind", message: "unsupported kind" },
          ]);
        }
        const q = String(query.q ?? "").trim();
        if (q.length < DESTINATION_QUERY_MIN || q.length > DESTINATION_QUERY_MAX) {
          throw new ContinuityError(400, "VALIDATION_FAILED", `q must be ${DESTINATION_QUERY_MIN}-${DESTINATION_QUERY_MAX} characters`, false, [
            { field: "q", message: `${DESTINATION_QUERY_MIN}-${DESTINATION_QUERY_MAX} characters required` },
          ]);
        }
        const offset = decodeDestinationCursor(query.cursor);
        if (offset === null) {
          throw new ContinuityError(400, "VALIDATION_FAILED", "cursor is not valid", false, [{ field: "cursor", message: "invalid" }]);
        }
        await requireDestinationReader(request, claims, learner);
        const page = await searchDestinations(db, {
          kind,
          query: q,
          learnerTenantId: learner.tenantId,
          limit: Math.min(DESTINATION_PAGE_MAX, Math.max(1, Number(query.limit) || DESTINATION_PAGE_MAX)),
          offset,
        });
        reply.header("cache-control", "private, no-store");
        return reply.send(envelope({ ...page, kind, learnerId: learner.id }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  async function requireDestinationReader(
    request: FastifyRequest,
    claims: AuthUser,
    learner: LearnerSummary,
  ): Promise<ContinuityParty> {
    const role = normalizeRole(claims.role);
    const live = await loadActorUser(db, claims.sub);
    const liveRole = live && !live.deactivatedAt ? normalizeRole(live.role) : "";
    if (PLATFORM_ROLES.has(role) && PLATFORM_ROLES.has(liveRole)) return "platform_reviewer";
    if (claims.tenantId === learner.tenantId) {
      if (await verifyParentOwnership(db, claims.tenantId ?? "", claims.sub, learner.id)) return "source_guardian";
      const seats = await loadActiveSeats(db, learner.id);
      if (seats.some((s) => s.userId === claims.sub)) return "second_guardian";
    }
    throw await refused(
      request,
      claims,
      learner.id,
      null,
      claims.tenantId === learner.tenantId
        ? new ContinuityError(403, "FORBIDDEN", "Only the learner's guardians may search destination schools")
        : new ContinuityError(404, "NOT_FOUND", "Learner not found"),
      { surface: "destinations" },
    );
  }

  // ── GET /links?learnerId= ──────────────────────────────────────────────
  app.get("/api/family/continuity/links", { schema: listContinuityLinksSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.query as { learnerId?: string };
    try {
      if (!isUuid(learnerId)) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
      const learner = await loadLearnerSummary(db, learnerId);
      if (!learner) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
      const reader = await readerFor(request, claims, learner);
      let links = await loadLinks(db, learnerId);
      if (reader.kind === "tenant") {
        links = links.filter((l) => l.linkedTenantId === reader.tenantId);
        if (links.length === 0) throw await refused(request, claims, learnerId, null, new ContinuityError(404, "NOT_FOUND", "Learner not found"));
      }
      reply.header("cache-control", "private, no-store");
      return reply.send(envelope({ links: json(links) }));
    } catch (err) {
      if (err instanceof ContinuityError) return sendError(reply, err);
      throw err;
    }
  });

  // ── POST /duplicates/discover ──────────────────────────────────────────
  app.post(
    "/api/family/continuity/duplicates/discover",
    { schema: discoverContinuityDuplicatesSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const body = (request.body ?? {}) as Record<string, unknown>;
      try {
        const learnerId = String(body.learnerId ?? "");
        if (!isUuid(learnerId)) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
        const learner = await loadLearnerSummary(db, learnerId);
        if (!learner) throw new ContinuityError(404, "NOT_FOUND", "Learner not found");
        const role = normalizeRole(claims.role);
        const live = await loadActorUser(db, claims.sub);
        const isReviewer = PLATFORM_ROLES.has(role) && !!live && !live.deactivatedAt && PLATFORM_ROLES.has(normalizeRole(live.role));
        const isGuardian = learner.parentId === claims.sub && claims.tenantId === learner.tenantId;
        if (!isReviewer && !isGuardian) {
          throw await refused(
            request,
            claims,
            learnerId,
            null,
            claims.tenantId === learner.tenantId
              ? new ContinuityError(403, "FORBIDDEN", "Only a platform reviewer or the learner's guardian may run discovery")
              : new ContinuityError(404, "NOT_FOUND", "Learner not found"),
          );
        }
        let signals;
        try {
          signals = normalizeSignals(body.signals);
        } catch (err) {
          throw new ContinuityError(400, "VALIDATION_FAILED", (err as Error).message, false, [{ field: "signals", message: "sha256 hex digests only" }]);
        }
        const found = await discoverDuplicates(db, learner, signals);
        await audit(request, "DUPLICATE_CANDIDATE_DISCOVERED", claims, learner.tenantId, learnerId, found.outcome === "candidate" ? found.candidateId : null, {
          outcome: found.outcome,
          reviewer: isReviewer,
          signalsPresent: Object.entries(signals).filter(([, v]) => !!v).map(([k]) => k),
          ...(found.outcome === "candidate" ? { verificationLevel: found.verificationLevel, reused: found.reused } : {}),
          ...(found.outcome === "ambiguous" ? { matchedRecords: found.matchedRecords } : {}),
        });
        // A non-reviewer never learns whether "nothing" or "something ambiguous"
        // matched — both answer `none`. Raw values are never echoed by anyone.
        if (found.outcome === "candidate") {
          return reply.send(envelope({ outcome: "candidate", candidateId: found.candidateId }));
        }
        if (!isReviewer) return reply.send(envelope({ outcome: "none" }));
        return reply.send(envelope({ outcome: found.outcome }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );

  // ── POST /duplicates/:id/resolve ───────────────────────────────────────
  app.post(
    "/api/family/continuity/duplicates/:id/resolve",
    { schema: resolveContinuityDuplicateSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { id } = request.params as { id: string };
      const body = (request.body ?? {}) as Record<string, unknown>;
      try {
        const role = normalizeRole(claims.role);
        const live = await loadActorUser(db, claims.sub);
        if (!PLATFORM_ROLES.has(role) || !live || live.deactivatedAt || !PLATFORM_ROLES.has(normalizeRole(live.role))) {
          throw new ContinuityError(403, "FORBIDDEN", "Only a platform reviewer resolves duplicate candidates");
        }
        if (!isUuid(id)) throw new ContinuityError(404, "NOT_FOUND", "Candidate not found");
        const [candidate]: Candidate[] = await db
          .select()
          .from(learnerDuplicateCandidates)
          .where(eq(learnerDuplicateCandidates.id, id))
          .limit(1);
        if (!candidate) throw new ContinuityError(404, "NOT_FOUND", "Candidate not found");
        const resolution = String(body.resolution ?? "");
        const reason = String(body.reason ?? "").slice(0, 1000);
        if (!["link", "dismiss", "escalate"].includes(resolution)) {
          throw new ContinuityError(400, "VALIDATION_FAILED", "resolution must be link | dismiss | escalate");
        }
        const learnerA = await loadLearnerSummary(db, candidate.learnerAId);
        const learnerB = await loadLearnerSummary(db, candidate.learnerBId);
        if (!learnerA || !learnerB) throw new ContinuityError(404, "NOT_FOUND", "Candidate records not found");

        if (resolution !== "link") {
          if (candidate.status !== "open") throw new ContinuityError(409, "ILLEGAL_TRANSITION", `Candidate is ${candidate.status}`);
          const now = new Date();
          const [updated] = await db
            .update(learnerDuplicateCandidates)
            .set({ status: resolution === "dismiss" ? "dismissed" : "escalated", resolvedBy: claims.sub, resolvedAt: now, resolutionReason: reason, updatedAt: now })
            .where(and(eq(learnerDuplicateCandidates.id, id), eq(learnerDuplicateCandidates.status, "open")))
            .returning();
          if (!updated) throw new ContinuityError(409, "ILLEGAL_TRANSITION", "Candidate was resolved concurrently");
          await audit(request, "DUPLICATE_CANDIDATE_RESOLVED", claims, learnerA.tenantId, learnerA.id, id, { resolution, merged: false, counterpartTenantId: learnerB.tenantId });
          return reply.send(envelope({ candidate: json(updated) }));
        }

        // link — never a merge: a duplicate_review transition both guardians
        // and the reviewer approve; its commit creates the scoped link both ways.
        if (candidate.status === "linked") return reply.send(envelope({ candidate: json(candidate) }));
        if (candidate.status !== "open") throw new ContinuityError(409, "ILLEGAL_TRANSITION", `Candidate is ${candidate.status}`);
        const cited = typeof body.transitionId === "string" ? body.transitionId : candidate.resolvedTransitionId;
        if (cited) {
          const t = await loadTransition(cited);
          const req = (t?.request ?? {}) as Record<string, unknown>;
          if (!t || t.kind !== "duplicate_review" || req.candidateId !== id) {
            throw new ContinuityError(409, "ILLEGAL_TRANSITION", "transitionId is not this candidate's duplicate_review transition");
          }
          if (["cancelled", "compensated"].includes(t.status) && !(typeof body.transitionId === "string")) {
            // the earlier review died; fall through and open a fresh one
          } else {
            if (t.status === "committed") {
              const now = new Date();
              const [updated] = await db
                .update(learnerDuplicateCandidates)
                .set({ status: "linked", resolvedTransitionId: t.id, resolvedBy: claims.sub, resolvedAt: now, resolutionReason: reason, updatedAt: now })
                .where(and(eq(learnerDuplicateCandidates.id, id), eq(learnerDuplicateCandidates.status, "open")))
                .returning();
              return reply.send(envelope({ candidate: json(updated ?? candidate), transition: json(t) }));
            }
            return reply.send(envelope({ candidate: json(candidate), transition: json(t) }));
          }
        }
        const scope = validateLinkScope(body.scope, DEFAULT_DUPLICATE_LINK_SCOPE);
        const storedRequest = { candidateId: id, candidateLearnerId: learnerB.id, resolution: "link", scope, reason };
        const idempotencyKey = `duplicate:${id}:link:${candidate.updatedAt.getTime()}`;
        let created: Transition;
        try {
          [created] = await db
            .insert(learnerContinuityTransitions)
            .values({
              idempotencyKey,
              kind: "duplicate_review",
              status: "drafted",
              learnerId: learnerA.id,
              sourceTenantId: learnerA.tenantId,
              destinationTenantId: learnerB.tenantId,
              destinationSchoolId: null,
              request: storedRequest,
              preview: {},
              previewVersion: 0,
              requiredDecisions: requiredDecisionsFor({ kind: "duplicate_review", duplicateResolution: "link" }) as unknown as Record<string, unknown>[],
              verification: {},
              version: 1,
              requestedBy: claims.sub,
              requestedByRole: role,
            })
            .returning();
        } catch (err) {
          if (isUniqueViolation(err)) throw new ContinuityError(409, "TRANSITION_IN_FLIGHT", "Another transition for this learner is in flight");
          throw err;
        }
        await audit(request, "CONTINUITY_TRANSITION_DRAFTED", claims, learnerA.tenantId, learnerA.id, created.id, { kind: "duplicate_review", candidateId: id, counterpartTenantId: learnerB.tenantId });
        const loaded = await loadFull(created);
        if (!loaded) throw new ContinuityError(404, "NOT_FOUND", "Candidate records not found");
        const { transition, preview } = await computeAndStorePreview(loaded, created.version, "previewed");
        await audit(request, "CONTINUITY_TRANSITION_PREVIEWED", claims, learnerA.tenantId, learnerA.id, transition.id, { previewVersion: transition.previewVersion, willLink: preview.willLink });
        const [updatedCandidate] = await db
          .update(learnerDuplicateCandidates)
          .set({ resolvedTransitionId: transition.id, resolutionReason: reason, updatedAt: new Date() })
          .where(eq(learnerDuplicateCandidates.id, id))
          .returning();
        await audit(request, "DUPLICATE_CANDIDATE_RESOLVED", claims, learnerA.tenantId, learnerA.id, id, { resolution: "link", pending: true, transitionId: transition.id, merged: false });
        return reply.send(envelope({ candidate: json(updatedCandidate), transition: json(transition) }));
      } catch (err) {
        if (err instanceof ContinuityError) return sendError(reply, err);
        throw err;
      }
    },
  );
}
