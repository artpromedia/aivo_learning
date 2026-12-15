import { registerSchoolSupportRoutes } from "./routes/school-support.js";
import { registerAdultJourneyRoutes } from "./routes/adult-journeys.js";
import { registerTeacherClassLaunchRoutes } from "./routes/teacher-class-launch.js";
import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { familyRateLimitOptions } from "./lib/rate-limit.js";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import { assertBootEnv, corsPluginOptions, initKeys } from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerCollaborationRoutes } from "./routes/collaboration.js";
import { registerLearnerTeamRoutes } from "./routes/learner-team.js";
import { registerRecommendationRoutes } from "./routes/recommendations.js";
import { registerIepRoutes } from "./routes/iep.js";
import { registerEngagementRoutes } from "./routes/engagement.js";
import { registerRewardsRoutes } from "./routes/rewards.js";
import { registerTeacherRoutes } from "./routes/teacher.js";
import { registerCurriculumRequestRoutes } from "./routes/curriculum-requests.js";
import { registerCurriculumWorkspaceRoutes } from "./routes/curriculum-workspace.js";
import { registerCurriculumApplicationStatusRoutes } from "./routes/curriculum-application-status.js";
import { registerSyllabusLinkRoutes } from "./routes/syllabus-link.js";
import { registerWeeklyPlanRoutes } from "./routes/weekly-plans.js";
import { registerCurriculumHubRoutes } from "./routes/curriculum-hub.js";
import { registerHolidayPlanRoutes } from "./routes/holiday-plans.js";
import { registerPlanningAssistantRoutes } from "./routes/planning-assistant.js";
import { registerEducationContextRoutes } from "./routes/education-context.js";
import { registerTeacherGradebookRoutes } from "./routes/teacher-gradebook.js";
import { registerTeacherQuizRoutes } from "./routes/teacher-quizzes.js";
import { registerTherapistRoutes } from "./routes/therapist.js";
import { registerReportsRecsRoutes } from "./routes/reports-recs.js";
import { registerParentIepReportRoutes } from "./routes/parent-iep-reports.js";
import { registerTransitionRoutes } from "./routes/transition.js";
import { registerLanguageProfileRoutes } from "./routes/language-profile.js";
import { registerDataExportRoutes } from "./routes/data-export.js";
import { registerFamilyGovernanceRoutes } from "./routes/governance.js";
import { registerParentDashboardRoutes } from "./routes/parent-dashboard.js";
import { registerObservationRoutes } from "./routes/observations.js";
import { registerTaskRequestRoutes } from "./routes/task-requests.js";
import { registerCareSupportEvidenceRoutes } from "./routes/care-support-evidence.js";
import { registerContentExclusionRoutes } from "./routes/content-exclusions.js";
import { registerDailySheetRoutes } from "./routes/daily-sheets.js";
import { registerProviderDisciplineRoutes } from "./routes/provider-disciplines.js";
import { registerLearnerTransitionRoutes } from "./routes/learner-transition.js";
import { registerSuggestionRoutes } from "./routes/suggestions.js";
import { registerSpeechBuddyConsentRoutes } from "./routes/speech-buddy-consent.js";
import { registerSpeechCaptureConsentRoutes } from "./routes/speech-capture-consents.js";
import { registerTutorConsentRoutes } from "./routes/tutor-consent.js";
import { registerWhatsWorkingRoutes } from "./routes/whats-working.js";
import { registerInterestRoutes } from "./routes/interests.js";
import { registerLearnerInterestRoutes } from "./routes/learner-interests.js";
import { registerAccommodationRequestRoutes } from "./routes/accommodation-requests.js";
import { registerLearnerVoiceRoutes } from "./routes/learner-voice.js";
import { registerLearnerNotifyRoutes } from "./routes/learner-notify.js";
import { registerRecognitionRoutes } from "./routes/recognition.js";
import { registerRecognitionStampRoutes } from "./routes/recognition-stamps.js";
import { registerFamilyGoalsRoutes } from "./routes/family-goals.js";
import { registerConsentRoutes } from "./routes/consent.js";
import { registerSupportConsentRoutes } from "./routes/support-consent.js";
import { registerWholeLearnerConsentRoutes } from "./routes/whole-learner-consents.js";
import { registerComplianceRoutes } from "./routes/compliance.js";
import { registerFamilyCalendarTutorsRoutes } from "./routes/family-calendar-tutors.js";
import { registerAivoContextRoutes } from "./routes/aivo-context.js";
import { registerAccessGrantRoutes } from "./routes/access-grants.js";
import { registerContinuityRoutes } from "./routes/continuity.js";
import { registerBrainApprovalRoutes } from "./routes/brain-approval.js";
import { registerBrainCorrectionRoutes } from "./routes/brain-corrections.js";
import { registerGuardianAndPinHelpRoutes } from "./routes/guardian-and-pin-help.js";
import { registerInternalGuardianRoutes } from "./routes/internal-guardians.js";
import { registerInternalCurriculumMaterialRoutes } from "./routes/internal-curriculum-material.js";
import { registerWeeklyHighlightsRoutes } from "./routes/weekly-highlights.js";
import { registerWebHandoffRoutes } from "./routes/web-handoffs.js";
import { registerTestHelperRoutes } from "./routes/test-helpers.js";
import { assertRealtimeBusReady } from "./realtime/bus.js";
import { familyRouteLog } from "./lib/route-log.js";

const logger = createLogger("family-svc");
const PORT = parseInt(process.env.PORT || process.env.FAMILY_PORT || "3007", 10);

export async function buildApp() {
  await initKeys();

  const db = createDb(process.env.DATABASE_URL ?? "");

  const app = Fastify({ logger: false });

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "family-svc");

  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());

  // Global rate limit: 120 req / minute per VERIFIED principal (per socket
  // address when unauthenticated). Defends every route (including the
  // parent-dashboard "what's working", interests CRUD, and the IEP /
  // collaboration paths) against amplification by an authenticated caller,
  // without making every user behind one web pod share one bucket
  // (Mobile E2E #588/#595; see lib/rate-limit.ts). Individual routes still
  // apply tighter caps.
  await app.register(rateLimit, familyRateLimitOptions());

  await app.register(swagger, {
    openapi: {
      info: { title: "AIVO Family Service", version: "1.0.0" },
      servers: process.env.SWAGGER_SERVER_URL
        ? [{ url: process.env.SWAGGER_SERVER_URL }]
        : process.env.NODE_ENV === "production"
          ? []
          : [{ url: `http://localhost:${PORT}` }],
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      },
    },
  });
  // Swagger UI (/docs, /docs/json) is never served in production and in
  // staging only with FAMILY_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("family-svc")) {
    await app.register(swaggerUI, { routePrefix: "/docs" });
  }

  app.decorate("db", db);

  await registerHealthRoutes(app);
  await registerCollaborationRoutes(app);
  await registerLearnerTeamRoutes(app);
  await registerRecommendationRoutes(app);
  await registerIepRoutes(app);
  await registerEngagementRoutes(app);
  await registerRewardsRoutes(app);
  await registerTeacherRoutes(app);
  await registerCurriculumRequestRoutes(app);
  await registerCurriculumWorkspaceRoutes(app);
  await registerCurriculumApplicationStatusRoutes(app);
  await registerSyllabusLinkRoutes(app);
  await registerWeeklyPlanRoutes(app);
  await registerCurriculumHubRoutes(app);
  await registerHolidayPlanRoutes(app);
  await registerPlanningAssistantRoutes(app);
  await registerEducationContextRoutes(app);
  await registerTeacherGradebookRoutes(app);
  await registerTeacherQuizRoutes(app);
  await registerTherapistRoutes(app);
  await registerReportsRecsRoutes(app);
  // Parent IEP progress report bundles (monthly on Pro, weekly on Premium).
  await registerParentIepReportRoutes(app);
  await registerTransitionRoutes(app);
  await registerLanguageProfileRoutes(app);
  await registerDataExportRoutes(app);
  await registerParentDashboardRoutes(app);
  await registerObservationRoutes(app);
  await registerTaskRequestRoutes(app);
  await registerCareSupportEvidenceRoutes(app);
  await registerContentExclusionRoutes(app);
  await registerDailySheetRoutes(app);
  await registerProviderDisciplineRoutes(app);
  await registerLearnerTransitionRoutes(app);
  await registerSuggestionRoutes(app);
  await registerSpeechBuddyConsentRoutes(app);
  await registerSpeechCaptureConsentRoutes(app);
  // Internal (x-internal-key) per-tutor consent verify — tutor-svc's
  // verifyTutorConsent gate, answered from the canonical consent ledger.
  await registerTutorConsentRoutes(app);
  await registerWhatsWorkingRoutes(app);
  await registerInterestRoutes(app);
  // Learner self-service surfaces (design handoff D3/D4/D5/D6). Registered
  // beside the parent-facing routes they mirror; each one gates on the
  // LEARNER token itself rather than on a parent session.
  await registerLearnerInterestRoutes(app);
  await registerAccommodationRequestRoutes(app);
  // E5 — My learning, my voice (contract learner-voice/v1).
  await registerLearnerVoiceRoutes(app);
  await registerLearnerNotifyRoutes(app);
  await registerRecognitionRoutes(app);
  await registerRecognitionStampRoutes(app);
  await registerFamilyGoalsRoutes(app);
  await registerConsentRoutes(app);
  await registerSupportConsentRoutes(app);
  // Whole-learner (health & SEL) district policy: the parent's per-topic
  // consent (written to the canonical `consents` ledger through
  // data-governance-svc) and the PPRA inspection of instruments/materials.
  await registerWholeLearnerConsentRoutes(app);
  await registerComplianceRoutes(app);
  await registerFamilyCalendarTutorsRoutes(app);
  await registerAivoContextRoutes(app);
  await registerAccessGrantRoutes(app);
  await registerSchoolSupportRoutes(app);
  await registerAdultJourneyRoutes(app);
  await registerTeacherClassLaunchRoutes(app);
  // F2 — learner continuity (transitions, scoped record links, duplicate
  // review, account-manager recovery). Contract: feature-contracts.md § F2.
  await registerContinuityRoutes(app);
  await registerBrainApprovalRoutes(app);
  await registerBrainCorrectionRoutes(app);
  const { registerBrainLensRoutes } = await import("./routes/brain-lens.js");
  await registerBrainLensRoutes(app);
  await registerGuardianAndPinHelpRoutes(app);
  // Internal (x-internal-key) guardian roster for the web app's child-safety
  // authority checks (C09) — ids only, never a name.
  await registerInternalGuardianRoutes(app);
  await registerInternalCurriculumMaterialRoutes(app);
  await registerWeeklyHighlightsRoutes(app);
  await registerWebHandoffRoutes(app);
  await registerFamilyGovernanceRoutes(app);
  const { registerCommunityFacilitatorRoutes } = await import("./routes/community-facilitator.js");
  await registerCommunityFacilitatorRoutes(app);
  // Test-only seed helpers (no-op unless FAMILY_TEST_MODE=1 outside production).
  registerTestHelperRoutes(app);

  return app;
}

async function start() {
  // Typed env contract — throws BootEnvError (fatal) in production/staging.
  assertBootEnv(bootEnvContract);

  const app = await buildApp();
  await bootstrapOpsAlerts({ service: "family-svc", app, beforeExit: () => app.close() });

  // Routes publish to the bus lazily inside best-effort try/catch, so a broken
  // broker would otherwise go unnoticed. Resolve it once here: in production
  // this throws (and the pod crash-loops visibly) when NATS is unreachable.
  await assertRealtimeBusReady();

  // Care-team relationship outbox drain (ADR 0014 Decision 4): deliver
  // relationship.* lifecycle events to assessment-svc's internal
  // relationship-event route with service auth, bounded retry, and
  // dead-letter — fleet-safe via the shared advisory-lock scheduler (same
  // pattern as assessment-svc/learning-svc). Only started when
  // ASSESSMENT_SVC_URL is configured; rows stay durably queued otherwise.
  // MUST be wired BEFORE app.listen(): Fastify rejects addHook("onClose")
  // on a listening instance, and this block only runs where the env var is
  // set (staging/prod) — a post-listen hook here crash-loops the pod.
  if (process.env.NODE_ENV !== "test" && process.env.ASSESSMENT_SVC_URL) {
    const { drainAdaptiveOutboxOnce } = await import("@aivo/db");
    const { createDrizzleAdvisoryLock, createDrizzleLedger, startSafeCron } = await import(
      "@aivo/scheduling"
    );
    const { deliverFamilyOutboxRow } = await import("./lib/relationship-outbox.js");
    const db = (app as any).db;
    const outboxHandle = startSafeCron({
      jobName: "family-relationship-outbox-drain",
      periodMs: 60 * 1000,
      tickIntervalMs: 30 * 1000,
      lock: createDrizzleAdvisoryLock(db),
      ledger: createDrizzleLedger(db),
      log: familyRouteLog.logger as never,
      run: async () => {
        const stats = await drainAdaptiveOutboxOnce(db, {
          sourceService: "family-svc",
          log: familyRouteLog.logger,
          deliver: deliverFamilyOutboxRow,
        });
        return {
          status: stats.deadLettered > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.delivered,
          failed: stats.retried + stats.deadLettered,
        };
      },
    });
    app.addHook("onClose", async () => outboxHandle.stop());
  }

  // BX08 item 5 — holiday-plan lifecycle (propose 7 days before a school
  // break, activate per the family's holidayLearning setting, end on the
  // first school day; all in the learner's timezone). Fleet-safe via the
  // shared advisory-lock scheduler; started regardless of ASSESSMENT_SVC_URL
  // and a cheap no-op while AIVO_FEATURE_HOLIDAY_PLANS is off. Deterministic:
  // brain-svc's recommend route, never a model. Wired before listen() for
  // the same onClose reason as the outbox drain above.
  if (process.env.NODE_ENV !== "test") {
    const { createDrizzleAdvisoryLock, createDrizzleLedger, startSafeCron } = await import(
      "@aivo/scheduling"
    );
    const { runHolidayLifecycleOnce } = await import("./lib/holiday-proposer.js");
    const db = (app as any).db;
    const periodMs = Number.parseInt(process.env.HOLIDAY_LIFECYCLE_PERIOD_MS || "", 10);
    const holidayHandle = startSafeCron({
      jobName: "holiday-plan-lifecycle",
      periodMs: Number.isFinite(periodMs) && periodMs >= 60_000 ? periodMs : 60 * 60 * 1000,
      tickIntervalMs: 5 * 60 * 1000,
      lock: createDrizzleAdvisoryLock(db),
      ledger: createDrizzleLedger(db),
      log: familyRouteLog.logger as never,
      run: async () => {
        const r = await runHolidayLifecycleOnce(db, { log: familyRouteLog.logger as never });
        return {
          status: r.failures > 0 ? ("partial" as const) : ("ok" as const),
          sent: r.proposed + r.activated + r.ended,
          failed: r.failures,
        };
      },
    });
    app.addHook("onClose", async () => holidayHandle.stop());
  }

  // Parent IEP progress report bundles: one per learner per reporting period
  // (monthly on Pro, weekly on Premium under the family offer). Fleet-safe
  // via the shared advisory-lock scheduler. A cheap no-op until a learner's
  // plan resolves under an offer that schedules parent reports: with the
  // baseline offer on sale and no family-offer purchases, every learner is
  // skipped after one plan read. Idempotent on every level (unique bundle
  // per period, one delivery claim per parent and channel), so a retried or
  // overlapping pass issues and notifies nothing twice.
  if (process.env.NODE_ENV !== "test") {
    const { createDrizzleAdvisoryLock, createDrizzleLedger, startSafeCron } = await import(
      "@aivo/scheduling"
    );
    const { runParentIepReportsOnce } = await import("./lib/parent-iep-reports.js");
    const db = (app as any).db;
    const periodMs = Number.parseInt(process.env.PARENT_IEP_REPORTS_PERIOD_MS || "", 10);
    const reportsHandle = startSafeCron({
      jobName: "parent-iep-report-bundles",
      periodMs: Number.isFinite(periodMs) && periodMs >= 60_000 ? periodMs : 60 * 60 * 1000,
      tickIntervalMs: 5 * 60 * 1000,
      lock: createDrizzleAdvisoryLock(db),
      ledger: createDrizzleLedger(db),
      log: familyRouteLog.logger as never,
      run: async () => {
        const r = await runParentIepReportsOnce(db, { log: familyRouteLog.logger as never });
        return {
          status: r.failures > 0 ? ("partial" as const) : ("ok" as const),
          sent: r.notificationsCreated + r.redelivered,
          failed: r.failures,
        };
      },
    });
    app.addHook("onClose", async () => reportsHandle.stop());
  }

  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`Family service listening on port ${PORT}`);

  // Curriculum parse-job sweep (ADR 0013): the durable queue's safety net.
  // Uploads kick a parse inline, but a crashed pod / transient ai-svc outage
  // leaves pending/retry rows behind — this drain guarantees they finish (or
  // dead-letter visibly) without any external scheduler. Runs are cheap
  // no-ops when the queue is empty; jitter keeps replicas from thundering.
  const { runOneParseJob } = await import("./lib/curriculum-parse.js");
  const PARSE_SWEEP_MS = Number.parseInt(process.env.CURRICULUM_PARSE_SWEEP_MS || "30000", 10);
  const sweep = async () => {
    try {
      // Drain everything currently due, one job at a time.
      for (let i = 0; i < 20; i++) {
        const r = await runOneParseJob((app as any).db);
        if (!r.ran) break;
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "curriculum parse sweep failed");
    } finally {
      timer = setTimeout(sweep, PARSE_SWEEP_MS + Math.floor(Math.random() * 5000));
      timer.unref();
    }
  };
  let timer = setTimeout(sweep, PARSE_SWEEP_MS + Math.floor(Math.random() * 5000));
  timer.unref();

  // Curriculum drafts that remain in NEEDS_REVIEW receive one reminder at
  // 24 hours and at most two weekly reminders after that. Outbox uniqueness
  // makes concurrent replicas safe without a separate lock.
  const { sweepCurriculumReviewReminders } = await import("./lib/curriculum-notify.js");
  const REVIEW_REMINDER_SWEEP_MS = 60 * 60 * 1000;
  const reminderSweep = async () => {
    try {
      const result = await sweepCurriculumReviewReminders((app as any).db, logger);
      if (result.queued > 0) {
        logger.info({ queued: result.queued }, "curriculum review reminders queued");
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "curriculum review reminder sweep failed");
    } finally {
      reminderTimer = setTimeout(reminderSweep, REVIEW_REMINDER_SWEEP_MS + Math.floor(Math.random() * 15000));
      reminderTimer.unref();
    }
  };
  let reminderTimer = setTimeout(reminderSweep, REVIEW_REMINDER_SWEEP_MS + Math.floor(Math.random() * 15000));
  reminderTimer.unref();

  const { sweepUnitPacing } = await import("./lib/unit-pacing.js");
  const PACING_RETRY_SWEEP_MS = 60 * 1000;
  const pacingSweep = async () => {
    try {
      const result = await sweepUnitPacing((app as any).db, logger);
      if (result.retried > 0) {
        logger.info({ retried: result.retried, completed: result.completed, failed: result.failed }, "curriculum unit pacing retried");
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "curriculum unit pacing sweep failed");
    } finally {
      pacingTimer = setTimeout(pacingSweep, PACING_RETRY_SWEEP_MS + Math.floor(Math.random() * 15000));
      pacingTimer.unref();
    }
  };
  let pacingTimer = setTimeout(pacingSweep, PACING_RETRY_SWEEP_MS + Math.floor(Math.random() * 15000));
  pacingTimer.unref();

  const { sweepCurriculumSourceFallbackSignals } = await import("./lib/curriculum-source-fallback-signals.js");
  const CURRICULUM_SOURCE_SIGNAL_SWEEP_MS = 7 * 24 * 60 * 60 * 1000;
  const curriculumSourceSignalSweep = async () => {
    try {
      const result = await sweepCurriculumSourceFallbackSignals((app as any).db, {
        log: logger,
      });
      if (result.signals > 0) {
        logger.info(result, "curriculum source fallback signals swept");
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "curriculum source fallback signal sweep failed");
    } finally {
      curriculumSourceSignalTimer = setTimeout(
        curriculumSourceSignalSweep,
        CURRICULUM_SOURCE_SIGNAL_SWEEP_MS + Math.floor(Math.random() * 15 * 60 * 1000),
      );
      curriculumSourceSignalTimer.unref();
    }
  };
  let curriculumSourceSignalTimer = setTimeout(
    curriculumSourceSignalSweep,
    CURRICULUM_SOURCE_SIGNAL_SWEEP_MS + Math.floor(Math.random() * 15 * 60 * 1000),
  );
  curriculumSourceSignalTimer.unref();

  // Planning-assistant session TTL sweep (WS17): open sessions past their
  // expiry transition to terminal EXPIRED (routes already fail closed on
  // touch — this keeps the open set honest between touches). Cheap no-op
  // when nothing expired; convergent across replicas.
  const { expireStaleAssistantSessions } = await import("./lib/planning-assistant/sweeper.js");
  const ASSISTANT_SWEEP_MS = Number.parseInt(
    process.env.PLANNING_ASSISTANT_SWEEP_MS || "300000",
    10,
  );
  const assistantSweep = async () => {
    try {
      const r = await expireStaleAssistantSessions((app as any).db);
      if (r.expired > 0) {
        logger.info({ expired: r.expired, byWorkflow: r.byWorkflow }, "planning-assistant sessions expired");
      }
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "planning-assistant session sweep failed");
    } finally {
      assistantTimer = setTimeout(assistantSweep, ASSISTANT_SWEEP_MS + Math.floor(Math.random() * 15000));
      assistantTimer.unref();
    }
  };
  let assistantTimer = setTimeout(assistantSweep, ASSISTANT_SWEEP_MS + Math.floor(Math.random() * 15000));
  assistantTimer.unref();
}

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();
if (isMain) {
  start().catch((err) => {
    logger.error(err, "Failed to start family-svc");
    process.exit(1);
  });
}
