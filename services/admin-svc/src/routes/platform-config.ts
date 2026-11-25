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
 * Global settings reads and dry-run validation check live workforce authority
 * in the same database transaction as their audit receipts. Legacy writes are retired.
 */
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { and, desc, eq, lte } from "drizzle-orm";
import {
  OperationConflictError,
  operationDisplayNames,
  platformConfigVersions,
  runAdminOperation,
  type createDb,
} from "@aivo/db";
import {
  toOperationReceiptWire,
  type AdminOperationSummary,
  type OperationReceipt,
} from "@aivo/admin-contracts";
import { verifyStepUpViaIdentity } from "../lib/step-up-internal.js";
import { retiredStaffAlias, withAuditedConfigInventory } from "../lib/legacy-staff-boundary.js";
import {
  ADMIN_SVC_SOURCE,
  idempotencyKeyFrom,
  operationActors,
  platformReceiptPath,
  sendConflict,
  sendStepUpRequired,
  sendTemporarilyUnavailable,
  withReplayFlag,
} from "../lib/operations.js";
import {
  getAdminSvcPlatformConfigSchema,
  adminSvcPlatformConfigValidateSchema,
  adminSvcPlatformConfigApplySchema,
  adminSvcPlatformConfigRollbackSchema,
} from "./schemas.js";
import { adminRouteLog } from "../lib/route-log.js";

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

/** Postgres unique violation (23505), possibly wrapped by the driver. */
function isUniqueViolation(err: unknown): boolean {
  let cursor: unknown = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    if ((cursor as { code?: string }).code === "23505") return true;
    cursor = (cursor as { cause?: unknown }).cause;
  }
  return false;
}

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
    if (!Object.hasOwn(defaults, key)) {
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
// Round 9 (verification fold-back): delegate to identity-svc's authoritative
// verify-internal gate — single-use jti + sub + sid + stepUpCtx binding —
// instead of a local signature+scope-only check that was replayable and
// unbound. See lib/step-up-internal.ts.

type ConfigStore = ReturnType<typeof createDb>;
const getConfigStore = (req: FastifyRequest) =>
  (req.server as FastifyInstance & { versionedConfigDb: ConfigStore }).versionedConfigDb;

/** The version table is global. Global read authority is required even when a caller supplies a narrower scope. */
export async function auditedConfigRegistry(req: FastifyRequest, reply: FastifyReply) {
  reply.header("Cache-Control", "no-store");
  return withAuditedConfigInventory(getConfigStore(req), req, reply, false, async tx => {
    const domains = [];
    for (const domain of CONFIG_DOMAINS) {
      const [current] = await tx.select({ values: platformConfigVersions.values, version: platformConfigVersions.version })
        .from(platformConfigVersions).where(eq(platformConfigVersions.domain, domain.key))
        .orderBy(desc(platformConfigVersions.version)).limit(1);
      const history = await tx.select({ version: platformConfigVersions.version, appliedAt: platformConfigVersions.appliedAt,
        rolledBackTo: platformConfigVersions.rolledBackTo }).from(platformConfigVersions)
        .where(and(eq(platformConfigVersions.domain, domain.key), lte(platformConfigVersions.version, current?.version ?? 0)))
        .orderBy(desc(platformConfigVersions.version)).limit(20);
      const values: Record<string,string> = {};
      const maskedFields: string[] = [];
      const stored = (current?.values ?? {}) as Record<string,unknown>;
      for (const [key, fallback] of Object.entries(domain.defaults)) {
        const value = Object.hasOwn(stored, key) ? stored[key] : fallback;
        // Mutable text fields can contain personal details or secrets. Send only the typed numerical and switch registry.
        if (typeof value === typeof fallback && (typeof value === "boolean" ||
            (typeof value === "number" && Number.isFinite(value) && value >= 0))) values[key] = String(value);
        else maskedFields.push(key);
      }
      domains.push({ key:domain.key, label:domain.label, version:current?.version ?? 0, values, maskedFields,
        history:history.map(row => ({...row, appliedBy:null, changeRef:null})) });
    }
    return { domains };
  });
}

export async function auditedConfigValidation(req: FastifyRequest, reply: FastifyReply) {
  reply.header("Cache-Control", "no-store");
  let domainFound = true;
  const result = await withAuditedConfigInventory(getConfigStore(req), req, reply, true, async () => {
    const domain = DOMAIN_BY_KEY.get((req.params as {domain:string}).domain);
    if (!domain) {
      domainFound = false;
      return { error:"unknown_domain", code:"unknown_domain" };
    }
    const { errors } = validateConfigValues(domain.defaults, (req.body as {values?:unknown} | null)?.values);
    return { ok:errors.length===0, errors };
  });
  if (!reply.sent && !domainFound) reply.code(404);
  return result;
}

export function registerPlatformConfigRoutes(app: FastifyInstance, db: any) {
  app.decorate("versionedConfigDb", db);
  /** Latest version row for a domain, or null (domain still at defaults/v0). */
  async function latestVersion(domainKey: string, handle: any = db): Promise<any | null> {
    const [row] = await handle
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

  app.get("/api/admin-svc/platform-config",
    { schema: getAdminSvcPlatformConfigSchema }, auditedConfigRegistry);
  app.post("/api/admin-svc/platform-config/:domain/validate",
    { schema: adminSvcPlatformConfigValidateSchema }, auditedConfigValidation);

  /**
   * apply/rollback share one durable lifecycle (redesign addendum C2):
   * runAdminOperation commits the new version row, the hash-chained
   * admin_audit_log append and the operation_receipts row in ONE
   * transaction — an audit failure rolls the version back — and the
   * response carries the receipt next to the unchanged `{version}`.
   * Platform-scoped: tenant_id NULL, receipt re-readable at
   * /api/admin-svc/platform/receipts/:operationId.
   */
  async function runConfigOperation(
    req: any,
    reply: any,
    spec: {
      capability: "platform.config.apply" | "platform.config.rollback";
      auditAction: string;
      actionLabel: string;
      domain: ConfigDomainDef;
      reason: string;
      reference: string;
      idempotencyRoute: string;
      /** Inside the transaction: compute and insert the next version. */
      write: (tx: any) => Promise<{
        version: number;
        before: Record<string, ConfigScalar>;
        after: Record<string, ConfigScalar>;
        auditDetails: Record<string, unknown>;
      }>;
    },
  ) {
    const { actor, impersonator } = operationActors(req.user);
    const names = await operationDisplayNames(db, actor, impersonator);
    const bodyOf = (
      version: number,
      operation: AdminOperationSummary,
      receipt: OperationReceipt,
    ) => ({
      version,
      operation,
      receipt: toOperationReceiptWire(receipt, {
        actorDisplayName: names.actor,
        impersonatorDisplayName: names.impersonator,
        receiptPath: operation.receiptPath,
      }),
    });
    let out;
    try {
      out = await runAdminOperation(db, {
        actor,
        impersonator,
        tenantId: null,
        capability: spec.capability,
        resourceType: "platform_config_domain",
        resourceId: spec.domain.key,
        sourceService: ADMIN_SVC_SOURCE,
        reason: spec.reason,
        reference: spec.reference,
        receiptPath: platformReceiptPath,
        ipAddress: (req.headers["x-forwarded-for"] as string) || req.ip || null,
        userAgent: (req.headers["user-agent"] as string) || null,
        mutate: async (tx) => {
          try {
            return await spec.write(tx);
          } catch (err) {
            // uq_platform_config_domain_version: a concurrent write took the
            // version number first — a typed conflict, never a double number.
            if (isUniqueViolation(err)) {
              throw new OperationConflictError("A concurrent change took this version", {
                code: "version_conflict",
                domain: spec.domain.key,
              });
            }
            throw err;
          }
        },
        audit: (r) => ({ action: spec.auditAction, details: r.auditDetails }),
        receipt: (r) => ({
          actionLabel: spec.actionLabel,
          resourceName: spec.domain.label,
          diff: diffConfigValues(r.before, r.after).map((d) => ({
            field: d.field,
            before: d.before === null ? null : String(d.before),
            after: d.after === null ? null : String(d.after),
          })),
        }),
        idempotency: {
          route: spec.idempotencyRoute,
          key: idempotencyKeyFrom(req),
          response: (r, operation, receipt) => ({
            status: 200,
            body: bodyOf(r.version, operation, receipt),
          }),
        },
      });
    } catch (err) {
      if (err instanceof OperationConflictError) return sendConflict(reply, err);
      adminRouteLog.logger.error({ err: String(err), domain: spec.domain.key }, "platform-config write failed");
      // Version row and audit commit together or not at all: nothing was
      // persisted, so the client may retry.
      return sendTemporarilyUnavailable(reply, { persisted: false });
    }
    if (out.replayed) return reply.code(out.status).send(withReplayFlag(out.body));
    return bodyOf(out.result.version, out.operation, out.receipt);
  }

  app.post(
    "/api/admin-svc/platform-config/:domain/apply",
    {
      schema: adminSvcPlatformConfigApplySchema,
      preHandler: retiredStaffAlias,
    },
    async (req: any, reply) => {
      const domain = DOMAIN_BY_KEY.get(String(req.params.domain));
      if (!domain) return reply.status(404).send({ error: "unknown_domain", code: "unknown_domain" });

      if (!(await verifyStepUpViaIdentity(req, "config:update"))) {
        return sendStepUpRequired(reply, "config:update", "config.write");
      }

      const body = (req.body ?? {}) as {
        values?: unknown;
        justification?: unknown;
        changeRef?: unknown;
      };
      const justification = typeof body.justification === "string" ? body.justification.trim() : "";
      if (justification.length < MIN_JUSTIFICATION_LEN) {
        return reply.status(400).send({
          error: `justification must be at least ${MIN_JUSTIFICATION_LEN} characters`,
          code: "justification_required",
        });
      }
      const changeRef = typeof body.changeRef === "string" ? body.changeRef.trim() : "";
      if (!changeRef || changeRef.length > 64) {
        return reply
          .status(400)
          .send({ error: "changeRef is required (max 64 chars)", code: "change_ref_required" });
      }

      const { errors, normalized } = validateConfigValues(domain.defaults, body.values);
      if (errors.length > 0) {
        return reply.status(400).send({ error: "validation_failed", code: "validation_failed", errors });
      }

      return runConfigOperation(req, reply, {
        capability: "platform.config.apply",
        auditAction: "PLATFORM_CONFIG_APPLIED",
        actionLabel: "Apply platform configuration",
        domain,
        reason: justification,
        reference: changeRef,
        idempotencyRoute: `admin.platform-config.apply:${domain.key}`,
        write: async (tx) => {
          const latest = await latestVersion(domain.key, tx);
          const before = currentValues(domain, latest);
          const after = { ...before, ...normalized };
          const version = (latest?.version ?? 0) + 1;
          // uq_platform_config_domain_version makes a concurrent apply lose
          // loudly (unique violation → 409) instead of double-numbering.
          await tx.insert(platformConfigVersions).values({
            domain: domain.key,
            version,
            values: after,
            justification,
            changeRef,
            appliedBy: req.user?.sub ?? null,
          });
          return {
            version,
            before,
            after,
            auditDetails: {
              domain: domain.key,
              version,
              changeRef,
              justification,
              diff: diffConfigValues(before, after),
            },
          };
        },
      });
    },
  );

  app.post(
    "/api/admin-svc/platform-config/:domain/rollback",
    {
      schema: adminSvcPlatformConfigRollbackSchema,
      preHandler: retiredStaffAlias,
    },
    async (req: any, reply) => {
      const domain = DOMAIN_BY_KEY.get(String(req.params.domain));
      if (!domain) return reply.status(404).send({ error: "unknown_domain", code: "unknown_domain" });

      if (!(await verifyStepUpViaIdentity(req, "config:update"))) {
        return sendStepUpRequired(reply, "config:update", "config.write");
      }

      const toVersion = (req.body ?? {}).toVersion;
      if (!Number.isInteger(toVersion) || toVersion < 1) {
        return reply
          .status(400)
          .send({ error: "toVersion must be a positive integer", code: "invalid_to_version" });
      }

      let target: any;
      try {
        [target] = await db
          .select()
          .from(platformConfigVersions)
          .where(
            and(
              eq(platformConfigVersions.domain, domain.key),
              eq(platformConfigVersions.version, toVersion),
            ),
          )
          .limit(1);
      } catch (err) {
        adminRouteLog.logger.error({ err: String(err) }, "platform-config rollback target read failed");
        return sendTemporarilyUnavailable(reply);
      }
      if (!target) {
        return reply.status(404).send({ error: "version_not_found", code: "version_not_found" });
      }

      // Optional operator reason; the rollback is self-describing either way.
      const rawReason = (req.body ?? {}).justification;
      const operatorReason =
        typeof rawReason === "string" && rawReason.trim().length > 0 ? rawReason.trim() : null;
      const reason = operatorReason
        ? `Rollback to v${toVersion}: ${operatorReason}`
        : `Rollback to v${toVersion}`;

      return runConfigOperation(req, reply, {
        capability: "platform.config.rollback",
        auditAction: "PLATFORM_CONFIG_ROLLED_BACK",
        actionLabel: "Roll back platform configuration",
        domain,
        reason,
        reference: `rollback:v${toVersion}`,
        idempotencyRoute: `admin.platform-config.rollback:${domain.key}`,
        write: async (tx) => {
          const latest = await latestVersion(domain.key, tx);
          const before = currentValues(domain, latest);
          const restored = { ...domain.defaults, ...(target.values as Record<string, ConfigScalar>) };
          const version = (latest?.version ?? 0) + 1;
          // Rollback is a NEW version pointing back — history is never rewritten.
          await tx.insert(platformConfigVersions).values({
            domain: domain.key,
            version,
            values: target.values,
            justification: reason,
            changeRef: `rollback:v${toVersion}`,
            rolledBackTo: toVersion,
            appliedBy: req.user?.sub ?? null,
          });
          return {
            version,
            before,
            after: restored,
            auditDetails: {
              domain: domain.key,
              version,
              toVersion,
              diff: diffConfigValues(before, restored),
            },
          };
        },
      });
    },
  );
}
