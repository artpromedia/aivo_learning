/**
 * Generic tutor-session route: drives any catalog tutor through the
 * shared `@aivo/tutor-runtime` planner.
 *
 * `POST /api/tutors/:tutorKey/plan`
 *   Body:
 *     {
 *       learnerId: string,
 *       functioningLevel?: string,
 *       learnerAgeYears?: number,
 *       consentRecordId?: string,   // hint only: must equal the record
 *                                   // family-svc verifies, else 403
 *       contentPack: ContentPack,
 *       masteryRecords?: MasteryRecord[],
 *       recentOutcomes?: AnswerOutcome[],
 *       recentlyCovered?: string[],
 *       interestProfile?: LearnerInterestProfile,
 *       maxActivities?: number
 *     }
 *   Returns:
 *     SessionPlan from `@aivo/tutor-runtime`.
 *
 * The pack is supplied in the body for now; the curriculum/CMS work
 * (Phase 4 of the rollout) will move pack loading server-side. Keeping
 * the interface push-based unblocks every downstream surface (web,
 * mobile, parent dashboards) without waiting on the CMS.
 *
 * The route is intentionally generic: every tutor in `TUTOR_REGISTRY`
 * is reachable through the same handler. Tutor-specific specialisation
 * (Speech Buddy's full audio loop, Pixel's `code_run` tool, Vigor's
 * DAPE branch, Compass's transition module) lives downstream and rides
 * the persona key the registry already exposes.
 */
import { getSeededPack } from "@aivo/content-pack";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import {
  planSession,
  checkPolicy,
  TutorPolicyError,
  type LearnerContext,
  type SessionPlan,
} from "@aivo/tutor-runtime";
import { summarizeWorldLanguageInventory, type ContentPack } from "@aivo/content-pack";
import type { MasteryRecord, AnswerOutcome } from "@aivo/pedagogy";
import type { LearnerInterestProfile } from "@aivo/special-interest-engine";
import type { DapeProfileSummary } from "@aivo/scoring";
import { getTutorDefinition, listTutorDefinitions } from "../modes/registry.js";
import {
  AGENT_SESSION_ROUTE,
  resolveAgenticAvailability,
} from "../agent/agentic-availability.js";
import {
  buildLearnerContext,
  gateClientGradeOverrides,
  isScaffoldAllowedByEnv,
  negotiateFunctioningLevel,
} from "../lib/learnerContext.js";
import { fetchBrainContextDetailed } from "../lib/brain.js";
import {
  recordThemeDeliveries,
  resolveInterestContext,
  themedSlugsOf,
} from "../lib/interestLoader.js";
import { getStarterContentPack } from "../content-packs/index.js";
import { resolvePlanContentPacks } from "./learningPlan.js";
import { isPreKBand } from "../content-packs/band-preference.js";
import {
  canonicalSubjectForTutor,
  gateClientContentPack,
  resolveCanonicalTeachingContext,
  selectPlanningBand,
  type CanonicalTeachingContext,
} from "../lib/canonical-context.js";
import {
  citedDraftActivityIds,
  draftTutorContentDecision,
  withDraftSupplements,
  type DraftSupplementProvenance,
} from "../content-packs/draft-supplements.js";
import { ConsentError, verifyTutorConsent } from "../lib/familyConsent.js";
import { isServiceCaller, loadAuthorizedLearner, requireNamedServiceCaller } from "../lib/scope.js";
import { checkLearnerSessionAccess, sessionDenialPayload } from "../lib/entitlements.js";
import { isTutorKey } from "@aivo/billing-entitlements";
import {
  getTutorsSchema,
  getTutorsByTutorKeySchema,
  tutorsByTutorKeyPlanSchema,
} from "./schemas.js";
import { tutorRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";

interface PlanBody {
  learnerId?: string;
  tenantId?: string;
  functioningLevel?: string;
  learnerAgeYears?: number;
  consentRecordId?: string;
  consentAgeBand?: "3-5" | "6-9" | "10-12" | "13-15";
  contentPack?: ContentPack;
  masteryRecords?: MasteryRecord[];
  recentOutcomes?: AnswerOutcome[];
  recentlyCovered?: string[];
  interestProfile?: LearnerInterestProfile;
  /** Learner's grade band (K, 1..12, PRE_K, ADULT). When supplied,
   *  the runtime refuses to plan a session if the tutor's
   *  `coverageMatrix` marks that band as `scaffold` or `missing`
   *  (unless the deployment opts into scaffold preview via the
   *  `AIVO_ALLOW_SCAFFOLD_CONTENT` env var). */
  gradeBand?: string;
  maxActivities?: number;
  /** Pre-loaded DAPE summary (used by Vigor). The chat layer attaches
   *  this to ai-svc `brain_context` so the prompt builder renders the
   *  DAPE Track block defined in `prompt_builder._build_dape_block`. */
  dapeProfile?: DapeProfileSummary;
  /** BCP-47 base locale (e.g. "es", "fr") for the learner's selected UI
   *  language. The chat layer forwards this to ai-svc so persona system
   *  prompts include a `Respond in {language}` directive. Optional,
   *  defaults to English when omitted. */
  locale?: string;
}

/** Hint to the caller that a tutor delegates part of its session to a
 *  separate, specialised endpoint. Today only Echo delegates: the live
 *  voice loop runs through the existing Speech Buddy session API. */
interface TutorDelegate {
  kind: "speech-buddy";
  /** Reason surfaced to logs / UI. */
  reason: string;
  /** Endpoint the caller should drive after consuming the plan. */
  endpoint: string;
}

interface PlanResponse extends SessionPlan {
  /** Persona key from `tutor_personas.py` for the ai-svc chat handoff. */
  aiSvcPersonaKey?: string;
  /** The TutorDefinition id that produced this plan (for replay). */
  tutorDefinitionId: string;
  /** Echoed `dapeProfile` for downstream chat layers. Vigor only. */
  dapeProfile?: DapeProfileSummary;
  /** Delegation marker, present only when the tutor partially defers
   *  its session loop to a specialised endpoint. */
  delegate?: TutorDelegate;
  /** Server-side agentic capability discovery (ADR 0003 §Coach: the
   *  agentic path enters behind lesson-shell routes, never from a client).
   *  Present ONLY when the operator rollout flag `tutorAgenticMode`
   *  (AIVO_FEATURE_TUTOR_AGENTIC_MODE) is on AND the evidence gate
   *  (agent/eval-gate.ts: TUTOR_AGENTIC_ENABLED + verified live-model v3
   *  scorecard) passes AND this tutor ships an agent toolset/action policy.
   *  Lesson shells that see this block may drive the agent session
   *  endpoints under `sessionRoute`; when it is absent the deterministic
   *  plan above is the whole session. */
  agentic?: { available: true; sessionRoute: string };
  /** Source of the content pack that drove the plan. `request` means the
   *  caller supplied it; `starter` means tutor-svc fell back to the
   *  registered starter pack. */
  contentPackSource: "request" | "authored" | "starter";
  /** Present ONLY when the plan serves at least one draft (pending human
   *  review) activity from a supplement layered on the server-held pack —
   *  the pack's review attestation does not cover those activities. */
  draftSupplement?: DraftSupplementProvenance;
  /** B05: the exact pack the plan was composed from. */
  contentPackRef: { id: string; version: string; gradeBand: string; subject: string };
  /** B05: the canonical per-subject level content was selected at, with provenance. */
  instructionalLevel: {
    subject: string;
    band: string | null;
    source: string;
    presentationGrade: string | null;
    planningBand: string | null;
    planningBandSource: string;
    governance: string;
  };
  /** Body fields a non-service caller supplied that were ignored (audited). */
  ignoredClientFields?: string[];
}

export function registerTutorSessionRoutes(app: FastifyInstance, db: any): void {
  // ── GET /api/tutors ────────────────────────────────────────────────
  // Lightweight catalog endpoint so the UI / admin can verify which
  // tutors the runtime knows about and what they support.
  app.get("/api/tutors", { schema: getTutorsSchema }, async () => {
    return {
      tutors: listTutorDefinitions().map(([key, def]) => ({
        key,
        id: def.id,
        persona: def.persona,
        subjects: def.subjects,
        gradeBands: def.gradeBands,
        functioningLevels: def.functioningLevels,
        capabilities: def.capabilities,
        skillGraphRefs: def.skillGraphRefs,
        defaultContentPackRefs: def.defaultContentPackRefs,
        policy: def.policy,
        aiSvcPersonaKey: def.authoringMeta?.aiSvcPersonaKey,
      })),
    };
  });

  // ── GET /api/tutors/:tutorKey ─────────────────────────────────────
  app.get<{ Params: { tutorKey: string } }>(
    "/api/tutors/:tutorKey",
    { schema: getTutorsByTutorKeySchema },
    async (req: FastifyRequest<{ Params: { tutorKey: string } }>, reply: FastifyReply) => {
      const def = getTutorDefinition(req.params.tutorKey);
      if (!def) {
        return reply.code(404).send({ error: `unknown tutor "${req.params.tutorKey}"` });
      }
      // K12-5 B09 / blocker B6: the world-languages tutor carries its explicit,
      // typed supported-language inventory as read-only metadata, so a client
      // can never infer support for a language from the tutor's existence.
      // Spanish is the only offered language; PreK is language-agnostic
      // exposure that claims no proficiency.
      if (def.subjects.includes("world_languages")) {
        return { ...def, worldLanguages: summarizeWorldLanguageInventory() };
      }
      return def;
    },
  );

  // ── POST /api/tutors/:tutorKey/plan ───────────────────────────────
  app.post<{ Params: { tutorKey: string }; Body: PlanBody }>(
    "/api/tutors/:tutorKey/plan",
    { schema: tutorsByTutorKeyPlanSchema },
    async (
      req: FastifyRequest<{ Params: { tutorKey: string }; Body: PlanBody }>,
      reply: FastifyReply,
    ) => {
      const { tutorKey } = req.params;
      const def = getTutorDefinition(tutorKey);
      if (!def) {
        return reply.code(404).send({ error: `unknown tutor "${tutorKey}"` });
      }

      const body: PlanBody = req.body ?? {};
      if (!body.learnerId) {
        return reply.code(400).send({ error: "learnerId is required" });
      }

      // Scope gate: service-token callers (BFF, ai-svc) are pre-authorized
      // upstream but must be attributable — a named x-internal-service — for
      // the learner they act for. Human callers must own the learner.
      //
      // The tenant the consent check runs in never comes from the body: a
      // human caller's is the authorized learner's own tenant, a service
      // caller's is the scope it declared on the canonical x-tenant-id
      // header (mirrored onto auth.tenantId by the auth hook). A body
      // tenantId may only restate it — a different one is refused, so a
      // caller cannot smuggle a foreign tenant into verifyTutorConsent.
      const service = isServiceCaller(req);
      const bodyTenantId =
        typeof body.tenantId === "string" && body.tenantId.trim() ? body.tenantId.trim() : null;
      let authedLearner: Awaited<ReturnType<typeof loadAuthorizedLearner>> = null;
      let tenantId: string | null;
      if (service) {
        if (!requireNamedServiceCaller(req, reply, body.learnerId)) return;
        const authTenant = (req as { auth?: { tenantId?: unknown } }).auth?.tenantId;
        tenantId = typeof authTenant === "string" && authTenant.trim() ? authTenant.trim() : null;
      } else {
        authedLearner = await loadAuthorizedLearner(db, req, reply, body.learnerId);
        if (!authedLearner) return;
        tenantId = authedLearner.tenantId ?? null;
      }
      if (bodyTenantId && tenantId && bodyTenantId !== tenantId) {
        tutorRouteLog.logger.warn(
          { learnerId: body.learnerId, tutorKey, service },
          "tutor.plan refused a body tenantId that differs from the caller's tenant scope",
        );
        return reply.code(403).send({
          error: "tenantId does not match the caller's tenant scope",
          code: "tenant_scope_mismatch",
        });
      }
      body.tenantId = tenantId ?? undefined;
      // Discovery release (owner decision: no learning before discovery is
      // complete): no session is planned for a managed learner whose
      // discovery is not approved — before the entitlement, consent, brain
      // read and planner. The gate is read in the tenant the caller is scoped
      // to (a service caller's declared x-tenant-id, else the learner row's
      // own); a learner outside it reads as managed and is held.
      if (await holdUntilDiscoveryReleased(db, reply, body.learnerId, tenantId)) return;
      if (!service && authedLearner) {
        // Server-side entitlement enforcement: planning a session for a
        // locked tutor must be denied even though the client may hide it.
        // Per-learner: resolves the effective plan (assignment → tenant
        // subscription → Free) and the weekly quota, so a Free learner can
        // plan Sage/Nova sessions while time remains. Service-token callers
        // are pre-authorized upstream and skip this.
        if (isTutorKey(tutorKey)) {
          const gate = await checkLearnerSessionAccess({
            db,
            learnerId: body.learnerId,
            tenantId: authedLearner.tenantId,
            tutorKey,
          });
          if (gate && !gate.access.allowed) {
            return reply.code(403).send(sessionDenialPayload(gate.access));
          }
        } else {
          return reply.code(403).send({ error: `unknown tutor "${tutorKey}"` });
        }
      }

      // B05: a request-supplied pack is honoured ONLY for a trusted service
      // caller AND only when it binds to this tutor's subject and declared
      // bands; a learner/parent pack is ignored (audited below) and a
      // mis-bound pack is refused. Server-held pack SELECTION happens after
      // the learner's level is resolved — never "the first default pack".
      const packGate = gateClientContentPack(body.contentPack, def, service);
      if ("invalid" in packGate) {
        return reply.code(400).send({ error: packGate.detail, code: `content_pack_${packGate.invalid}` });
      }
      let contentPackSource: "request" | "authored" | "starter" = "request";
      let contentPack: ContentPack | undefined = packGate.pack ?? undefined;
      let draft: DraftSupplementProvenance | null = null;
      const packIgnored = "ignored" in packGate && packGate.ignored === "untrusted_caller";

      // Phase 5: generic family-consent gate. When the tutor's policy
      // demands consent it is ALWAYS verified server-side with family-svc
      // (dev short-circuit outside production only), in the tenant resolved
      // above. A body `consentRecordId` is never trusted: it is at most a
      // hint that must name the verified record, and a mismatch is refused.
      // With no tenant to verify in, nothing is verified and checkPolicy
      // below refuses (consent_missing) — fail closed. Tutor-specific
      // consent flows (Speech Buddy live voice) still own their own
      // verifier; this gate covers every catalog tutor's plan.
      let consentRecordId: string | undefined;
      if (def.policy.requiresConsent) {
        if (!tenantId) {
          tutorRouteLog.logger.warn(
            { learnerId: body.learnerId, tutorKey, service },
            "tutor.plan has no authenticated tenant scope to verify consent in; refusing",
          );
        } else {
          try {
            consentRecordId = await verifyTutorConsent({
              tenantId,
              learnerId: body.learnerId,
              tutorKey,
              ageBand: body.consentAgeBand,
            });
          } catch (err) {
            if (err instanceof ConsentError) {
              return reply.code(err.status).send({
                error: err.message,
                code: "consent_check_failed",
                ...(err.reason ? { reason: err.reason } : {}),
              });
            }
            throw err;
          }
          if (body.consentRecordId !== undefined && body.consentRecordId !== consentRecordId) {
            tutorRouteLog.logger.warn(
              { learnerId: body.learnerId, tutorKey, service },
              "tutor.plan refused a consentRecordId that is not the verified consent record",
            );
            return reply.code(403).send({
              error: "consentRecordId does not match the verified consent record",
              code: "consent_record_mismatch",
            });
          }
        }
      }

      // Policy gates first: fail fast before we build context.
      try {
        checkPolicy(def, {
          consentRecordId,
          learnerAgeYears: body.learnerAgeYears,
        });
      } catch (err) {
        if (err instanceof TutorPolicyError) {
          const status = err.code === "consent_missing" ? 403 : 400;
          return reply.code(status).send({ error: err.message, code: err.code });
        }
        throw err;
      }

      // B01 (BR04): learner-context fields in the body are honored ONLY for
      // a trusted service caller that resolved them upstream. For a human
      // caller every one is ignored and named for the audit — a parent or
      // learner token can never raise the grade, change the functioning
      // level, or inject mastery/outcome history through the request body.
      // Their context comes from the canonical stores instead: the learner
      // row's enrolled grade and the approved brain revision's functioning
      // level (which degrade to honest absence, never a fabricated value).
      const gated = gateClientGradeOverrides(
        { gradeBand: body.gradeBand, functioningLevel: body.functioningLevel },
        service,
      );
      const ignoredFields = [...gated.ignored];
      if (packIgnored) ignoredFields.push("contentPack");
      let functioningLevel = service ? gated.functioningLevel : null;
      let gradeBand = service ? gated.gradeBand : null;
      // B05: the canonical per-subject context. For a human caller it is
      // the ONLY source of level (the body is ignored); for a service caller
      // it supplies the level whenever the trusted override is absent.
      let canonical: CanonicalTeachingContext | null = null;
      if (!service) {
        for (const field of ["masteryRecords", "recentOutcomes", "recentlyCovered", "interestProfile"] as const) {
          if (body[field] !== undefined) ignoredFields.push(field);
        }
        const brain = await fetchBrainContextDetailed(body.learnerId);
        functioningLevel =
          ((brain.context.functioning_level_profile as { level?: string } | undefined)?.level ??
            null);
        const enrolledGrade = (authedLearner as Record<string, unknown> | null)?.gradeLevel;
        gradeBand =
          (typeof enrolledGrade === "string" && enrolledGrade) ||
          (typeof brain.context.grade_band === "string" ? brain.context.grade_band : null);
        if (tenantId) {
          canonical = await resolveCanonicalTeachingContext(db, {
            tenantId,
            learnerId: body.learnerId,
            subject: canonicalSubjectForTutor(tutorKey, def),
            brainFetch: async () => brain,
            fallbackBrainContext: brain.context as Record<string, unknown>,
            enrolledGrade: typeof enrolledGrade === "string" ? enrolledGrade : null,
          });
        }
      } else if (tenantId && !gated.gradeBand && db) {
        canonical = await resolveCanonicalTeachingContext(db, {
          tenantId,
          learnerId: body.learnerId,
          subject: canonicalSubjectForTutor(tutorKey, def),
        });
      }
      if (ignoredFields.length > 0) {
        tutorRouteLog.logger.warn(
          { learnerId: body.learnerId, tutorKey, ignored: ignoredFields },
          "tutor.plan ignored client-supplied learner-context fields (non-service caller)",
        );
      }

      const baseLevelCtx = buildLearnerContext({
        learnerId: body.learnerId,
        functioningLevel,
        masteryRecords: service ? body.masteryRecords : undefined,
        recentOutcomes: service ? body.recentOutcomes : undefined,
        recentlyCovered: service ? body.recentlyCovered : undefined,
        gradeBand,
      });
      const negotiated = negotiateFunctioningLevel(baseLevelCtx.functioningLevel, def);
      if (!negotiated) {
        return reply.code(400).send({
          error: `tutor ${def.id} declares no supported functioning levels`,
        });
      }

      // B05: the band CONTENT is selected at — the per-subject instructional
      // level, independent of the presentation grade. A grade-7 learner
      // measured at grade 5 in this subject is served the grade-5 pack with
      // grade-7 presentation; the pack is never "the first default".
      const planningBand = selectPlanningBand({
        trustedOverride: service ? gated.gradeBand : null,
        canonical,
        resolvedDeliveryLevel: gradeBand,
      });
      if (!contentPack) {
        const draftDecision = draftTutorContentDecision();
        const candidates = resolvePlanContentPacks(tutorKey, undefined, planningBand.band ?? undefined);
        // K12-5 B09: every tutor now lists a PRE_K-labelled pack FIRST in its
        // defaults, and PRE_K is `scaffold` for every tutor. `planSession`
        // only gates on the coverage matrix when the learner's band is
        // known, so with NO resolvable planning band the first default would
        // otherwise be a scaffold-band pack served as production content.
        // A scaffold band never silently plans: without a band, only packs
        // whose band this tutor marks `authored` may lead, unless the
        // deployment opted into scaffold preview. With a band, the exact-band
        // tier leads and `planSession` applies the same gate below.
        const scaffoldAllowed = isScaffoldAllowedByEnv();
        const servableAll = candidates.filter(
          (c) =>
            c.pack.activities.length > 0 &&
            (scaffoldAllowed || Boolean(planningBand.band) || def.coverageMatrix?.[c.pack.gradeBand] === "authored"),
        );
        // C9: only packs that declare activities serving the negotiated level
        // should lead when level-filtered candidates exist.
        const levelServable = servableAll.filter((c) =>
          c.pack.activities.some(
            (a) =>
              a.adaptations?.functioningLevels === undefined ||
              a.adaptations.functioningLevels.includes(negotiated),
          ),
        );
        const servable = levelServable.length > 0 ? levelServable : servableAll;
        // K12-5 (main 057a42c88): a PRE_K-labelled pack leads only for a PreK
        // learner. The resolver's band-group fallback lists the PRE_K packs
        // ahead of the K-2 packs for a grade 1/2 learner of a tutor with no
        // exact grade pack, so prefer the first candidate whose PreK-ness
        // matches the learner's (resolver order otherwise kept), exactly as
        // `pickDefaultPackForBand` does.
        const learnerIsPreK = isPreKBand(planningBand.band);
        const chosen = servable.find((c) => isPreKBand(c.pack.gradeBand) === learnerIsPreK) ?? servable[0];
        if (!chosen) {
          const starter = getStarterContentPack(tutorKey);
          if (!starter) {
            return reply.code(409).send({
              error: `no reviewed content pack available for ${tutorKey}${planningBand.band ? ` at instructional level ${planningBand.band}` : ""}`,
              code: "content_unavailable",
              tutorKey,
              planningBand: planningBand.band,
              planningBandSource: planningBand.source,
            });
          }
          ({ pack: contentPack, draft } = withDraftSupplements(starter, draftDecision));
          contentPackSource = "starter";
        } else {
          contentPack = chosen.pack;
          draft = chosen.draft;
          contentPackSource = chosen.source === "starter" ? "starter" : "authored";
        }
      }

      // Interest context (design handoff D3). A trusted service caller may
      // supply the scoring profile, but the learner's stored stop/pause
      // controls and sensory cautions are reapplied as hard constraints on
      // every path; a human caller's profile is ignored and the learner's
      // own stored state is read instead. A failed read means no theming.
      const interest = await resolveInterestContext(db, body.learnerId, body.interestProfile, {
        trustBodyProfile: service,
        gradeBand,
      });

      const ctx: LearnerContext = {
        ...baseLevelCtx,
        functioningLevel: negotiated,
        interestProfile: interest.interestProfile,
      };

      try {
        const plan = planSession(def, ctx, contentPack, {
          maxActivities: body.maxActivities,
          allowScaffold: isScaffoldAllowedByEnv(),
          themeOptions: interest.themeOptions,
        });
        // B10 (BR10): record the themes this plan actually DELIVERS so the
        // repetition-fatigue window sees them on the next pick.
        await recordThemeDeliveries(db, {
          tenantId: body.tenantId,
          learnerId: body.learnerId,
          tutorKey,
          slugs: themedSlugsOf(plan.activities),
        });
        const servedDrafts = citedDraftActivityIds(
          plan.activities.map((a) => a.id),
          draft,
        );
        const response: PlanResponse = {
          ...plan,
          tutorDefinitionId: def.id,
          aiSvcPersonaKey: def.authoringMeta?.aiSvcPersonaKey,
          contentPackSource,
          contentPackRef: { id: contentPack.id, version: contentPack.version, gradeBand: String(contentPack.gradeBand), subject: String(contentPack.subject) },
          instructionalLevel: {
            subject: canonical?.subject.canonical ?? canonical?.subject.requested ?? canonicalSubjectForTutor(tutorKey, def),
            band: canonical?.instructionalBand ?? null,
            source: canonical?.instructionalBandSource ?? (service ? "trusted_service_caller" : "not_assessed"),
            presentationGrade: ctx.gradeBand ?? canonical?.presentationGrade ?? null,
            planningBand: planningBand.band,
            planningBandSource: planningBand.source,
            governance: canonical?.governance ?? "not_resolved",
          },
          ...(ignoredFields.length > 0 ? { ignoredClientFields: ignoredFields } : {}),
          ...(draft && servedDrafts.length > 0 ? { draftSupplement: draft } : {}),
        };

        // Echo delegates its live voice loop to Speech Buddy. The plan
        // still carries skill targets so the caller can prime the SB
        // session with `targetedSkills`, but the audio I/O happens on
        // the SB endpoint rather than this route.
        if (tutorKey === "echo") {
          response.delegate = {
            kind: "speech-buddy",
            reason: "Echo delegates the live voice loop to Speech Buddy.",
            endpoint: "/api/speech-buddy/sessions",
          };
        }

        // Vigor consumes a DAPE profile to switch to the adapted-PE
        // track. We accept the summary in the body and echo it on the
        // response so the chat layer attaches it to ai-svc
        // `brain_context.dape_profile`.
        if (tutorKey === "vigor" && body.dapeProfile) {
          response.dapeProfile = body.dapeProfile;
        }

        // ADR 0003 §Coach: server-side agentic capability discovery. The
        // deterministic plan is ALWAYS the response above; when the operator
        // rollout flag `tutorAgenticMode` AND the evidence gate both pass
        // (and this tutor ships an agent policy), the plan additionally
        // advertises the agent session endpoint so lesson shells discover
        // the agentic path from the server instead of hardcoding it. When
        // either layer fails the block is absent and nothing else changes.
        const agentic = resolveAgenticAvailability();
        if (agentic.available && def.toolset && def.actionPolicy) {
          response.agentic = { available: true, sessionRoute: AGENT_SESSION_ROUTE };
        }

        return response;
      } catch (err) {
        if (err instanceof TutorPolicyError) {
          // The coverage-matrix gates surface as 409 Conflict: the
          // request is well-formed but the tutor isn't yet in
          // production for this learner's grade band. The UI should
          // render an "Authoring in progress" surface rather than
          // treating this as a client bug.
          if (err.code === "grade_band_not_production" || err.code === "grade_band_not_in_scope") {
            return reply.code(409).send({
              error: err.message,
              code: err.code,
              tutorKey,
              gradeBand: ctx.gradeBand,
              authoringInProgress: true,
            });
          }
          if (err.code === "not_adapted_at_level") {
            return reply.code(409).send({
              error: err.message,
              code: err.code,
              unavailable: err.details?.unavailable,
            });
          }
          return reply.code(400).send({ error: err.message, code: err.code });
        }
        const message = err instanceof Error ? err.message : String(err);
        tutorRouteLog.logger.error({ err }, "tutor.plan_failed");
        return reply.code(500).send({ error: "plan failed", detail: message });
      }
    },
  );
}
