import { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import {
  composeHealth,
  pingDb,
  type HealthCheckOutcome,
} from "@aivo/observability";
import { primaryEmailProvider } from "../lib/email-dispatch.js";
import { isSendgridConfigured, pingSendgrid } from "../providers/sendgrid.js";

interface DbLike {
  execute: (query: any) => Promise<unknown>;
}

/**
 * Strict Postmark credential/readiness probe.
 *
 * The old health check used an unauthenticated HEAD request together with the
 * generic `pingHttp()` helper, which intentionally treats every response below
 * 500 as reachable. An invalid Postmark token therefore produced HTTP 401 yet
 * the deployment was still reported healthy. This probe authenticates with the
 * configured server token and requires a real 2xx response.
 */
export async function pingPostmark(
  token = process.env.POSTMARK_API_TOKEN ?? "",
  fetchImpl: typeof fetch = fetch,
): Promise<HealthCheckOutcome> {
  const started = Date.now();
  const trimmed = token.trim();
  if (!trimmed) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: "POSTMARK_API_TOKEN is not configured",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetchImpl("https://api.postmarkapp.com/server", {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-Postmark-Server-Token": trimmed,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      // Surface Postmark's own explanation (InvalidAPIKey, pending approval, …)
      // so the operator rotating the secret sees WHY inline instead of curling.
      let providerMessage = "";
      try {
        const body = (await response.json()) as { Message?: string } | null;
        if (body?.Message) providerMessage = ` — ${body.Message}`;
      } catch {
        // no JSON body — status alone will have to do
      }
      const sandboxHint =
        trimmed.toUpperCase() === "POSTMARK_API_TEST"
          ? " (POSTMARK_API_TEST is the sandbox token: it cannot pass this credential probe and never delivers real mail — configure a real Server API token)"
          : "";
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: `Postmark credential probe returned HTTP ${response.status}${providerMessage}${sandboxHint}`,
      };
    }
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Verify that the durable delivery rail is enabled and its table is queryable.
 * A live process with the worker disabled can enqueue mail forever while every
 * shallow Kubernetes probe stays green, so this state is explicitly degraded.
 */
export async function pingEmailOutbox(
  db: DbLike,
  env: NodeJS.ProcessEnv = process.env,
): Promise<HealthCheckOutcome> {
  const started = Date.now();
  if (env.EMAIL_OUTBOX_WORKER_DISABLED === "1") {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: "EMAIL_OUTBOX_WORKER_DISABLED=1; queued mail cannot drain",
    };
  }
  if (env.EMAIL_OUTBOX_DISABLED === "1") {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: "EMAIL_OUTBOX_DISABLED=1; durable transactional delivery is bypassed",
    };
  }

  try {
    // This checks the migration/table contract, not just generic DB reachability.
    await db.execute(sql`SELECT 1 FROM email_outbox LIMIT 1`);
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * comms-svc health endpoints.
 *
 * `/health` + `/healthz` are SHALLOW liveness probes: a dependency-free 200
 * that reports only that the process is up. The shared Helm chart points the
 * k8s liveness/readiness/startup probes at `/health`, so it must NOT depend on
 * a third party — a Postmark blip must not evict every replica simultaneously.
 *
 * `/api/comms/health` is the deployment/operations readiness contract. It
 * verifies Postgres, the email_outbox table + worker posture, and authenticated
 * credentials for every RELEVANT email provider, and returns 503 when the
 * transactional rail is degraded. A provider is relevant when its credential
 * is configured or it is the declared EMAIL_PROVIDER_PRIMARY — so an
 * environment that intentionally runs SendGrid-only is not permanently
 * "degraded" over the absent Postmark token, and vice versa, while a
 * configured-but-broken credential on either provider still fails loudly.
 */
// N-10a: the running build (docker/Dockerfile.service bakes GIT_SHA from GIT_COMMIT),
// compared by scripts/e2e/staging-release-verify.mjs against the candidate commit.
export function buildSha(): string | null {
  return process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null;
}

export function registerHealthRoutes(app: FastifyInstance, db: DbLike) {
  const liveness = async (_req: any, reply: any) => {
    reply.code(200).send({ status: "healthy", service: "comms-svc", sha: buildSha() });
  };
  app.get("/health", liveness);
  app.get("/healthz", liveness);

  const readiness = async (_req: any, reply: any) => {
    const primary = primaryEmailProvider();
    const postmarkRelevant =
      !!(process.env.POSTMARK_API_TOKEN ?? "").trim() || primary === "postmark";
    const sendgridRelevant = isSendgridConfigured() || primary === "sendgrid";
    const result = await composeHealth({
      service: "comms-svc",
      db: () => pingDb(db),
      downstream: {
        emailOutbox: () => pingEmailOutbox(db),
        ...(postmarkRelevant ? { postmark: () => pingPostmark() } : {}),
        ...(sendgridRelevant ? { sendgrid: () => pingSendgrid() } : {}),
      },
    });
    reply.code(result.status === "healthy" ? 200 : 503).send({ ...result, sha: buildSha() });
  };
  app.get("/api/comms/health", readiness);
}
