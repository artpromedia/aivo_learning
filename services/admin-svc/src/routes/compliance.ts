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
import { users, auditEvents, securityVendors, securityVulnerabilities } from "@aivo/db";
import {
  ADMIN_ENTERPRISE,
  ENTERPRISE_ADMIN_ROLES,
  PLATFORM_ADMIN_ROLES,
  getPublicKeyPEM,
} from "@aivo/security";
import { sql, gte, inArray, and, asc } from "drizzle-orm";
import { capabilityPreHandler, requireCapability } from "../lib/auth.js";
import {
  getAdminSvcComplianceControlsSchema,
  getAdminSvcComplianceVendorRiskSchema,
  getAdminSvcComplianceVulnerabilitiesSchema,
} from "./schemas.js";
import {
  UUID_RE,
  decodeKeyset,
  encodeKeyset,
  likePattern,
  parseLimit,
  parseSearch,
  rowsOf,
  sendInvalid,
  sendUnavailable,
} from "../lib/console-reads.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformCapabilityPolicy } from "../lib/owner-route-policy.js";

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
      preHandler: [requirePlatformCapabilityPolicy, capabilityPreHandler("compliance.read")],
    },
    async (req, reply) => {
      // Addendum C6 (additive): `category` and `evidenceState` filters
      // (comma-separated, validated). `summary` stays over EVERY control;
      // `matched` counts the filtered list; `filters` echoes the request.
      const q = (req.query ?? {}) as Record<string, string | undefined>;
      const categoryFilter = parseEnumList(q.category, CONTROL_CATEGORIES);
      if (categoryFilter === null) return sendInvalid(reply, "invalid_category", { allowed: CONTROL_CATEGORIES });
      const evidenceFilter = parseEnumList(q.evidenceState, EVIDENCE_STATES);
      if (evidenceFilter === null) {
        return sendInvalid(reply, "invalid_evidence_state", { allowed: EVIDENCE_STATES });
      }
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

      const filtered = controls.filter(
        (c) =>
          (!categoryFilter || categoryFilter.includes(c.category)) &&
          (!evidenceFilter || evidenceFilter.includes(c.evidenceState)),
      );
      return {
        controls: filtered,
        summary,
        generatedAt: now,
        matched: filtered.length,
        filters: { category: categoryFilter, evidenceState: evidenceFilter },
        readAt: now,
      };
    },
  );

  // ── Addendum C6: vendor-risk and vulnerability reads for the compliance
  // console. Sources: security_vendors / security_vulnerabilities (the
  // Security register). AuthZ policy: the source's own authority,
  // `security.read` — compliance.read alone does NOT widen access to the
  // vendor/vulnerability register. Cursor lists; totals over the whole
  // register (independent of page and filters); `state: "empty"` when the
  // register has no rows; 503 when it cannot be read.
  app.get(
    "/api/admin-svc/compliance/vendor-risk",
    { schema: getAdminSvcComplianceVendorRiskSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "security.read"))) return;
      const q = (req.query ?? {}) as Record<string, string | undefined>;
      const limit = parseLimit(q.limit, 50, 200);
      if (limit === null) return sendInvalid(reply, "invalid_limit", { min: 1, max: 200 });
      if (q.riskTier && !VENDOR_TIERS.includes(q.riskTier)) {
        return sendInvalid(reply, "invalid_risk_tier", { allowed: VENDOR_TIERS });
      }
      if (q.approved !== undefined && q.approved !== "true" && q.approved !== "false") {
        return sendInvalid(reply, "invalid_approved");
      }
      const search = parseSearch(q.q);
      if (!search.ok) return sendInvalid(reply, "invalid_q");
      const cursor = decodeKeyset(q.cursor, (v) =>
        typeof v.name === "string" && typeof v.id === "string" && UUID_RE.test(v.id) ? { name: v.name, id: v.id } : null,
      );
      if (cursor === null) return sendInvalid(reply, "invalid_cursor");

      const conds: any[] = [];
      if (q.riskTier) conds.push(sql`${securityVendors.riskTier} = ${q.riskTier}`);
      if (q.approved !== undefined) conds.push(sql`${securityVendors.approved} = ${q.approved === "true"}`);
      if (search.value) conds.push(sql`${securityVendors.name} ILIKE ${likePattern(search.value)}`);
      if (cursor) conds.push(sql`(${securityVendors.name}, ${securityVendors.id}) > (${cursor.name}, ${cursor.id}::uuid)`);
      try {
        const fetched = await db
          .select()
          .from(securityVendors)
          .where(conds.length ? and(...conds) : undefined)
          .orderBy(asc(securityVendors.name), asc(securityVendors.id))
          .limit(limit + 1);
        const page = fetched.slice(0, limit);
        const last = page[page.length - 1];
        const [t] = rowsOf<Record<string, number | string | null>>(
          await db.execute(sql`
            SELECT COUNT(*)::int AS total,
                   COUNT(*) FILTER (WHERE approved)::int AS approved,
                   COUNT(*) FILTER (WHERE NOT approved)::int AS unapproved,
                   COUNT(*) FILTER (WHERE risk_tier = 'tier1')::int AS tier1,
                   COUNT(*) FILTER (WHERE risk_tier = 'tier2')::int AS tier2,
                   COUNT(*) FILTER (WHERE risk_tier = 'tier3')::int AS tier3,
                   COUNT(*) FILTER (WHERE processes_learner_data)::int AS learner_data,
                   COUNT(*) FILTER (WHERE processes_learner_data AND NOT dpa_signed)::int AS learner_data_without_dpa,
                   COUNT(*) FILTER (WHERE last_reviewed_at < now() - interval '365 days')::int AS review_overdue,
                   to_char(max(updated_at), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS source_as_of
            FROM security_vendors
          `),
        );
        const total = Number(t?.total ?? 0);
        return {
          state: total === 0 ? "empty" : "available",
          items: page.map(mapVendorRisk),
          nextCursor: fetched.length > limit && last ? encodeKeyset({ name: last.name, id: last.id }) : null,
          limit,
          totals: {
            vendors: total,
            approved: Number(t?.approved ?? 0),
            unapproved: Number(t?.unapproved ?? 0),
            byRiskTier: { tier1: Number(t?.tier1 ?? 0), tier2: Number(t?.tier2 ?? 0), tier3: Number(t?.tier3 ?? 0) },
            processesLearnerData: Number(t?.learner_data ?? 0),
            learnerDataWithoutDpa: Number(t?.learner_data_without_dpa ?? 0),
            reviewOverdue: Number(t?.review_overdue ?? 0),
            reviewOverdueRule: "last_reviewed_at older than 365 days",
          },
          filters: { riskTier: q.riskTier ?? null, approved: q.approved === undefined ? null : q.approved === "true", q: search.value },
          readAt: new Date().toISOString(),
          sourceAsOf: isoOrNull(t?.source_as_of),
        };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "vendor-risk read failed");
        return sendUnavailable(reply);
      }
    },
  );

  app.get(
    "/api/admin-svc/compliance/vulnerabilities",
    { schema: getAdminSvcComplianceVulnerabilitiesSchema, preHandler: requirePlatformCapabilityPolicy },
    async (req, reply) => {
      if (!(await requireCapability(req, reply, "security.read"))) return;
      const q = (req.query ?? {}) as Record<string, string | undefined>;
      const limit = parseLimit(q.limit, 50, 200);
      if (limit === null) return sendInvalid(reply, "invalid_limit", { min: 1, max: 200 });
      const severity = parseEnumList(q.severity, VULN_SEVERITY_LIST);
      if (severity === null) return sendInvalid(reply, "invalid_severity", { allowed: VULN_SEVERITY_LIST });
      const status = parseEnumList(q.status, VULN_STATUS_LIST);
      if (status === null) return sendInvalid(reply, "invalid_status", { allowed: VULN_STATUS_LIST });
      const search = parseSearch(q.q);
      if (!search.ok) return sendInvalid(reply, "invalid_q");
      const cursor = decodeKeyset(q.cursor, (v) =>
        typeof v.t === "string" && !Number.isNaN(Date.parse(v.t)) && typeof v.id === "string" && UUID_RE.test(v.id)
          ? { t: v.t, id: v.id }
          : null,
      );
      if (cursor === null) return sendInvalid(reply, "invalid_cursor");

      const discoveredMs = sql`date_trunc('milliseconds', ${securityVulnerabilities.discoveredAt})`;
      const conds: any[] = [];
      if (severity) conds.push(inArray(securityVulnerabilities.severity, severity));
      if (status) conds.push(inArray(securityVulnerabilities.status, status));
      if (search.value) {
        const pat = likePattern(search.value);
        conds.push(
          sql`(${securityVulnerabilities.title} ILIKE ${pat} OR coalesce(${securityVulnerabilities.cveId}, '') ILIKE ${pat} OR ${securityVulnerabilities.affectedComponent} ILIKE ${pat})`,
        );
      }
      if (cursor) {
        conds.push(sql`(${discoveredMs}, ${securityVulnerabilities.id}) < (${cursor.t}::timestamp, ${cursor.id}::uuid)`);
      }
      try {
        const fetched = await db
          .select()
          .from(securityVulnerabilities)
          .where(conds.length ? and(...conds) : undefined)
          .orderBy(sql`${discoveredMs} DESC`, sql`${securityVulnerabilities.id} DESC`)
          .limit(limit + 1);
        const page = fetched.slice(0, limit);
        const last = page[page.length - 1];
        const totalsRows = rowsOf<{ status: string; severity: string; count: number }>(
          await db.execute(sql`
            SELECT status, severity, COUNT(*)::int AS count
            FROM security_vulnerabilities GROUP BY status, severity
          `),
        );
        const [meta] = rowsOf<{ oldest_open: unknown; source_as_of: unknown }>(
          await db.execute(sql`
            SELECT to_char(min(discovered_at) FILTER (WHERE status IN ('open', 'triaged')), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS oldest_open,
                   to_char(max(updated_at), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS source_as_of
            FROM security_vulnerabilities
          `),
        );
        const byStatus: Record<string, number> = Object.fromEntries(VULN_STATUS_LIST.map((x) => [x, 0]));
        const openBySeverity: Record<string, number> = Object.fromEntries(VULN_SEVERITY_LIST.map((x) => [x, 0]));
        let total = 0;
        for (const r of totalsRows) {
          const n = Number(r.count);
          total += n;
          byStatus[r.status] = (byStatus[r.status] ?? 0) + n;
          if (r.status === "open" || r.status === "triaged") {
            openBySeverity[r.severity] = (openBySeverity[r.severity] ?? 0) + n;
          }
        }
        return {
          state: total === 0 ? "empty" : "available",
          items: page.map(mapVulnerability),
          nextCursor:
            fetched.length > limit && last
              ? encodeKeyset({ t: new Date(last.discoveredAt).toISOString(), id: last.id })
              : null,
          limit,
          totals: {
            vulnerabilities: total,
            byStatus,
            openBySeverity,
            openRule: "status in (open, triaged)",
            oldestOpenDiscoveredAt: isoOrNull(meta?.oldest_open),
          },
          filters: { severity, status, q: search.value },
          readAt: new Date().toISOString(),
          sourceAsOf: isoOrNull(meta?.source_as_of),
        };
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "vulnerability read failed");
        return sendUnavailable(reply);
      }
    },
  );
}

const CONTROL_CATEGORIES = ["Auth", "Access", "Network", "Encryption", "Audit", "Scanning"] as const;
const EVIDENCE_STATES = ["configured", "observed", "verified", "stale", "unknown"] as const;
const VENDOR_TIERS: readonly string[] = ["tier1", "tier2", "tier3"];
const VULN_SEVERITY_LIST = ["low", "medium", "high", "critical"] as const;
const VULN_STATUS_LIST = ["open", "triaged", "fixed", "wontfix"] as const;

/** Comma list of enum values: undefined/"" → null filter (all); any unknown → null-sentinel 422. */
function parseEnumList<T extends string>(raw: string | undefined, allowed: readonly T[]): T[] | undefined | null {
  if (raw === undefined || raw === "") return undefined;
  const parts = raw.split(",").map((x) => x.trim()).filter(Boolean);
  if (parts.length === 0 || parts.length > allowed.length) return null;
  for (const x of parts) if (!(allowed as readonly string[]).includes(x)) return null;
  return [...new Set(parts)] as T[];
}

function isoOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  // SQL renders these with to_char(... "Z") — already UTC ISO strings.
  const t = Date.parse(String(v));
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function mapVendorRisk(row: any) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    riskTier: row.riskTier,
    approved: Boolean(row.approved),
    processesLearnerData: Boolean(row.processesLearnerData),
    dpaSigned: Boolean(row.dpaSigned),
    dataResidency: row.dataResidency ?? "",
    lastReviewedAt: row.lastReviewedAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

function mapVulnerability(row: any) {
  return {
    id: row.id,
    title: row.title,
    cveId: row.cveId ?? null,
    severity: row.severity,
    status: row.status,
    source: row.source,
    affectedComponent: row.affectedComponent ?? "",
    fixedIn: row.fixedIn ?? null,
    discoveredAt: row.discoveredAt?.toISOString?.() ?? null,
    resolvedAt: row.resolvedAt?.toISOString?.() ?? null,
  };
}

// silence unused-import linter
void gte;
