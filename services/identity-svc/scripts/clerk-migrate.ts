/**
 * Resumable adult-user migration CLI: legacy AIVO adults → Clerk (ADR 0022,
 * Phase 10). Run via `pnpm auth:migrate:clerk` (tsx).
 *
 * Modes:
 *   default            DRY-RUN — reads the database, writes ONLY report files
 *                      (JSON + CSV, PII-minimized) to --out. Never writes the
 *                      database, the ledger, or Clerk.
 *   --apply            Executes the per-user pipeline with durable checkpoints
 *                      in clerk_migration_ledger (pending → created → linked).
 *   --checkpoint=<id>  Resume a previous --apply run under the same run id.
 *   --user=<uuid>      Single-user reconcile (with --force to redo "linked").
 *
 * Hard rules enforced here:
 *   - Adults only (role != LEARNER); learner_pin_credentials is NEVER read.
 *   - Seed/test fixtures are excluded (see fixtureExclusionReason).
 *   - Password digests are forwarded to Clerk verbatim ONLY when the exact
 *     digest format is verified (argon2id / bcrypt); never re-hashed, never
 *     plaintext, never logged, never written to reports.
 *   - Reports mask emails (m***@domain) and phones (***NN); no hashes ever.
 *   - This tool never sends email or SMS. Comms run separately per
 *     docs/auth/clerk-migration-communication-plan.md.
 */
import { authEntryV2 } from "../src/lib/auth-entry.js";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClerkClient, type ClerkClient, type User } from "@clerk/backend";
import { isPlatformRole } from "@aivo/security";
import { and, asc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import {
  createDb,
  closeDb,
  users,
  identityLinks,
  userContactMethods,
  clerkMigrationLedger,
  webauthnCredentials,
  auditEvents,
  appendAudit,
  type Database,
} from "@aivo/db";
import {
  parseCliArgs,
  USAGE,
  type CliOptions,
  type AdultUserInput,
  type PlanEntry,
  type LedgerStatus,
  type ExcludedUser,
  planUser,
  buildPlanReport,
  findDuplicates,
  fixtureExclusionReason,
  redactPlanEntry,
  toCsv,
  PLAN_CSV_HEADERS,
  planEntryCsvRow,
  classifyClerkApiError,
  redactError,
  canTransitionLedger,
  backoffDelayMs,
  splitName,
  maskEmail,
  normalizeEmail,
  planAdoption,
  adoptionClerkView,
  MAX_CLERK_ATTEMPTS,
  type ClerkSupportedScheme,
} from "./clerk-migrate-lib.js";

const CLERK_MAX_REQUESTS_PER_SECOND = 10;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Global gate keeping every Clerk API call at or under maxPerSec. */
function createRateLimiter(maxPerSec: number): () => Promise<void> {
  const intervalMs = 1000 / maxPerSec;
  let nextSlot = 0;
  return async () => {
    const now = Date.now();
    const at = Math.max(now, nextSlot);
    nextSlot = at + intervalMs;
    if (at > now) await sleep(at - now);
  };
}

async function chunkedIn<T>(ids: string[], fn: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 500) {
    out.push(...(await fn(ids.slice(i, i + 500))));
  }
  return out;
}

interface LoadedPopulation {
  inputs: AdultUserInput[];
  excluded: ExcludedUser[];
  ledgerByUser: Map<string, { status: LedgerStatus; clerkUserId: string | null; attemptCount: number }>;
}

/**
 * Load every adult (role != LEARNER) with the projections planning needs.
 * learner_pin_credentials is intentionally never touched.
 */
async function loadAdults(db: Database): Promise<LoadedPopulation> {
  const rows = await db
    .select({
      id: users.id,
      tenantId: users.tenantId,
      role: users.role,
      email: users.email,
      emailVerified: users.emailVerified,
      name: users.name,
      passwordHash: users.passwordHash,
      provisionedBy: users.provisionedBy,
      deactivatedAt: users.deactivatedAt,
      mfaEnabled: users.mfaEnabled,
      mfaMethod: users.mfaMethod,
      hasTotpSecret: sql<boolean>`(${users.totpSecretEncrypted} is not null)`,
      googleId: users.googleId,
      appleId: users.appleId,
    })
    .from(users)
    .where(ne(users.role, "LEARNER"))
    .orderBy(asc(users.createdAt), asc(users.id));

  const ids = rows.map((r) => r.id);

  const contactRows = await chunkedIn(ids, (chunk) =>
    db
      .select({
        userId: userContactMethods.userId,
        value: userContactMethods.valueNormalized,
        type: userContactMethods.type,
        isPrimary: userContactMethods.isPrimary,
      })
      .from(userContactMethods)
      .where(
        and(
          inArray(userContactMethods.type, ["email", "phone"]),
          isNotNull(userContactMethods.verifiedAt),
          inArray(userContactMethods.userId, chunk),
        ),
      ),
  );
  const phonesByUser = new Map<string, string[]>();
  const emailsByUser = new Map<string, string[]>();
  for (const contact of contactRows.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))) {
    const store = contact.type === "email" ? emailsByUser : phonesByUser;
    const list = store.get(contact.userId) ?? [];
    list.push(contact.value);
    store.set(contact.userId, list);
  }

  const linkRows = await chunkedIn(ids, (chunk) =>
    db
      .select({
        userId: identityLinks.userId,
        provider: identityLinks.provider,
        status: identityLinks.status,
      })
      .from(identityLinks)
      .where(inArray(identityLinks.userId, chunk)),
  );
  const socialByUser = new Map<string, string[]>();
  const activeClerkLink = new Set<string>();
  for (const l of linkRows) {
    if (l.provider === "clerk") {
      if (l.status === "active") activeClerkLink.add(l.userId);
      continue;
    }
    const list = socialByUser.get(l.userId) ?? [];
    list.push(l.provider);
    socialByUser.set(l.userId, list);
  }

  const webauthnRows = await chunkedIn(ids, (chunk) =>
    db
      .select({ userId: webauthnCredentials.userId })
      .from(webauthnCredentials)
      .where(inArray(webauthnCredentials.userId, chunk)),
  );
  const webauthnUsers = new Set(webauthnRows.map((r) => r.userId));

  const ledgerRows = await chunkedIn(ids, (chunk) =>
    db
      .select({
        userId: clerkMigrationLedger.userId,
        status: clerkMigrationLedger.status,
        clerkUserId: clerkMigrationLedger.clerkUserId,
        attemptCount: clerkMigrationLedger.attemptCount,
      })
      .from(clerkMigrationLedger)
      .where(inArray(clerkMigrationLedger.userId, chunk)),
  );
  const ledgerByUser = new Map<
    string,
    { status: LedgerStatus; clerkUserId: string | null; attemptCount: number }
  >();
  for (const l of ledgerRows) {
    ledgerByUser.set(l.userId, {
      status: l.status as LedgerStatus,
      clerkUserId: l.clerkUserId,
      attemptCount: l.attemptCount,
    });
  }

  const inputs: AdultUserInput[] = [];
  const excluded: ExcludedUser[] = [];
  for (const r of rows) {
    // Red-team round 3 (withdrawn R0.3): platform-plane identities are never
    // migrated into customer Clerk. Excluded at load — before planning — so
    // no plan entry, no ledger row, and no Clerk API call can exist for them.
    if (isPlatformRole(r.role)) {
      excluded.push({
        userId: r.id,
        emailMasked: maskEmail(r.email),
        role: r.role,
        reason: "platform_role_never_migrated",
      });
      continue;
    }
    const reason = fixtureExclusionReason({ email: r.email, provisionedBy: r.provisionedBy });
    if (reason !== null) {
      excluded.push({ userId: r.id, emailMasked: maskEmail(r.email), role: r.role, reason });
      continue;
    }
    const ledger = ledgerByUser.get(r.id) ?? null;
    inputs.push({
      id: r.id,
      tenantId: r.tenantId,
      role: r.role,
      email: r.email,
      emailVerified: r.emailVerified === true,
      name: r.name,
      passwordHash: r.passwordHash,
      provisionedBy: r.provisionedBy,
      deactivated: r.deactivatedAt !== null,
      mfaEnabled: r.mfaEnabled === true,
      mfaMethod: r.mfaMethod,
      hasTotpSecret: r.hasTotpSecret === true,
      hasWebauthn: webauthnUsers.has(r.id),
      googleId: r.googleId,
      appleId: r.appleId,
      socialLinkProviders: socialByUser.get(r.id) ?? [],
      verifiedPhones: phonesByUser.get(r.id) ?? [],
      verifiedContactEmails: emailsByUser.get(r.id) ?? [],
      hasActiveClerkLink: activeClerkLink.has(r.id),
      ledgerStatus: (ledger?.status ?? null) as LedgerStatus | null,
      ledgerClerkUserId: ledger?.clerkUserId ?? null,
    });
  }
  return { inputs, excluded, ledgerByUser };
}

function buildPlan(population: LoadedPopulation, opts: CliOptions): {
  entries: PlanEntry[];
  inputsById: Map<string, AdultUserInput>;
  excluded: ExcludedUser[];
} {
  // Duplicate detection runs across the FULL included adult population, even
  // when --user/--limit narrows what gets processed, so a narrowed run can
  // never create the losing half of a duplicate pair.
  const duplicateEmails = findDuplicates(
    population.inputs.map((u) => (u.email ?? "").trim().toLowerCase()),
  );
  const duplicatePhones = findDuplicates(population.inputs.map((u) => u.verifiedPhones[0] ?? ""));
  const ctx = { emailOnly: authEntryV2(), duplicateEmails, duplicatePhones, includeDeactivated: opts.includeDeactivated };

  let scoped = population.inputs;
  if (opts.user !== null) scoped = scoped.filter((u) => u.id === opts.user);
  const entries = scoped.map((u) => planUser(u, ctx));
  const limited = opts.limit !== null ? entries.slice(0, opts.limit) : entries;
  const inputsById = new Map(scoped.map((u) => [u.id, u]));
  return { entries: limited, inputsById, excluded: population.excluded };
}

function writeReports(
  outDir: string,
  runId: string,
  mode: "dry-run" | "apply",
  opts: CliOptions,
  entries: PlanEntry[],
  excluded: ExcludedUser[],
): { jsonPath: string; csvPath: string } {
  fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const report = buildPlanReport(entries, excluded);
  const jsonPath = path.join(outDir, `clerk-migration-plan-${runId}.json`);
  const csvPath = path.join(outDir, `clerk-migration-plan-${runId}.csv`);
  // Raw normalized identifiers never reach report files — masked values only.
  const payload = {
    runId,
    mode,
    generatedAt: new Date().toISOString(),
    options: {
      limit: opts.limit,
      includeDeactivated: opts.includeDeactivated,
      user: opts.user,
    },
    report,
    entries: entries.map(redactPlanEntry),
  };
  fs.writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  fs.writeFileSync(csvPath, toCsv(PLAN_CSV_HEADERS, entries.map(planEntryCsvRow)), { mode: 0o600 });
  return { jsonPath, csvPath };
}

function printSummary(entries: PlanEntry[], excluded: ExcludedUser[]): void {
  const report = buildPlanReport(entries, excluded);
  const t = report.totals;
  console.log("");
  console.log("=== Clerk migration plan (PII-minimized) ===");
  console.log(`adults in scope:        ${t.adults}`);
  console.log(`included:               ${t.included}`);
  console.log(`excluded (fixtures):    ${t.excluded}`);
  console.log(`by role:                ${JSON.stringify(t.byRole)}`);
  console.log(`by hash scheme:         ${JSON.stringify(t.byHashScheme)}`);
  console.log(`clerk-importable hash:  ${t.supportedHash} (digest-verified: ${t.passwordMigratable})`);
  console.log(`unsupported hash:       ${t.unsupportedHash} (created without password → recovery flow)`);
  console.log(`missing email:          ${t.missingEmail}`);
  console.log(`duplicate email users:  ${t.duplicateEmail}`);
  console.log(`missing phone:          ${t.missingPhone}`);
  console.log(`duplicate phone users:  ${t.duplicatePhone}`);
  console.log(`social links:           ${JSON.stringify(t.socialLinks)} (NOT imported — re-link at first login)`);
  console.log(`mfa:                    ${JSON.stringify(t.mfa)} (NOT migrated — re-enroll in Clerk)`);
  console.log(`deactivated:            ${t.deactivated}`);
  console.log(`no recoverable sign-in: ${t.noRecoverableSignIn}`);
  console.log(`already linked:         ${t.alreadyLinked}`);
  console.log(`potential collisions:   ${t.potentialCollisions}`);
  console.log(`sms-eligible (phone):   ${t.smsEligible}`);
  if (authEntryV2()) console.log(`active adult transition holds: ${JSON.stringify(t.transitionHolds)}`);
  console.log(`planned actions:        ${JSON.stringify(t.byPlannedAction)}`);
  if (report.duplicates.emails.length > 0) {
    console.log("duplicate emails (masked):");
    for (const g of report.duplicates.emails.slice(0, 20)) {
      console.log(`  ${g.masked} ×${g.count} → ${g.userIds.join(", ")}`);
    }
  }
  if (report.duplicates.phones.length > 0) {
    console.log("duplicate phones (masked):");
    for (const g of report.duplicates.phones.slice(0, 20)) {
      console.log(`  ${g.masked} ×${g.count} → ${g.userIds.join(", ")}`);
    }
  }
  if (excluded.length > 0) {
    const byReason: Record<string, number> = {};
    for (const e of excluded) byReason[e.reason] = (byReason[e.reason] ?? 0) + 1;
    console.log(`excluded fixtures by reason: ${JSON.stringify(byReason)}`);
    for (const e of excluded.slice(0, 20)) {
      console.log(`  excluded ${e.userId} (${e.role}) ${e.emailMasked} — ${e.reason}`);
    }
    if (excluded.length > 20) console.log(`  … and ${excluded.length - 20} more (see report files)`);
  }
}

// ---------------------------------------------------------------------------
// Apply mode
// ---------------------------------------------------------------------------

interface ApplyOutcome {
  userId: string;
  action: string;
  ledgerStatus: LedgerStatus | null;
  clerkUserId: string | null;
  error: string | null;
}

interface ApplyContext {
  db: Database;
  clerk: ClerkClient;
  issuer: string;
  runId: string;
  limiter: () => Promise<void>;
  opts: CliOptions;
  ledgerByUser: Map<string, { status: LedgerStatus; clerkUserId: string | null; attemptCount: number }>;
}

async function writeLedger(
  ctx: ApplyContext,
  userId: string,
  to: LedgerStatus,
  patch: {
    clerkUserId?: string | null;
    passwordMigrated?: boolean;
    emailNormalized?: string | null;
    phoneNormalized?: string | null;
    lastError?: string | null;
    bumpAttempt?: boolean;
  },
): Promise<void> {
  const cur = ctx.ledgerByUser.get(userId) ?? null;
  const from = cur?.status ?? null;
  if (!canTransitionLedger(from, to, { force: ctx.opts.force && ctx.opts.user === userId })) {
    throw new Error(`ledger transition refused: ${from ?? "(none)"} → ${to} for ${userId}`);
  }
  const attemptCount = (cur?.attemptCount ?? 0) + (patch.bumpAttempt ? 1 : 0);
  const values = {
    userId,
    status: to,
    issuer: ctx.issuer,
    checkpoint: ctx.runId,
    migrationRunId: ctx.runId,
    attemptCount,
    clerkUserId: patch.clerkUserId !== undefined ? patch.clerkUserId : (cur?.clerkUserId ?? null),
    passwordMigrated: patch.passwordMigrated ?? false,
    emailNormalized: patch.emailNormalized ?? null,
    phoneNormalized: patch.phoneNormalized ?? null,
    lastError: patch.lastError ?? null,
    updatedAt: new Date(),
  };
  await ctx.db
    .insert(clerkMigrationLedger)
    .values(values)
    .onConflictDoUpdate({
      target: clerkMigrationLedger.userId,
      set: {
        status: values.status,
        issuer: values.issuer,
        checkpoint: values.checkpoint,
        migrationRunId: values.migrationRunId,
        attemptCount: values.attemptCount,
        clerkUserId: values.clerkUserId,
        passwordMigrated: values.passwordMigrated,
        emailNormalized: values.emailNormalized,
        phoneNormalized: values.phoneNormalized,
        lastError: values.lastError,
        updatedAt: values.updatedAt,
      },
    });
  ctx.ledgerByUser.set(userId, {
    status: to,
    clerkUserId: values.clerkUserId,
    attemptCount,
  });
}

/** Retry 429/5xx with exponential backoff; every attempt passes the limiter. */
async function withClerkRetries<T>(ctx: ApplyContext, fn: () => Promise<T>): Promise<T> {
  let attempt = 0;
  for (;;) {
    attempt += 1;
    await ctx.limiter();
    try {
      return await fn();
    } catch (err) {
      if (classifyClerkApiError(err) === "retryable" && attempt < MAX_CLERK_ATTEMPTS) {
        await sleep(backoffDelayMs(attempt));
        continue;
      }
      throw err;
    }
  }
}

/** Insert the identity link and confirm ownership; returns false on conflict. */
async function linkClerkUser(
  ctx: ApplyContext,
  input: AdultUserInput,
  entry: PlanEntry,
  clerkUserId: string,
): Promise<boolean> {
  await ctx.db
    .insert(identityLinks)
    .values({
      userId: input.id,
      tenantId: input.tenantId,
      provider: "clerk",
      issuer: ctx.issuer,
      externalId: clerkUserId,
      status: "active",
      migrationSource: "migration",
      email: entry.emailNormalized || null,
      emailVerified: entry.hasEmail && input.emailVerified,
      displayName: input.name || null,
      metadata: {
        migrationRunId: ctx.runId,
        ...(authEntryV2() && entry.hashScheme !== "none" && !entry.passwordMigratable
          ? { passwordSetupRequired: true }
          : {}),
      },
    })
    .onConflictDoNothing();
  const [existing] = await ctx.db
    .select({ userId: identityLinks.userId, externalId: identityLinks.externalId })
    .from(identityLinks)
    .where(and(eq(identityLinks.userId, input.id), eq(identityLinks.provider, "clerk")))
    .limit(1);
  return existing !== undefined && existing.externalId === clerkUserId;
}

async function applyOneUser(
  ctx: ApplyContext,
  entry: PlanEntry,
  input: AdultUserInput,
): Promise<ApplyOutcome> {
  const userId = entry.userId;
  const isSingleUser = ctx.opts.user === userId;
  const cur = ctx.ledgerByUser.get(userId) ?? null;
  const outcome = (action: string, error: string | null = null): ApplyOutcome => ({
    userId,
    action,
    ledgerStatus: ctx.ledgerByUser.get(userId)?.status ?? null,
    clerkUserId: ctx.ledgerByUser.get(userId)?.clerkUserId ?? null,
    error,
  });

  // Idempotency: linked is terminal unless --user --force.
  if ((cur?.status === "linked" || entry.alreadyLinked) && !(isSingleUser && ctx.opts.force)) {
    if (cur === null || cur.status !== "linked") {
      // Adopt an existing active link into the ledger (pending → linked).
      await writeLedger(ctx, userId, "pending", {
        emailNormalized: entry.emailNormalized || null,
        phoneNormalized: entry.phoneNormalized || null,
      });
      await writeLedger(ctx, userId, "linked", {
        emailNormalized: entry.emailNormalized || null,
        phoneNormalized: entry.phoneNormalized || null,
      });
    }
    return outcome("already_linked");
  }
  // Collisions stay parked for manual review unless single-user reconcile.
  if (cur?.status === "collision" && !isSingleUser) {
    return outcome("collision_hold");
  }

  switch (entry.plannedAction) {
    case "hold_verified_email":
    case "hold_factor_transition":
      // Leave the old credential and any prior checkpoint usable. A later
      // report can clear this hold after the adult proves the replacement.
      return outcome(entry.plannedAction);
    case "skip_deactivated":
      await writeLedger(ctx, userId, "skipped", { lastError: "deactivated" });
      return outcome("skipped_deactivated");
    case "quarantine_deactivated":
      await writeLedger(ctx, userId, "quarantined", { lastError: "deactivated" });
      return outcome("quarantined");
    case "skip_no_identifier":
      await writeLedger(ctx, userId, "skipped", { lastError: "no_identifier" });
      return outcome("skipped_no_identifier");
    case "review_duplicate_identifier":
      await writeLedger(ctx, userId, "skipped", { lastError: "duplicate_identifier" });
      return outcome("skipped_duplicate_identifier");
    case "skip_already_linked":
      return outcome("already_linked");
    case "review_collision":
      if (!isSingleUser) return outcome("collision_hold");
      break; // --user reconcile re-drives the pipeline
    case "create_with_password":
    case "create_without_password":
      break;
  }

  const identifiers = {
    emailNormalized: entry.emailNormalized || null,
    phoneNormalized: entry.phoneNormalized || null,
  };

  // Resume: a Clerk user was already created for this row in a prior pass —
  // never create a second one; complete the link instead.
  let clerkUserId: string | null = null;
  if (
    cur !== null &&
    cur.clerkUserId !== null &&
    cur.clerkUserId !== "" &&
    (cur.status === "created" || cur.status === "failed")
  ) {
    clerkUserId = cur.clerkUserId;
    if (cur.status === "failed") {
      // Route failed → pending → created so the state machine stays strict.
      await writeLedger(ctx, userId, "pending", {
        ...identifiers,
        clerkUserId,
        bumpAttempt: true,
      });
      await writeLedger(ctx, userId, "created", {
        ...identifiers,
        clerkUserId,
        passwordMigrated: entry.passwordMigratable,
      });
    }
  }

  if (clerkUserId === null) {
    await writeLedger(ctx, userId, "pending", { ...identifiers, bumpAttempt: true });

    const { firstName, lastName } = splitName(input.name);
    const base: Record<string, unknown> = { externalId: userId };
    if (firstName) base.firstName = firstName;
    if (lastName) base.lastName = lastName;
    if (entry.hasEmail) {
      base.emailAddress = [entry.emailNormalized];
      // Legacy-unverified emails arrive as "reserved" so Clerk never treats an
      // address as verified unless AIVO had verified it.
      base.emailAddressIdentificationStatus = [entry.emailVerified ? "verified" : "reserved"];
    }
    if (entry.hasPhone && !authEntryV2()) base.phoneNumber = [entry.phoneNormalized];

    let params: Parameters<ClerkClient["users"]["createUser"]>[0];
    if (entry.passwordMigratable && input.passwordHash !== null) {
      // Digest format was strictly verified during planning; forwarded
      // verbatim — never re-hashed, never plaintext.
      params = {
        ...base,
        passwordDigest: input.passwordHash.trim(),
        passwordHasher: entry.hashScheme as ClerkSupportedScheme,
        skipPasswordChecks: true,
      } as Parameters<ClerkClient["users"]["createUser"]>[0];
    } else {
      params = {
        ...base,
        skipPasswordRequirement: true,
      } as Parameters<ClerkClient["users"]["createUser"]>[0];
    }

    let created: User;
    try {
      created = await withClerkRetries(ctx, () => ctx.clerk.users.createUser(params));
    } catch (err) {
      if (classifyClerkApiError(err) === "identifier_exists") {
        // Someone already owns this identifier in Clerk. Record the collision
        // for manual review — NEVER auto-link.
        let existingId = "unknown";
        try {
          if (entry.hasEmail) {
            const list = await withClerkRetries(ctx, () =>
              ctx.clerk.users.getUserList({ emailAddress: [entry.emailNormalized] }),
            );
            existingId = list.data[0]?.id ?? "unknown";
          }
        } catch {
          // Lookup is best-effort; the collision record stands either way.
        }
        await writeLedger(ctx, userId, "collision", {
          ...identifiers,
          lastError: `identifier_exists existing=${existingId}`,
        });
        return outcome("collision", `identifier_exists existing=${existingId}`);
      }
      const redacted = redactError(err);
      await writeLedger(ctx, userId, "failed", { ...identifiers, lastError: redacted });
      return outcome("failed", redacted);
    }

    clerkUserId = created.id;
    await writeLedger(ctx, userId, "created", {
      ...identifiers,
      clerkUserId,
      passwordMigrated: entry.passwordMigratable,
    });
  }

  // Link step (also the resume path for ledger status "created").
  const linked = await linkClerkUser(ctx, input, entry, clerkUserId);
  if (!linked) {
    await writeLedger(ctx, userId, "collision", {
      ...identifiers,
      clerkUserId,
      lastError: "link_conflict",
    });
    return outcome("collision", "link_conflict");
  }
  await writeLedger(ctx, userId, "linked", {
    ...identifiers,
    clerkUserId,
    passwordMigrated: entry.passwordMigratable,
  });
  return outcome("linked");
}

async function runApply(
  db: Database,
  opts: CliOptions,
  runId: string,
  entries: PlanEntry[],
  inputsById: Map<string, AdultUserInput>,
  ledgerByUser: ApplyContext["ledgerByUser"],
): Promise<ApplyOutcome[]> {
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  const issuer = (process.env.CLERK_ISSUER ?? "").trim().replace(/\/+$/, "");
  if (secretKey === "" || !secretKey.startsWith("sk_")) {
    throw new Error("apply mode requires CLERK_SECRET_KEY (sk_test_/sk_live_)");
  }
  if (issuer === "" || !issuer.startsWith("https://")) {
    throw new Error("apply mode requires CLERK_ISSUER (https URL, recorded on identity_links)");
  }
  const ctx: ApplyContext = {
    db,
    clerk: createClerkClient({ secretKey }),
    issuer,
    runId,
    limiter: createRateLimiter(CLERK_MAX_REQUESTS_PER_SECOND),
    opts,
    ledgerByUser,
  };

  const outcomes: ApplyOutcome[] = [];
  const queue = [...entries];
  let failures = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const entry = queue.shift();
      if (entry === undefined) return;
      const input = inputsById.get(entry.userId);
      if (input === undefined) continue;
      try {
        const o = await applyOneUser(ctx, entry, input);
        if (o.action === "failed") failures += 1;
        outcomes.push(o);
        console.log(
          `[${o.action}] ${o.userId} (${entry.role}) ${entry.emailMasked}` +
            (o.error !== null ? ` — ${o.error}` : ""),
        );
      } catch (err) {
        failures += 1;
        const redacted = redactError(err);
        outcomes.push({
          userId: entry.userId,
          action: "failed",
          ledgerStatus: ctx.ledgerByUser.get(entry.userId)?.status ?? null,
          clerkUserId: null,
          error: redacted,
        });
        console.error(`[failed] ${entry.userId} — ${redacted}`);
      }
    }
  }

  await Promise.all(Array.from({ length: opts.concurrency }, () => worker()));
  if (failures > 0) process.exitCode = 1;
  return outcomes;
}

// ---------------------------------------------------------------------------
// Operator adoption mode (--user + --adopt-clerk-user)
// ---------------------------------------------------------------------------

/**
 * Atomic ledger claim for adoption: upsert the user's row to "linked" with
 * this subject. The update arm's WHERE guard refuses to overwrite a row
 * already linked to a DIFFERENT Clerk user, so two concurrent runs (or an
 * adoption racing the batch pipeline) can never both proceed — the loser gets
 * zero rows back.
 */
async function claimAdoptionLedger(
  db: Database,
  input: { userId: string; subject: string; issuer: string; runId: string; emailNormalized: string },
): Promise<boolean> {
  const now = new Date();
  const claimed = await db
    .insert(clerkMigrationLedger)
    .values({
      userId: input.userId,
      clerkUserId: input.subject,
      issuer: input.issuer,
      status: "linked",
      checkpoint: input.runId,
      migrationRunId: input.runId,
      attemptCount: 1,
      emailNormalized: input.emailNormalized || null,
      lastError: null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: clerkMigrationLedger.userId,
      set: {
        status: "linked",
        clerkUserId: input.subject,
        issuer: input.issuer,
        checkpoint: input.runId,
        migrationRunId: input.runId,
        attemptCount: sql`${clerkMigrationLedger.attemptCount} + 1`,
        lastError: null,
        updatedAt: now,
      },
      // NULL clerk_user_id happens when the batch pipeline adopted a
      // pre-existing link into the ledger — converging it here is safe; the
      // decision layer already refused any non-null different subject.
      setWhere: sql`${clerkMigrationLedger.status} <> 'linked' OR ${clerkMigrationLedger.clerkUserId} = ${input.subject} OR ${clerkMigrationLedger.clerkUserId} IS NULL`,
    })
    .returning({ id: clerkMigrationLedger.id });
  return claimed.length > 0;
}

async function runAdoption(db: Database, opts: CliOptions): Promise<void> {
  const aivoUserId = opts.user!;
  const subject = opts.adoptClerkUser!;
  // Adoption needs Clerk in BOTH modes: the dry-run plan must reflect the real
  // verified-identifier and externalId state (reads only — never writes).
  const secretKey = process.env.CLERK_SECRET_KEY ?? "";
  const issuer = (process.env.CLERK_ISSUER ?? "").trim().replace(/\/+$/, "");
  if (secretKey === "" || !secretKey.startsWith("sk_")) {
    console.error("error: --adopt-clerk-user requires CLERK_SECRET_KEY (sk_test_/sk_live_)");
    process.exitCode = 2;
    return;
  }
  if (issuer === "" || !issuer.startsWith("https://")) {
    console.error("error: --adopt-clerk-user requires CLERK_ISSUER (https URL, recorded on identity_links)");
    process.exitCode = 2;
    return;
  }
  const clerk = createClerkClient({ secretKey });
  const runId = `adopt-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  const [userRow] = await db
    .select({
      id: users.id,
      tenantId: users.tenantId,
      role: users.role,
      email: users.email,
      name: users.name,
      provisionedBy: users.provisionedBy,
      deactivatedAt: users.deactivatedAt,
    })
    .from(users)
    .where(eq(users.id, aivoUserId))
    .limit(1);
  if (userRow === undefined) {
    console.error(`error: user ${aivoUserId} not found`);
    process.exitCode = 2;
    return;
  }

  const contacts = await db
    .select({ type: userContactMethods.type, value: userContactMethods.valueNormalized })
    .from(userContactMethods)
    .where(and(eq(userContactMethods.userId, aivoUserId), isNotNull(userContactMethods.verifiedAt)));
  const clerkLinks = await db
    .select({ externalId: identityLinks.externalId, status: identityLinks.status })
    .from(identityLinks)
    .where(and(eq(identityLinks.userId, aivoUserId), eq(identityLinks.provider, "clerk")));
  const [subjectLink] = await db
    .select({ userId: identityLinks.userId })
    .from(identityLinks)
    .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)))
    .limit(1);
  const [subjectLedger] = await db
    .select({ userId: clerkMigrationLedger.userId })
    .from(clerkMigrationLedger)
    .where(eq(clerkMigrationLedger.clerkUserId, subject))
    .limit(1);
  const [userLedger] = await db
    .select({ status: clerkMigrationLedger.status, clerkUserId: clerkMigrationLedger.clerkUserId })
    .from(clerkMigrationLedger)
    .where(eq(clerkMigrationLedger.userId, aivoUserId))
    .limit(1);

  let clerkUser: User;
  try {
    clerkUser = await clerk.users.getUser(subject);
  } catch (err) {
    console.error(`error: could not fetch Clerk user — ${redactError(err)}`);
    process.exitCode = 1;
    return;
  }

  const decision = planAdoption({
    aivoUser: {
      id: userRow.id,
      role: userRow.role,
      deactivated: userRow.deactivatedAt !== null,
      email: userRow.email,
      verifiedEmails: contacts.filter((c) => c.type === "email").map((c) => c.value),
      verifiedPhones: authEntryV2() ? [] : contacts.filter((c) => c.type === "phone").map((c) => c.value),
      clerkLinks,
      ledger: userLedger !== undefined
        ? { status: userLedger.status as LedgerStatus, clerkUserId: userLedger.clerkUserId }
        : null,
    },
    clerkUser: adoptionClerkView(clerkUser),
    conflicts: {
      subjectLinkUserId: subjectLink?.userId ?? null,
      subjectLedgerUserId: subjectLedger?.userId ?? null,
    },
    privilegedEvidence: opts.privilegedEvidence,
    fixtureReason: fixtureExclusionReason({
      email: userRow.email,
      provisionedBy: userRow.provisionedBy,
    }),
  });

  const mode = opts.apply ? "apply" : "dry-run";
  console.log(`\n=== operator adoption (${mode}) runId=${runId} ===`);
  console.log(`aivo user:  ${userRow.id} (${userRow.role}) ${maskEmail(userRow.email)}`);
  console.log(`clerk user: ${subject}`);
  console.log(`issuer:     ${issuer}`);

  if (!decision.ok) {
    console.error(`adoption refused [${decision.reason}]: ${decision.detail}`);
    process.exitCode = 1;
    return;
  }

  if (decision.action === "already_linked") {
    if (opts.apply) {
      // Converge the ledger onto the existing link (idempotent re-run).
      const claimed = await claimAdoptionLedger(db, {
        userId: userRow.id,
        subject,
        issuer,
        runId,
        emailNormalized: normalizeEmail(userRow.email),
      });
      if (!claimed) {
        console.error(
          "adoption refused [ledger_claim_lost]: the ledger row is linked to a different Clerk user",
        );
        process.exitCode = 1;
        return;
      }
    }
    console.log("already linked — nothing to do.");
    return;
  }

  console.log(`identifier verified via ${decision.matchedBy}: ${decision.matchedMasked}`);
  if (decision.privileged) {
    console.log(`privileged adoption (${userRow.role}) authorized by evidence: ${opts.privilegedEvidence}`);
  }
  const steps = [
    decision.needsExternalIdSet
      ? `set Clerk externalId ← ${userRow.id}`
      : "Clerk externalId already set to this user (no Clerk write)",
    `insert identity_links (provider=clerk, issuer=${issuer}, migration_source=migration)`,
    `upsert clerk_migration_ledger → linked (runId=${runId})`,
    "append audit event CLERK_MIGRATION_ADOPTED",
  ];
  if (!opts.apply) {
    for (const s of steps) console.log(`would: ${s}`);
    console.log("\ndry-run: nothing written anywhere. Re-run with --apply to execute.");
    return;
  }

  if (decision.needsExternalIdSet) {
    try {
      await clerk.users.updateUser(subject, { externalId: userRow.id });
    } catch (err) {
      console.error(`error: failed to set Clerk externalId — ${redactError(err)}`);
      process.exitCode = 1;
      return;
    }
    console.log(`set Clerk externalId ← ${userRow.id}`);
  }

  // Insert-then-reselect (createLinkIdempotent pattern): a concurrent winner
  // for either unique index surfaces here and refuses instead of overwriting.
  const emailNormalized = normalizeEmail(userRow.email);
  await db
    .insert(identityLinks)
    .values({
      userId: userRow.id,
      tenantId: userRow.tenantId,
      provider: "clerk",
      issuer,
      externalId: subject,
      status: "active",
      migrationSource: "migration",
      email: emailNormalized || null,
      emailVerified: adoptionClerkView(clerkUser).verifiedEmails.includes(emailNormalized),
      displayName: userRow.name || null,
      metadata: { migrationRunId: runId, mode: "operator_adoption" },
    })
    .onConflictDoNothing();
  const [linkRow] = await db
    .select({ userId: identityLinks.userId, status: identityLinks.status })
    .from(identityLinks)
    .where(
      and(
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.issuer, issuer),
        eq(identityLinks.externalId, subject),
      ),
    )
    .limit(1);
  if (linkRow === undefined || linkRow.userId !== userRow.id || linkRow.status !== "active") {
    console.error(
      "adoption refused [link_conflict]: identity_links did not adopt cleanly — " +
        "re-run the dry-run and inspect identity_links for this subject",
    );
    process.exitCode = 1;
    return;
  }
  console.log("identity_links row in place (active, migration_source=migration)");

  const claimed = await claimAdoptionLedger(db, {
    userId: userRow.id,
    subject,
    issuer,
    runId,
    emailNormalized,
  });
  if (!claimed) {
    console.error(
      "adoption refused [ledger_claim_lost]: a concurrent run linked this user to a different Clerk user",
    );
    process.exitCode = 1;
    return;
  }
  console.log("clerk_migration_ledger → linked");

  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: userRow.tenantId,
      userId: userRow.id,
      eventType: "CLERK_MIGRATION_ADOPTED",
      resourceType: "identity_link",
      resourceId: subject,
      details: {
        runId,
        aivoUserId: userRow.id,
        mode: "operator_adoption",
        matchedBy: decision.matchedBy,
        ...(decision.privileged ? { evidence: opts.privilegedEvidence } : {}),
      },
      ipAddress: null,
      userAgent: null,
    });
  } catch (err) {
    // The link and ledger are committed; a lost audit line must be chased, not
    // silently accepted — fail the run so the operator investigates.
    console.error(
      `error: adoption committed but the audit append FAILED — ${redactError(err)}. ` +
        "Verify audit_events before closing the ticket.",
    );
    process.exitCode = 1;
    return;
  }
  console.log(`adoption complete: ${userRow.id} ↔ ${subject} (runId=${runId})`);
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const parsed = parseCliArgs(process.argv.slice(2));
  if ("error" in parsed) {
    console.error(`error: ${parsed.error}\n`);
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  const opts = parsed;
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  const databaseUrl = process.env.DATABASE_URL ?? "";
  if (databaseUrl === "") {
    console.error("error: DATABASE_URL is required\n");
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }

  // Operator adoption is its own single-user path: no plan reports, no
  // population scan — dry-run prints the masked plan and writes nothing.
  if (opts.adoptClerkUser !== null) {
    const db = createDb(databaseUrl);
    try {
      await runAdoption(db, opts);
    } finally {
      await closeDb(db);
    }
    return;
  }

  const mode: "dry-run" | "apply" = opts.apply ? "apply" : "dry-run";
  const runId = opts.apply
    ? (opts.checkpoint ?? `run-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`)
    : `dry-${Date.now()}`;

  console.log(`clerk-migrate: mode=${mode} runId=${runId}`);
  if (mode === "dry-run") {
    console.log("dry-run: no database writes, no ledger writes, no Clerk calls.");
  }

  const db = createDb(databaseUrl);
  try {
    const population = await loadAdults(db);
    const { entries, inputsById, excluded } = buildPlan(population, opts);

    if (opts.user !== null && entries.length === 0) {
      const wasExcluded = excluded.find((e) => e.userId === opts.user);
      if (wasExcluded !== undefined) {
        console.error(
          `error: user ${opts.user} is a seed/test fixture (${wasExcluded.reason}) and cannot be migrated`,
        );
      } else {
        console.error(`error: user ${opts.user} not found among adult (non-LEARNER) users`);
      }
      process.exitCode = 2;
      return;
    }

    printSummary(entries, excluded);
    const { jsonPath, csvPath } = writeReports(opts.out, runId, mode, opts, entries, excluded);
    console.log(`\nreport (json): ${path.resolve(jsonPath)}`);
    console.log(`report (csv):  ${path.resolve(csvPath)}`);

    if (mode === "dry-run") {
      console.log("\ndry-run complete. Re-run with --apply to execute.");
      return;
    }

    const outcomes = await runApply(db, opts, runId, entries, inputsById, population.ledgerByUser);
    const byAction: Record<string, number> = {};
    for (const o of outcomes) byAction[o.action] = (byAction[o.action] ?? 0) + 1;
    const applyPath = path.join(opts.out, `clerk-migration-apply-${runId}.json`);
    fs.writeFileSync(
      applyPath,
      `${JSON.stringify({ runId, finishedAt: new Date().toISOString(), byAction, outcomes }, null, 2)}\n`,
    );
    console.log(`\napply outcomes: ${JSON.stringify(byAction)}`);
    console.log(`apply report:   ${path.resolve(applyPath)}`);
    console.log(`resume with:    --apply --checkpoint=${runId}`);
  } finally {
    await closeDb(db);
  }
}

main().catch((err: unknown) => {
  // Redacted — a thrown error must never print identifiers or secrets.
  console.error(`clerk-migrate: fatal ${redactError(err)}`);
  process.exitCode = 1;
});
