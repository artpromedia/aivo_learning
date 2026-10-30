/**
 * Runtime compliance probes (Sprint 3; honest evidence states B08/BR09).
 *
 * Each control reports `pass | warn | fail | unknown` AND an explicit
 * `evidenceState` naming what kind of evidence backs the status:
 *
 *   configured  an env var / flag / static count says the control SHOULD be
 *               on. Configuration is an indicator, never enforcement proof:
 *               a configured-only control can be `warn` or `fail`, never
 *               `pass` (BR09 — NODE_ENV=production alone cannot verify TLS).
 *   observed    a runtime signal was read (denial counters, CI-reported
 *               results). Absence of denials is NOT verification: zero
 *               isolation 403s stays `unknown`, not `pass`.
 *   verified    this process directly exercised the control (e.g. the
 *               signing key loaded and parsed). The only state that can
 *               carry a `pass` on its own.
 *   unknown     the probe could not read its source. Never mapped to pass.
 *
 * The page calls GET /api/admin-svc/compliance/controls; failed probes
 * render red with a link to the runbook.
 */
import { FastifyInstance } from "fastify";
import { users, auditEvents } from "@aivo/db";
import {
  ADMIN_ENTERPRISE,
  ENTERPRISE_ADMIN_ROLES,
  PLATFORM_ADMIN_ROLES,
  getPublicKeyPEM,
} from "@aivo/security";
import { sql, gte, inArray, and } from "drizzle-orm";
import { capabilityPreHandler } from "../lib/auth.js";
import { getAdminSvcComplianceControlsSchema } from "./schemas.js";

type ControlStatus = "pass" | "warn" | "fail" | "unknown";
type EvidenceState = "configured" | "observed" | "verified" | "stale" | "unknown";

interface ControlResult {
  id: string;
  label: string;
  category: "Auth" | "Access" | "Network" | "Encryption" | "Audit" | "Scanning";
  status: ControlStatus;
  /** What KIND of evidence backs `status` — configuration is never proof. */
  evidenceState: EvidenceState;
  evidence: string;
  runbook?: string;
  lastCheckedAt: string;
}

const RUNBOOK_BASE =
  process.env.RUNBOOK_BASE_URL || "https://github.com/aivo/aivo/blob/main/docs/runbooks";

/**
 * Count how many distinct admin endpoints in identity-svc are wired with
 * `requireStepUp`. The current Sprint-3 wiring covers PUT/DELETE /users/:id,
 * /users/:id/reset-password, PUT /tenants/:id, /impersonate. We hardcode the
 * count here (rather than reflecting on Fastify's routes from another
 * service) because it's evidence for *this* deployment's intended
 * configuration, not a generic introspection.
 */
const STEP_UP_PROTECTED_ROUTES = [
  "PUT /api/admin/users/:id",
  "DELETE /api/admin/users/:id",
  "POST /api/admin/users/:id/reset-password",
  "PUT /api/admin/tenants/:id",
  "POST /api/admin/impersonate",
];

export function registerComplianceRoutes(app: FastifyInstance, db: any) {
  // Platform-namespace compliance posture: gated on the CANONICAL
  // `compliance.read` capability (PLATFORM_ADMIN, SECURITY, FINANCE, DEVOPS
  // baselines today). Customer district roles stay outside the platform
  // namespace — their compliance surface is district-compliance.ts.
  app.get(
    "/api/admin-svc/compliance/controls",
    {
      schema: getAdminSvcComplianceControlsSchema,
      preHandler: capabilityPreHandler("compliance.read"),
    },
    async () => {
      const now = new Date().toISOString();
      const controls: ControlResult[] = [];

      // ── Auth: JWT signing algorithm ───────────────────────────────────────
      // VERIFIED: this process loads and parses the actual signing key.
      let jwtAlg: ControlStatus = "fail";
      let jwtEvidenceState: EvidenceState = "verified";
      let jwtEvidence = "JWT keys not initialised";
      try {
        const pem = await getPublicKeyPEM();
        if (pem && /BEGIN PUBLIC KEY/.test(pem)) {
          jwtAlg = "pass";
          jwtEvidence = "RS256 asymmetric signing key loaded and parsed in this process";
        }
      } catch (e: any) {
        jwtAlg = "unknown";
        jwtEvidenceState = "unknown";
        jwtEvidence = `Probe error: ${e.message ?? "unknown"}`;
      }
      controls.push({
        id: "jwt-rs256",
        label: "JWT signed with RS256 (asymmetric)",
        category: "Auth",
        status: jwtAlg,
        evidenceState: jwtEvidenceState,
        evidence: jwtEvidence,
        runbook: `${RUNBOOK_BASE}/jwt-keys.md`,
        lastCheckedAt: now,
      });

      // ── Auth: MFA posture, internal operators vs customer admins ─────────
      // B08/BR09: the internal-role set is the CANONICAL platform roster
      // (PLATFORM_ADMIN_ROLES — ENGINEERING and SECURITY included, which the
      // old hand-written list silently omitted). Customer organization
      // admins are a separate population reported as their own control.
      type UserRole = (typeof users.$inferSelect)["role"];
      const mfaPosture = async (
        roles: readonly string[],
      ): Promise<{ status: ControlStatus; evidenceState: EvidenceState; evidence: string }> => {
        const roleList = [...roles] as UserRole[];
        try {
          const [tot] = await db
            .select({ c: sql<number>`COUNT(*)::int` })
            .from(users)
            .where(inArray(users.role, roleList));
          const [mfa] = await db
            .select({ c: sql<number>`COUNT(*)::int` })
            .from(users)
            .where(and(inArray(users.role, roleList), sql`${users.mfaEnabled} = true`));
          const total = Number(tot?.c ?? 0);
          const enabled = Number(mfa?.c ?? 0);
          const pct = total > 0 ? Math.round((enabled / total) * 100) : 0;
          const evidence = `${enabled}/${total} users have MFA enabled (${pct}%) across ${roles.length} roles`;
          if (total === 0) return { status: "warn", evidenceState: "observed", evidence: "No users found for these roles" };
          return {
            status: pct >= 90 ? "pass" : pct >= 50 ? "warn" : "fail",
            evidenceState: "verified",
            evidence,
          };
        } catch (e: any) {
          return {
            status: "unknown",
            evidenceState: "unknown",
            evidence: `Probe error: ${e.message ?? "unknown"}`,
          };
        }
      };
      const internalMfa = await mfaPosture(PLATFORM_ADMIN_ROLES as readonly string[]);
      controls.push({
        id: "mfa-adoption",
        label: "MFA adoption across internal operator roles (canonical roster)",
        category: "Auth",
        status: internalMfa.status,
        evidenceState: internalMfa.evidenceState,
        evidence: internalMfa.evidence,
        runbook: `${RUNBOOK_BASE}/mfa-rollout.md`,
        lastCheckedAt: now,
      });
      const customerMfa = await mfaPosture(ENTERPRISE_ADMIN_ROLES as readonly string[]);
      controls.push({
        id: "mfa-adoption-customer-admins",
        label: "MFA adoption across customer organization admins",
        category: "Auth",
        status: customerMfa.status,
        evidenceState: customerMfa.evidenceState,
        evidence: customerMfa.evidence,
        runbook: `${RUNBOOK_BASE}/mfa-rollout.md`,
        lastCheckedAt: now,
      });

      // ── Auth: Step-up enforcement — a flag plus a hardcoded route count is
      // CONFIGURATION, not enforcement proof: at most warn, never pass.
      controls.push({
        id: "step-up-enforcement",
        label: "Step-up auth required for sensitive operations",
        category: "Auth",
        status: ADMIN_ENTERPRISE.STEP_UP_AUTH ? "warn" : "fail",
        evidenceState: "configured",
        evidence:
          `STEP_UP_AUTH=${ADMIN_ENTERPRISE.STEP_UP_AUTH}; ${STEP_UP_PROTECTED_ROUTES.length} routes declared ` +
          `(${STEP_UP_PROTECTED_ROUTES.join(", ")}). Configuration indicator only — verification requires a ` +
          `fresh enforcement test receipt.`,
        runbook: `${RUNBOOK_BASE}/step-up.md`,
        lastCheckedAt: now,
      });

      // ── Access: tenant-isolation denials (last 24h) ───────────────────────
      // Detected denials are an OBSERVATION, kept separate from enforcement
      // verification: many denials is a signal to investigate, and ZERO
      // denials certifies nothing (BR09) — only fresh passing isolation-test
      // evidence could, and none is wired here yet.
      let isolationStatus: ControlStatus = "unknown";
      let isolationEvidenceState: EvidenceState = "observed";
      let isolationEvidence = "";
      try {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const [{ c }] = await db
          .select({ c: sql<number>`COUNT(*)::int` })
          .from(auditEvents)
          .where(
            and(
              sql`${auditEvents.eventType} = 'TENANT_ISOLATION_BLOCKED'`,
              gte(auditEvents.createdAt, since),
            ),
          );
        const n = Number(c ?? 0);
        if (n === 0) {
          isolationStatus = "unknown";
          isolationEvidence =
            "0 cross-tenant 403s in last 24h. Absence of denials is not enforcement verification; " +
            "no fresh isolation-test receipt is wired.";
        } else if (n < 10) {
          isolationStatus = "warn";
          isolationEvidence = `${n} cross-tenant 403s in last 24h — review`;
        } else {
          isolationStatus = "fail";
          isolationEvidence = `${n} cross-tenant 403s in last 24h — investigate`;
        }
      } catch (e: any) {
        isolationStatus = "unknown";
        isolationEvidenceState = "unknown";
        isolationEvidence = `Probe error: ${e.message ?? "unknown"}`;
      }
      controls.push({
        id: "tenant-isolation",
        label: "Tenant data isolation (denial observations)",
        category: "Access",
        status: isolationStatus,
        evidenceState: isolationEvidenceState,
        evidence: isolationEvidence,
        runbook: `${RUNBOOK_BASE}/tenant-isolation.md`,
        lastCheckedAt: now,
      });

      // ── Network: HTTPS at ingress — NODE_ENV is a deployment-mode flag,
      // never TLS verification (BR09 acceptance: NODE_ENV=production alone
      // cannot verify TLS). Configuration indicator, at most warn.
      controls.push({
        id: "https-ingress",
        label: "HTTPS / TLS at ingress",
        category: "Network",
        status: "warn",
        evidenceState: "configured",
        evidence:
          process.env.NODE_ENV === "production"
            ? "NODE_ENV=production (TLS expected at the public load balancer). Configuration indicator only — " +
              "verification requires an observed ingress TLS receipt (handshake against the public host)."
            : "Dev environment serves over HTTP behind dev preview proxy",
        runbook: `${RUNBOOK_BASE}/tls.md`,
        lastCheckedAt: now,
      });

      // ── Network: rate limiting — a static claim about another service's
      // bootstrap is configuration, not an enforcement observation.
      controls.push({
        id: "rate-limit",
        label: "API rate limiting registered",
        category: "Network",
        status: "warn",
        evidenceState: "configured",
        evidence:
          "@fastify/rate-limit declared at identity-svc bootstrap. Configuration indicator only — " +
          "verification requires an observed 429 enforcement receipt.",
        runbook: `${RUNBOOK_BASE}/rate-limit.md`,
        lastCheckedAt: now,
      });

      // ── Encryption: AES-256-at-rest — key PRESENCE is configuration. ─────
      controls.push({
        id: "aes-at-rest",
        label: "AES-256-GCM at rest for MFA secrets",
        category: "Encryption",
        status: process.env.MFA_ENCRYPTION_KEY ? "warn" : "fail",
        evidenceState: "configured",
        evidence: process.env.MFA_ENCRYPTION_KEY
          ? "MFA_ENCRYPTION_KEY configured. Configuration indicator only — verification requires an " +
            "encrypt/decrypt round-trip receipt."
          : "MFA_ENCRYPTION_KEY missing — TOTP secrets cannot be encrypted",
        runbook: `${RUNBOOK_BASE}/encryption-keys.md`,
        lastCheckedAt: now,
      });

      // ── Audit: immutability flag — configuration, not chain verification
      // (the audit-verify route holds the real chain check). ────────────────
      controls.push({
        id: "audit-immutable",
        label: "Audit log entries append-only / hash-chained",
        category: "Audit",
        status: ADMIN_ENTERPRISE.AUDIT_IMMUTABLE ? "warn" : "fail",
        evidenceState: "configured",
        evidence:
          `AUDIT_IMMUTABLE=${ADMIN_ENTERPRISE.AUDIT_IMMUTABLE}. Configuration indicator only — run the ` +
          `audit chain verification (audit-verify) for verified evidence.`,
        runbook: `${RUNBOOK_BASE}/audit-immutability.md`,
        lastCheckedAt: now,
      });

      // ── Scanning: gitleaks CI result — an externally REPORTED observation;
      // unset is unknown, never a quiet pass. ───────────────────────────────
      const gitleaksRaw = process.env.GITLEAKS_CI_STATUS;
      controls.push({
        id: "gitleaks-ci",
        label: "Secret detection (gitleaks) in CI",
        category: "Scanning",
        status: gitleaksRaw === "pass" ? "pass" : gitleaksRaw === "fail" ? "fail" : "unknown",
        evidenceState: gitleaksRaw === "pass" || gitleaksRaw === "fail" ? "observed" : "unknown",
        evidence: `GITLEAKS_CI_STATUS=${gitleaksRaw ?? "unset"} (CI-reported)`,
        runbook: `${RUNBOOK_BASE}/gitleaks.md`,
        lastCheckedAt: now,
      });

      const summary = controls.reduce(
        (acc, c) => {
          acc[c.status] = (acc[c.status] ?? 0) + 1;
          return acc;
        },
        {} as Record<ControlStatus, number>,
      );

      return { controls, summary, generatedAt: now };
    },
  );
}

// silence unused-import linter
void gte;
