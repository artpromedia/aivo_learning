/**
 * Versioned platform configuration by DOMAIN (admin design doc 05 §C; gap C).
 *
 * Six typed config domains, each with a monotonically-versioned history in
 * platform_config_versions. The change flow the console drives:
 * validate (dry-run, no write) → apply (step-up `config:update`, justification
 * + change ref required, version bump, before/after diff audited) → rollback
 * (a NEW version whose rolled_back_to names the restored one — history is
 * never rewritten).
 *
 * Registered inside the PLATFORM namespace group (requirePlatformActor), with
 * granular per-route permissions underneath: FeatureFlagsRead for reads and
 * the dry-run validate, SecurityWrite for apply/rollback.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import { adminAuditLog, appendAudit, platformConfigVersions, users } from "@aivo/db";
import { Permission, verifyJWT } from "@aivo/security";
import { requirePermission } from "../lib/permissions.js";
import {
  getAdminSvcPlatformConfigSchema,
  adminSvcPlatformConfigValidateSchema,
  adminSvcPlatformConfigApplySchema,
  adminSvcPlatformConfigRollbackSchema,
} from "./schemas.js";

export type ConfigScalar = string | number | boolean;

export interface ConfigDomainDef {
  key: string;
  label: string;
  /** Typed defaults — v0 until a version is applied; also the field registry. */
  defaults: Record<string, ConfigScalar>;
}

/**
 * The six design domains (doc 05 §C). The default objects double as the
 * field/type registry: validate refuses keys not present here and values
 * whose type disagrees with the default's.
 */
export const CONFIG_DOMAINS: readonly ConfigDomainDef[] = [
  {
    key: "feature-flags-link",
    label: "Feature flags",
    // Flag state itself lives in the feature-flags console; this domain only
    // versions the linkage/change-control posture around it.
    defaults: {
      flagsConsolePath: "/platform/feature-flags",
      requireChangeRefForFlagWrites: false,
    },
  },
  {
    key: "platform-limits",
    label: "Platform limits",
    defaults: {
      maxLearnersPerTenant: 50,
      maxTutorSessionMinutes: 60,
      maxFileUploadMb: 10,
      maxSeatsPerPool: 10000,
    },
  },
  {
    key: "ai-config",
    label: "AI configuration",
    defaults: {
      dailyBudgetUsdCapPerTenant: 250,
      budgetWarnPct: 80,
      maxOutputTokens: 2048,
      streamingEnabled: true,
    },
  },
  {
    key: "security-policy",
    label: "Security policy",
    defaults: {
      sessionTimeoutMinutes: 30,
      mfaRequired: true,
      ipAllowlistEnabled: false,
      stepUpValiditySeconds: 300,
    },
  },
  {
    key: "billing-policy",
    label: "Billing policy",
    defaults: {
      trialDays: 14,
      gracePeriodDays: 7,
      dunningRetries: 3,
      autoConvertTrials: true,
    },
  },
  {
    key: "operational",
    label: "Operational",
    defaults: {
      maintenanceMode: false,
      maintenanceMessage: "",
      supportEmail: "support@aivolearning.com",
      jobRetryLimit: 3,
    },
  },
];

const DOMAIN_BY_KEY = new Map(CONFIG_DOMAINS.map((d) => [d.key, d]));
const MIN_JUSTIFICATION_LEN = 5;

/**
 * Validate submitted values against a domain's registry. The console edits
 * every field through a text input, so a string that cleanly parses to the
 * default's number/boolean type is accepted and normalised — anything else
 * is a named error, never a silent coercion.
 */
export function validateConfigValues(
  defaults: Record<string, ConfigScalar>,
  submitted: unknown,
): { errors: string[]; normalized: Record<string, ConfigScalar> } {
  const errors: string[] = [];
  const normalized: Record<string, ConfigScalar> = {};
  if (submitted === null || typeof submitted !== "object" || Array.isArray(submitted)) {
    return { errors: ["values must be an object"], normalized };
  }
  for (const [key, raw] of Object.entries(submitted as Record<string, unknown>)) {
    if (!(key in defaults)) {
      errors.push(`unknown field: ${key}`);
      continue;
    }
    const want = typeof defaults[key];
    let value: ConfigScalar | undefined;
    if (typeof raw === want) {
      value = raw as ConfigScalar;
    } else if (want === "number" && typeof raw === "string" && raw.trim() !== "") {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) value = parsed;
    } else if (want === "boolean" && (raw === "true" || raw === "false")) {
      value = raw === "true";
    }
    if (value === undefined) {
      errors.push(`${key} must be a ${want}`);
      continue;
    }
    if (typeof value === "number" && (!Number.isFinite(value) || value < 0)) {
      errors.push(`${key} must be >= 0`);
      continue;
    }
    normalized[key] = value;
  }
  return { errors, normalized };
}

/** Field-level before/after diff for the audit trail (changed fields only). */
export function diffConfigValues(
  before: Record<string, ConfigScalar>,
  after: Record<string, ConfigScalar>,
): { field: string; before: ConfigScalar | null; after: ConfigScalar | null }[] {
  const fields = new Set([...Object.keys(before), ...Object.keys(after)]);
  const out: { field: string; before: ConfigScalar | null; after: ConfigScalar | null }[] = [];
  for (const field of fields) {
    if (before[field] !== after[field]) {
      out.push({ field, before: before[field] ?? null, after: after[field] ?? null });
    }
  }
  return out;
}

/**
 * Step-up assertion for config writes — same verification as the other
 * high-risk platform routes: a signed StepUpJWT with an exact scope match;
 * the frontend never asserts the scope itself.
 */
async function verifyStepUpToken(token: unknown, scope: string): Promise<boolean> {
  if (typeof token !== "string" || !token) return false;
  try {
    const p = (await verifyJWT(token, { tokenUse: "exchange" })) as unknown as {
      purpose?: string;
      token_use?: string;
      scope?: string;
    };
    // Round 9: require the explicit step_up token family.
    return p?.purpose === "step-up" && p?.token_use === "step_up" && p?.scope === scope;
  } catch {
    return false;
  }
}

export function registerPlatformConfigRoutes(app: FastifyInstance, db: any) {
  /** Latest version row for a domain, or null (domain still at defaults/v0). */
  async function latestVersion(domainKey: string): Promise<any | null> {
    const [row] = await db
      .select()
      .from(platformConfigVersions)
      .where(eq(platformConfigVersions.domain, domainKey))
      .orderBy(desc(platformConfigVersions.version))
      .limit(1);
    return row ?? null;
  }

  function currentValues(domain: ConfigDomainDef, latest: any | null): Record<string, ConfigScalar> {
    // Merge over defaults so a field added to the registry after a version was
    // applied still surfaces (at its default) instead of vanishing.
    return { ...domain.defaults, ...((latest?.values as Record<string, ConfigScalar>) ?? {}) };
  }

  app.get(
    "/api/admin-svc/platform-config",
    {
      schema: getAdminSvcPlatformConfigSchema,
      preHandler: (req, reply) => requirePermission(req, reply, Permission.FeatureFlagsRead),
    },
    async () => {
      const rows = await db
        .select({
          domain: platformConfigVersions.domain,
          version: platformConfigVersions.version,
          values: platformConfigVersions.values,
          changeRef: platformConfigVersions.changeRef,
          rolledBackTo: platformConfigVersions.rolledBackTo,
          appliedAt: platformConfigVersions.appliedAt,
          appliedBy: platformConfigVersions.appliedBy,
          actorEmail: users.email,
          actorName: users.name,
        })
        .from(platformConfigVersions)
        .leftJoin(users, eq(platformConfigVersions.appliedBy, users.id))
        .where(inArray(platformConfigVersions.domain, CONFIG_DOMAINS.map((d) => d.key)))
        .orderBy(desc(platformConfigVersions.version));

      const byDomain = new Map<string, any[]>();
      for (const row of rows) {
        const list = byDomain.get(row.domain) ?? [];
        list.push(row);
        byDomain.set(row.domain, list);
      }

      return {
        domains: CONFIG_DOMAINS.map((domain) => {
          const versions = byDomain.get(domain.key) ?? [];
          const latest = versions[0] ?? null;
          return {
            key: domain.key,
            label: domain.label,
            version: latest?.version ?? 0,
            values: { ...domain.defaults, ...((latest?.values as object) ?? {}) },
            history: versions.slice(0, 20).map((v) => ({
              version: v.version,
              appliedAt: v.appliedAt?.toISOString?.() ?? v.appliedAt,
              // Resolved to a human identity when the applier is a joinable
              // users row; otherwise the raw id (service principals).
              appliedBy: v.actorEmail || v.actorName || v.appliedBy || "system",
              changeRef: v.changeRef,
              rolledBackTo: v.rolledBackTo ?? null,
            })),
          };
        }),
      };
    },
  );

  // Dry-run: no db write, no version bump — the console must be able to show
  // named errors before asking for step-up.
  app.post(
    "/api/admin-svc/platform-config/:domain/validate",
    {
      schema: adminSvcPlatformConfigValidateSchema,
      preHandler: (req, reply) => requirePermission(req, reply, Permission.FeatureFlagsRead),
    },
    async (req: any, reply) => {
      const domain = DOMAIN_BY_KEY.get(String(req.params.domain));
      if (!domain) return reply.status(404).send({ error: "unknown_domain" });
      const { errors } = validateConfigValues(domain.defaults, (req.body ?? {}).values);
      return { ok: errors.length === 0, errors };
    },
  );

  app.post(
    "/api/admin-svc/platform-config/:domain/apply",
    {
      schema: adminSvcPlatformConfigApplySchema,
      preHandler: (req, reply) => requirePermission(req, reply, Permission.SecurityWrite),
    },
    async (req: any, reply) => {
      const domain = DOMAIN_BY_KEY.get(String(req.params.domain));
      if (!domain) return reply.status(404).send({ error: "unknown_domain" });

      if (!(await verifyStepUpToken(req.headers["x-step-up-token"], "config:update"))) {
        return reply.status(401).send({ error: "step_up_required", scope: "config:update" });
      }

      const body = (req.body ?? {}) as {
        values?: unknown;
        justification?: unknown;
        changeRef?: unknown;
      };
      const justification = typeof body.justification === "string" ? body.justification.trim() : "";
      if (justification.length < MIN_JUSTIFICATION_LEN) {
        return reply
          .status(400)
          .send({ error: `justification must be at least ${MIN_JUSTIFICATION_LEN} characters` });
      }
      const changeRef = typeof body.changeRef === "string" ? body.changeRef.trim() : "";
      if (!changeRef || changeRef.length > 64) {
        return reply.status(400).send({ error: "changeRef is required (max 64 chars)" });
      }

      const { errors, normalized } = validateConfigValues(domain.defaults, body.values);
      if (errors.length > 0) {
        return reply.status(400).send({ error: "validation_failed", errors });
      }

      const latest = await latestVersion(domain.key);
      const before = currentValues(domain, latest);
      const after = { ...before, ...normalized };
      const version = (latest?.version ?? 0) + 1;

      // uq_platform_config_domain_version makes a concurrent apply lose
      // loudly (unique violation) instead of silently double-numbering.
      await db.insert(platformConfigVersions).values({
        domain: domain.key,
        version,
        values: after,
        justification,
        changeRef,
        appliedBy: req.user?.sub ?? null,
      });

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "PLATFORM_CONFIG_APPLIED",
        actorId: req.user?.sub ?? "unknown",
        actorEmail: req.user?.email ?? null,
        actorRole: String(req.user?.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "platform_config_domain",
        resourceId: domain.key,
        tenantId: null,
        details: { domain: domain.key, version, changeRef, justification, diff: diffConfigValues(before, after) },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { version };
    },
  );

  app.post(
    "/api/admin-svc/platform-config/:domain/rollback",
    {
      schema: adminSvcPlatformConfigRollbackSchema,
      preHandler: (req, reply) => requirePermission(req, reply, Permission.SecurityWrite),
    },
    async (req: any, reply) => {
      const domain = DOMAIN_BY_KEY.get(String(req.params.domain));
      if (!domain) return reply.status(404).send({ error: "unknown_domain" });

      if (!(await verifyStepUpToken(req.headers["x-step-up-token"], "config:update"))) {
        return reply.status(401).send({ error: "step_up_required", scope: "config:update" });
      }

      const toVersion = (req.body ?? {}).toVersion;
      if (!Number.isInteger(toVersion) || toVersion < 1) {
        return reply.status(400).send({ error: "toVersion must be a positive integer" });
      }

      const [target] = await db
        .select()
        .from(platformConfigVersions)
        .where(
          and(
            eq(platformConfigVersions.domain, domain.key),
            eq(platformConfigVersions.version, toVersion),
          ),
        )
        .limit(1);
      if (!target) return reply.status(404).send({ error: "version_not_found" });

      const latest = await latestVersion(domain.key);
      const before = currentValues(domain, latest);
      const restored = { ...domain.defaults, ...(target.values as Record<string, ConfigScalar>) };
      const version = (latest?.version ?? 0) + 1;

      // Rollback is a NEW version pointing back — history is never rewritten.
      await db.insert(platformConfigVersions).values({
        domain: domain.key,
        version,
        values: target.values,
        justification: `Rollback to v${toVersion}`,
        changeRef: `rollback:v${toVersion}`,
        rolledBackTo: toVersion,
        appliedBy: req.user?.sub ?? null,
      });

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "PLATFORM_CONFIG_ROLLED_BACK",
        actorId: req.user?.sub ?? "unknown",
        actorEmail: req.user?.email ?? null,
        actorRole: String(req.user?.role ?? "UNKNOWN"),
        onBehalfOfId: null,
        resourceType: "platform_config_domain",
        resourceId: domain.key,
        tenantId: null,
        details: { domain: domain.key, version, toVersion, diff: diffConfigValues(before, restored) },
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { version };
    },
  );
}
