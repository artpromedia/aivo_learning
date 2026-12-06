import { subjectFor, type EventName } from "@aivo/events";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions, matchesLegacyInternalSecret, resolveServiceIdentity } from "@aivo/security";
import { DEFAULT_PUBLIC_PATHS, registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { adaptiveOutboxBacklog, createDb, drainAdaptiveOutboxOnce } from "@aivo/db";
import {
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  startSafeCron,
} from "@aivo/scheduling";
import { registerRecommendationRoutes, defaultStore } from "./routes/recommendations.js";
import { registerFamilyRecommendationErasure } from "./routes/governance.js";
import { registerCandidateRoutes } from "./routes/candidates.js";
import { registerProposeRoute } from "./routes/propose.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { registerInternalEvidenceCorrectionRoutes } from "./routes/internal-evidence-corrections.js";
import { registerInternalRebaselineRoutes } from "./routes/internal-rebaseline-requests.js";
import { registerInternalPlacementConsentRoutes } from "./routes/internal-placement-consent.js";
import { registerInternalTransferTrialRoutes } from "./routes/internal-transfer-trials.js";
import { registerSupportCaseRoutes, type SupportCaseRouteDeps } from "./routes/support-cases.js";
import { runSupportCaseSweepOnce } from "./services/support-cases/sweep.js";
import { DrizzleRecommendationStore } from "./services/drizzle-recommendation-store.js";
import { ProfileStore, type RecommendationStore } from "./services/recommendation-store.js";
import { createObservationConsumer } from "./services/observation-consumer.js";
import { dedupeAgainstPending } from "./services/progression-candidates.js";
import { loadTenantEnrollmentFromDb } from "./services/difficulty-approvers.js";
import { notifyCareTeamOfPending } from "./services/recommendation-notifier.js";
import { retryFailedNotificationDeliveriesOnce } from "./services/notification-retry.js";
import { sendPlacementConsentRemindersOnce } from "./services/placement-consent-reminders.js";
import { sweepProgressionRecommendations } from "./services/progression-sweep.js";
import { evaluateLearner, registerMainBrainMonitor } from "./services/main-brain-monitor.js";
import { deliverBrainCommandRow, finalizeDeadLetteredBrainCommands } from "./services/brain-command-delivery.js";
import { getRealtimeBus } from "./realtime/bus.js";
import { recommendationRouteLog } from "./lib/route-log.js";

const logger = createLogger("recommendation-svc");
const SERVICE_NAME = "recommendation-svc";

export interface BuildAppOptions {
  skipAuth?: boolean;
  supportCaseResolveAccess?: SupportCaseRouteDeps["resolveAccess"];
  /** Inject a store (tests). Defaults to Postgres when DATABASE_URL is set,
   *  else the in-memory default shared by the route modules. */
  store?: RecommendationStore;
  /**
   * Force the in-memory route defaults even when DATABASE_URL is set (tests
   * that stage state on the shared in-memory store). Mirrors the explicit
   * `db: null` opt-out in reports-svc / alerts-proxy-svc.
   */
  inMemory?: boolean;
  /** Disable background jobs (outbox drain, monitor) — tests. */
  skipJobs?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, SERVICE_NAME);
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  registerEnterpriseHealth(app, SERVICE_NAME);
  if (!options.skipAuth) {
    // Internal callers present x-service-token headers, which the shared
    // hook resolves to a first-class SERVICE identity via
    // @aivo/security.resolveServiceIdentity. The legacy path — the shared
    // secret as a Bearer — ALSO resolves to "service", never
    // platform_admin: internal service identity must not carry human
    // platform-admin authority.
    const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
    registerEnterpriseAuthHook(app, {
      sourceService: SERVICE_NAME,
      skipPaths: [...DEFAULT_PUBLIC_PATHS, "/__governance/erase"],
      resolveService: (headers) =>
        resolveServiceIdentity(headers, { audience: SERVICE_NAME }),
      ...(internalToken
        ? {
            verify: async (token: string) => {
              if (matchesLegacyInternalSecret(token, internalToken)) {
                return { sub: "service:internal", role: "service" };
              }
              try {
                const { verifyJWT } = await import("@aivo/security");
                return (await verifyJWT(token)) as Record<string, unknown>;
              } catch {
                return null;
              }
            },
          }
        : {}),
    });
  }

  // Persistence: use Postgres when DATABASE_URL is set so recommendation
  // records survive restarts and are shared across replicas. The in-memory
  // default (shared by both route modules) is dev/test-only and refused in
  // production.
  const databaseUrl = options.inMemory ? undefined : process.env.DATABASE_URL;
  if (!options.store && !databaseUrl && process.env.NODE_ENV === "production") {
    throw new Error(
      "recommendation-svc: DATABASE_URL must be set in production. The in-memory " +
        "store is development-only (recommendations are lost on restart and not " +
        "shared across replicas).",
    );
  }
  const db = databaseUrl ? createDb(databaseUrl) : undefined;
  registerFamilyRecommendationErasure(app, db);
  const store: RecommendationStore | undefined =
    options.store ?? (db ? new DrizzleRecommendationStore(db) : undefined);

  if (store) {
    const profiles = new ProfileStore();
    registerRecommendationRoutes(app, {
      store,
      profiles,
      db,
      // WS1.6 (D3): every delivery-level decision resolves its approvers from
      // the tenant's enrollment, not only D2 placement consent.
      ...(db ? { loadTenantEnrollment: (tenantId: string) => loadTenantEnrollmentFromDb(db, tenantId) } : {}),
    });
    registerCandidateRoutes(app, {
      store,
      db,
      ...(db
        ? {
            evaluateLearner: (learnerId: string) =>
              evaluateLearner(db, store, recommendationRouteLog.logger, learnerId),
          }
        : {}),
    });
    registerProposeRoute(app, { store, db });
  } else {
    registerRecommendationRoutes(app);
    registerCandidateRoutes(app);
    registerProposeRoute(app);
  }
  registerInternalReportsRoutes(app, db ?? null);
  // F1 — owner-side supersede after evidence corrections (docs/product-success/feature-contracts.md#f1).
  registerInternalEvidenceCorrectionRoutes(app, db ?? null);
  registerInternalRebaselineRoutes(app, db ?? null);
  registerInternalPlacementConsentRoutes(app, db ?? null);
  registerInternalTransferTrialRoutes(app, db ?? null);
  // F5 — human case resolution (docs/product-success/feature-contracts.md#f5):
  // Drizzle store + canonical learner-access resolver over the same db; the
  // in-memory store only without DATABASE_URL (dev/tests).
  registerSupportCaseRoutes(app, {
    ...(db ? { db } : {}),
    ...(options.supportCaseResolveAccess ? { resolveAccess: options.supportCaseResolveAccess } : {}),
    ...(store ? { recommendationStore: store } : {}),
  });

  // Care-team observation loop: durable corroboration windows in Postgres
  // (observation_corroborations), cross-replica dedup via the store's
  // open-state dedup, parent approval always required downstream.
  const effectiveStore: RecommendationStore = store ?? defaultStore;
  const consumer = createObservationConsumer({
    db,
    log: recommendationRouteLog.logger,
    onRecommendations: async (learnerId, recommendations) => {
      const existing = await effectiveStore.listByLearner(learnerId);
      const fresh = dedupeAgainstPending(recommendations, existing);
      for (const rec of fresh) {
        let created;
        try {
          created = await effectiveStore.create(rec);
        } catch (err) {
          // Unique-index races across replicas surface here — that IS the
          // dedup working (the replica that won the insert notifies);
          // anything else is logged for the retry sweep.
          recommendationRouteLog.logger.warn({ err }, "failed to persist observation-derived recommendation");
          continue;
        }
        // Same care-team fan-out as every other creation path (monitor,
        // /candidates, /propose, rebaseline): durable notification_tasks
        // rows deduped per recipient × recommendation × kind, parent
        // delivery via comms-svc (which owns the 24h digest). Only the
        // replica that persisted the row notifies, and a redelivered
        // observation is filtered by dedupeAgainstPending above, so
        // redelivery never double-notifies. Never throws.
        if (db) {
          await notifyCareTeamOfPending(db, recommendationRouteLog.logger, {
            learnerId,
            recommendations: [created],
          });
        }
      }
    },
  });
  const bus = await getRealtimeBus();
  const unsubscribe = await consumer.start(bus);
  app.addHook("onClose", async () => {
    await unsubscribe();
  });

  // Background jobs (fleet-safe): outbox drain + the Main Brain monitor.
  if (db && !options.skipJobs) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dbAny = db as any;
    const lock = createDrizzleAdvisoryLock(dbAny);
    const ledger = createDrizzleLedger(dbAny);
    const outboxHandle = startSafeCron({
      jobName: "recommendation-outbox-drain",
      periodMs: 60 * 1000,
      tickIntervalMs: 30 * 1000,
      lock,
      ledger,
      log: logger,
      run: async () => {
        const stats = await drainAdaptiveOutboxOnce(db, {
          sourceService: SERVICE_NAME,
          log: recommendationRouteLog.logger,
          deliver: async (row: {
            eventType: string;
            payload: Record<string, unknown>;
            audience: string;
            targetPath: string | null;
            tenantId: string | null;
            correlationId: string | null;
            causationId: string | null;
            idempotencyKey: string;
          }) => {
            // CC-08: owner commands (brain-svc inbox) are authenticated
            // internal HTTP calls with response inspection — 5xx/network
            // retry; an owner refusal (422) also retries on the bounded
            // schedule and marks the recommendation failed immediately.
            if (row.audience === "brain-svc") {
              return deliverBrainCommandRow(row, {
                db,
                log: recommendationRouteLog.logger,
                baseUrl: process.env.BRAIN_SVC_URL,
              });
            }
            // BX04: learner.level_up / learner.caught_up land on
            // engagement-svc's internal intake (idempotent per badge
            // identity) — authenticated internal call, retry on 5xx/network.
            if (row.audience === "engagement-svc" && row.targetPath) {
              const { callInternalService } = await import("@aivo/security");
              const result = await callInternalService({
                serviceName: SERVICE_NAME,
                audience: "engagement-svc",
                url: `${process.env.ENGAGEMENT_SVC_URL ?? "http://localhost:3008"}${row.targetPath}`,
                tenantId: row.tenantId ?? undefined,
                correlationId: row.correlationId ?? undefined,
                causationId: row.causationId ?? undefined,
                idempotencyKey: row.idempotencyKey,
                body: row.payload,
              });
              return result.ok
                ? { ok: true as const }
                : { ok: false as const, error: result.error, retryable: result.retryable };
            }
            // recommendation-svc's own events fan out on the realtime bus;
            // the outbox row is the durable record and the bus is the
            // notification channel, so a bus hiccup retries from the row.
            try {
              // GL-X-2: the subject rule lives in @aivo/events, not in a
              // template literal here — services cannot drift from it.
              await bus.publish(subjectFor(row.eventType as EventName), row.payload);
              return { ok: true as const };
            } catch (err) {
              return {
                ok: false as const,
                error: err instanceof Error ? err.message : String(err),
                retryable: true,
              };
            }
          },
        });
        const finalized = await finalizeDeadLetteredBrainCommands(db, recommendationRouteLog.logger);
        return {
          status: stats.deadLettered > 0 || finalized > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.delivered,
          failed: stats.retried + stats.deadLettered,
        };
      },
    });
    const stopMonitor = registerMainBrainMonitor({
      db,
      store: effectiveStore,
      logger: logger as never,
    });
    // F5 — case sweep (overdue acknowledgements → escalation route; owner on
    // leave / access revoked → backup or reviewer_unavailable; outcome checks
    // due). Fleet-safe like the monitor: advisory lock + run ledger.
    const supportCaseSweep = startSafeCron({
      jobName: "support-case-sweep",
      periodMs: 15 * 60 * 1000,
      tickIntervalMs: 5 * 60 * 1000,
      lock,
      ledger,
      log: logger,
      run: async () => {
        const result = await runSupportCaseSweepOnce(db, new Date(), recommendationRouteLog.logger);
        return {
          status: "ok" as const,
          sent: result.escalated + result.reviewerUnavailable + result.outcomeChecksDue + result.reassigned,
          failed: 0,
        };
      },
    });
    // D13b — bounded retry of failed parent notification deliveries
    // (comms-svc recommendation-pending). Fleet-safe like the outbox drain:
    // advisory lock + run ledger, so one replica sweeps at a time. Backoff,
    // attempt cap, "still pending" and the <24h window (inside comms'
    // digest, so a retry never double-sends) live in notification-retry.ts.
    const notifyRetrySweep = startSafeCron({
      jobName: "recommendation-notify-retry",
      periodMs: 5 * 60 * 1000,
      tickIntervalMs: 60 * 1000,
      lock,
      ledger,
      log: logger,
      run: async () => {
        const result = await retryFailedNotificationDeliveriesOnce(db, recommendationRouteLog.logger);
        return {
          status: result.exhausted > 0 ? ("partial" as const) : ("ok" as const),
          sent: result.delivered,
          failed: result.failed,
        };
      },
    });
    // E2E-11 / LJ-D1 — a placement card no parent has answered: reminders to
    // the parents at 24 h and 72 h, and an escalation notice to the other
    // adults on the card at 72 h. Fleet-safe like the sweeps above. The pass
    // never decides a recommendation: an unanswered card stays PENDING and
    // the served level stays where it is (placement-consent-reminders.ts).
    const placementReminderSweep = startSafeCron({
      jobName: "recommendation-placement-consent-reminders",
      periodMs: 30 * 60 * 1000,
      tickIntervalMs: 5 * 60 * 1000,
      lock,
      ledger,
      log: logger,
      run: async () => {
        const result = await sendPlacementConsentRemindersOnce(db, recommendationRouteLog.logger);
        return {
          status: result.failed > 0 ? ("partial" as const) : ("ok" as const),
          sent: result.reminded + result.escalated,
          failed: result.failed,
        };
      },
    });
    const progressionSweep = startSafeCron({
      jobName: "recommendation-progression-lifecycle",
      periodMs: 30 * 60 * 1000,
      tickIntervalMs: 5 * 60 * 1000,
      lock,
      ledger,
      log: logger,
      run: async () => {
        const result = await sweepProgressionRecommendations(db, recommendationRouteLog.logger);
        return {
          status: result.failed > 0 ? ("partial" as const) : ("ok" as const),
          sent: result.reminded + result.expired,
          failed: result.failed,
        };
      },
    });
    app.addHook("onClose", async () => {
      outboxHandle.stop();
      stopMonitor();
      supportCaseSweep.stop();
      notifyRetrySweep.stop();
      placementReminderSweep.stop();
      progressionSweep.stop();
    });
    // Readiness surface: outbox backlog (degraded renders as delayed —
    // never as zero progress).
    app.get("/internal/outbox-backlog", async () => {
      return adaptiveOutboxBacklog(db, SERVICE_NAME);
    });
  }

  return app;
}
