import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { registerRecommendationRoutes, defaultStore } from "./routes/recommendations.js";
import { registerCandidateRoutes } from "./routes/candidates.js";
import { registerProposeRoute } from "./routes/propose.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { DrizzleRecommendationStore } from "./services/drizzle-recommendation-store.js";
import { ProfileStore, type RecommendationStore } from "./services/recommendation-store.js";
import { createObservationConsumer } from "./services/observation-consumer.js";
import { getRealtimeBus } from "./realtime/bus.js";

const logger = createLogger("recommendation-svc");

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
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "recommendation-svc");
  // Fail-closed CORS (shared policy): explicit CORS_ORIGINS allowlist wins;
  // dev reflects for local tooling; production/staging falls back to APP_URL
  // or serves no cross-origin access at all. Never `origin: true` in prod.
  const corsPolicy = resolveCorsOrigins();
  await app.register(cors, { origin: corsPolicy.origin, credentials: true });
  logger.info({ source: corsPolicy.source }, "CORS origin policy resolved");
  registerEnterpriseHealth(app, "recommendation-svc");
  if (!options.skipAuth) {
    // Service-to-service callers (the web-v2 BFF) present the shared
    // INTERNAL_SERVICE_TOKEN as the bearer; real user JWTs still verify via
    // @aivo/security. Mirrors assessment-svc's x-service-token bypass —
    // recommendation-svc keeps the parent-role policy checks in the routes
    // (actorRole) and the BFF enforces session + learner scope upstream.
    const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
    registerEnterpriseAuthHook(app, {
      sourceService: "recommendation-svc",
      ...(internalToken
        ? {
            verify: async (token: string) => {
              if (token === internalToken) {
                return { sub: "service:internal", role: "platform_admin" };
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
    // The db handle enables durable effect writes (learners / brain_states /
    // learner_profiles) when a recommendation is approved.
    registerRecommendationRoutes(app, { store, profiles, db });
    registerCandidateRoutes(app, { store, db });
    registerProposeRoute(app, { store, db });
  } else {
    // Shared in-memory default (also used by the test seed/clear helpers).
    registerRecommendationRoutes(app);
    registerCandidateRoutes(app);
    registerProposeRoute(app);
  }
  registerInternalReportsRoutes(app, db ?? null);

  // Caregiver feedback loop (Sprint 5, G1/G2): consume
  // `caregiver.observation.created` from the realtime bus, derive
  // parent-approval recommendations, and persist them into the same store
  // the routes serve. Never applies effects — parent approval is required.
  const effectiveStore: RecommendationStore = store ?? defaultStore;
  const consumer = createObservationConsumer({
    onRecommendations: async (_learnerId, recommendations) => {
      for (const rec of recommendations) {
        try {
          await effectiveStore.create(rec);
        } catch (err) {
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

  return app;
}
