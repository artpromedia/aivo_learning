/**
 * Pure planning/classification functions for the resumable adult-user
 * Clerk migration CLI (ADR 0022, Phase 10).
 *
 * Everything in this module is side-effect free and unit-tested without a
 * database or network (tests/clerk-migrate-planner.test.ts). The CLI entry
 * point (scripts/clerk-migrate.ts) owns all I/O.
 *
 * PII rules enforced here:
 *   - Emails only ever leave as masked values (m***@domain).
 *   - Phones only ever leave as the last two digits (***NN).
 *   - Password hashes/digests are classified, never emitted into reports,
 *     console output, ledger rows, or error strings.
 */
import { isPlatformRole } from "@aivo/security";

// ---------------------------------------------------------------------------
// Password-hash classification
// ---------------------------------------------------------------------------

export type PasswordHashScheme = "argon2id" | "bcrypt" | "scrypt" | "none" | "unknown";

/** Schemes Clerk can import as password digests (per Clerk `passwordHasher`). */
export const CLERK_SUPPORTED_SCHEMES = ["argon2id", "bcrypt"] as const;
export type ClerkSupportedScheme = (typeof CLERK_SUPPORTED_SCHEMES)[number];

/**
 * Classify a stored password hash by prefix. Never assumes argon2id: legacy
 * rows may hold bcrypt or scrypt digests. Anything unrecognized (including
 * malformed or truncated digests) is "unknown" and is never sent to Clerk.
 */
export function classifyPasswordHash(hash: string | null | undefined): PasswordHashScheme {
  if (hash === null || hash === undefined) return "none";
  const h = hash.trim();
  if (h === "") return "none";
  if (h.startsWith("$argon2id$")) return "argon2id";
  // $2a$ / $2b$ / $2y$ — bcrypt variants Clerk accepts as "bcrypt".
  if (/^\$2[aby]\$/.test(h)) return "bcrypt";
  if (h.startsWith("$scrypt$") || h.startsWith("scrypt")) return "scrypt";
  return "unknown";
}

export function isClerkSupportedScheme(s: PasswordHashScheme): s is ClerkSupportedScheme {
  return s === "argon2id" || s === "bcrypt";
}

const ARGON2ID_DIGEST_RE =
  /^\$argon2id\$v=\d+\$m=\d+,t=\d+,p=\d+\$[A-Za-z0-9+/]+={0,2}\$[A-Za-z0-9+/]+={0,2}$/;
const BCRYPT_DIGEST_RE = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/;

/**
 * Verify that a digest matches the EXACT wire format Clerk documents for the
 * given hasher before it may be passed as `passwordDigest`. A scheme prefix
 * alone is not enough — a truncated or hand-mangled digest must be treated as
 * unsupported (user is created without a password and recovers via reset).
 */
export function verifyPasswordDigestFormat(scheme: PasswordHashScheme, digest: string): boolean {
  if (typeof digest !== "string" || digest.length === 0 || digest.length > 1024) return false;
  if (scheme === "argon2id") return ARGON2ID_DIGEST_RE.test(digest);
  if (scheme === "bcrypt") {
    const m = BCRYPT_DIGEST_RE.exec(digest);
    if (!m) return false;
    const cost = Number(m[1]);
    return cost >= 4 && cost <= 31;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Normalization + masking (PII minimization)
// ---------------------------------------------------------------------------

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

/** Keep a single leading "+" and digits — matches user_contact_methods storage. */
export function normalizePhone(phone: string | null | undefined): string {
  const raw = (phone ?? "").trim();
  if (raw === "") return "";
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits === "") return "";
  return raw.startsWith("+") ? `+${digits}` : digits;
}

/** m***@domain — first character of the local part survives, nothing else. */
export function maskEmail(email: string | null | undefined): string {
  const norm = normalizeEmail(email);
  if (norm === "") return "(none)";
  const at = norm.lastIndexOf("@");
  if (at <= 0) return "***";
  const local = norm.slice(0, at);
  const domain = norm.slice(at + 1);
  return `${local.charAt(0)}***@${domain}`;
}

/** Last two digits only (***NN). Anything shorter masks fully. */
export function maskPhone(phone: string | null | undefined): string {
  const norm = normalizePhone(phone);
  const digits = norm.replace(/[^0-9]/g, "");
  if (digits.length < 2) return digits.length === 0 ? "(none)" : "***";
  return `***${digits.slice(-2)}`;
}

// ---------------------------------------------------------------------------
// Test-fixture exclusion predicate (built from packages/db/src/seed*.ts)
// ---------------------------------------------------------------------------

/**
 * Email domains used exclusively by the seed scripts:
 *   - aivo.dev          seed.ts, seed-demo.ts, seed-enterprise-qa.ts
 *   - demo.aivo         seed-demo.ts, seed-district-overview.ts
 *   - pilot.aivo.local  seed-pilots.ts
 *   - maplegrove.demo   seed-district-overview.ts
 *   - aivo.local        seed-pilots.ts (pilot-seeder actor)
 *   - aivo.test         dev/test parents (RFC 2606 reserved TLD — Clerk
 *                       refuses it with form_param_format_invalid)
 *   - placeholder.aivolearning.com  synthetic student identities (no inbox
 *                       exists; Clerk's restrictions answer 403
 *                       not_allowed_access — production apply run
 *                       run-1787589969496-51017b)
 */
export const SEED_EMAIL_DOMAINS = [
  "aivo.dev",
  "demo.aivo",
  "pilot.aivo.local",
  "maplegrove.demo",
  "aivo.local",
  "aivo.test",
  "placeholder.aivolearning.com",
] as const;

/** users.provisioned_by values written only by seed tooling ("pilot_seed" from seed-pilots.ts). */
export const SEED_PROVISIONED_BY_VALUES = ["seed", "pilot_seed"] as const;

/**
 * Returns a machine-readable exclusion reason when the user is a seed/test
 * fixture that must never be migrated to Clerk, or null for real users.
 */
export function fixtureExclusionReason(u: {
  email: string | null | undefined;
  provisionedBy: string | null | undefined;
}): string | null {
  const prov = (u.provisionedBy ?? "").trim().toLowerCase();
  if (prov !== "" && (SEED_PROVISIONED_BY_VALUES as readonly string[]).includes(prov)) {
    return `provisioned_by:${prov}`;
  }
  const email = normalizeEmail(u.email);
  if (email === "") return null;
  if (email.includes("@example.")) return "email_domain:example";
  if (email.includes("+test@")) return "email_marker:+test";
  const at = email.lastIndexOf("@");
  const domain = at >= 0 ? email.slice(at + 1) : "";
  if ((SEED_EMAIL_DOMAINS as readonly string[]).includes(domain)) {
    return `email_domain:${domain}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Per-user planning
// ---------------------------------------------------------------------------

export type LedgerStatus =
  | "pending"
  | "created"
  | "linked"
  | "failed"
  | "skipped"
  | "collision"
  | "quarantined";

export type PlannedAction =
  | "hold_verified_email"
  | "hold_factor_transition"
  | "create_with_password"
  | "create_without_password"
  | "skip_already_linked"
  | "review_collision"
  | "review_duplicate_identifier"
  | "skip_deactivated"
  | "quarantine_deactivated"
  | "skip_no_identifier";

export interface AdultUserInput {
  id: string;
  tenantId: string | null;
  role: string;
  email: string | null;
  emailVerified: boolean;
  name: string;
  /** Read for classification only — never re-emitted by planning output. */
  passwordHash: string | null;
  provisionedBy: string | null;
  deactivated: boolean;
  mfaEnabled: boolean;
  mfaMethod: string | null;
  hasTotpSecret: boolean;
  hasWebauthn: boolean;
  googleId: string | null;
  appleId: string | null;
  /** identity_links providers other than "clerk" (google/microsoft/apple). */
  socialLinkProviders: string[];
  /** Verified phone projections (user_contact_methods), primary first, normalized. */
  verifiedPhones: string[];
  verifiedContactEmails?: string[];
  hasActiveClerkLink: boolean;
  ledgerStatus: LedgerStatus | null;
  ledgerClerkUserId: string | null;
}

export interface PlanContext {
  emailOnly?: boolean;
  /** Normalized emails held by MORE than one in-scope adult. */
  duplicateEmails: ReadonlySet<string>;
  /** Normalized phones held by MORE than one in-scope adult. */
  duplicatePhones: ReadonlySet<string>;
  includeDeactivated: "skip" | "quarantine";
}

export interface PlanEntry {
  userId: string;
  tenantId: string | null;
  role: string;
  emailMasked: string;
  emailNormalized: string;
  emailVerified: boolean;
  hasEmail: boolean;
  phoneMasked: string;
  phoneNormalized: string;
  hasPhone: boolean;
  hashScheme: PasswordHashScheme;
  /** Scheme is one Clerk can import (argon2id/bcrypt). */
  hashSupported: boolean;
  /** Scheme supported AND digest passes strict format verification. */
  passwordMigratable: boolean;
  socialProviders: string[];
  mfaEnabled: boolean;
  mfaMethod: string | null;
  hasTotpSecret: boolean;
  hasWebauthn: boolean;
  deactivated: boolean;
  alreadyLinked: boolean;
  potentialCollision: boolean;
  duplicateEmail: boolean;
  duplicatePhone: boolean;
  smsEligible: boolean;
  noRecoverableSignIn: boolean;
  /** Applies to linked as well as unlinked adults, so cutover can reconcile both. */
  transitionHolds: ("verified_email" | "allowed_factor")[];
  hasAlternateVerifiedEmail: boolean;
  plannedAction: PlannedAction;
}

function socialProvidersOf(u: AdultUserInput): string[] {
  const set = new Set<string>();
  for (const p of u.socialLinkProviders) {
    if (p !== "clerk") set.add(p);
  }
  if (u.googleId) set.add("google");
  if (u.appleId) set.add("apple");
  return [...set].sort();
}

export function planUser(u: AdultUserInput, ctx: PlanContext): PlanEntry {
  const emailNormalized = normalizeEmail(u.email);
  const hasEmail = emailNormalized !== "";
  const phoneNormalized = normalizePhone(u.verifiedPhones[0] ?? null);
  const hasPhone = phoneNormalized !== "";
  const hashScheme = classifyPasswordHash(u.passwordHash);
  const hashSupported = isClerkSupportedScheme(hashScheme);
  const passwordMigratable =
    hashSupported && u.passwordHash !== null && verifyPasswordDigestFormat(hashScheme, u.passwordHash.trim());
  const socialProviders = socialProvidersOf(u);
  const alreadyLinked = u.hasActiveClerkLink || u.ledgerStatus === "linked";
  // A ledger row in "created" (or "failed" after creation) with a stored Clerk
  // user id is the documented RESUME state — the pipeline completes the link.
  // A Clerk user id on any other status is unexplained and needs review.
  const resumableWithClerkUser = u.ledgerStatus === "created" || u.ledgerStatus === "failed";
  const potentialCollision =
    !alreadyLinked &&
    (u.ledgerStatus === "collision" ||
      (u.ledgerClerkUserId !== null && u.ledgerClerkUserId !== "" && !resumableWithClerkUser));
  const duplicateEmail = hasEmail && ctx.duplicateEmails.has(emailNormalized);
  const duplicatePhone = hasPhone && ctx.duplicatePhones.has(phoneNormalized);
  const noRecoverableSignIn =
    !hasEmail && !hasPhone && !passwordMigratable && socialProviders.length === 0;

  const verifiedEmails = (u.verifiedContactEmails ?? []).map(normalizeEmail).filter(Boolean);
  const emailVerified = u.emailVerified || (!!ctx.emailOnly && hasEmail && verifiedEmails.includes(emailNormalized));
  const hasAlternateVerifiedEmail = verifiedEmails.some(email => email !== emailNormalized);
  const transitionHolds: PlanEntry["transitionHolds"] = [];
  if (ctx.emailOnly && (!hasEmail || !emailVerified)) transitionHolds.push("verified_email");
  const smsMfa = ["phone", "sms", "phone_code"].includes((u.mfaMethod ?? "").toLowerCase());
  if (ctx.emailOnly && u.mfaEnabled && smsMfa && !u.hasTotpSecret && !u.hasWebauthn) {
    transitionHolds.push("allowed_factor");
  }

  let plannedAction: PlannedAction;
  if (alreadyLinked) {
    plannedAction = "skip_already_linked";
  } else if (potentialCollision) {
    plannedAction = "review_collision";
  } else if (u.deactivated) {
    plannedAction =
      ctx.includeDeactivated === "quarantine" ? "quarantine_deactivated" : "skip_deactivated";
  } else if (transitionHolds.length) {
    plannedAction = transitionHolds.includes("verified_email") ? "hold_verified_email" : "hold_factor_transition";
  } else if (!hasEmail && !hasPhone) {
    // Clerk requires at least one identifier; nothing to create.
    plannedAction = "skip_no_identifier";
  } else if (duplicateEmail || (!ctx.emailOnly && duplicatePhone)) {
    // Two adults share an identifier: creating both would make the winner
    // nondeterministic and the loser a hard collision. Held for review.
    plannedAction = "review_duplicate_identifier";
  } else if (passwordMigratable) {
    plannedAction = "create_with_password";
  } else {
    plannedAction = "create_without_password";
  }

  return {
    userId: u.id,
    tenantId: u.tenantId,
    role: u.role,
    emailMasked: maskEmail(u.email),
    emailNormalized,
    emailVerified,
    hasEmail,
    phoneMasked: maskPhone(u.verifiedPhones[0] ?? null),
    phoneNormalized,
    hasPhone,
    hashScheme,
    hashSupported,
    passwordMigratable,
    socialProviders,
    mfaEnabled: u.mfaEnabled,
    mfaMethod: u.mfaMethod,
    hasTotpSecret: u.hasTotpSecret,
    hasWebauthn: u.hasWebauthn,
    deactivated: u.deactivated,
    alreadyLinked,
    potentialCollision,
    duplicateEmail,
    duplicatePhone,
    smsEligible: hasPhone,
    noRecoverableSignIn,
    transitionHolds,
    hasAlternateVerifiedEmail,
    plannedAction,
  };
}

/**
 * Report-safe projection of a plan entry: the raw normalized identifiers used
 * internally (dedup, ledger columns) are stripped so report files only ever
 * carry masked values.
 */
export type ReportPlanEntry = Omit<PlanEntry, "emailNormalized" | "phoneNormalized">;

export function redactPlanEntry(e: PlanEntry): ReportPlanEntry {
  const { emailNormalized: _email, phoneNormalized: _phone, ...rest } = e;
  return rest;
}

/** Identifiers (already normalized) held by more than one user. */
export function findDuplicates(values: ReadonlyArray<string>): Set<string> {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const v of values) {
    if (v === "") continue;
    if (seen.has(v)) dupes.add(v);
    else seen.add(v);
  }
  return dupes;
}

// ---------------------------------------------------------------------------
// Aggregate report
// ---------------------------------------------------------------------------

export interface ExcludedUser {
  userId: string;
  emailMasked: string;
  role: string;
  reason: string;
}

export interface DuplicateGroup {
  masked: string;
  count: number;
  userIds: string[];
}

export interface PlanReport {
  totals: {
    adults: number;
    included: number;
    excluded: number;
    byRole: Record<string, number>;
    byHashScheme: Record<PasswordHashScheme, number>;
    supportedHash: number;
    unsupportedHash: number;
    passwordMigratable: number;
    missingEmail: number;
    duplicateEmail: number;
    missingPhone: number;
    duplicatePhone: number;
    socialLinks: Record<string, number>;
    mfa: {
      mfaEnabled: number;
      byMethod: Record<string, number>;
      totp: number;
      webauthn: number;
    };
    deactivated: number;
    noRecoverableSignIn: number;
    alreadyLinked: number;
    potentialCollisions: number;
    smsEligible: number;
    byPlannedAction: Record<string, number>;
    transitionHolds: { verifiedEmail: number; allowedFactor: number; both: number; alreadyLinked: number };
  };
  duplicates: {
    emails: DuplicateGroup[];
    phones: DuplicateGroup[];
  };
  excluded: ExcludedUser[];
}

function bump(rec: Record<string, number>, key: string): void {
  rec[key] = (rec[key] ?? 0) + 1;
}

export function buildPlanReport(entries: ReadonlyArray<PlanEntry>, excluded: ReadonlyArray<ExcludedUser>): PlanReport {
  const byRole: Record<string, number> = {};
  const byHashScheme: Record<PasswordHashScheme, number> = {
    argon2id: 0,
    bcrypt: 0,
    scrypt: 0,
    none: 0,
    unknown: 0,
  };
  const socialLinks: Record<string, number> = {};
  const byMethod: Record<string, number> = {};
  const byPlannedAction: Record<string, number> = {};
  const transitionHolds = { verifiedEmail: 0, allowedFactor: 0, both: 0, alreadyLinked: 0 };
  let supportedHash = 0;
  let unsupportedHash = 0;
  let passwordMigratable = 0;
  let missingEmail = 0;
  let duplicateEmail = 0;
  let missingPhone = 0;
  let duplicatePhone = 0;
  let mfaEnabled = 0;
  let totp = 0;
  let webauthn = 0;
  let deactivated = 0;
  let noRecoverableSignIn = 0;
  let alreadyLinked = 0;
  let potentialCollisions = 0;
  let smsEligible = 0;

  const emailGroups = new Map<string, { masked: string; userIds: string[] }>();
  const phoneGroups = new Map<string, { masked: string; userIds: string[] }>();

  for (const e of entries) {
    bump(byRole, e.role);
    byHashScheme[e.hashScheme] += 1;
    if (e.hashSupported) supportedHash += 1;
    else unsupportedHash += 1;
    if (e.passwordMigratable) passwordMigratable += 1;
    if (!e.hasEmail) missingEmail += 1;
    if (e.duplicateEmail) {
      duplicateEmail += 1;
      const g = emailGroups.get(e.emailNormalized) ?? { masked: e.emailMasked, userIds: [] };
      g.userIds.push(e.userId);
      emailGroups.set(e.emailNormalized, g);
    }
    if (!e.hasPhone) missingPhone += 1;
    if (e.duplicatePhone) {
      duplicatePhone += 1;
      const g = phoneGroups.get(e.phoneNormalized) ?? { masked: e.phoneMasked, userIds: [] };
      g.userIds.push(e.userId);
      phoneGroups.set(e.phoneNormalized, g);
    }
    for (const p of e.socialProviders) bump(socialLinks, p);
    if (e.mfaEnabled) {
      mfaEnabled += 1;
      bump(byMethod, e.mfaMethod ?? "unknown");
    }
    if (e.hasTotpSecret) totp += 1;
    if (e.hasWebauthn) webauthn += 1;
    if (e.deactivated) deactivated += 1;
    if (e.noRecoverableSignIn) noRecoverableSignIn += 1;
    if (e.alreadyLinked) alreadyLinked += 1;
    if (e.potentialCollision) potentialCollisions += 1;
    if (e.smsEligible) smsEligible += 1;
    bump(byPlannedAction, e.plannedAction);
    if (!e.deactivated) {
      if (e.transitionHolds.includes("verified_email")) transitionHolds.verifiedEmail++;
      if (e.transitionHolds.includes("allowed_factor")) transitionHolds.allowedFactor++;
      if (e.transitionHolds.length > 1) transitionHolds.both++;
      if (e.alreadyLinked && e.transitionHolds.length) transitionHolds.alreadyLinked++;
    }
  }

  const toGroups = (m: Map<string, { masked: string; userIds: string[] }>): DuplicateGroup[] =>
    [...m.values()]
      .map((g) => ({ masked: g.masked, count: g.userIds.length, userIds: [...g.userIds].sort() }))
      .sort((a, b) => b.count - a.count || a.masked.localeCompare(b.masked));

  return {
    totals: {
      adults: entries.length + excluded.length,
      included: entries.length,
      excluded: excluded.length,
      byRole,
      byHashScheme,
      supportedHash,
      unsupportedHash,
      passwordMigratable,
      missingEmail,
      duplicateEmail,
      missingPhone,
      duplicatePhone,
      socialLinks,
      mfa: { mfaEnabled, byMethod, totp, webauthn },
      deactivated,
      noRecoverableSignIn,
      alreadyLinked,
      potentialCollisions,
      smsEligible,
      byPlannedAction,
      transitionHolds,
    },
    duplicates: { emails: toGroups(emailGroups), phones: toGroups(phoneGroups) },
    excluded: [...excluded],
  };
}

// ---------------------------------------------------------------------------
// CSV (PII-minimized — masked identifiers only, never hashes)
// ---------------------------------------------------------------------------

export const PLAN_CSV_HEADERS = [
  "userId",
  "role",
  "emailMasked",
  "emailVerified",
  "phoneMasked",
  "hashScheme",
  "hashSupported",
  "passwordMigratable",
  "socialProviders",
  "mfaEnabled",
  "mfaMethod",
  "hasTotpSecret",
  "hasWebauthn",
  "deactivated",
  "alreadyLinked",
  "potentialCollision",
  "duplicateEmail",
  "duplicatePhone",
  "smsEligible",
  "noRecoverableSignIn",
  "plannedAction",
  "transitionHolds",
  "hasAlternateVerifiedEmail",
] as const;

export function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}

export function toCsv(headers: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): string {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) lines.push(row.map(csvEscape).join(","));
  return `${lines.join("\n")}\n`;
}

export function planEntryCsvRow(e: PlanEntry): string[] {
  return [
    e.userId,
    e.role,
    e.emailMasked,
    String(e.emailVerified),
    e.phoneMasked,
    e.hashScheme,
    String(e.hashSupported),
    String(e.passwordMigratable),
    e.socialProviders.join("|"),
    String(e.mfaEnabled),
    e.mfaMethod ?? "",
    String(e.hasTotpSecret),
    String(e.hasWebauthn),
    String(e.deactivated),
    String(e.alreadyLinked),
    String(e.potentialCollision),
    String(e.duplicateEmail),
    String(e.duplicatePhone),
    String(e.smsEligible),
    String(e.noRecoverableSignIn),
    e.plannedAction,
    e.transitionHolds.join("|"),
    String(e.hasAlternateVerifiedEmail),
  ];
}

// ---------------------------------------------------------------------------
// Clerk API error classification + redaction
// ---------------------------------------------------------------------------

export type ClerkErrorClass = "identifier_exists" | "retryable" | "fatal";

interface ClerkishError {
  status?: unknown;
  errors?: unknown;
  name?: unknown;
  code?: unknown;
}

function clerkErrorCodes(err: unknown): string[] {
  const e = err as ClerkishError;
  if (!e || !Array.isArray(e.errors)) return [];
  const codes: string[] = [];
  for (const item of e.errors) {
    const code = (item as { code?: unknown } | null)?.code;
    if (typeof code === "string" && code !== "") codes.push(code);
  }
  return codes;
}

function clerkErrorStatus(err: unknown): number | null {
  const s = (err as ClerkishError | null)?.status;
  return typeof s === "number" && Number.isFinite(s) ? s : null;
}

/**
 * Decide how the pipeline reacts to a Clerk Backend API failure:
 *   - identifier_exists: another Clerk user already owns the identifier —
 *     recorded as a collision, never auto-linked.
 *   - retryable: 429 / 5xx — exponential backoff, max 5 attempts.
 *   - fatal: everything else — ledger "failed" with a redacted reason.
 */
export function classifyClerkApiError(err: unknown): ClerkErrorClass {
  const codes = clerkErrorCodes(err);
  if (codes.some((c) => c.includes("exists") || c.includes("taken") || c === "duplicate_record")) {
    return "identifier_exists";
  }
  const status = clerkErrorStatus(err);
  if (status === 429 || (status !== null && status >= 500 && status <= 599)) return "retryable";
  return "fatal";
}

/**
 * Redacted error string safe for the ledger and logs: error class, HTTP
 * status, and Clerk error CODES only. Never includes messages (they can carry
 * raw identifiers), digests, or tokens. Bounded to the ledger column (512).
 */
export function redactError(err: unknown): string {
  let out: string;
  const status = clerkErrorStatus(err);
  const codes = clerkErrorCodes(err);
  if (status !== null || codes.length > 0) {
    out = `clerk_api status=${status ?? "unknown"} codes=${codes.length > 0 ? codes.join("|") : "none"}`;
  } else if (err instanceof Error) {
    const code = (err as Error & { code?: unknown }).code;
    out = typeof code === "string" ? `${err.name} code=${code}` : err.name;
  } else {
    out = "unknown_error";
  }
  return out.slice(0, 512);
}

// ---------------------------------------------------------------------------
// Ledger state machine
// ---------------------------------------------------------------------------

const LEDGER_TRANSITIONS: Record<string, ReadonlyArray<LedgerStatus>> = {
  // No row yet.
  "": ["pending", "skipped", "quarantined"],
  pending: ["created", "linked", "failed", "skipped", "collision", "quarantined"],
  // "pending" is allowed back out of "created" so a half-completed row whose
  // clerk_user_id was lost can be re-driven safely on resume.
  created: ["pending", "linked", "failed", "collision"],
  failed: ["pending", "skipped", "quarantined", "collision"],
  skipped: ["pending", "quarantined"],
  quarantined: ["pending", "skipped"],
  collision: ["pending", "skipped"],
  // Terminal — only a --user --force reconcile may reopen it.
  linked: [],
};

/**
 * Guard every ledger write: pending → created → linked with explicit failure
 * branches; "linked" is terminal unless force (single-user --force reconcile).
 */
export function canTransitionLedger(
  from: LedgerStatus | null,
  to: LedgerStatus,
  opts?: { force?: boolean },
): boolean {
  if (from === to) return true; // idempotent re-write of the same state
  if (from === "linked") return opts?.force === true && to === "pending";
  const allowed = LEDGER_TRANSITIONS[from ?? ""] ?? [];
  return allowed.includes(to);
}

// ---------------------------------------------------------------------------
// Retry/backoff + misc pure helpers
// ---------------------------------------------------------------------------

export const MAX_CLERK_ATTEMPTS = 5;

/**
 * Exponential backoff for attempt N (1-based): base·2^(N−1), capped, plus up
 * to 25% jitter. `jitter` is injectable so tests are deterministic.
 */
export function backoffDelayMs(
  attempt: number,
  baseMs = 500,
  capMs = 15_000,
  jitter: () => number = Math.random,
): number {
  const n = Math.max(1, Math.floor(attempt));
  const raw = Math.min(capMs, baseMs * 2 ** (n - 1));
  return Math.round(raw + raw * 0.25 * jitter());
}

/** Split a display name into Clerk firstName/lastName. */
export function splitName(name: string | null | undefined): {
  firstName: string | null;
  lastName: string | null;
} {
  const trimmed = (name ?? "").trim().replace(/\s+/g, " ");
  if (trimmed === "") return { firstName: null, lastName: null };
  const space = trimmed.indexOf(" ");
  if (space < 0) return { firstName: trimmed, lastName: null };
  return { firstName: trimmed.slice(0, space), lastName: trimmed.slice(space + 1) };
}

// ---------------------------------------------------------------------------
// Operator adoption (--user + --adopt-clerk-user): pure decision logic
// ---------------------------------------------------------------------------

/** Clerk user id shape (user_…); bounded to the ledger's clerk_user_id column. */
export const CLERK_USER_ID_RE = /^user_[A-Za-z0-9]{1,59}$/;

/** Ticket reference for --privileged-evidence: short, no spaces, never PII. */
export const EVIDENCE_REF_RE = /^[A-Za-z0-9][A-Za-z0-9._:/#-]{0,63}$/;

/**
 * Mirror of IDENTIFIER_MATCH_ROLES in src/services/clerk-account-resolution.ts:
 * PARENT is the only role an identifier match alone may link. Every other role
 * additionally requires --privileged-evidence=<ticket-ref> — and STILL the
 * identifier match; evidence never substitutes for it.
 */
export const ADOPTION_IDENTIFIER_ROLES: ReadonlySet<string> = new Set(["PARENT"]);

export interface AdoptionAivoUser {
  id: string;
  role: string;
  deactivated: boolean;
  /** Raw users.email column — normalization happens inside planAdoption. */
  email: string | null;
  /** VERIFIED user_contact_methods email projections (value_normalized). */
  verifiedEmails: string[];
  /** VERIFIED user_contact_methods phone projections (value_normalized). */
  verifiedPhones: string[];
  /** Every clerk identity_links row this user holds, any status. */
  clerkLinks: Array<{ externalId: string; status: string }>;
  /** This user's clerk_migration_ledger row, if any. */
  ledger: { status: LedgerStatus; clerkUserId: string | null } | null;
}

export interface AdoptionClerkUser {
  id: string;
  /** VERIFIED emails only, lower-cased. */
  verifiedEmails: string[];
  /** VERIFIED phones only. */
  verifiedPhones: string[];
  externalId: string | null;
}

export interface AdoptionConflicts {
  /** identity_links (provider clerk, external_id = subject) → user_id, any issuer/status. */
  subjectLinkUserId: string | null;
  /** clerk_migration_ledger.clerk_user_id = subject → user_id. */
  subjectLedgerUserId: string | null;
}

export type AdoptionRefusalReason =
  | "user_is_learner"
  | "user_is_fixture"
  | "user_deactivated"
  | "platform_role_never_adopted"
  | "privileged_role_requires_evidence"
  | "identifier_mismatch"
  | "subject_linked_to_other_user"
  | "subject_ledgered_to_other_user"
  | "user_linked_to_other_subject"
  | "user_link_inactive"
  | "user_ledger_linked_elsewhere"
  | "external_id_conflict";

export type AdoptionDecision =
  | { ok: true; action: "already_linked" }
  | {
      ok: true;
      action: "adopt";
      /** Clerk externalId is empty → --apply writes the AIVO uuid into it. */
      needsExternalIdSet: boolean;
      matchedBy: "email" | "phone";
      /** Masked identifier that satisfied verification — safe to print. */
      matchedMasked: string;
      /** Non-PARENT adoption authorized by --privileged-evidence. */
      privileged: boolean;
    }
  | { ok: false; reason: AdoptionRefusalReason; detail: string };

export interface AdoptionPlanInput {
  aivoUser: AdoptionAivoUser;
  clerkUser: AdoptionClerkUser;
  conflicts: AdoptionConflicts;
  privilegedEvidence: string | null;
  /** fixtureExclusionReason(...) for the AIVO user, or null. */
  fixtureReason: string | null;
}

/** Minimal structural view of a @clerk/backend User for adoption decisions. */
export interface ClerkUserLike {
  id: string;
  externalId?: string | null;
  emailAddresses?: Array<{
    emailAddress: string;
    verification?: { status?: string | null } | null;
  }> | null;
  phoneNumbers?: Array<{
    phoneNumber: string;
    verification?: { status?: string | null } | null;
  }> | null;
}

/** Project a Clerk user down to VERIFIED identifiers + externalId, normalized. */
export function adoptionClerkView(u: ClerkUserLike): AdoptionClerkUser {
  const verifiedEmails: string[] = [];
  for (const e of u.emailAddresses ?? []) {
    if (e.verification?.status !== "verified") continue;
    const norm = normalizeEmail(e.emailAddress);
    if (norm !== "") verifiedEmails.push(norm);
  }
  const verifiedPhones: string[] = [];
  for (const p of u.phoneNumbers ?? []) {
    if (p.verification?.status !== "verified") continue;
    const norm = normalizePhone(p.phoneNumber);
    if (norm !== "") verifiedPhones.push(norm);
  }
  const externalId = (u.externalId ?? "").trim();
  return {
    id: u.id,
    verifiedEmails,
    verifiedPhones,
    externalId: externalId === "" ? null : externalId,
  };
}

/**
 * Decide whether an operator adoption (--user + --adopt-clerk-user) may
 * proceed. Pure; the CLI owns all reads and writes. Refusal details are
 * operator-facing and NEVER carry raw identifiers.
 */
export function planAdoption(input: AdoptionPlanInput): AdoptionDecision {
  const { aivoUser, clerkUser, conflicts, privilegedEvidence, fixtureReason } = input;
  const subject = clerkUser.id;

  if (aivoUser.role === "LEARNER") {
    return {
      ok: false,
      reason: "user_is_learner",
      detail: "LEARNER accounts are never migrated or adopted",
    };
  }
  if (fixtureReason !== null) {
    return {
      ok: false,
      reason: "user_is_fixture",
      detail: `seed/test fixture (${fixtureReason}) — cannot be adopted`,
    };
  }
  if (aivoUser.deactivated) {
    return {
      ok: false,
      reason: "user_deactivated",
      detail: "the AIVO user is deactivated — reactivate before adopting",
    };
  }

  // Idempotency: the exact pair is already linked → exit 0, nothing to do.
  const activeLink = aivoUser.clerkLinks.find((l) => l.status === "active") ?? null;
  if (activeLink !== null && activeLink.externalId === subject) {
    return { ok: true, action: "already_linked" };
  }

  // Red-team round 3 (withdrawn R0.3): platform-plane identities are NEVER
  // adopted into customer Clerk — no ticket, no evidence, no override. The
  // control plane authenticates through AIVO rails only; a customer Clerk
  // link for a platform operator is the exact confused-deputy the typed
  // wrong-surface contract exists to prevent.
  if (isPlatformRole(aivoUser.role)) {
    return {
      ok: false,
      reason: "platform_role_never_adopted",
      detail:
        `role ${aivoUser.role} is a platform-plane role — platform staff are ` +
        `never adopted into customer Clerk (ADR 0022 / platform separation); ` +
        `--privileged-evidence does not apply`,
    };
  }

  const privileged = !ADOPTION_IDENTIFIER_ROLES.has(aivoUser.role);
  if (privileged && (privilegedEvidence === null || privilegedEvidence === "")) {
    return {
      ok: false,
      reason: "privileged_role_requires_evidence",
      detail:
        `role ${aivoUser.role} is outside the identifier-match allowlist ` +
        `(PARENT) — adoption requires --privileged-evidence=<ticket-ref>`,
    };
  }

  // Identifier verification: at least one VERIFIED Clerk email/phone must
  // match the AIVO user's email or a verified contact-method row. Required
  // for every adoption, privileged evidence or not.
  const aivoEmails = new Set(
    [normalizeEmail(aivoUser.email), ...aivoUser.verifiedEmails.map(normalizeEmail)].filter(
      (v) => v !== "",
    ),
  );
  const aivoPhones = new Set(aivoUser.verifiedPhones.map(normalizePhone).filter((v) => v !== ""));
  const emailMatch = clerkUser.verifiedEmails.map(normalizeEmail).find((e) => aivoEmails.has(e));
  const phoneMatch = clerkUser.verifiedPhones.map(normalizePhone).find((p) => aivoPhones.has(p));
  if (emailMatch === undefined && phoneMatch === undefined) {
    return {
      ok: false,
      reason: "identifier_mismatch",
      detail:
        "no VERIFIED email or phone on the Clerk user matches the AIVO " +
        "user's email or a verified contact method",
    };
  }

  // One Clerk subject ↔ at most one AIVO user, in both directions.
  if (activeLink !== null) {
    return {
      ok: false,
      reason: "user_linked_to_other_subject",
      detail: "the AIVO user already holds an ACTIVE clerk link for a different Clerk subject",
    };
  }
  if (aivoUser.clerkLinks.length > 0) {
    // (user_id, provider) is unique — a dormant row blocks the insert.
    return {
      ok: false,
      reason: "user_link_inactive",
      detail:
        "the AIVO user holds a non-active clerk identity link — resolve it " +
        "manually before adoption",
    };
  }
  if (conflicts.subjectLinkUserId !== null && conflicts.subjectLinkUserId !== aivoUser.id) {
    return {
      ok: false,
      reason: "subject_linked_to_other_user",
      detail: "identity_links already binds this Clerk subject to a DIFFERENT AIVO user",
    };
  }
  if (conflicts.subjectLedgerUserId !== null && conflicts.subjectLedgerUserId !== aivoUser.id) {
    return {
      ok: false,
      reason: "subject_ledgered_to_other_user",
      detail: "clerk_migration_ledger already claims this Clerk subject for a DIFFERENT AIVO user",
    };
  }
  if (
    aivoUser.ledger !== null &&
    aivoUser.ledger.status === "linked" &&
    aivoUser.ledger.clerkUserId !== null &&
    aivoUser.ledger.clerkUserId !== "" &&
    aivoUser.ledger.clerkUserId !== subject
  ) {
    return {
      ok: false,
      reason: "user_ledger_linked_elsewhere",
      detail: "the AIVO user's ledger row is already linked to a different Clerk user",
    };
  }

  // Clerk externalId: empty → set it; equal → verified; anything else → refuse
  // (a foreign value would let resolution path 2b bind this subject elsewhere).
  if (clerkUser.externalId !== null && clerkUser.externalId !== aivoUser.id) {
    return {
      ok: false,
      reason: "external_id_conflict",
      detail: "the Clerk user's externalId is already set to a different value",
    };
  }

  const matchedBy: "email" | "phone" = emailMatch !== undefined ? "email" : "phone";
  return {
    ok: true,
    action: "adopt",
    needsExternalIdSet: clerkUser.externalId === null,
    matchedBy,
    matchedMasked: matchedBy === "email" ? maskEmail(emailMatch) : maskPhone(phoneMatch),
    privileged,
  };
}

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

export interface CliOptions {
  apply: boolean;
  checkpoint: string | null;
  user: string | null;
  adoptClerkUser: string | null;
  privilegedEvidence: string | null;
  out: string;
  limit: number | null;
  concurrency: number;
  includeDeactivated: "skip" | "quarantine";
  force: boolean;
  help: boolean;
}

export const DEFAULT_CONCURRENCY = 4;
export const MAX_CONCURRENCY = 8;
export const DEFAULT_OUT_DIR = "./migration-reports";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RUN_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;

export const USAGE = `Usage: pnpm auth:migrate:clerk [--] [options]

Resumable adult-user migration to Clerk (ADR 0022 Phase 10). Adults only —
LEARNER rows and learner_pin_credentials are never read. DRY-RUN by default:
without --apply nothing is written to the database or to Clerk.

Options:
  --apply                          Execute the migration (default: dry-run report only)
  --checkpoint=<runId>             Resume a previous --apply run under the same run id
  --user=<aivoUuid>                Reconcile a single user (add --force to redo a linked user)
  --adopt-clerk-user=<clerkUserId> With --user: operator adoption — link that AIVO user to an
                                   EXISTING Clerk user (user_…). Dry-run without --apply prints
                                   the masked plan and writes nothing. Requires a VERIFIED
                                   identifier match; non-PARENT roles additionally require
                                   --privileged-evidence.
  --privileged-evidence=<ref>      Ticket reference authorizing adoption of a non-PARENT user
                                   (identifier verification still applies)
  --out=<dir>                      Report directory (default: ${DEFAULT_OUT_DIR})
  --limit=<n>                      Process at most n users
  --concurrency=<n>                Parallel Clerk requests, 1..${MAX_CONCURRENCY} (default: ${DEFAULT_CONCURRENCY})
  --include-deactivated=<mode>     skip (default) or quarantine deactivated users
  --force                          With --user: re-run even if the ledger says linked
  --help                           Show this help

Environment:
  DATABASE_URL       required (all modes)
  CLERK_SECRET_KEY   required for --apply and --adopt-clerk-user (adoption dry-run READS Clerk)
  CLERK_ISSUER       required for --apply and --adopt-clerk-user (recorded on identity_links)

This tool NEVER sends emails or SMS. Comms are operated separately per
docs/auth/clerk-migration-communication-plan.md.
`;

export function parseCliArgs(argv: ReadonlyArray<string>): CliOptions | { error: string } {
  const opts: CliOptions = {
    apply: false,
    checkpoint: null,
    user: null,
    adoptClerkUser: null,
    privilegedEvidence: null,
    out: DEFAULT_OUT_DIR,
    limit: null,
    concurrency: DEFAULT_CONCURRENCY,
    includeDeactivated: "skip",
    force: false,
    help: false,
  };
  for (const arg of argv) {
    // pnpm's pass-through separator ("pnpm auth:migrate:clerk -- …") arrives
    // as a literal argument — it separates, it is not an option.
    if (arg === "--") continue;
    if (arg === "--apply") opts.apply = true;
    else if (arg === "--force") opts.force = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg.startsWith("--checkpoint=")) {
      const v = arg.slice("--checkpoint=".length);
      if (!RUN_ID_RE.test(v)) return { error: "--checkpoint must be a run id (1-64 chars, [A-Za-z0-9._-])" };
      opts.checkpoint = v;
    } else if (arg.startsWith("--user=")) {
      const v = arg.slice("--user=".length);
      if (!UUID_RE.test(v)) return { error: "--user must be an AIVO user UUID" };
      opts.user = v.toLowerCase();
    } else if (arg.startsWith("--adopt-clerk-user=")) {
      const v = arg.slice("--adopt-clerk-user=".length);
      if (!CLERK_USER_ID_RE.test(v)) {
        return { error: "--adopt-clerk-user must be a Clerk user id (user_[A-Za-z0-9]+)" };
      }
      opts.adoptClerkUser = v;
    } else if (arg.startsWith("--privileged-evidence=")) {
      const v = arg.slice("--privileged-evidence=".length);
      if (!EVIDENCE_REF_RE.test(v)) {
        return {
          error: "--privileged-evidence must be a ticket reference (1-64 chars, [A-Za-z0-9._:/#-])",
        };
      }
      opts.privilegedEvidence = v;
    } else if (arg.startsWith("--out=")) {
      const v = arg.slice("--out=".length);
      if (v === "") return { error: "--out requires a directory path" };
      opts.out = v;
    } else if (arg.startsWith("--limit=")) {
      const n = Number(arg.slice("--limit=".length));
      if (!Number.isInteger(n) || n <= 0) return { error: "--limit must be a positive integer" };
      opts.limit = n;
    } else if (arg.startsWith("--concurrency=")) {
      const n = Number(arg.slice("--concurrency=".length));
      if (!Number.isInteger(n) || n < 1 || n > MAX_CONCURRENCY) {
        return { error: `--concurrency must be an integer between 1 and ${MAX_CONCURRENCY}` };
      }
      opts.concurrency = n;
    } else if (arg.startsWith("--include-deactivated=")) {
      const v = arg.slice("--include-deactivated=".length);
      if (v !== "skip" && v !== "quarantine") {
        return { error: "--include-deactivated must be 'skip' or 'quarantine'" };
      }
      opts.includeDeactivated = v;
    } else {
      return { error: `unknown option: ${arg}` };
    }
  }
  if (opts.force && opts.user === null) {
    return { error: "--force is only valid together with --user" };
  }
  if (opts.checkpoint !== null && !opts.apply) {
    return { error: "--checkpoint requires --apply" };
  }
  if (opts.adoptClerkUser !== null && opts.user === null) {
    return { error: "--adopt-clerk-user requires --user=<aivoUuid>" };
  }
  if (opts.privilegedEvidence !== null && opts.adoptClerkUser === null) {
    return { error: "--privileged-evidence is only valid together with --adopt-clerk-user" };
  }
  if (
    opts.adoptClerkUser !== null &&
    (opts.checkpoint !== null || opts.limit !== null || opts.force)
  ) {
    return { error: "--adopt-clerk-user cannot be combined with --checkpoint, --limit, or --force" };
  }
  return opts;
}
