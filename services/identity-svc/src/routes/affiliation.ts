/**
 * GEN-ED Curriculum Alignment — learner school-affiliation resolution +
 * parent confirmation (ADR 0013; design boards 1b/2a).
 *
 * The product contract: location only SUGGESTS candidates; an affiliation
 * becomes authoritative when a parent (or a provisioning admin) explicitly
 * confirms it, and that act is recorded — who, when, from which evidence.
 * A ZIP resolving to one district is never auto-confirmed, a street address
 * is never collected, and NO_MATCH is an honest state with a standards
 * fallback, not a dead end.
 *
 * Routes:
 *   POST  /api/curriculum/affiliations/resolve   public, rate-limited
 *   PATCH /api/users/learners/:learnerId/affiliation   parent/admin confirm
 *   GET   /api/users/learners/:learnerId/affiliation   current + history
 *   GET   /api/curriculum/schools/search   tenant-scoped school directory
 */
import { FastifyInstance } from "fastify";
import crypto from "crypto";
import { and, desc, eq, ilike, isNull } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  learnerAffiliationHistory,
  learnerSubjectPrograms,
  learners,
  schools,
  tenants,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import {
  resolveZipToDistricts,
  searchDistricts,
  searchDistrictsByCity,
  normalizeZip,
} from "../services/zip-district-resolver.js";
import { curriculumForConfirmedUsDistrict, frameworkScopeOf, lookupCurriculumAsync } from "../services/curriculum-lookup.js";
import { canonicalizeDistrictId } from "../services/district-id-aliases.js";
import { checkEndpointRateLimit } from "../lib/invite-rate-limit.js";
import { identityRouteLog } from "../lib/route-log.js";

const SCHOOLING_MODES = ["in_school", "homeschool", "hybrid", "not_in_school"] as const;

// Education-context CTX delta — closed vocabularies mirroring
// @aivo/aivo-intelligence-contracts education-context.ts (the
// education-context release gate pins the two lists in sync).
const SCHEDULE_RHYTHMS = [
  "traditional_year",
  "year_round",
  "semesters",
  "trimesters",
  "quarters",
  "custom_cycles",
  "rolling",
] as const;
const SUBJECT_PROVIDER_KINDS = [
  "school",
  "home",
  "co_op",
  "virtual_program",
  "private_tutor",
  "other",
] as const;
const SUBJECT_CURRICULUM_AUTHORITIES = [
  "school",
  "district",
  "parent",
  "co_op",
  "virtual_program",
  "private_tutor",
  "jurisdiction",
] as const;

const CONFIRMATION_SOURCES = ["parent_selection", "admin_provisioning", "roster_import"] as const;

/** Roles that may confirm/change an affiliation on behalf of a family. */
const AFFILIATION_ADMIN_ROLES = [
  "DISTRICT_ADMIN",
  "SCHOOL_ADMIN",
  "SPED_LEAD",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
  "PLATFORM_ADMIN",
];

const COUNTRY_RE = /^[A-Za-z]{2,8}$/;
const REGION_RE = /^[\p{L}\p{M}\p{N} .'’_-]{0,64}$/u;
const ONBOARDING_DISTRICT_FIELDS = new Set([
  "schoolingMode", "districtId", "districtName", "postalCode", "gradeLevel", "confirmed", "evidence",
]);

function ipHashOf(req: any): string {
  const ip =
    req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || "unknown";
  return crypto.createHash("sha256").update(String(ip)).digest("hex");
}

function clientIpOf(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

interface Candidate {
  districtId: string;
  districtName: string;
  schoolId: string | null;
  schoolName: string | null;
  region: string | null;
  confidence: number;
  evidence: string[];
  source: string;
}

function candidateFromDistrict(
  d: { ncesId: string; name: string; state: string; weight: number; dominant: boolean },
  evidence: string[],
  confidence: number,
): Candidate {
  return {
    districtId: d.ncesId,
    districtName: d.name,
    schoolId: null,
    schoolName: null,
    region: d.state || null,
    confidence,
    evidence,
    source: "nces_database",
  };
}

/**
 * Order-insensitive structural equality. Postgres jsonb normalizes object
 * key order, so a request body object and its stored copy can serialize
 * differently while being the same value — canonicalize before comparing.
 */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`).join(",")}}`;
}

/**
 * externalSchool is parent free entry — normalize it once at the boundary:
 * trim every string, and treat a missing/blank name as "no external school"
 * so a whitespace-only name can never masquerade as a school binding.
 */
export function normalizeExternalSchool(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name) return null;
  const out: Record<string, string> = { name };
  for (const key of ["type", "city", "state"] as const) {
    const v = typeof raw[key] === "string" ? (raw[key] as string).trim() : "";
    if (v) out[key] = v;
  }
  return out;
}

/**
 * Shared school-binding rule (PATCH affiliation + the F2 service-internal
 * route): an explicit schoolId must resolve to a school in the LEARNER'S
 * tenant; null/"" clears the link; undefined leaves it untouched. Returns
 * "invalid_school" — never a foreign-tenant id — so affiliation can never
 * point at another tenant's school.
 */
export async function resolveTenantSchoolId(
  tx: any,
  learnerTenantId: string | null,
  requested: unknown,
): Promise<string | null | undefined | "invalid_school"> {
  if (requested === undefined) return undefined;
  if (requested === null || requested === "") return null;
  const [school] = await tx
    .select({ id: schools.id, tenantId: schools.tenantId })
    .from(schools)
    .where(eq(schools.id, String(requested)));
  if (!school || school.tenantId !== learnerTenantId) return "invalid_school";
  return school.id as string;
}

/** Snapshot of the affiliation fields used for history previous/next blobs. */
export function affiliationSnapshot(row: Record<string, any>): Record<string, unknown> {
  return {
    schoolingMode: row.schoolingMode ?? row.schooling_mode ?? null,
    districtId: row.districtId ?? row.district_id ?? null,
    districtName: row.districtName ?? row.district_name ?? null,
    // BX10: the ZIP is jurisdiction context for every schooling mode — in
    // the snapshot so history and the no-op replay check cover it.
    zipCode: row.zipCode ?? row.zip_code ?? null,
    schoolId: row.schoolId ?? row.school_id ?? null,
    externalSchool: row.externalSchool ?? row.external_school ?? null,
    academicYear: row.academicYear ?? row.academic_year ?? null,
    gradeLevel: row.gradeLevel ?? row.grade_level ?? null,
    affiliationStatus: row.affiliationStatus ?? row.affiliation_status ?? null,
    classroomHint: row.classroomHint ?? row.classroom_hint ?? null,
    subjectSourcePolicies: row.subjectSourcePolicies ?? row.subject_source_policies ?? null,
    // Education-context CTX delta fields — in the snapshot so history
    // previous/next and idempotency cover them.
    curriculumFramework: row.curriculumFramework ?? row.curriculum_framework ?? null,
    jurisdiction: row.jurisdiction ?? null,
    scheduleRhythm: row.scheduleRhythm ?? row.schedule_rhythm ?? null,
  };
}

export async function registerAffiliationRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  /**
   * Candidate resolution. Accepts a US ZIP or city and international jurisdiction hints and
   * returns confidence-ranked district candidates plus the honest
   * standards-framework fallback for the location. Public (it powers
   * pre-signup onboarding) but rate-limited per IP hash, and it only ever
   * reads the public NCES directory — never tenant data.
   */
  app.post(
    "/api/curriculum/affiliations/resolve",
    {
      schema: {
        tags: ["Curriculum"],
        body: {
          type: "object",
          required: ["country"],
          properties: {
            country: { type: "string", minLength: 2, maxLength: 8 },
            postalCode: { type: "string", maxLength: 20 },
            city: { type: "string", maxLength: 100 },
            region: { type: "string", maxLength: 100 },
            schoolName: { type: "string", maxLength: 255 },
            gradeLevel: { type: "string", maxLength: 20 },
          },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as {
        country: string;
        postalCode?: string;
        city?: string;
        region?: string;
        schoolName?: string;
        gradeLevel?: string;
      };

      const rl = await checkEndpointRateLimit(db, "affiliation_resolve", ipHashOf(req), {
        hourLimit: 60,
        dayLimit: 300,
      });
      if (!rl.ok) {
        return reply
          .code(429)
          .header("Retry-After", String(Math.ceil(rl.retryAfterMs / 1000)))
          .send({ error: "Too many lookups. Try again later." });
      }

      const country = (body.country || "").trim().toUpperCase();
      if (!COUNTRY_RE.test(country)) {
        return reply.code(400).send({ error: "invalid_country" });
      }
      const region = (body.region || "").trim();
      if (region && !REGION_RE.test(region)) {
        return reply.code(400).send({ error: "invalid_region" });
      }
      const city = (body.city || "").trim();
      const postal = (body.postalCode || "").trim();
      if (country === "US" && !postal && !city) {
        return reply.code(400).send({ error: "postal_code_or_city_required" });
      }
      if (country === "US" && postal && !normalizeZip(postal)) {
        return reply.code(400).send({ error: "invalid_postal_code" });
      }

      const candidates: Candidate[] = [];
      let queryKind: "zip" | "city" | "name" | "region" | "country" = country === "US"
        ? (postal ? "zip" : "city")
        : (region ? "region" : "country");
      let zipResolution: Record<string, unknown> | null = null;

      if (country === "US" && postal) {
        const zip = await resolveZipToDistricts(postal);
        // BX10: the typed outcome travels with the candidates — a ZIP that
        // spans districts is `multiple_candidates` and the family picks;
        // a PO-box ZIP reached its district through the ZIP→ZCTA crosswalk.
        zipResolution = {
          status: zip.status,
          resolvedVia: zip.resolvedVia,
          zcta: zip.zcta,
        };
        if (zip.dominant) {
          candidates.push(
            candidateFromDistrict(
              zip.dominant,
              ["postal_code_overlap"],
              // EDGE weight is 0..1 population overlap; a dominant match
              // with no recorded weight still deserves a strong prior.
              zip.dominant.weight > 0 ? Math.min(0.99, zip.dominant.weight) : 0.75,
            ),
          );
        }
        for (const alt of zip.alternates) {
          candidates.push(
            candidateFromDistrict(
              alt,
              ["postal_code_overlap"],
              alt.weight > 0 ? Math.min(0.9, alt.weight) : 0.3,
            ),
          );
        }
      }

      if (country === "US" && candidates.length === 0 && city) {
        for (const d of await searchDistrictsByCity(city, region || undefined)) {
          candidates.push(candidateFromDistrict(d, ["city_match"], 0.5));
        }
      }

      // A school-name hint narrows by district-name search as a last resort
      // (there is no public national school directory in this deployment).
      if (country === "US" && candidates.length === 0 && body.schoolName?.trim()) {
        for (const d of await searchDistricts(body.schoolName.trim(), region || undefined)) {
          candidates.push(candidateFromDistrict(d, ["name_match"], 0.3));
        }
        queryKind = "name";
      }

      // Honest framework fallback for the location — what alignment looks
      // like if no district is confirmed. `pending` means even the framework
      // could not be resolved (manual-review path), surfaced as-is.
      const lookup = await lookupCurriculumAsync({
        zipCode: postal || undefined,
        country,
        region: region || undefined,
      });
      const scope = frameworkScopeOf(lookup);
      const frameworkFallback = {
        framework: scope === "unresolved" ? null : lookup.curriculumFramework,
        status: scope === "unresolved" ? "unresolved" : "standards_aligned",
        jurisdiction: lookup.jurisdiction ?? null,
        scope,
      };

      return {
        // Confirmation is ALWAYS required — even a single candidate is never
        // auto-confirmed (design invariant: only the parent confirms).
        requiresConfirmation: true,
        queryKind,
        candidates,
        ...(zipResolution ? { zipResolution } : {}),
        frameworkFallback,
      };
    },
  );

  /**
   * Tenant-scoped school directory search for the school picker. Returns
   * ONLY schools in the caller's own tenant — a public national school
   * directory does not exist in this deployment, so out-of-tenant schools
   * are captured as `externalSchool` free entry instead. Never leaks other
   * tenants' school names.
   */
  app.get(
    "/api/curriculum/schools/search",
    {
      schema: {
        tags: ["Curriculum"],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: "object",
          required: ["q"],
          properties: { q: { type: "string", minLength: 2, maxLength: 100 } },
        },
      },
      preHandler: authenticate,
    },
    async (req) => {
      const user = (req as any).user;
      const { q } = req.query as { q: string };
      if (!user.tenantId) return { schools: [] };
      const rows = await db
        .select({
          id: schools.id,
          name: schools.name,
          city: schools.city,
          state: schools.state,
          gradeLevels: schools.gradeLevels,
        })
        .from(schools)
        .where(and(eq(schools.tenantId, user.tenantId), ilike(schools.name, `%${q}%`)))
        .limit(25);
      return { schools: rows };
    },
  );

  /**
   * Confirm (or change) a learner's school affiliation. The ONLY write path
   * that can mark an affiliation `confirmed`; it always records the acting
   * human, the timestamp, and the resolution evidence, and appends to the
   * affiliation history (old affiliations are end-dated there — completed
   * sessions keep their original provenance regardless).
   */
  app.patch(
    "/api/users/learners/:learnerId/affiliation",
    {
      schema: {
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["schoolingMode"],
          properties: {
            schoolingMode: { type: "string" },
            // District/school identity is intentionally CLEARABLE: the
            // handler treats null as "clear", so the schema must accept it.
            // (This used to be type:"string" only, which rejected the
            // external-school-only payload clients sent with explicit nulls
            // before the handler could run.)
            districtId: { type: ["string", "null"], maxLength: 100 },
            districtName: { type: ["string", "null"], maxLength: 255 },
            // BX10: the postal code the family typed at resolve. Persisted
            // for EVERY schooling mode (jurisdiction context); a US ZIP is
            // resolved server-side to its NCES LEAID. null clears it.
            postalCode: { type: ["string", "null"], maxLength: 20 },
            schoolId: { type: ["string", "null"], maxLength: 64 },
            externalSchool: {
              type: ["object", "null"],
              properties: {
                name: { type: "string", maxLength: 255 },
                type: { type: "string", maxLength: 32 },
                city: { type: "string", maxLength: 100 },
                state: { type: "string", maxLength: 100 },
              },
              additionalProperties: false,
            },
            academicYear: { type: "string", maxLength: 20 },
            gradeLevel: { type: "string", maxLength: 20 },
            classroomHint: { type: "string", maxLength: 255 },
            confirmed: { type: "boolean" },
            confirmationSource: { type: "string", maxLength: 32 },
            subjectSourcePolicies: { type: "object", additionalProperties: { type: "string" } },
            evidence: { type: "object" },
            dispute: { type: "boolean" },
            // Education-context CTX delta — same command, extended fields.
            curriculumFramework: { type: ["string", "null"], maxLength: 100 },
            jurisdiction: { type: ["string", "null"], maxLength: 120 },
            scheduleRhythm: { type: ["string", "null"], maxLength: 24 },
            /** ISO date a context CHANGE takes effect (end-dates live
             *  subject programs and stamps the new ones). */
            effectiveFrom: { type: "string", maxLength: 10 },
            /** The assessment submission / context update producing this
             *  projection, e.g. "assessment:<id>:v<version>". */
            sourceRef: { type: "string", maxLength: 128 },
            /** Normalized multi-provider subject programs (replaces the
             *  LIVE rows for each supplied subject). */
            subjectPrograms: {
              type: "array",
              maxItems: 24,
              items: {
                type: "object",
                required: ["subject", "providerKind", "curriculumAuthority"],
                additionalProperties: false,
                properties: {
                  subject: { type: "string", minLength: 1, maxLength: 64 },
                  providerKind: { type: "string", maxLength: 24 },
                  providerName: { type: ["string", "null"], maxLength: 255 },
                  curriculumAuthority: { type: "string", maxLength: 32 },
                  authorityRole: { type: "string", maxLength: 16 },
                  confirmed: { type: "boolean" },
                },
              },
            },
          },
        },
        response: {
          200: {
            type: "object",
            additionalProperties: true,
            properties: {
              learnerId: { type: "string" },
              affiliation: { type: "object", additionalProperties: true },
              confirmed: { type: "boolean" },
              idempotent: { type: "boolean" },
              parentConfirmedAt: {},
            },
            required: ["learnerId", "affiliation", "confirmed"],
          },
          422: {
            type: "object",
            additionalProperties: false,
            properties: { error: { type: "string" } },
            required: ["error"],
          },
          400: {
            type: "object",
            additionalProperties: true,
            properties: { error: { type: "string" } },
            required: ["error"],
          },
          403: {
            type: "object",
            additionalProperties: true,
            properties: { error: { type: "string" } },
            required: ["error"],
          },
          404: {
            type: "object",
            additionalProperties: true,
            properties: { error: { type: "string" } },
            required: ["error"],
          },
          409: {
            type: "object",
            additionalProperties: false,
            properties: { error: { type: "string" } },
            required: ["error"],
          },
          500: {
            type: "object",
            additionalProperties: true,
            properties: { error: { type: "string" } },
            required: ["error"],
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as Record<string, any>;

      const isAdmin = AFFILIATION_ADMIN_ROLES.includes(String(user.role));
      if (user.role !== "PARENT" && !isAdmin) {
        return reply.status(403).send({ error: "Not authorized" });
      }

      const rawMode = String(body.schoolingMode || "").trim().toLowerCase();
      const schoolingMode = (SCHOOLING_MODES as readonly string[]).includes(rawMode)
        ? rawMode
        : rawMode === "unknown"
          ? null
          : undefined;
      if (schoolingMode === undefined) {
        return reply.status(400).send({ error: "invalid_schooling_mode" });
      }

      const confirmed = body.confirmed === true;
      const dispute = body.dispute === true;
      const confirmationSource = (CONFIRMATION_SOURCES as readonly string[]).includes(
        String(body.confirmationSource || ""),
      )
        ? String(body.confirmationSource)
        : user.role === "PARENT"
          ? "parent_selection"
          : "admin_provisioning";

      // Education-context CTX delta validation (closed vocabularies — free
      // text can never populate structured context fields).
      if (
        body.scheduleRhythm !== undefined &&
        body.scheduleRhythm !== null &&
        body.scheduleRhythm !== "" &&
        !(SCHEDULE_RHYTHMS as readonly string[]).includes(String(body.scheduleRhythm))
      ) {
        return reply.status(400).send({ error: "invalid_schedule_rhythm" });
      }
      const subjectProgramsInput: Array<Record<string, unknown>> | undefined = Array.isArray(
        body.subjectPrograms,
      )
        ? body.subjectPrograms
        : undefined;
      if (subjectProgramsInput) {
        const primaries = new Set<string>();
        for (const entry of subjectProgramsInput) {
          const subject = String(entry.subject ?? "").trim().toLowerCase();
          if (!subject) return reply.status(400).send({ error: "invalid_subject_program" });
          if (!(SUBJECT_PROVIDER_KINDS as readonly string[]).includes(String(entry.providerKind))) {
            return reply.status(400).send({ error: "invalid_subject_provider" });
          }
          if (
            !(SUBJECT_CURRICULUM_AUTHORITIES as readonly string[]).includes(
              String(entry.curriculumAuthority),
            )
          ) {
            return reply.status(400).send({ error: "invalid_subject_authority" });
          }
          const role = entry.authorityRole === "supplemental" ? "supplemental" : "primary";
          if (role === "primary") {
            // Two primary sources claiming one subject is the explicit
            // hybrid conflict — resolved by the parent, never persisted.
            if (primaries.has(subject)) {
              return reply.status(422).send({ error: "subject_primary_conflict" });
            }
            primaries.add(subject);
          }
        }
      }
      const effectiveFromDate =
        typeof body.effectiveFrom === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.effectiveFrom)
          ? body.effectiveFrom
          : null;

      // Optional client retry token. Recorded in the history row's evidence;
      // a replay carrying the key of the latest recorded change is answered
      // from persisted state without new writes.
      const rawIdempotencyKey = req.headers["idempotency-key"];
      const idempotencyKey =
        typeof rawIdempotencyKey === "string" && rawIdempotencyKey.trim()
          ? rawIdempotencyKey.trim().slice(0, 200)
          : null;

      // BX10 — ZIP + one district id, resolved OUTSIDE the transaction (a
      // lookup failure must never abort the write tx). The postal code is
      // saved for every schooling mode; a US ZIP resolves to its NCES
      // LEAID(s) — directly, or through the ZIP→ZCTA crosswalk for PO-box
      // ZIPs — and any supplied district id is canonicalized to its LEAID.
      const isOnboardingPick = user.role === "PARENT" && body.evidence?.source === "onboarding_zip";
      if (isOnboardingPick && Object.keys(body).some((field) => !ONBOARDING_DISTRICT_FIELDS.has(field))) {
        return reply.status(400).send({ error: "invalid_onboarding_district_fields" });
      }
      // Older approved native builds sent this ZIP in their evidence payload.
      const requestedPostal = body.postalCode === undefined && isOnboardingPick
        ? body.evidence.postalCode
        : body.postalCode;
      const postalRaw =
        requestedPostal === undefined
          ? undefined
          : typeof requestedPostal === "string"
            ? requestedPostal.trim()
            : null;
      const postalZip = postalRaw ? normalizeZip(postalRaw) : null;
      const postalFingerprint = postalRaw ? (postalZip ?? postalRaw.toUpperCase()) : null;
      const zipResolution = postalZip ? await resolveZipToDistricts(postalZip) : null;
      const zipCandidateIds = new Set((zipResolution?.candidates ?? []).map((c) => c.ncesId));
      const requestedDistrictId =
        typeof body.districtId === "string" && body.districtId.trim() ? body.districtId.trim() : null;
      const canonicalRequested = requestedDistrictId
        ? await canonicalizeDistrictId(requestedDistrictId, db)
        : null;
      const requestedLeaid = canonicalRequested?.canonicalNcesId ?? requestedDistrictId;

      // Material request fingerprint: the fields whose silent loss would
      // corrupt the canonical context. A key replay is honored ONLY when
      // these match the change the key recorded — incidental drift (display
      // name, classroom hint) still replays, but a retry that CHANGED the
      // school, mode, dates, or subject programs is a new request, never a
      // stale-state replay. Keys not supplied are omitted (undefined and
      // explicit null must not collapse).
      const normalizedProgramsInput = subjectProgramsInput
        ? subjectProgramsInput
            .map((entry) => ({
              subject: String(entry.subject ?? "").trim().toLowerCase(),
              providerKind: String(entry.providerKind),
              providerName:
                typeof entry.providerName === "string" && entry.providerName.trim()
                  ? entry.providerName.trim()
                  : null,
              curriculumAuthority: String(entry.curriculumAuthority),
              authorityRole: entry.authorityRole === "supplemental" ? "supplemental" : "primary",
              confirmed: confirmed && entry.confirmed !== false,
            }))
            .sort((a, b) =>
              `${a.subject}|${a.authorityRole}|${a.providerKind}|${a.providerName ?? ""}`.localeCompare(
                `${b.subject}|${b.authorityRole}|${b.providerKind}|${b.providerName ?? ""}`,
              ),
            )
        : undefined;
      const requestFingerprint = canonicalJson({
        schoolingMode,
        confirmed,
        dispute,
        ...(body.districtId !== undefined ? { districtId: body.districtId || null } : {}),
        ...(requestedPostal !== undefined ? { postalCode: postalFingerprint } : {}),
        ...(body.schoolId !== undefined ? { schoolId: body.schoolId || null } : {}),
        ...(body.externalSchool !== undefined ? { externalSchool: body.externalSchool ?? null } : {}),
        ...(body.academicYear !== undefined ? { academicYear: body.academicYear || null } : {}),
        ...(body.subjectSourcePolicies !== undefined
          ? { subjectSourcePolicies: body.subjectSourcePolicies ?? {} }
          : {}),
        ...(body.curriculumFramework !== undefined
          ? { curriculumFramework: body.curriculumFramework || null }
          : {}),
        ...(body.jurisdiction !== undefined ? { jurisdiction: body.jurisdiction || null } : {}),
        ...(body.scheduleRhythm !== undefined ? { scheduleRhythm: body.scheduleRhythm || null } : {}),
        ...(effectiveFromDate ? { effectiveFrom: effectiveFromDate } : {}),
        ...(normalizedProgramsInput ? { subjectPrograms: normalizedProgramsInput } : {}),
      });

      // School/district identity only applies to modes that can be
      // school-bound; a homeschool confirmation never records a district
      // connection (invariant 5).
      const schoolBoundMode = schoolingMode === "in_school" || schoolingMode === "hybrid";

      type TxOutcome =
        | { kind: "not_found" }
        | { kind: "forbidden" }
        | { kind: "released"; releasedAt: Date | string }
        | { kind: "invalid_school" }
        | { kind: "unbound" }
        | { kind: "invalid_postal_code" }
        | { kind: "onboarding_location_changed" }
        | { kind: "ineligible_onboarding_affiliation" }
        | { kind: "district_not_in_postal_code" }
        | { kind: "idempotent"; learner: Record<string, any> }
        | { kind: "written"; updated: Record<string, any> };

      let outcome: TxOutcome;
      try {
        // ONE transaction around the authorization recheck, learner update,
        // history insert, and audit append: a failure anywhere rolls back
        // everything, so the client's "Nothing was changed" recovery copy
        // stays literally true.
        outcome = await db.transaction(async (tx: any): Promise<TxOutcome> => {
          // Lock + reload the learner first; authorization is evaluated
          // against the row as it exists inside this transaction.
          const [learner] = await tx
            .select()
            .from(learners)
            .where(eq(learners.id, learnerId))
            .for("update");
          if (!learner) return { kind: "not_found" };
          if (user.role === "PARENT" && learner.parentId !== user.sub) {
            return { kind: "forbidden" };
          }
          if (learner.tenantId !== user.tenantId && user.role !== "PLATFORM_ADMIN") {
            return { kind: "forbidden" };
          }
          // Round 2 / R: a learner released from the district is no longer
          // the district's. Its school/district admins cannot edit the
          // affiliation, and nobody can attach the learner to one of that
          // district's campuses again through this route.
          if (learner.districtReleasedAt && isAdmin && user.role !== "PLATFORM_ADMIN") {
            return { kind: "released", releasedAt: learner.districtReleasedAt };
          }

          // A tenant school id must exist in the learner's tenant — school
          // affiliation can never point at another tenant's school.
          const resolved = await resolveTenantSchoolId(tx, learner.tenantId, body.schoolId);
          if (resolved === "invalid_school") return { kind: "invalid_school" };
          if (learner.districtReleasedAt && resolved) {
            return { kind: "released", releasedAt: learner.districtReleasedAt };
          }
          const schoolId = resolved;

          const externalSchool =
            body.externalSchool !== undefined
              ? normalizeExternalSchool(body.externalSchool)
              : undefined;

          const previous = affiliationSnapshot(learner);
          const now = new Date();
          const update: Record<string, unknown> = {
            schoolingMode,
            affiliationStatus: dispute ? "disputed" : confirmed ? "confirmed" : "unconfirmed",
            confirmationSource,
            affiliationEvidence:
              body.evidence && typeof body.evidence === "object" ? body.evidence : {},
            updatedAt: now,
          };
          if (confirmed) {
            update.parentConfirmedAt = now;
            update.affiliationConfirmedBy = user.sub;
          }
          // BX10 — ZIP for every mode. A US learner's postal code must be a
          // real 5-digit ZIP; other countries keep their postal code as typed
          // (no NCES lookup applies to them).
          const learnerIsUs = String(learner.country ?? "US").toUpperCase() === "US";
          let zipEvidence: Record<string, unknown> | null = null;
          if (postalRaw !== undefined) {
            if (postalRaw && learnerIsUs && !postalZip) return { kind: "invalid_postal_code" };
            update.zipCode = postalRaw ? (learnerIsUs ? postalZip : postalRaw) : null;
          }
          const usZip = postalRaw !== undefined && learnerIsUs && postalZip ? zipResolution : null;
          const candidateById = (id: string | null | undefined) =>
            id ? usZip?.candidates.find((c) => c.ncesId === id) ?? null : null;
          if (isOnboardingPick) {
            if (!learnerIsUs || !postalZip || normalizeZip(learner.zipCode ?? "") !== postalZip) {
              return { kind: "onboarding_location_changed" };
            }
            const candidate = candidateById(requestedLeaid);
            if (!candidate || !confirmed || dispute) return { kind: "district_not_in_postal_code" };

            const [tenant] = await tx.select({ type: tenants.type }).from(tenants).where(eq(tenants.id, learner.tenantId));
            if (tenant?.type !== "B2C_FAMILY" || learner.schoolId || learner.externalSchool || learner.districtReleasedAt ||
              (learner.districtId && learner.districtId !== candidate.ncesId) ||
              (learner.confirmationSource && learner.confirmationSource !== "parent_selection")) {
              return { kind: "ineligible_onboarding_affiliation" };
            }
            if (learner.affiliationStatus === "confirmed" && learner.districtId === candidate.ncesId &&
              learner.affiliationConfirmedBy === user.sub && learner.affiliationEvidence?.source === "onboarding_zip") {
              return { kind: "idempotent", learner };
            }
            if (learner.affiliationStatus && learner.affiliationStatus !== "unconfirmed") {
              return { kind: "ineligible_onboarding_affiliation" };
            }
            update.schoolingMode = learner.schoolingMode;

            // Use NCES's candidate state/name, not the display values echoed by the form.
            const curriculum = curriculumForConfirmedUsDistrict(candidate.state);
            if (curriculum) {
              update.region = candidate.state;
              update.curriculumFramework = curriculum.curriculumFramework;
              update.curriculumSource = curriculum.curriculumAlignment.source;
              update.curriculumAlignment = {
                ...(learner.curriculumAlignment ?? {}),
                ...curriculum.curriculumAlignment,
                districtId: candidate.ncesId,
                districtName: candidate.name,
              };
            }
            update.districtId = candidate.ncesId;
            update.districtName = candidate.name;
          }
          let districtIdSource: string | null = null;
          // Why a school-bound learner's ZIP district was NOT applied (null
          // when it was, or when there was nothing to apply).
          let zipDistrictNotApplied: string | null = null;
          if (schoolBoundMode && !isOnboardingPick) {
            // A school-bound child's district comes from the school they
            // attend, not from where the family lives: a transfer/charter
            // school or an address change must never silently move them to
            // the home district's DISTRICT-scope curricula. The ZIP fills
            // the district only when nothing binds it yet — no stored
            // district and no school binding (sent now or already stored).
            const boundSchoolId = schoolId !== undefined ? schoolId : learner.schoolId ?? null;
            const boundExternal = externalSchool !== undefined ? externalSchool : learner.externalSchool ?? null;
            const boundExternalName =
              boundExternal && typeof boundExternal === "object"
                ? String((boundExternal as Record<string, unknown>).name ?? "").trim()
                : "";
            if (body.districtId !== undefined) {
              // The family's/admin's explicit choice wins (a district found
              // through search may legitimately lie outside the ZIP), stored
              // as its canonical LEAID.
              update.districtId = requestedLeaid;
              districtIdSource = requestedLeaid ? "explicit" : null;
            } else if (usZip?.status === "single_candidate" && usZip.dominant) {
              if (learner.districtId) {
                zipDistrictNotApplied = "existing_district";
              } else if (boundSchoolId || boundExternalName) {
                zipDistrictNotApplied = "school_binding";
              } else {
                update.districtId = usZip.dominant.ncesId;
                if (body.districtName === undefined) update.districtName = usZip.dominant.name;
                districtIdSource = "zip_single_candidate";
              }
            }
            if (body.districtName !== undefined) update.districtName = body.districtName || null;
            if (schoolId !== undefined) update.schoolId = schoolId;
            if (externalSchool !== undefined) update.externalSchool = externalSchool;
            if (body.classroomHint !== undefined) update.classroomHint = body.classroomHint || null;
          } else if (!isOnboardingPick) {
            // Leaving school-bound modes clears the school linkage; the district
            // hint is kept for jurisdiction/standards context only, and the
            // resolver's home precedence never reads school sources anyway.
            update.schoolId = null;
            update.externalSchool = null;
            update.classroomHint = null;
            // D-30 (BX10): homeschool / not-in-school learners follow their
            // state's standards from their ZIP, so the ZIP's district is
            // recorded as JURISDICTION context only — never a school
            // connection (home precedence reads no school/district sources).
            // It comes from the ZIP alone: one candidate is that district;
            // when the ZIP spans districts only a pick among ITS candidates
            // counts, and with no pick nothing is guessed.
            if (usZip) {
              if (requestedLeaid) {
                const picked = candidateById(requestedLeaid);
                if (!picked) return { kind: "district_not_in_postal_code" };
                update.districtId = picked.ncesId;
                update.districtName = picked.name;
                districtIdSource = "family_pick";
              } else if (usZip.status === "single_candidate" && usZip.dominant) {
                update.districtId = usZip.dominant.ncesId;
                update.districtName = usZip.dominant.name;
                districtIdSource = "zip_single_candidate";
              } else if (usZip.status === "multiple_candidates" && !candidateById(learner.districtId)) {
                update.districtId = null;
                update.districtName = null;
              }
            }
          }
          if (usZip) {
            const finalDistrictId =
              update.districtId !== undefined ? (update.districtId as string | null) : learner.districtId ?? null;
            zipEvidence = {
              postalCode: postalZip,
              status: usZip.status,
              resolvedVia: usZip.resolvedVia,
              zcta: usZip.zcta,
              candidates: usZip.candidates.map((c) => ({ districtId: c.ncesId, weight: c.weight })),
              districtId: finalDistrictId,
              districtIdSource: isOnboardingPick ? "family_pick" : districtIdSource,
              ...(zipDistrictNotApplied ? { zipDistrictNotApplied } : {}),
              districtInPostalCode: finalDistrictId ? zipCandidateIds.has(finalDistrictId) : null,
              dataSource: "nces_database",
            };
          }
          if (canonicalRequested && canonicalRequested.kind !== "nces") {
            zipEvidence = {
              ...(zipEvidence ?? {}),
              districtIdCanonicalizedFrom: { input: canonicalRequested.input, kind: canonicalRequested.kind },
            };
          }
          if (zipEvidence) {
            update.affiliationEvidence = {
              ...(update.affiliationEvidence as Record<string, unknown>),
              zipResolution: zipEvidence,
            };
          }
          if (body.academicYear !== undefined) update.academicYear = body.academicYear || null;
          if (body.gradeLevel !== undefined && body.gradeLevel && !isOnboardingPick) update.gradeLevel = body.gradeLevel;
          if (body.subjectSourcePolicies !== undefined) {
            update.subjectSourcePolicies =
              body.subjectSourcePolicies && typeof body.subjectSourcePolicies === "object"
                ? body.subjectSourcePolicies
                : {};
          }
          // Education-context CTX delta fields — same undefined-skip
          // semantics as every other field of this command.
          if (body.curriculumFramework !== undefined && !isOnboardingPick) {
            update.curriculumFramework = body.curriculumFramework || null;
          }
          if (body.jurisdiction !== undefined) update.jurisdiction = body.jurisdiction || null;
          if (body.scheduleRhythm !== undefined) {
            update.scheduleRhythm = body.scheduleRhythm || null;
          }
          if (typeof body.sourceRef === "string" && body.sourceRef.trim()) {
            // The assessment submission / context update that produced this
            // projection — recorded on the canonical row (the resolver
            // surfaces it) and in the history evidence below.
            const alignment =
              learner.curriculumAlignment && typeof learner.curriculumAlignment === "object"
                ? { ...(learner.curriculumAlignment as Record<string, unknown>) }
                : {};
            alignment.educationContextSourceRef = body.sourceRef.trim();
            update.curriculumAlignment = alignment;
          }

          // School-bound invariant: an in_school/hybrid affiliation must
          // bind to SOMETHING — a district, a tenant school, or an external
          // school. Evaluated on the MERGED result so a partial PATCH (e.g.
          // classroomHint only) on an already-bound learner stays legal, and
          // external-school-only (no district picked) is a fully supported
          // product path.
          const prospective: Record<string, any> = { ...learner, ...update };
          const prospectiveExternalName =
            prospective.externalSchool && typeof prospective.externalSchool === "object"
              ? String((prospective.externalSchool as Record<string, unknown>).name ?? "").trim()
              : "";
          // The invariant gates CONFIRMATIONS — a dispute (or an unconfirmed
          // admin staging write) of an unbound affiliation stays legal, as
          // it always was.
          if (
            schoolBoundMode &&
            confirmed &&
            !dispute &&
            !prospective.districtId &&
            !prospective.schoolId &&
            !prospectiveExternalName
          ) {
            return { kind: "unbound" };
          }

          // Idempotent replays: a retry carrying the latest recorded
          // Idempotency-Key, or a body whose merged result is byte-identical
          // to the persisted affiliation, appends NO new history/audit rows
          // and answers from persisted state.
          if (idempotencyKey) {
            const [latest] = await tx
              .select()
              .from(learnerAffiliationHistory)
              .where(eq(learnerAffiliationHistory.learnerId, learnerId))
              .orderBy(desc(learnerAffiliationHistory.createdAt))
              .limit(1);
            const latestEvidence =
              latest && latest.evidence && typeof latest.evidence === "object"
                ? (latest.evidence as Record<string, unknown>)
                : undefined;
            const latestKey = latestEvidence?.idempotencyKey;
            const latestFingerprint = latestEvidence?.requestFingerprint;
            // Replay only for the SAME actor's retry of the SAME material
            // request — another user reusing a key, or a retry whose
            // material fields changed (a corrected school under a reused
            // key), is a new request, never a stale-state replay.
            if (
              latestKey === idempotencyKey &&
              latest.changedBy === user.sub &&
              (latestFingerprint === undefined || latestFingerprint === requestFingerprint)
            ) {
              return { kind: "idempotent", learner };
            }
          }
          // Snapshot no-op replay — but a confirmation is also an ACT to
          // record: only the actor who already holds the confirmation may be
          // answered from persisted state. A different authorized user
          // re-confirming identical fields still writes (their name and
          // timestamp go on the record).
          const sameConfirmationActor =
            !confirmed ||
            (learner.affiliationConfirmedBy === user.sub &&
              (learner.confirmationSource ?? null) === confirmationSource);
          if (
            sameConfirmationActor &&
            canonicalJson(affiliationSnapshot(prospective)) === canonicalJson(previous)
          ) {
            // The snapshot carries nothing derived from the normalized
            // subject-program rows, so a write whose ONLY change is there
            // (e.g. adding a supplemental tutor program) must not be
            // answered as a no-op: compare the supplied programs to the
            // LIVE rows before replaying.
            let programsMatchLive = true;
            if (normalizedProgramsInput) {
              const liveRows = await tx
                .select({
                  subject: learnerSubjectPrograms.subject,
                  providerKind: learnerSubjectPrograms.providerKind,
                  providerName: learnerSubjectPrograms.providerName,
                  curriculumAuthority: learnerSubjectPrograms.curriculumAuthority,
                  authorityRole: learnerSubjectPrograms.authorityRole,
                  confirmationStatus: learnerSubjectPrograms.confirmationStatus,
                })
                .from(learnerSubjectPrograms)
                .where(
                  and(
                    eq(learnerSubjectPrograms.learnerId, learnerId),
                    isNull(learnerSubjectPrograms.effectiveTo),
                  ),
                );
              type NormalizedProgram = {
                subject: string;
                providerKind: string;
                providerName: string | null;
                curriculumAuthority: string;
                authorityRole: string;
                confirmed: boolean;
              };
              const normalizedLive = liveRows
                .map(
                  (row: Record<string, unknown>): NormalizedProgram => ({
                    subject: String(row.subject),
                    providerKind: String(row.providerKind),
                    providerName: (row.providerName as string | null) ?? null,
                    curriculumAuthority: String(row.curriculumAuthority),
                    authorityRole: String(row.authorityRole),
                    confirmed: row.confirmationStatus === "confirmed",
                  }),
                )
                .sort((a: NormalizedProgram, b: NormalizedProgram) =>
                  `${a.subject}|${a.authorityRole}|${a.providerKind}|${a.providerName ?? ""}`.localeCompare(
                    `${b.subject}|${b.authorityRole}|${b.providerKind}|${b.providerName ?? ""}`,
                  ),
                );
              programsMatchLive =
                canonicalJson(normalizedLive) === canonicalJson(normalizedProgramsInput);
            }
            if (programsMatchLive) {
              return { kind: "idempotent", learner };
            }
          }

          await tx.update(learners).set(update).where(eq(learners.id, learnerId));

          // Normalized subject-program records (CTX delta): the supplied
          // subjects REPLACE their live rows — the old ones are end-dated
          // (never deleted: effective-dated history), the new ones start at
          // effectiveFrom (or today). The partial unique index refuses a
          // second live primary, so a conflict can never slip through even
          // under concurrency.
          let subjectProgramsWritten = 0;
          if (subjectProgramsInput) {
            const startDate = effectiveFromDate ?? now.toISOString().slice(0, 10);
            const subjectsTouched = [
              ...new Set(
                subjectProgramsInput.map((e) => String(e.subject).trim().toLowerCase()),
              ),
            ];
            for (const subject of subjectsTouched) {
              await tx
                .update(learnerSubjectPrograms)
                .set({ effectiveTo: startDate, updatedAt: now })
                .where(
                  and(
                    eq(learnerSubjectPrograms.learnerId, learnerId),
                    eq(learnerSubjectPrograms.subject, subject),
                    isNull(learnerSubjectPrograms.effectiveTo),
                  ),
                );
            }
            for (const entry of subjectProgramsInput) {
              const entryConfirmed = confirmed && entry.confirmed !== false;
              await tx.insert(learnerSubjectPrograms).values({
                learnerId,
                subject: String(entry.subject).trim().toLowerCase(),
                providerKind: String(entry.providerKind),
                providerName:
                  typeof entry.providerName === "string" && entry.providerName.trim()
                    ? entry.providerName.trim()
                    : null,
                curriculumAuthority: String(entry.curriculumAuthority),
                authorityRole: entry.authorityRole === "supplemental" ? "supplemental" : "primary",
                confirmationStatus: entryConfirmed ? "confirmed" : "unconfirmed",
                confirmedBy: entryConfirmed ? user.sub : null,
                confirmedAt: entryConfirmed ? now : null,
                effectiveFrom: startDate,
                sourceKind:
                  typeof body.sourceRef === "string" && body.sourceRef.startsWith("assessment:")
                    ? "assessment"
                    : "context_update",
                sourceRef:
                  typeof body.sourceRef === "string" && body.sourceRef.trim()
                    ? body.sourceRef.trim()
                    : null,
              });
              subjectProgramsWritten += 1;
            }
          }

          const changeType = dispute
            ? "disputed"
            : previous.schoolingMode !== schoolingMode && previous.schoolingMode != null
              ? "mode_changed"
              : previous.schoolId && schoolId !== undefined && schoolId !== previous.schoolId
                ? "school_changed"
                : previous.districtId &&
                    update.districtId !== undefined &&
                    update.districtId !== previous.districtId
                  ? "district_changed"
                  : "confirmed";

          const [updated] = await tx.select().from(learners).where(eq(learners.id, learnerId));
          await tx.insert(learnerAffiliationHistory).values({
            learnerId,
            changedBy: user.sub,
            changeType,
            previous,
            next: affiliationSnapshot(updated),
            evidence: {
              ...(body.evidence && typeof body.evidence === "object" ? body.evidence : {}),
              ...(idempotencyKey ? { idempotencyKey } : {}),
              // Material-fields fingerprint of THIS request — the replay
              // guard: a later retry reusing the key replays only when its
              // material fields still match this recorded change.
              requestFingerprint,
              ...(typeof body.sourceRef === "string" && body.sourceRef.trim()
                ? { sourceRef: body.sourceRef.trim() }
                : {}),
              ...(effectiveFromDate ? { effectiveFrom: effectiveFromDate } : {}),
              ...(subjectProgramsWritten > 0 ? { subjectProgramsWritten } : {}),
              ...((update.affiliationEvidence as Record<string, unknown>)?.zipResolution
                ? { zipResolution: (update.affiliationEvidence as Record<string, unknown>).zipResolution }
                : {}),
            },
          });

          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId: learner.tenantId || null,
            userId: user.sub,
            eventType: dispute
              ? "LEARNER_AFFILIATION_DISPUTED"
              : confirmed
                ? "LEARNER_AFFILIATION_CONFIRMED"
                : "LEARNER_AFFILIATION_UPDATED",
            resourceType: "learner",
            resourceId: learnerId,
            details: {
              changeType,
              schoolingMode,
              districtId: updated.districtId ?? null,
              schoolId: updated.schoolId ?? null,
              confirmationSource,
              // ZIP itself stays out of the audit details (location PII).
              ...(postalRaw !== undefined ? { postalCodeUpdated: true } : {}),
            },
            ipAddress: clientIpOf(req),
            userAgent: (req.headers["user-agent"] as string) || null,
          });

          return { kind: "written", updated };
        });
      } catch (err) {
        // A history or audit failure rolled the WHOLE transaction back — the
        // learner row is untouched. Log without learner PII (no names,
        // school names, emails, or tokens).
        identityRouteLog.logger.error({ err, learnerId, route: "affiliation_patch" }, "affiliation write rolled back");
        return reply.status(500).send({ error: "affiliation_write_failed" });
      }

      // BX10: every ranked candidate travels back with the typed status, so a
      // client can ask the family to pick when the ZIP spans districts.
      const zipResolutionBody = zipResolution
        ? {
            postalCode: zipResolution.zip,
            status: zipResolution.status,
            resolvedVia: zipResolution.resolvedVia,
            zcta: zipResolution.zcta,
            candidates: zipResolution.candidates.map((c) => ({
              districtId: c.ncesId,
              districtName: c.name,
              state: c.state,
              weight: c.weight,
            })),
          }
        : null;
      switch (outcome.kind) {
        case "not_found":
          return reply.status(404).send({ error: "Learner not found" });
        case "forbidden":
          return reply.status(403).send({ error: "Not authorized" });
        case "released":
          return reply.status(403).send({
            error: "This learner was released from the district; school and district access has ended",
            code: "learner_released",
            releasedAt: new Date(outcome.releasedAt).toISOString(),
          });
        case "invalid_school":
          return reply.status(400).send({ error: "invalid_school" });
        case "unbound":
          return reply.status(422).send({ error: "district_or_external_school_required" });
        case "invalid_postal_code":
          return reply.status(400).send({ error: "invalid_postal_code" });
        case "onboarding_location_changed":
          return reply.status(409).send({ error: "onboarding_location_changed" });
        case "ineligible_onboarding_affiliation":
          return reply.status(409).send({ error: "ineligible_onboarding_affiliation" });
        case "district_not_in_postal_code":
          return reply.status(400).send({
            error: "district_not_in_postal_code",
            candidates: (zipResolution?.candidates ?? []).map((c) => ({
              districtId: c.ncesId,
              districtName: c.name,
              state: c.state,
              weight: c.weight,
            })),
          });
        case "idempotent":
          return {
            learnerId,
            affiliation: affiliationSnapshot(outcome.learner),
            confirmed,
            idempotent: true,
            parentConfirmedAt: outcome.learner.parentConfirmedAt ?? null,
            ...(zipResolutionBody ? { zipResolution: zipResolutionBody } : {}),
          };
        case "written":
          return {
            learnerId,
            affiliation: affiliationSnapshot(outcome.updated),
            confirmed,
            parentConfirmedAt: outcome.updated.parentConfirmedAt ?? null,
            ...(zipResolutionBody ? { zipResolution: zipResolutionBody } : {}),
          };
      }
    },
  );

  /** Current affiliation + change history for the learner. */
  app.get(
    "/api/users/learners/:learnerId/affiliation",
    {
      schema: { tags: ["Users"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };

      const isAdmin = AFFILIATION_ADMIN_ROLES.includes(String(user.role));
      if (user.role !== "PARENT" && !isAdmin) {
        return reply.status(403).send({ error: "Not authorized" });
      }
      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (user.role === "PARENT" && learner.parentId !== user.sub) {
        return reply.status(403).send({ error: "Not authorized" });
      }
      if (learner.tenantId !== user.tenantId && user.role !== "PLATFORM_ADMIN") {
        return reply.status(403).send({ error: "Not authorized" });
      }
      // Round 2 / R: the district's admins lose access to a released
      // learner; the parent keeps reading the history.
      if (learner.districtReleasedAt && isAdmin && user.role !== "PLATFORM_ADMIN") {
        return reply.status(403).send({
          error: "This learner was released from the district; school and district access has ended",
          code: "learner_released",
          releasedAt: new Date(learner.districtReleasedAt).toISOString(),
        });
      }

      const history = await db
        .select()
        .from(learnerAffiliationHistory)
        .where(eq(learnerAffiliationHistory.learnerId, learnerId))
        .orderBy(desc(learnerAffiliationHistory.createdAt))
        .limit(50);

      return {
        learnerId,
        affiliation: {
          ...affiliationSnapshot(learner),
          parentConfirmedAt: learner.parentConfirmedAt ?? null,
          confirmationSource: learner.confirmationSource ?? null,
        },
        history: history.map((h: any) => ({
          id: h.id,
          changeType: h.changeType,
          changedBy: h.changedBy,
          previous: h.previous,
          next: h.next,
          at: h.createdAt,
        })),
      };
    },
  );
}
