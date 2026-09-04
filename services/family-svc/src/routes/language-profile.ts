import { FastifyInstance } from "fastify";
import { authenticateRequest, verifyParentOwnership, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  languageProfiles,
  aacSyncState,
  familySettings,
  learners,
  languageCascadeBatches,
  userLanguagePreferences,
  enqueueAdaptiveEvent,
} from "@aivo/db";
import { and, desc, eq, isNull } from "drizzle-orm";
import { EVENTS } from "@aivo/events";
import {
  ASSESSMENT_READY_READINESS,
  LEARNER_LANGUAGE_SCOPES,
  LEARNER_SCOPE_FIELD,
  isLearnerLanguageScope,
  normalizeToSupported,
  readinessByLocale,
  readinessForLocale,
  type LearnerLanguageScope,
  type PreferenceActor,
} from "@aivo/i18n-contract";
import { EffectiveLanguageResolver } from "@aivo/i18n-contract/resolver";
import { learnerLanguageAxesPatchSchema } from "@aivo/i18n-contract/schema";
import { FamilyLearnerLanguageRepository } from "../lib/learner-language-repository.js";
import { applyCascade, previewCascade, undoCascade } from "../lib/language-cascade.js";
import { encryptSecret, decryptSecret } from "@aivo/security";
import { CoughDropSync } from "@aivo/aac-bridge";
import type { SymbolBoard } from "@aivo/aac-bridge";
import { buildSymbolBoard } from "../lib/aac-board.js";
import {
  languageProfileByLearnerIdSchema,
  getLanguageProfileByLearnerIdSchema,
  languageProfileByLearnerIdCoughdropSyncSchema,
  getLanguageProfileByLearnerIdCoughdropSyncStatusSchema,
} from "./schemas.js";

export async function registerLanguageProfileRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // These routes reply with a STABLE CODE (`{ code }`), not `{ error }` — the
  // client renders family-safe wording from its own catalog.
  const codeResponse = {
    type: "object",
    required: ["code"],
    additionalProperties: true,
    properties: { code: { type: "string" } },
  } as const;
  const passthroughObject = { type: "object", additionalProperties: true } as const;

  /**
   * The family's default learning language — the tier a learner axis inherits from.
   *
   * Defined as "what the guardian last cascaded, and has not undone", falling back to the
   * guardian's own interface language before any cascade has run. Resolved from the LEARNER's
   * guardian rather than from the caller, so an administrator reading a learner's axes sees
   * the family they belong to and not their own account's language.
   *
   * Returns null when neither exists; the resolver then falls through to the organization
   * default and finally to English, rather than this function inventing one.
   */
  async function familyDefaultLocale(learnerId: string): Promise<string | null> {
    const [learner] = await db
      .select({ parentId: learners.parentId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    const guardianId = learner?.parentId;
    if (!isUuid(guardianId)) return null;

    const [batch] = await db
      .select({ locale: languageCascadeBatches.locale })
      .from(languageCascadeBatches)
      .where(
        and(
          eq(languageCascadeBatches.guardianId, guardianId),
          // An undone cascade is not the family default any more.
          isNull(languageCascadeBatches.undoneAt),
        ),
      )
      .orderBy(desc(languageCascadeBatches.createdAt))
      .limit(1);
    if (batch?.locale) return batch.locale;

    const [pref] = await db
      .select({ uiLocale: userLanguagePreferences.uiLocale })
      .from(userLanguagePreferences)
      .where(eq(userLanguagePreferences.userId, guardianId))
      .limit(1);
    return pref?.uiLocale ?? null;
  }

  app.post(
    "/api/family/language-profile/:learnerId",
    { schema: languageProfileByLearnerIdSchema },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;

      const { learnerId } = req.params as any;
      const isOwner = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isOwner && claims.role !== "admin") {
        return reply.status(403).send({ error: "Not authorized for this learner" });
      }

      const body = req.body as any;
      if (!body.primaryLanguage)
        return reply.status(400).send({ error: "primaryLanguage required" });

      const existing = await db
        .select()
        .from(languageProfiles)
        .where(eq(languageProfiles.learnerId, learnerId))
        .limit(1);

      if (existing.length > 0) {
        await db
          .update(languageProfiles)
          .set({
            primaryLanguage: body.primaryLanguage,
            secondaryLanguages: body.secondaryLanguages || [],
            dominanceByDomain: body.dominanceByDomain || {},
            processingSpeed: body.processingSpeed || {},
            codeSwitchingFrequency: body.codeSwitchingFrequency || null,
            preferredInstructionLanguage: body.preferredInstructionLanguage || null,
            updatedAt: new Date(),
          })
          .where(eq(languageProfiles.learnerId, learnerId));
        await emitFamilyAudit({
          db,
          request: req,
          eventType: "LANGUAGE_PROFILE_UPDATED",
          tenantId: claims.tenantId || null,
          learnerId,
          details: { primaryLanguage: body.primaryLanguage, mode: "updated" },
        });
        return { status: "updated", learnerId };
      }

      const [profile] = await db
        .insert(languageProfiles)
        .values({
          learnerId,
          primaryLanguage: body.primaryLanguage,
          secondaryLanguages: body.secondaryLanguages || [],
          dominanceByDomain: body.dominanceByDomain || {},
          processingSpeed: body.processingSpeed || {},
          codeSwitchingFrequency: body.codeSwitchingFrequency || null,
          preferredInstructionLanguage: body.preferredInstructionLanguage || null,
        })
        .returning();

      await emitFamilyAudit({
        db,
        request: req,
        eventType: "LANGUAGE_PROFILE_UPDATED",
        tenantId: claims.tenantId || null,
        learnerId,
        resourceId: profile.id,
        details: { primaryLanguage: body.primaryLanguage, mode: "created" },
      });
      return { status: "created", profile };
    },
  );

  /**
   * Authenticate BEFORE Fastify validates the body.
   *
   * Fastify's lifecycle runs schema validation ahead of the route handler, so authenticating
   * inside the handler let an anonymous caller with a malformed payload get a 400 — the
   * server answering a question it should never have read. Running auth in `preValidation`
   * puts 401 first and stashes the claims for the handler, so the body is only ever parsed
   * for someone we have already identified.
   */
  const authenticateFirst = async (req: any, reply: any) => {
    const claims = await authenticateRequest(req, reply);
    if (claims) req.authClaims = claims;
  };

  /** Claims established by {@link authenticateFirst}. */
  const claimsOf = (req: any) => req.authClaims as any;

  // ── Per-learner language axes ──────────────────────────────────────────────
  //
  // Separate from the clinical POST above on purpose. That route writes a
  // speech-language PROFILE — which languages a child has, how dominance splits
  // by domain, how fast they process each — and a clinician owns it. These two
  // write PREFERENCES: which language we teach, speak, assess and source
  // curriculum in. Folding them together is how "set my child's lesson language"
  // would come to overwrite a pathologist's assessment.

  /** Resolve axes for one learner: their own values plus what each resolves to. */
  app.get(
    "/api/family/learners/:learnerId/language",
    {
      preValidation: authenticateFirst,
      schema: {
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        response: {
          200: {
            type: "object",
            required: ["learnerId", "followFamilyDefault", "own", "axes"],
            additionalProperties: true,
            properties: {
              learnerId: { type: "string" },
              followFamilyDefault: { type: "boolean" },
              own: passthroughObject,
              axes: { type: "array", items: passthroughObject },
              setAt: { type: ["string", "null"] },
              setByRole: { type: ["string", "null"] },
            },
          },
          403: codeResponse,
          404: codeResponse,
        },
      },
    },
    async (req, reply) => {
      const claims = claimsOf(req);
      if (!claims) return;
      const { learnerId } = req.params as { learnerId: string };
      if (!isUuid(learnerId)) {
        return reply.status(404).send({ code: "LEARNER_NOT_IN_FAMILY" });
      }
      const isOwner = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isOwner && claims.role !== "admin") {
        return reply.status(403).send({ code: "LANGUAGE_PREFERENCE_FORBIDDEN" });
      }

      const repo = new FamilyLearnerLanguageRepository({ db, tenantId: claims.tenantId });
      const record = (await repo.get(learnerId)) ?? {
        learnerId,
        primaryLanguage: null,
        secondaryLanguages: [],
        dominanceByDomain: {},
        processingSpeed: {},
        codeSwitchingFrequency: null,
        instructionalLocale: null,
        communicationLocale: null,
        assessmentLocale: null,
        curriculumLocale: null,
        followFamilyDefault: true,
        setBy: null,
        setAt: null,
        updatedAt: new Date(0).toISOString(),
      };

      // Resolution happens SERVER-SIDE and the resolved values ship with the raw
      // ones. A client that re-derived inheritance for itself is how the web,
      // mobile and tutor paths came to disagree about which language a lesson is
      // in; the review screen renders what this returns, verbatim.
      const resolver = new EffectiveLanguageResolver({
        learner: record,
        familyDefault: await familyDefaultLocale(learnerId),
        readiness: readinessByLocale(),
      });
      const axes = LEARNER_LANGUAGE_SCOPES.map((scope) => {
        const own = record[LEARNER_SCOPE_FIELD[scope]];
        const resolved = resolver.forScope(scope);
        return {
          scope,
          value: resolved.locale,
          // `inherited` is decided by the stored null, never by comparing the
          // resolved value against the family default — a learner who chose the
          // same language as their family still has a choice of their own.
          state: own === null ? "inherited" : "overridden",
          inheritedFrom: own === null ? "family" : null,
          constrainedBy: resolved.constrainedBy ?? null,
          lock: null,
          pendingRequestId: null,
        };
      });

      return {
        learnerId,
        followFamilyDefault: record.followFamilyDefault,
        own: {
          instructionalLocale: record.instructionalLocale,
          communicationLocale: record.communicationLocale,
          assessmentLocale: record.assessmentLocale,
          curriculumLocale: record.curriculumLocale,
        },
        axes,
        setAt: record.setAt,
        setByRole: record.setBy?.actorRole ?? null,
      };
    },
  );

  app.patch(
    "/api/family/learners/:learnerId/language",
    {
      preValidation: authenticateFirst,
      schema: {
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            followFamilyDefault: { type: "boolean" },
            // Length guard only — locale semantics belong to the contract schema,
            // which owns normalization and the stable LOCALE_UNSUPPORTED code.
            instructionalLocale: { type: ["string", "null"], maxLength: 32 },
            communicationLocale: { type: ["string", "null"], maxLength: 32 },
            assessmentLocale: { type: ["string", "null"], maxLength: 32 },
            curriculumLocale: { type: ["string", "null"], maxLength: 32 },
          },
        },
        response: {
          200: {
            type: "object",
            required: ["learnerId", "followFamilyDefault", "own", "changed"],
            additionalProperties: true,
            properties: {
              learnerId: { type: "string" },
              followFamilyDefault: { type: "boolean" },
              own: passthroughObject,
              changed: { type: "array", items: passthroughObject },
            },
          },
          400: codeResponse,
          403: codeResponse,
          404: codeResponse,
          409: codeResponse,
        },
      },
    },
    async (req, reply) => {
      const claims = claimsOf(req);
      if (!claims) return;
      const { learnerId } = req.params as { learnerId: string };
      if (!isUuid(learnerId)) {
        return reply.status(404).send({ code: "LEARNER_NOT_IN_FAMILY" });
      }
      const isOwner = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isOwner && claims.role !== "admin") {
        return reply.status(403).send({ code: "LANGUAGE_PREFERENCE_FORBIDDEN" });
      }

      const parsed = learnerLanguageAxesPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({
          code: "LOCALE_UNSUPPORTED",
          hint: "Axis failed contract validation",
          details: { issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })) },
        });
      }
      const patch = parsed.data;

      const repo = new FamilyLearnerLanguageRepository({ db, tenantId: claims.tenantId });
      const actor: PreferenceActor = {
        actorId: claims.sub,
        actorName: "",
        actorRole: claims.role ?? "PARENT",
      };
      const before = await repo.get(learnerId);

      // A scored assessment may only run in a certified locale, and no translated
      // locale is certified today. Refusing here — rather than storing the value
      // and silently serving English at test time — is what lets the UI say which
      // scope is blocked and why.
      if (patch.assessmentLocale) {
        const readiness = readinessForLocale(patch.assessmentLocale);
        if (!ASSESSMENT_READY_READINESS.has(readiness)) {
          return reply.status(409).send({
            code: "LOCALE_NOT_CERTIFIED_FOR_SCOPE",
            hint: `Locale ${patch.assessmentLocale} is not certified for assessments`,
            details: { scope: "assessment", locale: patch.assessmentLocale, readiness },
          });
        }
      }

      const after =
        patch.followFamilyDefault === true
          ? await repo.followFamily(learnerId, actor)
          : await repo.setAxes(
              learnerId,
              {
                ...(patch.instructionalLocale !== undefined
                  ? { instructionalLocale: patch.instructionalLocale }
                  : {}),
                ...(patch.communicationLocale !== undefined
                  ? { communicationLocale: patch.communicationLocale }
                  : {}),
                ...(patch.assessmentLocale !== undefined
                  ? { assessmentLocale: patch.assessmentLocale }
                  : {}),
                ...(patch.curriculumLocale !== undefined
                  ? { curriculumLocale: patch.curriculumLocale }
                  : {}),
              },
              actor,
            );

      const changes = LEARNER_LANGUAGE_SCOPES.map((scope) => {
        const field = LEARNER_SCOPE_FIELD[scope];
        return { scope, from: before?.[field] ?? null, to: after[field] };
      }).filter((c) => c.from !== c.to);

      if (changes.length > 0) {
        await emitFamilyAudit({
          db,
          request: req,
          eventType: "LANGUAGE_PROFILE_UPDATED",
          tenantId: claims.tenantId || null,
          learnerId,
          details: { mode: "per_learner", changes },
        });
        await enqueueAdaptiveEvent(db, {
          tenantId: claims.tenantId ?? null,
          learnerId,
          eventType: EVENTS.LEARNER_LANGUAGE_CONTEXT_UPDATED,
          aggregateType: "learner",
          aggregateId: learnerId,
          payload: {
            learnerId,
            tenantId: claims.tenantId ?? null,
            changes,
            source: "self",
            batchId: null,
            overrodeExistingChoice: changes.some((c) => c.from !== null),
            actorId: actor.actorId,
            actorRole: actor.actorRole,
            occurredAt: new Date().toISOString(),
          },
          sourceService: "family-svc",
          audience: "tutor-svc",
          idempotencyKey: `learner-language:${learnerId}:${Date.now()}`,
        });
      }

      return {
        learnerId,
        followFamilyDefault: after.followFamilyDefault,
        own: {
          instructionalLocale: after.instructionalLocale,
          communicationLocale: after.communicationLocale,
          assessmentLocale: after.assessmentLocale,
          curriculumLocale: after.curriculumLocale,
        },
        changed: changes,
      };
    },
  );

  // ── Family language cascade ────────────────────────────────────────────────
  //
  // Three routes, in the order a parent meets them: preview what would change,
  // apply it, undo it. The old single POST wrote every learner unconditionally
  // and used an `exceptLearnerIds` opt-OUT, which meant a parent had to already
  // know which of their children carried an override in order to protect them.
  // The rule is now the inverse and it lives in the data: an axis is written
  // only where the stored value is null, or where the parent named that learner
  // in `overrideLearnerIds` after seeing them listed on the review screen.

  /** The learner scopes a family cascade is allowed to touch. */
  const CASCADE_SCOPES: LearnerLanguageScope[] = [
    "instructional",
    "communication",
    "curriculum",
  ];

  /**
   * `assessment` is deliberately absent. A scored benchmark may only run in a
   * certified locale, and no translated locale is certified today
   * (`readinessForLocale`), so sweeping it along with a family preference would
   * either be refused per-learner or, worse, quietly change the language a child
   * is measured in. It stays a per-learner decision.
   */

  function cascadeActor(claims: any): PreferenceActor {
    return { actorId: claims.sub, actorName: "", actorRole: claims.role ?? "PARENT" };
  }

  function makeRepo(claims: any): FamilyLearnerLanguageRepository {
    return new FamilyLearnerLanguageRepository({ db, tenantId: claims.tenantId });
  }

  /** Parse and normalize the requested scopes, defaulting to the full cascade set. */
  function requestedScopes(raw: unknown): LearnerLanguageScope[] | null {
    if (raw === undefined) return CASCADE_SCOPES;
    if (!Array.isArray(raw) || raw.length === 0) return null;
    const out: LearnerLanguageScope[] = [];
    for (const value of raw) {
      if (!isLearnerLanguageScope(value)) return null;
      if (!CASCADE_SCOPES.includes(value)) return null;
      out.push(value);
    }
    return out;
  }

  app.post(
    "/api/family/language-profile/cascade/preview",
    {
      preValidation: authenticateFirst,
      schema: {
        body: {
          type: "object",
          required: ["locale"],
          additionalProperties: false,
          properties: {
            locale: { type: "string", maxLength: 32 },
            scopes: { type: "array", maxItems: 4, items: { type: "string", maxLength: 20 } },
            overrideLearnerIds: { type: "array", maxItems: 200, items: { type: "string" } },
          },
        },
        response: {
          200: {
            type: "object",
            required: ["locale", "scopes", "learners", "counts"],
            additionalProperties: true,
            properties: {
              locale: { type: "string" },
              scopes: { type: "array", items: { type: "string" } },
              learners: { type: "array", items: passthroughObject },
              counts: passthroughObject,
            },
          },
          400: codeResponse,
          403: codeResponse,
        },
      },
    },
    async (req, reply) => {
      const claims = claimsOf(req);
      if (!claims) return;
      if (!isUuid(claims.tenantId) || !isUuid(claims.sub)) {
        return reply.status(403).send({ code: "LANGUAGE_PREFERENCE_FORBIDDEN" });
      }
      const body = req.body as any;
      const locale = normalizeToSupported(body.locale);
      if (!locale) {
        return reply.status(400).send({ code: "LOCALE_UNSUPPORTED", hint: "Unsupported locale" });
      }
      const scopes = requestedScopes(body.scopes);
      if (!scopes) {
        return reply.status(400).send({ code: "LOCALE_UNSUPPORTED", hint: "Unknown cascade scope" });
      }
      const repo = makeRepo(claims);
      // Guardianship is enforced HERE, not by the shape of the result: a caller who guards
      // no learners gets a refusal, never an empty 200 a client could mistake for a
      // permitted-but-quiet state. Same gate as apply, so preview cannot promise what
      // apply would refuse. Hidden UI (the capability flag) is a courtesy, not enforcement.
      if ((await repo.listForFamily(claims.sub)).length === 0) {
        return reply.status(403).send({ code: "LANGUAGE_PREFERENCE_FORBIDDEN" });
      }
      // Read-only by construction — the parent may toggle override checkboxes and
      // re-preview as often as they like without anything being written.
      return previewCascade(
        repo,
        claims.sub,
        locale,
        scopes,
        body.overrideLearnerIds ?? [],
      );
    },
  );

  app.post(
    "/api/family/language-profile/cascade",
    {
      preValidation: authenticateFirst,
      schema: {
        body: {
          type: "object",
          required: ["locale", "idempotencyKey"],
          additionalProperties: false,
          properties: {
            locale: { type: "string", maxLength: 32 },
            scopes: { type: "array", maxItems: 4, items: { type: "string", maxLength: 20 } },
            overrideLearnerIds: { type: "array", maxItems: 200, items: { type: "string" } },
            idempotencyKey: { type: "string", minLength: 8, maxLength: 200 },
          },
        },
        response: {
          // A partial failure is a 200 with mixed statuses, never a 500.
          200: {
            type: "object",
            required: ["batchId", "undoToken", "undoExpiresAt", "locale", "learners", "counts"],
            additionalProperties: true,
            properties: {
              batchId: { type: "string" },
              undoToken: { type: "string" },
              undoExpiresAt: { type: "string" },
              locale: { type: "string" },
              learners: { type: "array", items: passthroughObject },
              counts: passthroughObject,
            },
          },
          400: codeResponse,
          403: codeResponse,
        },
      },
    },
    async (req, reply) => {
      const claims = claimsOf(req);
      if (!claims) return;
      if (!isUuid(claims.tenantId) || !isUuid(claims.sub)) {
        return reply.status(403).send({ code: "LANGUAGE_PREFERENCE_FORBIDDEN" });
      }
      const body = req.body as any;
      const locale = normalizeToSupported(body.locale);
      if (!locale) {
        return reply.status(400).send({ code: "LOCALE_UNSUPPORTED", hint: "Unsupported locale" });
      }
      const scopes = requestedScopes(body.scopes);
      if (!scopes) {
        return reply.status(400).send({ code: "LOCALE_UNSUPPORTED", hint: "Unknown cascade scope" });
      }

      const repo = makeRepo(claims);
      // Same guardianship gate as preview: zero guarded learners → forbidden, not a no-op.
      if ((await repo.listForFamily(claims.sub)).length === 0) {
        return reply.status(403).send({ code: "LANGUAGE_PREFERENCE_FORBIDDEN" });
      }
      const actor = cascadeActor(claims);
      const result = await applyCascade({
        db,
        repo,
        guardianId: claims.sub,
        tenantId: claims.tenantId ?? null,
        actor,
        locale,
        scopes,
        overrideLearnerIds: body.overrideLearnerIds ?? [],
        idempotencyKey: body.idempotencyKey,
      });

      // One audit row and one event per learner ACTUALLY changed. A cascade that
      // preserved two of three children must not look like three changes in the
      // audit trail, or a consumer counting events counts decisions nobody made.
      for (const learner of result.learners) {
        if (learner.status !== "updated") continue;
        const changes = learner.appliedScopes.map((scope) => ({
          scope,
          from: null,
          to: result.locale,
        }));
        await emitFamilyAudit({
          db,
          request: req,
          eventType: "LANGUAGE_PROFILE_UPDATED",
          tenantId: claims.tenantId || null,
          learnerId: learner.learnerId,
          details: { mode: "cascade", batchId: result.batchId, changes },
        });
        await enqueueAdaptiveEvent(db, {
          tenantId: claims.tenantId ?? null,
          learnerId: learner.learnerId,
          eventType: EVENTS.LEARNER_LANGUAGE_CONTEXT_UPDATED,
          aggregateType: "learner",
          aggregateId: learner.learnerId,
          payload: {
            learnerId: learner.learnerId,
            tenantId: claims.tenantId ?? null,
            changes,
            source: "cascade",
            batchId: result.batchId,
            overrodeExistingChoice: (body.overrideLearnerIds ?? []).includes(learner.learnerId),
            actorId: actor.actorId,
            actorRole: actor.actorRole,
            occurredAt: new Date().toISOString(),
          },
          sourceService: "family-svc",
          // tutor-svc re-binds all 14 tutors at the next session boundary.
          audience: "tutor-svc",
          idempotencyKey: `learner-language:${result.batchId}:${learner.learnerId}`,
        });
      }

      // A partial failure is a 200 with mixed statuses, never a 500: the parent
      // needs to see which children changed and retry only the one that did not.
      return result;
    },
  );

  app.post(
    "/api/family/language-profile/cascade/:batchId/undo",
    {
      preValidation: authenticateFirst,
      schema: {
        params: {
          type: "object",
          required: ["batchId"],
          properties: { batchId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["undoToken"],
          additionalProperties: false,
          properties: { undoToken: { type: "string", minLength: 8, maxLength: 200 } },
        },
        response: {
          200: {
            type: "object",
            required: ["status", "batchId", "restored"],
            additionalProperties: true,
            properties: {
              status: { type: "string" },
              batchId: { type: "string" },
              restored: { type: "array", items: { type: "string" } },
            },
          },
          403: codeResponse,
          404: codeResponse,
          410: codeResponse,
        },
      },
    },
    async (req, reply) => {
      const claims = claimsOf(req);
      if (!claims) return;
      if (!isUuid(claims.sub)) {
        return reply.status(403).send({ code: "LANGUAGE_PREFERENCE_FORBIDDEN" });
      }
      const { batchId } = req.params as { batchId: string };
      if (!isUuid(batchId)) {
        return reply.status(404).send({ code: "CASCADE_BATCH_NOT_FOUND" });
      }
      const { undoToken } = req.body as { undoToken: string };

      const outcome = await undoCascade({
        db,
        repo: makeRepo(claims),
        guardianId: claims.sub,
        batchId,
        undoToken,
        actor: cascadeActor(claims),
      });
      if (!outcome.ok) {
        const status = outcome.code === "CASCADE_UNDO_EXPIRED" ? 410 : 404;
        return reply.status(status).send({ code: outcome.code });
      }

      for (const learnerId of outcome.restored) {
        await emitFamilyAudit({
          db,
          request: req,
          eventType: "LANGUAGE_PROFILE_UPDATED",
          tenantId: claims.tenantId || null,
          learnerId,
          details: { mode: "cascade_undo", batchId },
        });
      }
      return { status: "undone", batchId, restored: outcome.restored };
    },
  );

  app.get(
    "/api/family/language-profile/:learnerId",
    { schema: getLanguageProfileByLearnerIdSchema },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;

      const { learnerId } = req.params as any;
      const isOwner = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isOwner && claims.role !== "admin") {
        return reply.status(403).send({ error: "Not authorized for this learner" });
      }

      const [profile] = await db
        .select()
        .from(languageProfiles)
        .where(eq(languageProfiles.learnerId, learnerId))
        .limit(1);
      if (!profile) return reply.status(404).send({ error: "Language profile not found" });
      return profile;
    },
  );

  // ── CoughDrop Sync ─────────────────────────────────────────────────────────

  // audit-exempt(coughdrop-sync: builds the AAC board read-only and pushes
  // it to the external CoughDrop API; no AIVO data mutation in this route)
  app.post(
    "/api/family/language-profile/:learnerId/coughdrop-sync",
    { schema: languageProfileByLearnerIdCoughdropSyncSchema },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;

      const { learnerId } = req.params as { learnerId: string };
      const isOwner = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isOwner && claims.role !== "admin") {
        return reply.status(403).send({ error: "Not authorized for this learner" });
      }

      const [settings] = await db
        .select()
        .from(familySettings)
        .where(eq(familySettings.userId, claims.sub))
        .limit(1);

      if (!settings?.coughdropApiKeyEncrypted || !settings?.coughdropUserId) {
        return reply
          .status(400)
          .send({ error: "CoughDrop API key not configured in family settings" });
      }

      let apiKey: string;
      try {
        apiKey = decryptSecret(settings.coughdropApiKeyEncrypted);
      } catch {
        return reply.status(500).send({ error: "Failed to decrypt CoughDrop API key" });
      }

      // Build the real symbol board from the learner's AAC vocabulary
      // (anchored by curated core words). Locale follows the learner's
      // language profile; defaults to English when none is set.
      const [profile] = await db
        .select({
          preferred: languageProfiles.preferredInstructionLanguage,
          primary: languageProfiles.primaryLanguage,
        })
        .from(languageProfiles)
        .where(eq(languageProfiles.learnerId, learnerId))
        .limit(1);
      const locale = (profile?.preferred || profile?.primary || "en").slice(0, 16);

      let board: SymbolBoard;
      try {
        board = await buildSymbolBoard(db, learnerId, locale);
      } catch (err) {
        req.log?.warn({ err: (err as Error).message, learnerId }, "AAC board build failed");
        // Never sync an empty board — surface the gap instead.
        return reply
          .status(422)
          .send({ error: "No AAC vocabulary available to sync for this learner" });
      }

      const sync = new CoughDropSync(apiKey, settings.coughdropUserId);
      try {
        await sync.syncLearnerVocabulary(learnerId, board);
        const syncResult = await sync.getSyncStatus(learnerId);

        const existing = await db
          .select()
          .from(aacSyncState)
          .where(and(eq(aacSyncState.learnerId, learnerId), eq(aacSyncState.vendor, "coughdrop")))
          .limit(1);

        if (existing.length > 0) {
          await db
            .update(aacSyncState)
            .set({
              syncStatus: syncResult.status as "synced" | "pending" | "error" | "never",
              lastSyncAt: syncResult.lastSyncAt ?? undefined,
              externalBoardId: syncResult.boardId ?? undefined,
              errorMessage: null,
              updatedAt: new Date(),
            })
            .where(
              and(eq(aacSyncState.learnerId, learnerId), eq(aacSyncState.vendor, "coughdrop")),
            );
        } else {
          await db.insert(aacSyncState).values({
            learnerId,
            vendor: "coughdrop",
            syncStatus: syncResult.status as "synced" | "pending" | "error" | "never",
            lastSyncAt: syncResult.lastSyncAt ?? undefined,
            externalBoardId: syncResult.boardId ?? undefined,
          });
        }

        return { status: "ok", syncStatus: syncResult.status, boardId: syncResult.boardId };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Sync failed";
        return reply.status(502).send({ error: "CoughDrop sync failed", detail: msg });
      }
    },
  );

  app.get(
    "/api/family/language-profile/:learnerId/coughdrop-sync/status",
    { schema: getLanguageProfileByLearnerIdCoughdropSyncStatusSchema },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;

      const { learnerId } = req.params as { learnerId: string };
      const isOwner = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isOwner && claims.role !== "admin") {
        return reply.status(403).send({ error: "Not authorized for this learner" });
      }

      const [row] = await db
        .select()
        .from(aacSyncState)
        .where(and(eq(aacSyncState.learnerId, learnerId), eq(aacSyncState.vendor, "coughdrop")))
        .limit(1);

      if (!row) {
        return { status: "never", boardId: null, lastSyncAt: null };
      }

      return {
        status: row.syncStatus,
        boardId: row.externalBoardId ?? null,
        lastSyncAt: row.lastSyncAt ?? null,
      };
    },
  );
}
