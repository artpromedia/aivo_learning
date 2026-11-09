/**
 * provision-review-accounts.mts — app-store-review account provisioning.
 * =============================================================================
 * WHY: Google Play / Apple App Store review requires working sign-in
 * credentials for the production app. This script provisions a DEDICATED,
 * ISOLATED review family tenant (no real learner data, no real PII) with:
 *
 *   - testparent@aivolearning.com     PARENT     (family/account owner)
 *   - testteacher@aivolearning.com    TEACHER    (ACCEPTED parent-invited link)
 *   - testtherapist@aivolearning.com  THERAPIST  (ACCEPTED parent-invited link
 *                                                 + explicit clinical-full
 *                                                 access grant)
 *   - testcaregiver@aivolearning.com  CAREGIVER  (ACCEPTED parent-invited link
 *                                                 + caregiver.full_support
 *                                                 access grant)
 *   - one learner "Alex Review" that all four adults can reach through the
 *     platform's real access model (learners.parent_id for the parent;
 *     learner_teachers / learner_therapists / learner_caregivers ACCEPTED
 *     rows — exactly what the collaboration accept-invite flow writes — for
 *     teacher, therapist and caregiver, plus learner_access_grants rows
 *     mirroring accepted therapist.clinical_full and caregiver.full_support
 *     invitations)
 *   - Premium entitlement on both surfaces the entitlement runtime reads
 *     (packages/entitlement-runtime/src/learner-plan.ts): an active
 *     learner_plan_assignments row (planId=premium) and an ACTIVE tenant
 *     subscriptions row (plan=premium, stripe_status=active)
 *   - the learner's PIN in learner_pin_credentials (argon2id — mirrors
 *     identity-svc setLearnerPin) so POST /api/auth/pin-login works
 *   - email_verified=true on every adult so no verification-email step
 *     blocks reviewers.
 *
 * RUN (tsx-runnable, idempotent — safe to re-run; re-running converges the
 * password hashes to the current REVIEW_PASSWORD):
 *
 *   DATABASE_URL='postgres://…' \
 *   REVIEW_PASSWORD='<shared password, min 12 chars>' \
 *   [REVIEW_LEARNER_PIN='7391'] \
 *   pnpm exec tsx scripts/ops/provision-review-accounts.mts
 *
 * ENV:
 *   DATABASE_URL        (required) target environment's Postgres. Use an
 *                       admin/owner role (NOT app_runtime): the script writes
 *                       across tenants tables directly, and RLS policies on
 *                       app_runtime would hide/deny the rows.
 *   REVIEW_PASSWORD     (required, >= 12 chars, no default) one shared
 *                       password for the four adult accounts. Hashed with
 *                       argon2 exactly as identity-svc hashPassword does
 *                       (argon2.hash defaults → argon2id), verified by
 *                       identity-svc verifyPassword (argon2.verify).
 *   REVIEW_LEARNER_PIN  (optional, default "7391") the learner's 4–6 digit
 *                       PIN, hashed argon2id exactly like identity-svc
 *                       setLearnerPin.
 *
 * ISOLATION: everything hangs off one dedicated B2C_FAMILY tenant tagged
 * settings.seedKey = "app-store-review". Nothing touches existing tenants,
 * users, or learners (the script REFUSES to proceed if the review emails are
 * already taken by rows with a different role).
 *
 * AFTER REVIEW: rotate REVIEW_PASSWORD (re-run this script with a new value)
 * or disable the accounts (set users.deactivated_at) per security policy —
 * these are real production credentials while they exist.
 * =============================================================================
 */

import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Canonical plan catalog + learner-permission catalogue, imported from the
// package SOURCE so the script needs no prior `pnpm build` and can never
// drift from what the services ship.
import { PLAN_CATALOG_VERSION, PLAN_CATALOG } from "../../packages/billing-entitlements/src/plans.js";
import { LEARNER_PERMISSIONS } from "../../packages/security/src/learner-permissions.js";

// Resolve runtime deps (postgres driver + argon2) through packages/db, which
// declares both — the repo root intentionally has no runtime dependencies.
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const requireFromDb = createRequire(path.join(repoRoot, "packages", "db", "package.json"));
const postgres = requireFromDb("postgres") as typeof import("postgres").default;
const argon2 = requireFromDb("argon2") as typeof import("argon2");

// ── constants ────────────────────────────────────────────────────────────────

const TENANT_SEED_KEY = "app-store-review";
const TENANT_NAME = "AIVO App Store Review Family";
const LEARNER_NAME = "Alex Review";
const PLAN_ID = "premium"; // highest consumer tier in PLAN_CATALOG

const ADULTS = [
  { email: "testparent@aivolearning.com", name: "Test Parent", role: "PARENT" },
  { email: "testteacher@aivolearning.com", name: "Test Teacher", role: "TEACHER" },
  { email: "testtherapist@aivolearning.com", name: "Test Therapist", role: "THERAPIST" },
  { email: "testcaregiver@aivolearning.com", name: "Test Caregiver", role: "CAREGIVER" },
] as const;

// ── env validation (fail fast, never print secret values) ───────────────────

const DATABASE_URL = process.env.DATABASE_URL ?? "";
const REVIEW_PASSWORD = process.env.REVIEW_PASSWORD ?? "";
const REVIEW_LEARNER_PIN = process.env.REVIEW_LEARNER_PIN ?? "7391";
const pinFromEnv = process.env.REVIEW_LEARNER_PIN != null;

function die(msg: string): never {
  console.error(`[provision-review-accounts] ERROR: ${msg}`);
  process.exit(1);
}

if (!DATABASE_URL) die("DATABASE_URL is required.");
if (!REVIEW_PASSWORD) die("REVIEW_PASSWORD is required (no default, min 12 chars).");
if (REVIEW_PASSWORD.length < 12) {
  die(`REVIEW_PASSWORD must be at least 12 characters (got ${REVIEW_PASSWORD.length}). Refusing.`);
}
// Same 4–6 digit contract as @aivo/security learner-pin-policy (LEARNER_PIN_REGEX).
if (!/^\d{4,6}$/.test(REVIEW_LEARNER_PIN)) {
  die("REVIEW_LEARNER_PIN must be 4–6 digits.");
}

const dbHostForLog = (() => {
  try {
    const u = new URL(DATABASE_URL);
    return `${u.hostname}:${u.port || "5432"}${u.pathname}`;
  } catch {
    return "<unparseable>";
  }
})();

console.log("[provision-review-accounts] env consumed:");
console.log(`  DATABASE_URL        -> ${dbHostForLog} (credentials not printed)`);
console.log(`  REVIEW_PASSWORD     -> consumed (${REVIEW_PASSWORD.length} chars, not printed)`);
console.log(
  `  REVIEW_LEARNER_PIN  -> ${pinFromEnv ? "consumed from env" : 'default ("7391")'} (${REVIEW_LEARNER_PIN.length} digits)`,
);

// ── helpers ──────────────────────────────────────────────────────────────────

type Sql = ReturnType<typeof postgres>;
type Row = Record<string, any>;

/** argon2 exactly as identity-svc hashPassword (services/identity-svc/src/routes/auth.ts:96). */
async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password);
}
/** argon2id exactly as identity-svc setLearnerPin (services/identity-svc/src/services/learner-pin.ts:89). */
async function hashPin(pin: string): Promise<string> {
  return argon2.hash(pin, { type: argon2.argon2id });
}
/** argon2 exactly as identity-svc verifyPassword / verifyStoredPin. */
async function verifyHash(hash: string, value: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, value);
  } catch {
    return false;
  }
}

/** Permission set an accepted `therapist.clinical_full` invitation materializes
 *  (family-svc acceptAccessInvitation → access_grant_permissions), restricted —
 *  like the invite validator — to keys valid for parent_invited_therapist. */
function clinicalFullPermissions(): Array<{ key: string; sensitive: string | null }> {
  return LEARNER_PERMISSIONS.filter(
    (p) =>
      p.presets?.includes("therapist.clinical_full") &&
      p.validFor.includes("parent_invited_therapist"),
  ).map((p) => ({ key: p.key, sensitive: p.sensitive ?? null }));
}

/** Permission set an accepted `caregiver.full_support` invitation materializes
 *  (same accept flow), restricted to keys valid for the caregiver relationship. */
function caregiverFullSupportPermissions(): Array<{ key: string; sensitive: string | null }> {
  return LEARNER_PERMISSIONS.filter(
    (p) => p.presets?.includes("caregiver.full_support") && p.validFor.includes("caregiver"),
  ).map((p) => ({ key: p.key, sensitive: p.sensitive ?? null }));
}

interface Change {
  entity: string;
  id: string;
  detail: string;
  action: "created" | "updated" | "unchanged";
}
const changes: Change[] = [];
function record(entity: string, id: string, detail: string, action: Change["action"]) {
  changes.push({ entity, id, detail, action });
}

// ── provisioning (single transaction) ────────────────────────────────────────

async function upsertAdult(
  sql: Sql,
  tenantId: string,
  spec: { email: string; name: string; role: string },
): Promise<Row> {
  const existing = await sql`
    SELECT id, role, tenant_id, password_hash, email_verified, mfa_enabled,
           deactivated_at, must_change_password
    FROM users WHERE email = ${spec.email}`;
  if (existing.length > 1) {
    throw new Error(`multiple users rows exist for ${spec.email} — refusing to touch them`);
  }

  if (existing.length === 0) {
    const passwordHash = await hashPassword(REVIEW_PASSWORD);
    const [user] = await sql`
      INSERT INTO users (tenant_id, email, password_hash, name, role, email_verified,
                         mfa_enabled, must_change_password, password_changed_at)
      VALUES (${tenantId}, ${spec.email}, ${passwordHash}, ${spec.name},
              ${spec.role}, true, false, false, now())
      RETURNING id, role, tenant_id`;
    // Mirror /api/auth/register: seed password_history alongside the hash.
    await sql`INSERT INTO password_history (user_id, password_hash) VALUES (${user.id}, ${passwordHash})`;
    record("user", user.id, `${spec.email} (${spec.role})`, "created");
    return user;
  }

  const user = existing[0];
  if (user.role !== spec.role) {
    throw new Error(
      `users row for ${spec.email} already exists with role ${user.role} (expected ${spec.role}). ` +
        `This email is in use by something else — refusing to repurpose it.`,
    );
  }

  const passwordCurrent =
    !!user.password_hash && (await verifyHash(user.password_hash, REVIEW_PASSWORD));
  let action: Change["action"] = "unchanged";
  if (!passwordCurrent) {
    const passwordHash = await hashPassword(REVIEW_PASSWORD);
    await sql`
      UPDATE users SET password_hash = ${passwordHash}, password_changed_at = now(),
                       updated_at = now()
      WHERE id = ${user.id}`;
    await sql`INSERT INTO password_history (user_id, password_hash) VALUES (${user.id}, ${passwordHash})`;
    action = "updated";
  }
  // Converge every login-relevant flag (un-deactivate, verified email, no MFA,
  // no forced password change, correct tenant + display name).
  const [fixed] = await sql`
    UPDATE users
    SET tenant_id = ${tenantId}, name = ${spec.name}, email_verified = true,
        mfa_enabled = false, deactivated_at = NULL, must_change_password = false,
        updated_at = now()
    WHERE id = ${user.id}
    RETURNING id, role, tenant_id`;
  record(
    "user",
    fixed.id,
    `${spec.email} (${spec.role})${action === "updated" ? " — password rehashed" : ""}`,
    action,
  );
  return fixed;
}

async function main(): Promise<void> {
  const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => undefined });

  const result = await sql.begin(async (sql: Sql) => {
    // 1) Dedicated review tenant (upsert by settings.seedKey).
    const tenantRows = await sql`
      SELECT id FROM tenants WHERE settings->>'seedKey' = ${TENANT_SEED_KEY}`;
    if (tenantRows.length > 1) {
      throw new Error(`found ${tenantRows.length} tenants with seedKey=${TENANT_SEED_KEY}`);
    }
    let tenantId: string;
    const tenantSettings = {
      seedKey: TENANT_SEED_KEY,
      note: "Dedicated app-store-review tenant. No real learner data. Rotate/disable after review.",
    };
    if (tenantRows.length === 0) {
      // Prod tenants.status is an ENUM (tenant_status) with UPPERCASE labels.
      const [t] = await sql`
        INSERT INTO tenants (name, type, licensing_tier, settings, status)
        VALUES (${TENANT_NAME}, 'B2C_FAMILY', 'B2C_PARENT_PAY',
                ${tenantSettings as any}::jsonb, 'ACTIVE')
        RETURNING id`;
      tenantId = t.id;
      record("tenant", tenantId, `${TENANT_NAME} (B2C_FAMILY)`, "created");
    } else {
      tenantId = tenantRows[0].id;
      await sql`
        UPDATE tenants
        SET name = ${TENANT_NAME}, status = 'ACTIVE', suspended_at = NULL,
            suspension_reason = NULL, settings = ${tenantSettings as any}::jsonb,
            updated_at = now()
        WHERE id = ${tenantId}`;
      record("tenant", tenantId, `${TENANT_NAME} (B2C_FAMILY)`, "unchanged");
    }

    // 2) The four adult accounts (parent, teacher, therapist, caregiver).
    const adults: Row[] = [];
    for (const spec of ADULTS) adults.push(await upsertAdult(sql, tenantId, spec));
    const [parentU, teacherU, therapistU, caregiverU] = adults;

    // 3) Learner user + learners row (looked up via the parent, like the
    //    B2C one-learner-per-parent model in identity-svc users.ts).
    const learnerRows = await sql`
      SELECT l.id, l.user_id, l.name FROM learners l
      WHERE l.tenant_id = ${tenantId} AND l.parent_id = ${parentU.id}
      ORDER BY l.created_at ASC`;
    let learner: Row;
    if (learnerRows.length === 0) {
      const [lu] = await sql`
        INSERT INTO users (tenant_id, name, role) VALUES (${tenantId}, ${LEARNER_NAME}, 'LEARNER')
        RETURNING id`;
      const [l] = await sql`
        INSERT INTO learners (tenant_id, user_id, parent_id, name, date_of_birth,
                              grade_level, country, schooling_mode)
        VALUES (${tenantId}, ${lu.id}, ${parentU.id}, ${LEARNER_NAME},
                ${new Date("2017-03-15T00:00:00Z")}, '3', 'US', 'homeschool')
        RETURNING id, user_id, name`;
      learner = l;
      record("learner", l.id, `${LEARNER_NAME} (user ${lu.id})`, "created");
    } else {
      learner = learnerRows[0];
      await sql`
        UPDATE learners SET name = ${LEARNER_NAME}, updated_at = now() WHERE id = ${learner.id}`;
      await sql`
        UPDATE users SET name = ${LEARNER_NAME}, updated_at = now() WHERE id = ${learner.user_id}`;
      record("learner", learner.id, `${LEARNER_NAME} (user ${learner.user_id})`, "unchanged");
    }

    // 3b) Canonical primary-parent seat (mirrors family-svc
    //     ensurePrimaryParentSeat — collaboration-seats.ts).
    const seat = await sql`
      SELECT id, user_id FROM learner_parents
      WHERE learner_id = ${learner.id} AND is_primary = true`;
    if (seat.length === 0) {
      const [s] = await sql`
        INSERT INTO learner_parents (tenant_id, learner_id, user_id, is_primary, source,
                                     status, counts_toward_plan)
        VALUES (${tenantId}, ${learner.id}, ${parentU.id}, true, 'primary_parent', 'ACTIVE', true)
        RETURNING id`;
      record("learner_parents", s.id, "primary parent seat (ACTIVE)", "created");
    } else {
      await sql`
        UPDATE learner_parents SET user_id = ${parentU.id}, status = 'ACTIVE', updated_at = now()
        WHERE id = ${seat[0].id}`;
      record("learner_parents", seat[0].id, "primary parent seat (ACTIVE)", "unchanged");
    }

    // 3c) COPPA consent record (mirrors identity-svc learner creation).
    const consent = await sql`
      SELECT id FROM consent_records
      WHERE parent_id = ${parentU.id} AND child_id = ${learner.user_id}
        AND consent_type = 'COPPA_PARENTAL' AND revoked_at IS NULL`;
    if (consent.length === 0) {
      const [c] = await sql`
        INSERT INTO consent_records (parent_id, child_id, consent_type, version)
        VALUES (${parentU.id}, ${learner.user_id}, 'COPPA_PARENTAL', '1.0')
        RETURNING id`;
      record("consent_records", c.id, "COPPA_PARENTAL v1.0", "created");
    } else {
      record("consent_records", consent[0].id, "COPPA_PARENTAL v1.0", "unchanged");
    }

    // 4) Learner PIN credential (argon2id; mirrors identity-svc setLearnerPin
    //    upsert semantics, resetting any failure/lockout state).
    const pinRows = await sql`
      SELECT pin_hash FROM learner_pin_credentials WHERE learner_user_id = ${learner.user_id}`;
    const pinCurrent = pinRows.length > 0 && (await verifyHash(pinRows[0].pin_hash, REVIEW_LEARNER_PIN));
    if (!pinCurrent) {
      const pinHash = await hashPin(REVIEW_LEARNER_PIN);
      await sql`
        INSERT INTO learner_pin_credentials (learner_user_id, pin_hash, pin_set_at,
                                             failed_attempts, failed_last_at, locked_until, updated_at)
        VALUES (${learner.user_id}, ${pinHash}, now(), 0, NULL, NULL, now())
        ON CONFLICT (learner_user_id) DO UPDATE
        SET pin_hash = EXCLUDED.pin_hash, pin_set_at = now(), failed_attempts = 0,
            failed_last_at = NULL, locked_until = NULL, updated_at = now()`;
      record("learner_pin_credentials", learner.user_id, "PIN set (argon2id)", pinRows.length ? "updated" : "created");
    } else {
      await sql`
        UPDATE learner_pin_credentials
        SET failed_attempts = 0, failed_last_at = NULL, locked_until = NULL, updated_at = now()
        WHERE learner_user_id = ${learner.user_id}`;
      record("learner_pin_credentials", learner.user_id, "PIN set (argon2id)", "unchanged");
    }

    // 5) Teacher access — ACCEPTED learner_teachers row, exactly the shape the
    //    collaboration invite auto-accept path writes (family-svc
    //    collaboration.ts). Read at runtime by the teacher roster
    //    (family-svc teacher.ts: teacher_user_id + status ACCEPTED) and
    //    bridged into the policy resolver (family-svc lib/policy.ts).
    const teacherLink = await sql`
      SELECT id, status FROM learner_teachers
      WHERE learner_id = ${learner.id} AND teacher_email = ${ADULTS[1].email}`;
    if (teacherLink.length === 0) {
      const [tl] = await sql`
        INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id,
                                      invited_by, status, role, source, permissions,
                                      counts_toward_plan, plan_id_at_creation, accepted_at)
        VALUES (${tenantId}, ${learner.id}, ${ADULTS[1].email}, ${teacherU.id},
                ${parentU.id}, 'ACCEPTED', 'teacher', 'parent_invited',
                ${["read_brain", "submit_insights"] as any}::jsonb,
                true, ${PLAN_ID}, now())
        RETURNING id`;
      record("learner_teachers", tl.id, "teacher link ACCEPTED", "created");
    } else {
      await sql`
        UPDATE learner_teachers
        SET teacher_user_id = ${teacherU.id}, status = 'ACCEPTED',
            accepted_at = COALESCE(accepted_at, now()), suspended_at = NULL,
            revoked_at = NULL, updated_at = now()
        WHERE id = ${teacherLink[0].id}`;
      record(
        "learner_teachers",
        teacherLink[0].id,
        "teacher link ACCEPTED",
        teacherLink[0].status === "ACCEPTED" ? "unchanged" : "updated",
      );
    }

    // 6) Therapist access — ACCEPTED learner_therapists row (same accept-flow
    //    shape; read by family-svc therapist.ts caseload/KPIs)…
    const therapistLink = await sql`
      SELECT id, status FROM learner_therapists
      WHERE learner_id = ${learner.id} AND therapist_email = ${ADULTS[2].email}`;
    if (therapistLink.length === 0) {
      const [tl] = await sql`
        INSERT INTO learner_therapists (tenant_id, learner_id, therapist_email, therapist_user_id,
                                        invited_by, specialty, status, source, permissions,
                                        counts_toward_plan, plan_id_at_creation, accepted_at)
        VALUES (${tenantId}, ${learner.id}, ${ADULTS[2].email}, ${therapistU.id},
                ${parentU.id}, 'Speech-Language Pathologist', 'ACCEPTED', 'parent_invited',
                ${["read_brain_hipaa", "therapy_goals", "submit_insights"] as any}::jsonb,
                true, ${PLAN_ID}, now())
        RETURNING id`;
      record("learner_therapists", tl.id, "therapist link ACCEPTED", "created");
    } else {
      await sql`
        UPDATE learner_therapists
        SET therapist_user_id = ${therapistU.id}, status = 'ACCEPTED',
            accepted_at = COALESCE(accepted_at, now()), suspended_at = NULL,
            revoked_at = NULL, updated_at = now()
        WHERE id = ${therapistLink[0].id}`;
      record(
        "learner_therapists",
        therapistLink[0].id,
        "therapist link ACCEPTED",
        therapistLink[0].status === "ACCEPTED" ? "unchanged" : "updated",
      );
    }

    // 6b) …plus an explicit ACCEPTED learner_access_grants row with the
    //     therapist.clinical_full preset — the exact materialization of an
    //     accepted access invitation (family-svc access-grants.ts
    //     acceptAccessInvitation), so clinical surfaces (goals write, session
    //     notes) pass the deny-by-default policy resolver for the reviewer.
    const perms = clinicalFullPermissions();
    const grantRows = await sql`
      SELECT id, status FROM learner_access_grants
      WHERE user_id = ${therapistU.id} AND learner_id = ${learner.id}
        AND relationship = 'parent_invited_therapist' AND invitation_source = 'parent_invited'
        AND status IN ('PENDING','ACCEPTED','SUSPENDED')`;
    let grantId: string;
    if (grantRows.length === 0) {
      const [g] = await sql`
        INSERT INTO learner_access_grants (tenant_id, learner_id, granted_by, user_id,
                                           relationship, invitation_source, status, preset, effective_at)
        VALUES (${tenantId}, ${learner.id}, ${parentU.id}, ${therapistU.id},
                'parent_invited_therapist', 'parent_invited', 'ACCEPTED',
                'therapist.clinical_full', now())
        RETURNING id`;
      grantId = g.id;
      await sql`
        INSERT INTO relationship_status_history (tenant_id, grant_id, from_status, to_status, actor_user_id)
        VALUES (${tenantId}, ${grantId}, 'PENDING', 'ACCEPTED', ${therapistU.id})`;
      record("learner_access_grants", grantId, "therapist grant ACCEPTED (clinical_full)", "created");
    } else {
      grantId = grantRows[0].id;
      await sql`
        UPDATE learner_access_grants
        SET status = 'ACCEPTED', preset = 'therapist.clinical_full', suspended_at = NULL,
            revoked_at = NULL, updated_at = now()
        WHERE id = ${grantId}`;
      record(
        "learner_access_grants",
        grantId,
        "therapist grant ACCEPTED (clinical_full)",
        grantRows[0].status === "ACCEPTED" ? "unchanged" : "updated",
      );
    }
    // Refresh permission rows (mirrors setPermissionsOnGrant: delete + insert),
    // skipping the rewrite when the stored set already matches exactly.
    const existingPerms = await sql`
      SELECT permission_key FROM access_grant_permissions WHERE grant_id = ${grantId}`;
    const want = perms.map((p) => p.key).sort();
    const have = existingPerms.map((r: Row) => r.permission_key).sort();
    if (want.length !== have.length || want.some((k, i) => k !== have[i])) {
      await sql`DELETE FROM access_grant_permissions WHERE grant_id = ${grantId}`;
      for (const p of perms) {
        await sql`
          INSERT INTO access_grant_permissions (grant_id, permission_key, sensitive_category, granted_by)
          VALUES (${grantId}, ${p.key}, ${p.sensitive}, ${parentU.id})`;
      }
      record("access_grant_permissions", grantId, `${perms.length} permission keys`, have.length ? "updated" : "created");
    } else {
      record("access_grant_permissions", grantId, `${perms.length} permission keys`, "unchanged");
    }

    // 6c) Caregiver access — ACCEPTED learner_caregivers row (the exact shape
    //     the parent caregiver-invite auto-accept path writes in family-svc
    //     collaboration.ts; read by family-svc auth.ts + lib/policy.ts).
    const caregiverLink = await sql`
      SELECT id, status FROM learner_caregivers
      WHERE learner_id = ${learner.id} AND caregiver_email = ${ADULTS[3].email}`;
    if (caregiverLink.length === 0) {
      const [cl] = await sql`
        INSERT INTO learner_caregivers (tenant_id, learner_id, caregiver_email, caregiver_user_id,
                                        invited_by, relationship, status, source, permissions,
                                        counts_toward_plan, plan_id_at_creation, accepted_at)
        VALUES (${tenantId}, ${learner.id}, ${ADULTS[3].email}, ${caregiverU.id},
                ${parentU.id}, 'Grandparent', 'ACCEPTED', 'parent_invited',
                ${["read_summary", "submit_observations"] as any}::jsonb,
                true, ${PLAN_ID}, now())
        RETURNING id`;
      record("learner_caregivers", cl.id, "caregiver link ACCEPTED", "created");
    } else {
      await sql`
        UPDATE learner_caregivers
        SET caregiver_user_id = ${caregiverU.id}, status = 'ACCEPTED',
            accepted_at = COALESCE(accepted_at, now()), suspended_at = NULL,
            revoked_at = NULL, updated_at = now()
        WHERE id = ${caregiverLink[0].id}`;
      record(
        "learner_caregivers",
        caregiverLink[0].id,
        "caregiver link ACCEPTED",
        caregiverLink[0].status === "ACCEPTED" ? "unchanged" : "updated",
      );
    }

    // 6d) …plus an ACCEPTED learner_access_grants row with the
    //     caregiver.full_support preset (relationship `caregiver`), so
    //     caregiver surfaces pass the deny-by-default policy resolver.
    const cgPerms = caregiverFullSupportPermissions();
    const cgGrantRows = await sql`
      SELECT id, status FROM learner_access_grants
      WHERE user_id = ${caregiverU.id} AND learner_id = ${learner.id}
        AND relationship = 'caregiver' AND invitation_source = 'parent_invited'
        AND status IN ('PENDING','ACCEPTED','SUSPENDED')`;
    let cgGrantId: string;
    if (cgGrantRows.length === 0) {
      const [g] = await sql`
        INSERT INTO learner_access_grants (tenant_id, learner_id, granted_by, user_id,
                                           relationship, invitation_source, status, preset, effective_at)
        VALUES (${tenantId}, ${learner.id}, ${parentU.id}, ${caregiverU.id},
                'caregiver', 'parent_invited', 'ACCEPTED',
                'caregiver.full_support', now())
        RETURNING id`;
      cgGrantId = g.id;
      await sql`
        INSERT INTO relationship_status_history (tenant_id, grant_id, from_status, to_status, actor_user_id)
        VALUES (${tenantId}, ${cgGrantId}, 'PENDING', 'ACCEPTED', ${caregiverU.id})`;
      record("learner_access_grants", cgGrantId, "caregiver grant ACCEPTED (full_support)", "created");
    } else {
      cgGrantId = cgGrantRows[0].id;
      await sql`
        UPDATE learner_access_grants
        SET status = 'ACCEPTED', preset = 'caregiver.full_support', suspended_at = NULL,
            revoked_at = NULL, updated_at = now()
        WHERE id = ${cgGrantId}`;
      record(
        "learner_access_grants",
        cgGrantId,
        "caregiver grant ACCEPTED (full_support)",
        cgGrantRows[0].status === "ACCEPTED" ? "unchanged" : "updated",
      );
    }
    // Refresh caregiver permission rows (same delete + insert convergence).
    const existingCgPerms = await sql`
      SELECT permission_key FROM access_grant_permissions WHERE grant_id = ${cgGrantId}`;
    const cgWant = cgPerms.map((p) => p.key).sort();
    const cgHave = existingCgPerms.map((r: Row) => r.permission_key).sort();
    if (cgWant.length !== cgHave.length || cgWant.some((k, i) => k !== cgHave[i])) {
      await sql`DELETE FROM access_grant_permissions WHERE grant_id = ${cgGrantId}`;
      for (const p of cgPerms) {
        await sql`
          INSERT INTO access_grant_permissions (grant_id, permission_key, sensitive_category, granted_by)
          VALUES (${cgGrantId}, ${p.key}, ${p.sensitive}, ${parentU.id})`;
      }
      record("access_grant_permissions", cgGrantId, `${cgPerms.length} permission keys (caregiver)`, cgHave.length ? "updated" : "created");
    } else {
      record("access_grant_permissions", cgGrantId, `${cgPerms.length} permission keys (caregiver)`, "unchanged");
    }

    // 7) Premium entitlement — BOTH reads of the shared resolver
    //    (@aivo/entitlement-runtime loadLearnerPlan):
    //    (a) tenant subscriptions row (fallback path + b2c invite entitlement),
    const subRows = await sql`
      SELECT id, plan FROM subscriptions WHERE tenant_id = ${tenantId}
      ORDER BY updated_at DESC LIMIT 1`;
    let subscriptionId: string;
    if (subRows.length === 0) {
      const [s] = await sql`
        INSERT INTO subscriptions (tenant_id, user_id, plan, status, stripe_status,
                                   payment_status, provider, current_period_start,
                                   current_period_end, metadata)
        VALUES (${tenantId}, ${parentU.id}, ${PLAN_ID}, 'ACTIVE', 'active', 'paid', 'stripe',
                now(), now() + interval '10 years',
                ${{ seedKey: TENANT_SEED_KEY } as any}::jsonb)
        RETURNING id`;
      subscriptionId = s.id;
      record("subscriptions", subscriptionId, `tenant plan ${PLAN_ID} (ACTIVE/active)`, "created");
    } else {
      subscriptionId = subRows[0].id;
      await sql`
        UPDATE subscriptions
        SET plan = ${PLAN_ID}, status = 'ACTIVE', stripe_status = 'active', payment_status = 'paid',
            cancel_at_period_end = false, canceled_at = NULL,
            current_period_start = COALESCE(current_period_start, now()),
            current_period_end = now() + interval '10 years', updated_at = now()
        WHERE id = ${subscriptionId}`;
      record(
        "subscriptions",
        subscriptionId,
        `tenant plan ${PLAN_ID} (ACTIVE/active)`,
        subRows[0].plan === PLAN_ID ? "unchanged" : "updated",
      );
    }

    //    (b) the per-learner plan assignment (primary path; partial unique
    //        index allows at most one live row per learner).
    const asgRows = await sql`
      SELECT id, plan_id, status FROM learner_plan_assignments
      WHERE learner_id = ${learner.id} AND status IN ('active','trialing','grace','past_due')
      ORDER BY created_at DESC LIMIT 1`;
    if (asgRows.length === 0) {
      const [a] = await sql`
        INSERT INTO learner_plan_assignments (learner_id, account_owner_id, tenant_id, plan_id,
                                              plan_version, subscription_id, status, effective_at,
                                              current_period_start, current_period_end, sponsorship_type)
        VALUES (${learner.id}, ${parentU.id}, ${tenantId}, ${PLAN_ID}, ${PLAN_CATALOG_VERSION},
                ${subscriptionId}, 'active', now(), now(), now() + interval '10 years', 'consumer')
        RETURNING id`;
      record("learner_plan_assignments", a.id, `learner plan ${PLAN_ID}@${PLAN_CATALOG_VERSION}`, "created");
    } else {
      await sql`
        UPDATE learner_plan_assignments
        SET plan_id = ${PLAN_ID}, plan_version = ${PLAN_CATALOG_VERSION}, status = 'active',
            account_owner_id = ${parentU.id}, subscription_id = ${subscriptionId},
            sponsorship_type = 'consumer', cancel_at_period_end = false,
            current_period_end = now() + interval '10 years', updated_at = now()
        WHERE id = ${asgRows[0].id}`;
      record(
        "learner_plan_assignments",
        asgRows[0].id,
        `learner plan ${PLAN_ID}@${PLAN_CATALOG_VERSION}`,
        asgRows[0].plan_id === PLAN_ID && asgRows[0].status === "active" ? "unchanged" : "updated",
      );
    }

    return { tenantId, parentU, teacherU, therapistU, caregiverU, learner, subscriptionId };
  });

  // ── post-commit verification (fail nonzero on ANY inconsistency) ───────────
  const problems: string[] = [];
  const { tenantId, parentU, teacherU, therapistU, caregiverU, learner } = result as Row;

  for (const spec of ADULTS) {
    const [u] = await sql`
      SELECT id, role, tenant_id, password_hash, email_verified, mfa_enabled,
             deactivated_at, must_change_password
      FROM users WHERE email = ${spec.email}`;
    if (!u) { problems.push(`${spec.email}: user row missing`); continue; }
    if (u.role !== spec.role) problems.push(`${spec.email}: role is ${u.role}, expected ${spec.role}`);
    if (u.tenant_id !== tenantId) problems.push(`${spec.email}: wrong tenant`);
    if (!u.email_verified) problems.push(`${spec.email}: email_verified is false`);
    if (u.mfa_enabled) problems.push(`${spec.email}: mfa_enabled is true (would block scripted review login)`);
    if (u.deactivated_at) problems.push(`${spec.email}: account deactivated`);
    if (u.must_change_password) problems.push(`${spec.email}: must_change_password is true`);
    if (!(await verifyHash(u.password_hash, REVIEW_PASSWORD))) {
      problems.push(`${spec.email}: stored hash does NOT verify against REVIEW_PASSWORD`);
    }
  }

  const [pin] = await sql`
    SELECT pin_hash, locked_until FROM learner_pin_credentials WHERE learner_user_id = ${learner.user_id}`;
  if (!pin) problems.push("learner PIN credential missing");
  else {
    if (!(await verifyHash(pin.pin_hash, REVIEW_LEARNER_PIN))) {
      problems.push("stored PIN hash does NOT verify against REVIEW_LEARNER_PIN");
    }
    if (!String(pin.pin_hash).startsWith("$argon2")) problems.push("PIN hash is not argon2");
  }

  const teacherSees = await sql`
    SELECT learner_id FROM learner_teachers
    WHERE teacher_user_id = ${teacherU.id} AND status = 'ACCEPTED'`;
  if (!teacherSees.some((r: Row) => r.learner_id === learner.id)) {
    problems.push("teacher roster query (learner_teachers ACCEPTED) does not resolve the learner");
  }
  const therapistSees = await sql`
    SELECT learner_id FROM learner_therapists
    WHERE therapist_user_id = ${therapistU.id} AND status = 'ACCEPTED'`;
  if (!therapistSees.some((r: Row) => r.learner_id === learner.id)) {
    problems.push("therapist caseload query (learner_therapists ACCEPTED) does not resolve the learner");
  }
  const grantSees = await sql`
    SELECT g.id, count(p.id)::int AS perms
    FROM learner_access_grants g
    LEFT JOIN access_grant_permissions p ON p.grant_id = g.id
    WHERE g.user_id = ${therapistU.id} AND g.learner_id = ${learner.id} AND g.status = 'ACCEPTED'
    GROUP BY g.id`;
  if (grantSees.length === 0 || grantSees[0].perms < 1) {
    problems.push("therapist learner_access_grants ACCEPTED row (with permissions) missing");
  }
  const caregiverSees = await sql`
    SELECT learner_id FROM learner_caregivers
    WHERE caregiver_user_id = ${caregiverU.id} AND status = 'ACCEPTED'`;
  if (!caregiverSees.some((r: Row) => r.learner_id === learner.id)) {
    problems.push("caregiver query (learner_caregivers ACCEPTED) does not resolve the learner");
  }
  const cgGrantSees = await sql`
    SELECT g.id, count(p.id)::int AS perms
    FROM learner_access_grants g
    LEFT JOIN access_grant_permissions p ON p.grant_id = g.id
    WHERE g.user_id = ${caregiverU.id} AND g.learner_id = ${learner.id} AND g.status = 'ACCEPTED'
    GROUP BY g.id`;
  if (cgGrantSees.length === 0 || cgGrantSees[0].perms < 1) {
    problems.push("caregiver learner_access_grants ACCEPTED row (with permissions) missing");
  }

  // Entitlement exactly as @aivo/entitlement-runtime loadLearnerPlan reads it.
  const [asg] = await sql`
    SELECT plan_id, status FROM learner_plan_assignments
    WHERE learner_id = ${learner.id} ORDER BY created_at DESC LIMIT 1`;
  if (!asg || asg.plan_id !== PLAN_ID || !["active", "trialing", "grace", "past_due"].includes(asg.status)) {
    problems.push(`learner_plan_assignments does not resolve to an active ${PLAN_ID} plan`);
  }
  const [sub] = await sql`
    SELECT plan, status, stripe_status FROM subscriptions
    WHERE tenant_id = ${tenantId} ORDER BY updated_at DESC LIMIT 1`;
  if (!sub || sub.plan !== PLAN_ID || sub.stripe_status !== "active") {
    problems.push(`tenant subscriptions row does not resolve to an active ${PLAN_ID} plan`);
  }

  const [lrow] = await sql`
    SELECT parent_id, tenant_id FROM learners WHERE id = ${learner.id}`;
  if (!lrow || lrow.parent_id !== parentU.id || lrow.tenant_id !== tenantId) {
    problems.push("learner row is not owned by the review parent/tenant");
  }

  // ── summary ────────────────────────────────────────────────────────────────
  console.log("\n=== app-store review provisioning summary ===");
  console.table(
    changes.map((c) => ({ entity: c.entity, action: c.action, detail: c.detail, id: c.id })),
  );
  console.log("Sign-in matrix (share with app review):");
  console.table([
    { account: ADULTS[0].email, role: "PARENT", how: "email + REVIEW_PASSWORD", id: parentU.id },
    { account: ADULTS[1].email, role: "TEACHER", how: "email + REVIEW_PASSWORD", id: teacherU.id },
    { account: ADULTS[2].email, role: "THERAPIST", how: "email + REVIEW_PASSWORD", id: therapistU.id },
    { account: ADULTS[3].email, role: "CAREGIVER", how: "email + REVIEW_PASSWORD", id: caregiverU.id },
    {
      account: `${LEARNER_NAME} (learner)`,
      role: "LEARNER",
      how: `pick profile under ${ADULTS[0].email}, enter REVIEW_LEARNER_PIN`,
      id: learner.id,
    },
  ]);
  console.log(
    `tenant=${tenantId} plan=${PLAN_ID}@${PLAN_CATALOG_VERSION} ` +
      `(display: ${PLAN_CATALOG[PLAN_ID].displayName}) learnerUser=${learner.user_id}`,
  );
  console.log(
    "REMINDER: these are live credentials on the target environment. Rotate REVIEW_PASSWORD " +
      "(re-run this script) or deactivate the accounts after the store review if policy requires.",
  );

  await sql.end({ timeout: 5 });

  if (problems.length > 0) {
    console.error("\n[provision-review-accounts] INCONSISTENCIES DETECTED:");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("\n[provision-review-accounts] OK — all post-provision checks passed.");
}

main().catch((err) => {
  console.error("[provision-review-accounts] failed:", err);
  process.exit(1);
});
