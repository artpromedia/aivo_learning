import { subjectFor, type EventName } from "@aivo/events";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions, resolveServiceIdentity } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { adaptiveOutboxBacklog, createDb, drainAdaptiveOutboxOnce } from "@aivo/db";
import {
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  startSafeCron,
} from "@aivo/scheduling";
import { registerRecommendationRoutes, defaultStore } from "./routes/recommendations.js";
import { registerCandidateRoutes } from "./routes/candidates.js";
import { registerProposeRoute } from "./routes/propose.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { registerInternalEvidenceCorrectionRoutes } from "./routes/internal-evidence-corrections.js";
import { DrizzleRecommendationStore } from "./services/drizzle-recommendation-store.js";
import { ProfileStore, type RecommendationStore } from "./services/recommendation-store.js";
import { createObservationConsumer } from "./services/observation-consumer.js";
import { dedupeAgainstPending } from "./services/progression-candidates.js";
import { evaluateLearner, registerMainBrainMonitor } from "./services/main-brain-monitor.js";
import { deliverBrainCommandRow } from "./services/brain-command-delivery.js";
import { getRealtimeBus } from "./realtime/bus.js";

const logger = createLogger("recommendation-svc");
const SERVICE_NAME = "recommendation-svc";

export interface BuildAppOptions {
  skipAuth?: boolean;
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
      resolveService: (headers) =>
        resolveServiceIdentity(headers, { audience: SERVICE_NAME }),
      ...(internalToken
        ? {
            verify: async (token: string) => {
              if (token === internalToken) {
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
  const store: RecommendationStore | undefined =
    options.store ?? (db ? new DrizzleRecommendationStore(db) : undefined);

  if (store) {
    const profiles = new ProfileStore();
    registerRecommendationRoutes(app, { store, profiles, db });
    registerCandidateRoutes(app, {
      store,
      db,
      ...(db
        ? {
            evaluateLearner: (learnerId: string) =>
              evaluateLearner(db, store, app.log, learnerId),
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

  // Care-team observation loop: durable corroboration windows in Postgres
  // (observation_corroborations), cross-replica dedup via the store's
  // open-state dedup, parent approval always required downstream.
  const effectiveStore: RecommendationStore = store ?? defaultStore;
  const consumer = createObservationConsumer({
    db,
    log: app.log,
    onRecommendations: async (learnerId, recommendations) => {
      const existing = await effectiveStore.listByLearner(learnerId);
      const fresh = dedupeAgainstPending(recommendations, existing);
      for (const rec of fresh) {
        try {
          await effectiveStore.create(rec);
        } catch (err) {
          // Unique-index races across replicas surface here — that IS the
          // dedup working; anything else is logged for the retry sweep.
          app.log.warn({ err }, "failed to persist observation-derived recommendation");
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
          log: app.log,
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
            // retry, an owner refusal (422) dead-letters AND is written back
            // onto the recommendation's receipt (never a green receipt for
            // an effect that did not land). See brain-command-delivery.ts.
            if (row.audience === "brain-svc") {
              return deliverBrainCommandRow(row, {
                db,
                log: app.log,
                baseUrl: process.env.BRAIN_SVC_URL,
              });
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
        return {
          status: stats.deadLettered > 0 ? ("partial" as const) : ("ok" as const),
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
    app.addHook("onClose", async () => {
      outboxHandle.stop();
      stopMonitor();
    });
    // Readiness surface: outbox backlog (degraded renders as delayed —
    // never as zero progress).
    app.get("/internal/outbox-backlog", async () => {
      return adaptiveOutboxBacklog(db, SERVICE_NAME);
    });
  }

  return app;
}
