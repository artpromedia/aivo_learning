/**
 * Feature-flag inventory + runtime overrides (web-admin migration).
 *
 *   GET   /api/admin-svc/feature-flags          — resolved inventory (env + overrides)
 *   PATCH /api/admin-svc/feature-flags/:key      — set a runtime override (high-risk)
 *
 * Environment variables remain the BASE source of truth (resolved from the
 * canonical @aivo/feature-flags metadata + the sprint-pipeline product flags).
 * On top of that, operators may set a persistent runtime OVERRIDE without a
 * redeploy. Overrides live in the latest `platform_config` row under the
 * `featureFlagOverrides` key (append-only history preserved), so the GET merges
 * `override ?? envResolved` per flag.
 *
 * Writing an override is a high-risk operation: it requires `feature_flags:write`
 * AND a fresh step-up token for scope `config:update` (verified independently
 * here — the frontend never asserts the scope), and appends an audit event.
 */
import { FastifyInstance } from "fastify";
import { adminAuditLog, appendAudit, platformConfig } from "@aivo/db";
import { Permission, verifyJWT, isPlatformRole, hasPermission } from "@aivo/security";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import { desc } from "drizzle-orm";
import {
  ENTERPRISE_FLAG_META,
  type FlagMeta,
  type FlagRiskBand,
  killSwitchEnvVar,
  readBooleanFromSource,
  resolveEnterpriseFlags,
} from "@aivo/feature-flags";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const ADMIN_ROLES = ["PLATFORM_ADMIN", "DISTRICT_ADMIN", "SUPPORT", "ENGINEERING", "DEVOPS"];

interface FlagSnapshot extends FlagMeta {
  active: boolean;
}

interface SprintFlagMeta {
  key: string;
  envVar: string;
  label: string;
  description: string;
  surface: FlagMeta["surface"];
  riskBand: FlagRiskBand;
  defaultValue: boolean;
}

const SPRINT_PIPELINE_FLAGS: SprintFlagMeta[] = [
  {
    key: "curriculumGrounding",
    envVar: "AIVO_FEATURE_CURRICULUM_GROUNDING",
    label: "Curriculum grounding (Sprint 1)",
    description:
      "ai-svc calls curriculum-svc for district-scoped skill anchors before generating a baseline. Off → free-form prompt only.",
    surface: "ai",
    riskBand: "low",
    defaultValue: false,
  },
];

const TRUTHY = new Set(["1", "true", "yes", "on"]);

function envFlagActive(env: Record<string, string | undefined>, name: string): boolean {
  return TRUTHY.has(String(env[name] ?? "").trim().toLowerCase());
}

async function requireAdmin(req: any, reply: any): Promise<boolean> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return false;
  }
  try {
    const payload = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
    if (!ADMIN_ROLES.includes(payload.role as string)) {
      reply.status(403).send({ error: "Admin access required" });
      return false;
    }
    req.user = payload;
    return true;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return false;
  }
}

/** Verify a step-up assertion (signed StepUpJWT, purpose "step-up", exact scope). */
// Round 9 (verification fold-back): delegate to identity-svc's authoritative
// verify-internal gate — single-use jti + sub + sid + stepUpCtx binding —
// instead of a local signature+scope-only check that was replayable and
// unbound. See lib/step-up-internal.ts.

/** Latest persisted platform config object (or empty). */
async function latestConfig(db: any): Promise<Record<string, any>> {
  const rows = await db.select().from(platformConfig).orderBy(desc(platformConfig.createdAt)).limit(1);
  return rows.length > 0 && rows[0].config ? (rows[0].config as Record<string, any>) : {};
}

function readOverrides(config: Record<string, any>): Record<string, boolean> {
  const o = config?.featureFlagOverrides;
  return o && typeof o === "object" ? (o as Record<string, boolean>) : {};
}

export function registerFeatureFlagRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/admin-svc/feature-flags",
    { schema: { tags: ["feature-flags"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      if (!(await requireAdmin(req, reply))) return;

      const env = (process.env ?? {}) as Record<string, string | undefined>;
      const resolved = resolveEnterpriseFlags(env);
      const overrides = readOverrides(await latestConfig(db));

      const enterprise: FlagSnapshot[] = Object.values(ENTERPRISE_FLAG_META).map((meta) => ({
        ...meta,
        // Kill wins over EVERYTHING, an ON override included — the console
        // must report the enforced state, or an operator mid-incident sees
        // "active" on a feature the kill env has already stopped.
        active: readBooleanFromSource(env, killSwitchEnvVar(meta.key), false)
          ? false
          : (overrides[meta.key] ?? resolved[meta.key]),
      }));

      const sprintPipeline = SPRINT_PIPELINE_FLAGS.map((meta) => ({
        ...meta,
        active: overrides[meta.key] ?? envFlagActive(env, meta.envVar),
      }));

      return { flags: { enterprise, sprintPipeline } };
    },
  );

  // High-risk: set a runtime override for a flag. feature_flags:write + a fresh
  // step-up token for scope `config:update`, plus an append-only audit event.
  app.patch<{ Params: { key: string }; Body: { enabled?: boolean; reason?: string } }>(
    "/api/admin-svc/feature-flags/:key",
    { schema: { tags: ["feature-flags"], security: [{ bearerAuth: [] }] } },
    async (req, reply) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Missing authorization header" });
      let user: any;
      try {
        user = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }
      if (!isPlatformRole(user.role as string) || !hasPermission(user.role as string, Permission.FeatureFlagsWrite)) {
        return reply.status(403).send({ error: "feature_flags:write required" });
      }
      if (!(await verifyStepUpViaIdentity(req, "config:update"))) {
        return reply.status(401).send({ error: "step_up_required", scope: "config:update" });
      }

      const key = String(req.params.key);
      const known = new Set<string>([
        ...Object.values(ENTERPRISE_FLAG_META).map((m) => m.key),
        ...SPRINT_PIPELINE_FLAGS.map((m) => m.key),
      ]);
      if (!known.has(key)) return reply.status(404).send({ error: "unknown_flag" });

      const enabled = Boolean((req.body ?? {}).enabled);
      const reason = String((req.body ?? {}).reason ?? "").slice(0, 500);

      // Preserve the rest of the latest config; set this flag's override; append.
      const config = await latestConfig(db);
      const overrides = { ...readOverrides(config), [key]: enabled };
      const nextConfig = { ...config, featureFlagOverrides: overrides };
      await db.insert(platformConfig).values({
        config: nextConfig,
        changedBy: user.sub ?? null,
        changeDescription: `feature_flag.${key} → ${enabled ? "on" : "off"}${reason ? ` — ${reason}` : ""}`,
      });

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "feature_flag.write",
        actorId: user.sub ?? "unknown",
        actorEmail: user.email ?? null,
        actorRole: String(user.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "feature_flag",
        resourceId: key,
        tenantId: null,
        details: { key, enabled, reason },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { key, enabled, override: true };
    },
  );
}
