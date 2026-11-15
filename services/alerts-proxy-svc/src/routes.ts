/**
 * alerts-proxy-svc routes (Sprint 8): SLOs, error budgets, observation
 * ingest, alert intake with dedupe + auto-incident, and per-tenant health
 * aggregation.
 *
 * SLO/budget/tenant-health/observation routes are backed by the Postgres
 * repository (src/slo/repository.ts) — there is NO in-memory fallback. When
 * the database handle is absent they fail closed with
 * 503 { error: "persistence unavailable" } so production/staging can never
 * silently degrade to process-local state.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { FastifyInstance, FastifyReply } from "fastify";
import {
  computeErrorBudget,
  burnRate,
  timeToExhaustionHours,
  shouldPageOnBurn,
  type SloDefinition,
} from "./slo/slo-math.js";
import {
  createSlo,
  listSlos,
  observedFor,
  recordObservation,
  updateSlo,
  OptimisticLockError,
  type DrizzleDb,
} from "./slo/repository.js";
import {
  AlertDeduper,
  fingerprintOf,
  severityFromAlert,
  tenantFromAlert,
  type PromAlert,
} from "./slo/dedupe.js";
import { requireServiceToken } from "./service-token.js";

export interface AlertRouteDeps {
  /** Injectable fetch for the auto-incident call (tests). */
  fetchImpl?: typeof fetch;
  /** status-page-svc base URL for auto-incident creation. */
  statusPageUrl?: string;
  /** Shared deduper (so tests can inspect it); defaults to a 5m window. */
  deduper?: AlertDeduper;
}

const BURN_PAGE_THRESHOLD = 2; // page when burning ≥2x budget

/** Fail closed when the database is unavailable — no in-memory fallback. */
function persistenceUnavailable(reply: FastifyReply) {
  return reply.code(503).send({ error: "persistence unavailable" });
}

export function registerSloRoutes(app: FastifyInstance, db: DrizzleDb | null): void {
  const base = "/api/alerts/slos";

  app.get(base, async (_request, reply) => {
    if (!db) return persistenceUnavailable(reply);
    return { slos: await listSlos(db) };
  });

  app.post<{ Body: Partial<SloDefinition> }>(base, async (request, reply) => {
    if (!db) return persistenceUnavailable(reply);
    const b = request.body ?? {};
    if (!b.service || b.target === undefined || !b.name) {
      return reply.code(400).send({ error: "service, name, target are required" });
    }
    if (b.target <= 0 || b.target >= 1) {
      return reply.code(400).send({ error: "target must be a fraction in (0,1)" });
    }
    const slo = await createSlo(db, {
      id: b.id,
      service: b.service,
      tenantId: b.tenantId ?? null,
      name: b.name,
      target: b.target,
      windowDays: b.windowDays,
      indicatorQuery: b.indicatorQuery,
    });
    return reply.code(201).send({ slo });
  });

  app.put<{ Params: { id: string }; Body: Partial<SloDefinition> & { version?: number } }>(
    `${base}/:id`,
    async (request, reply) => {
      if (!db) return persistenceUnavailable(reply);
      const b = request.body ?? {};
      if (b.target !== undefined && (b.target <= 0 || b.target >= 1)) {
        return reply.code(400).send({ error: "target must be a fraction in (0,1)" });
      }
      // Optimistic concurrency: version from If-Match header or body.version;
      // omitted → last-write-wins against the version read in the update tx.
      const ifMatch = request.headers["if-match"];
      const headerVersion =
        typeof ifMatch === "string" && ifMatch.trim() !== ""
          ? Number.parseInt(ifMatch.replace(/"/g, ""), 10)
          : undefined;
      const expectedVersion =
        headerVersion !== undefined && Number.isFinite(headerVersion)
          ? headerVersion
          : typeof b.version === "number"
            ? b.version
            : undefined;
      try {
        const slo = await updateSlo(
          db,
          request.params.id,
          {
            name: b.name,
            target: b.target,
            windowDays: b.windowDays,
            indicatorQuery: b.indicatorQuery,
            tenantId: b.tenantId,
          },
          expectedVersion,
        );
        if (!slo) return reply.code(404).send({ error: "SLO not found" });
        return { slo };
      } catch (err) {
        if (err instanceof OptimisticLockError) {
          return reply.code(409).send({ error: "CONFLICT", message: err.message });
        }
        throw err;
      }
    },
  );
}

export function registerObservationRoutes(app: FastifyInstance, db: DrizzleDb | null): void {
  // Internal ingest: services (or the metrics scraper) report good/bad event
  // deltas. Same x-service-token contract as POST /api/alerts/page.
  app.post<{
    Body: {
      service?: unknown;
      tenantId?: unknown;
      goodDelta?: unknown;
      badDelta?: unknown;
      source?: unknown;
    };
  }>("/api/alerts/observations", async (request, reply) => {
    if (!requireServiceToken(request)) {
      return reply.code(401).send({ error: "service token required" });
    }
    if (!db) return persistenceUnavailable(reply);
    const b = request.body ?? {};
    const goodDelta = b.goodDelta === undefined ? 0 : b.goodDelta;
    const badDelta = b.badDelta === undefined ? 0 : b.badDelta;
    if (typeof b.service !== "string" || b.service === "") {
      return reply.code(400).send({ error: "service is required" });
    }
    if (b.tenantId !== undefined && b.tenantId !== null && typeof b.tenantId !== "string") {
      return reply.code(400).send({ error: "tenantId must be a string when present" });
    }
    if (
      typeof goodDelta !== "number" ||
      typeof badDelta !== "number" ||
      !Number.isSafeInteger(goodDelta) ||
      !Number.isSafeInteger(badDelta) ||
      goodDelta < 0 ||
      badDelta < 0 ||
      (goodDelta === 0 && badDelta === 0)
    ) {
      return reply
        .code(400)
        .send({ error: "goodDelta and badDelta must be non-negative integers (not both 0)" });
    }
    const window = await recordObservation(db, {
      service: b.service,
      tenantId: (b.tenantId as string | null | undefined) ?? null,
      goodDelta,
      badDelta,
      source: typeof b.source === "string" && b.source !== "" ? b.source : "ingest",
    });
    return reply.code(202).send({ window });
  });
}

export function registerBudgetRoutes(app: FastifyInstance, db: DrizzleDb | null): void {
  // GET /api/alerts/budget?service=...&tenantId=...
  app.get<{ Querystring: { service?: string; tenantId?: string; sloId?: string } }>(
    "/api/alerts/budget",
    async (request, reply) => {
      if (!db) return persistenceUnavailable(reply);
      const { service, tenantId, sloId: id } = request.query;

      const slos = (await listSlos(db)).filter((s) => {
        if (id) return s.id === id;
        if (service && s.service !== service) return false;
        return true;
      });
      if (slos.length === 0) return reply.code(404).send({ error: "No matching SLO" });

      const budgets = await Promise.all(
        slos.map(async (slo) => {
          const obs = await observedFor(db, slo.service, tenantId ?? slo.tenantId);
          const budget = computeErrorBudget({
            target: slo.target,
            goodEvents: obs.goodEvents,
            badEvents: obs.badEvents,
          });
          const observedBadRate =
            budget.totalEvents === 0 ? 0 : obs.badEvents / budget.totalEvents;
          const burn = burnRate(slo.target, observedBadRate);
          return {
            sloId: slo.id,
            service: slo.service,
            tenantId: tenantId ?? slo.tenantId,
            target: slo.target,
            windowDays: slo.windowDays,
            ...budget,
            burnRate: burn,
            hoursToExhaustion: timeToExhaustionHours(slo.windowDays, burn),
            pageRecommended: shouldPageOnBurn({
              fastWindowBurn: burn,
              slowWindowBurn: burn,
              threshold: BURN_PAGE_THRESHOLD,
            }),
          };
        }),
      );

      return { budgets };
    },
  );
}

export function registerAlertIntakeRoutes(app: FastifyInstance, deps: AlertRouteDeps = {}): void {
  const deduper = deps.deduper ?? new AlertDeduper();
  const doFetch = deps.fetchImpl ?? fetch;
  const statusPageUrl = (
    deps.statusPageUrl ??
    process.env.STATUS_PAGE_SVC_URL ??
    "http://localhost:3014"
  ).replace(/\/+$/, "");

  // Prometheus / Alertmanager webhook intake.
  app.post<{ Body: { alerts?: PromAlert[] } }>("/api/alerts/webhook", async (request, reply) => {
    const alerts = request.body?.alerts ?? [];
    if (!Array.isArray(alerts)) {
      return reply.code(400).send({ error: "alerts array required" });
    }
    const routed: Array<Record<string, unknown>> = [];
    const suppressed: string[] = [];

    for (const alert of alerts) {
      if (!alert || typeof alert !== "object" || !alert.labels) continue;
      const fp = fingerprintOf(alert);
      if (!deduper.accept(alert)) {
        suppressed.push(fp);
        continue;
      }
      const severity = severityFromAlert(alert);
      const tenantId = tenantFromAlert(alert);
      const decision: Record<string, unknown> = {
        fingerprint: fp,
        severity,
        tenantId,
        status: alert.status,
        alertname: alert.labels.alertname ?? "unknown",
      };

      // Critical firing alerts auto-open a status-page incident so the
      // public page reflects the outage within seconds.
      if (severity === "critical" && alert.status === "firing") {
        decision.autoIncident = await openAutoIncident(doFetch, statusPageUrl, alert, tenantId);
      }
      routed.push(decision);
    }

    return {
      received: alerts.length,
      routed: routed.length,
      suppressed: suppressed.length,
      decisions: routed,
    };
  });
}

async function openAutoIncident(
  doFetch: typeof fetch,
  statusPageUrl: string,
  alert: PromAlert,
  tenantId: string | null,
): Promise<{ created: boolean; incidentId?: string; error?: string }> {
  try {
    const res = await doFetch(`${statusPageUrl}/api/statuspage/incidents`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Service-to-service: present platform role so RBAC permits the write.
        "x-actor-role": "platform_admin",
        "x-service-token": internalSenderSecret("INTERNAL_SERVICE_TOKEN"),
      },
      body: JSON.stringify({
        title: alert.annotations?.summary ?? alert.labels.alertname ?? "Automated incident",
        impact: "critical",
        affectedComponentIds: alert.labels.component ? [alert.labels.component] : [],
        affectedTenants: tenantId ? [tenantId] : [],
        message: alert.annotations?.description ?? "Auto-opened from Alertmanager.",
      }),
    });
    if (!res.ok) return { created: false, error: `status ${res.status}` };
    const body = (await res.json()) as { incident?: { id: string } };
    return { created: true, incidentId: body.incident?.id };
  } catch (err) {
    return { created: false, error: (err as Error).message };
  }
}

export function registerTenantHealthRoutes(app: FastifyInstance, db: DrizzleDb | null): void {
  // GET /api/alerts/health-tenant?tenantId=... aggregates per-tenant signals.
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/alerts/health-tenant",
    async (request, reply) => {
      if (!db) return persistenceUnavailable(reply);
      const tenantId = request.query.tenantId ?? null;
      const slos = await listSlos(db);
      const signals = await Promise.all(
        slos.map(async (slo) => {
          const obs = await observedFor(db, slo.service, tenantId);
          const budget = computeErrorBudget({
            target: slo.target,
            goodEvents: obs.goodEvents,
            badEvents: obs.badEvents,
          });
          const meeting = budget.observedSli >= slo.target;
          return {
            service: slo.service,
            slo: slo.name,
            observedSli: budget.observedSli,
            target: slo.target,
            budgetRemaining: budget.remaining,
            status: meeting ? "healthy" : budget.remaining > 0 ? "at_risk" : "breaching",
          };
        }),
      );
      const worst = signals.some((s) => s.status === "breaching")
        ? "breaching"
        : signals.some((s) => s.status === "at_risk")
          ? "at_risk"
          : "healthy";
      return { tenantId, overall: worst, signals, checkedAt: new Date().toISOString() };
    },
  );
}
