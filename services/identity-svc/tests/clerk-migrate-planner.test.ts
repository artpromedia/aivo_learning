/**
 * Unit tests for the pure planning functions of the Clerk migration CLI
 * (scripts/clerk-migrate-lib.ts). No database, no network — these always run.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classifyPasswordHash,
  isClerkSupportedScheme,
  verifyPasswordDigestFormat,
  normalizeEmail,
  normalizePhone,
  maskEmail,
  maskPhone,
  fixtureExclusionReason,
  planUser,
  buildPlanReport,
  findDuplicates,
  redactPlanEntry,
  classifyClerkApiError,
  redactError,
  canTransitionLedger,
  backoffDelayMs,
  splitName,
  parseCliArgs,
  toCsv,
  csvEscape,
  planEntryCsvRow,
  PLAN_CSV_HEADERS,
  planAdoption,
  adoptionClerkView,
  ADOPTION_IDENTIFIER_ROLES,
  type AdoptionPlanInput,
  type AdultUserInput,
  type PlanContext,
  type LedgerStatus,
} from "../scripts/clerk-migrate-lib.js";

const ARGON2ID_DIGEST =
  "$argon2id$v=19$m=65536,t=3,p=4$Z2liZXJyaXNo$iGXEpMBTDYQ8G/71tF0qGjxRHEmR3gpGULcE93zUJVU";
const BCRYPT_DIGEST = "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

// ---------------------------------------------------------------------------
// Hash classification
// ---------------------------------------------------------------------------

test("classifyPasswordHash: argon2id by exact prefix", () => {
  assert.equal(classifyPasswordHash(ARGON2ID_DIGEST), "argon2id");
});

test("classifyPasswordHash: bcrypt variants $2a$/$2b$/$2y$", () => {
  assert.equal(classifyPasswordHash("$2a$10$abcdefghijklmnopqrstuv"), "bcrypt");
  assert.equal(classifyPasswordHash(BCRYPT_DIGEST), "bcrypt");
  assert.equal(classifyPasswordHash("$2y$10$abcdefghijklmnopqrstuv"), "bcrypt");
});

test("classifyPasswordHash: scrypt prefixes", () => {
  assert.equal(classifyPasswordHash("$scrypt$N=16384,r=8,p=1$c2FsdA$aGFzaA"), "scrypt");
  assert.equal(classifyPasswordHash("scrypt$16384$8$1$c2FsdA$aGFzaA"), "scrypt");
});

test("classifyPasswordHash: none for null/empty/whitespace", () => {
  assert.equal(classifyPasswordHash(null), "none");
  assert.equal(classifyPasswordHash(undefined), "none");
  assert.equal(classifyPasswordHash(""), "none");
  assert.equal(classifyPasswordHash("   "), "none");
});

test("classifyPasswordHash: unknown for malformed or unrecognized formats", () => {
  // argon2i is NOT argon2id — never classified as supported.
  assert.equal(classifyPasswordHash("$argon2i$v=19$m=4096,t=3,p=1$c2FsdA$aGFzaA"), "unknown");
  // Truncated argon2id marker (missing closing $) is malformed.
  assert.equal(classifyPasswordHash("$argon2id"), "unknown");
  // $2c$ is not a bcrypt variant.
  assert.equal(classifyPasswordHash("$2c$10$abcdefghijklmnopqrstuv"), "unknown");
  // Bare md5-style hex.
  assert.equal(classifyPasswordHash("5f4dcc3b5aa765d61d8327deb882cf99"), "unknown");
  assert.equal(classifyPasswordHash("plaintext-oops"), "unknown");
});

test("isClerkSupportedScheme: only argon2id and bcrypt", () => {
  assert.equal(isClerkSupportedScheme("argon2id"), true);
  assert.equal(isClerkSupportedScheme("bcrypt"), true);
  assert.equal(isClerkSupportedScheme("scrypt"), false);
  assert.equal(isClerkSupportedScheme("none"), false);
  assert.equal(isClerkSupportedScheme("unknown"), false);
});

// ---------------------------------------------------------------------------
// Digest format verification
// ---------------------------------------------------------------------------

test("verifyPasswordDigestFormat: accepts well-formed argon2id", () => {
  assert.equal(verifyPasswordDigestFormat("argon2id", ARGON2ID_DIGEST), true);
});

test("verifyPasswordDigestFormat: rejects malformed argon2id", () => {
  assert.equal(verifyPasswordDigestFormat("argon2id", "$argon2id$v=19$m=65536$short"), false);
  assert.equal(verifyPasswordDigestFormat("argon2id", "$argon2id$"), false);
  // Scheme prefix alone with missing salt/hash sections.
  assert.equal(verifyPasswordDigestFormat("argon2id", "$argon2id$v=19$m=65536,t=3,p=4$salt"), false);
  // Correct shape but wrong variant.
  assert.equal(
    verifyPasswordDigestFormat("argon2id", "$argon2i$v=19$m=4096,t=3,p=1$c2FsdA$aGFzaA"),
    false,
  );
});

test("verifyPasswordDigestFormat: accepts well-formed bcrypt and enforces cost bounds", () => {
  assert.equal(verifyPasswordDigestFormat("bcrypt", BCRYPT_DIGEST), true);
  // Cost 03 is below bcrypt's minimum of 4.
  assert.equal(
    verifyPasswordDigestFormat("bcrypt", "$2b$03$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW"),
    false,
  );
});

test("verifyPasswordDigestFormat: rejects wrong-length or truncated bcrypt", () => {
  assert.equal(verifyPasswordDigestFormat("bcrypt", "$2b$12$tooshort"), false);
  assert.equal(verifyPasswordDigestFormat("bcrypt", `${BCRYPT_DIGEST}x`), false);
});

test("verifyPasswordDigestFormat: never passes unsupported schemes or junk", () => {
  assert.equal(verifyPasswordDigestFormat("scrypt", "$scrypt$N=16384,r=8,p=1$c2FsdA$aGFzaA"), false);
  assert.equal(verifyPasswordDigestFormat("none", ""), false);
  assert.equal(verifyPasswordDigestFormat("unknown", "whatever"), false);
  assert.equal(verifyPasswordDigestFormat("argon2id", "x".repeat(2000)), false);
});

// ---------------------------------------------------------------------------
// Normalization + masking
// ---------------------------------------------------------------------------

test("normalizeEmail lowercases and trims", () => {
  assert.equal(normalizeEmail("  Ada@Example.ORG "), "ada@example.org");
  assert.equal(normalizeEmail(null), "");
});

test("normalizePhone keeps a single leading + and digits", () => {
  assert.equal(normalizePhone("+1 (555) 123-4567"), "+15551234567");
  assert.equal(normalizePhone("07911 123456"), "07911123456");
  assert.equal(normalizePhone(""), "");
  assert.equal(normalizePhone(null), "");
});

test("maskEmail keeps first character of local part and full domain only", () => {
  assert.equal(maskEmail("mia@family.example.net"), "m***@family.example.net");
  assert.equal(maskEmail("A@b.co"), "a***@b.co");
  assert.equal(maskEmail(""), "(none)");
  assert.equal(maskEmail(null), "(none)");
  assert.equal(maskEmail("not-an-email"), "***");
  assert.equal(maskEmail("@nodomain-local"), "***");
});

test("maskPhone exposes at most the last two digits", () => {
  assert.equal(maskPhone("+15551234567"), "***67");
  assert.equal(maskPhone("9"), "***");
  assert.equal(maskPhone(""), "(none)");
  assert.equal(maskPhone(null), "(none)");
  // Full number must never survive masking.
  assert.equal(maskPhone("+15551234567").includes("1234567"), false);
});

// ---------------------------------------------------------------------------
// Fixture exclusion predicate
// ---------------------------------------------------------------------------

test("fixtureExclusionReason: seed provisioned_by values", () => {
  assert.equal(
    fixtureExclusionReason({ email: "real@person.example-shop.com", provisionedBy: "pilot_seed" }),
    "provisioned_by:pilot_seed",
  );
  assert.equal(
    fixtureExclusionReason({ email: null, provisionedBy: "seed" }),
    "provisioned_by:seed",
  );
  // SCIM/SAML-provisioned users are REAL users, never excluded for provenance.
  assert.equal(fixtureExclusionReason({ email: "t@realschool.org", provisionedBy: "scim" }), null);
});

test("fixtureExclusionReason: generic test-email markers", () => {
  assert.equal(
    fixtureExclusionReason({ email: "someone@example.com", provisionedBy: null }),
    "email_domain:example",
  );
  assert.equal(
    fixtureExclusionReason({ email: "person@example.org", provisionedBy: null }),
    "email_domain:example",
  );
  assert.equal(
    fixtureExclusionReason({ email: "jane+test@gmail.com", provisionedBy: null }),
    "email_marker:+test",
  );
});

test("fixtureExclusionReason: seed fixture domains from packages/db/src/seed*.ts", () => {
  assert.equal(
    fixtureExclusionReason({ email: "admin@aivo.dev", provisionedBy: null }),
    "email_domain:aivo.dev",
  );
  assert.equal(
    fixtureExclusionReason({ email: "mia@demo.aivo", provisionedBy: null }),
    "email_domain:demo.aivo",
  );
  assert.equal(
    fixtureExclusionReason({ email: "p1-parent-0@pilot.aivo.local", provisionedBy: null }),
    "email_domain:pilot.aivo.local",
  );
  assert.equal(
    fixtureExclusionReason({ email: "admin.k5@maplegrove.demo", provisionedBy: null }),
    "email_domain:maplegrove.demo",
  );
  assert.equal(
    fixtureExclusionReason({ email: "pilot-seeder@aivo.local", provisionedBy: null }),
    "email_domain:aivo.local",
  );
});

test("fixtureExclusionReason: real users pass through", () => {
  assert.equal(fixtureExclusionReason({ email: "parent@gmail.com", provisionedBy: null }), null);
  // aivo.dev must match as a full domain, not a substring.
  assert.equal(fixtureExclusionReason({ email: "a@notaivo.dev.org", provisionedBy: null }), null);
  assert.equal(fixtureExclusionReason({ email: null, provisionedBy: null }), null);
});

// ---------------------------------------------------------------------------
// Per-user planning
// ---------------------------------------------------------------------------

function baseUser(overrides: Partial<AdultUserInput> = {}): AdultUserInput {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    tenantId: "22222222-2222-4222-8222-222222222222",
    role: "PARENT",
    email: "parent@gmail.com",
    emailVerified: true,
    name: "Pat Parent",
    passwordHash: ARGON2ID_DIGEST,
    provisionedBy: null,
    deactivated: false,
    mfaEnabled: false,
    mfaMethod: null,
    hasTotpSecret: false,
    hasWebauthn: false,
    googleId: null,
    appleId: null,
    socialLinkProviders: [],
    verifiedPhones: [],
    hasActiveClerkLink: false,
    ledgerStatus: null,
    ledgerClerkUserId: null,
    ...overrides,
  };
}

function ctx(overrides: Partial<PlanContext> = {}): PlanContext {
  return {
    duplicateEmails: new Set<string>(),
    duplicatePhones: new Set<string>(),
    includeDeactivated: "skip",
    ...overrides,
  };
}

test("planUser: verified argon2id digest → create_with_password", () => {
  const e = planUser(baseUser(), ctx());
  assert.equal(e.plannedAction, "create_with_password");
  assert.equal(e.hashScheme, "argon2id");
  assert.equal(e.hashSupported, true);
  assert.equal(e.passwordMigratable, true);
  assert.equal(e.emailMasked, "p***@gmail.com");
});

test("planUser: bcrypt digest → create_with_password", () => {
  const e = planUser(baseUser({ passwordHash: BCRYPT_DIGEST }), ctx());
  assert.equal(e.plannedAction, "create_with_password");
  assert.equal(e.hashScheme, "bcrypt");
  assert.equal(e.passwordMigratable, true);
});

test("planUser: supported scheme but MALFORMED digest → create_without_password", () => {
  const e = planUser(baseUser({ passwordHash: "$argon2id$v=19$broken" }), ctx());
  assert.equal(e.hashScheme, "argon2id");
  assert.equal(e.hashSupported, true);
  assert.equal(e.passwordMigratable, false);
  assert.equal(e.plannedAction, "create_without_password");
});

test("planUser: scrypt/unknown/none hashes → create_without_password (recovery flow)", () => {
  for (const hash of ["$scrypt$N=16384,r=8,p=1$c2FsdA$aGFzaA", "garbage", null]) {
    const e = planUser(baseUser({ passwordHash: hash }), ctx());
    assert.equal(e.plannedAction, "create_without_password");
    assert.equal(e.passwordMigratable, false);
  }
});

test("planUser: active clerk link or linked ledger → skip_already_linked", () => {
  assert.equal(planUser(baseUser({ hasActiveClerkLink: true }), ctx()).plannedAction, "skip_already_linked");
  assert.equal(planUser(baseUser({ ledgerStatus: "linked" }), ctx()).plannedAction, "skip_already_linked");
});

test("planUser: ledger collision or stray clerkUserId → review_collision", () => {
  assert.equal(planUser(baseUser({ ledgerStatus: "collision" }), ctx()).plannedAction, "review_collision");
  const stray = planUser(baseUser({ ledgerClerkUserId: "user_abc123" }), ctx());
  assert.equal(stray.plannedAction, "review_collision");
  assert.equal(stray.potentialCollision, true);
});

test("planUser: created/failed ledger rows WITH a clerkUserId are resumable, not collisions", () => {
  const created = planUser(
    baseUser({ ledgerStatus: "created", ledgerClerkUserId: "user_abc123" }),
    ctx(),
  );
  assert.equal(created.potentialCollision, false);
  assert.equal(created.plannedAction, "create_with_password");
  const failed = planUser(
    baseUser({ ledgerStatus: "failed", ledgerClerkUserId: "user_abc123" }),
    ctx(),
  );
  assert.equal(failed.potentialCollision, false);
  assert.equal(failed.plannedAction, "create_with_password");
});

test("planUser: deactivated honors include-deactivated mode", () => {
  assert.equal(planUser(baseUser({ deactivated: true }), ctx()).plannedAction, "skip_deactivated");
  assert.equal(
    planUser(baseUser({ deactivated: true }), ctx({ includeDeactivated: "quarantine" })).plannedAction,
    "quarantine_deactivated",
  );
});

test("planUser: no email and no phone → skip_no_identifier", () => {
  const e = planUser(baseUser({ email: null, verifiedPhones: [] }), ctx());
  assert.equal(e.plannedAction, "skip_no_identifier");
});

test("planUser: duplicate email or phone → review_duplicate_identifier", () => {
  const dupEmail = planUser(baseUser(), ctx({ duplicateEmails: new Set(["parent@gmail.com"]) }));
  assert.equal(dupEmail.plannedAction, "review_duplicate_identifier");
  const dupPhone = planUser(
    baseUser({ verifiedPhones: ["+15551234567"] }),
    ctx({ duplicatePhones: new Set(["+15551234567"]) }),
  );
  assert.equal(dupPhone.plannedAction, "review_duplicate_identifier");
});

test("planUser: phone-only user is creatable and sms-eligible", () => {
  const e = planUser(baseUser({ email: null, verifiedPhones: ["+15551234567"] }), ctx());
  assert.equal(e.plannedAction, "create_with_password");
  assert.equal(e.smsEligible, true);
  assert.equal(e.phoneMasked, "***67");
});

test("planUser: no recoverable sign-in method detection", () => {
  const stranded = planUser(
    baseUser({ email: null, verifiedPhones: [], passwordHash: "junk", socialLinkProviders: [] }),
    ctx(),
  );
  assert.equal(stranded.noRecoverableSignIn, true);
  const social = planUser(
    baseUser({ email: null, verifiedPhones: [], passwordHash: null, googleId: "g-123" }),
    ctx(),
  );
  assert.equal(social.noRecoverableSignIn, false);
  assert.deepEqual(social.socialProviders, ["google"]);
});

test("planUser: social providers merge identity_links and legacy id columns", () => {
  const e = planUser(
    baseUser({ socialLinkProviders: ["microsoft", "google"], appleId: "apple-1" }),
    ctx(),
  );
  assert.deepEqual(e.socialProviders, ["apple", "google", "microsoft"]);
});

test("planUser output never contains a raw hash or unmasked identifiers", () => {
  const e = planUser(baseUser({ verifiedPhones: ["+15551234567"] }), ctx());
  const json = JSON.stringify(redactPlanEntry(e));
  assert.equal(json.includes(ARGON2ID_DIGEST), false);
  assert.equal(json.includes("argon2id$v"), false);
  assert.equal(json.includes("parent@gmail.com"), false);
  assert.equal(json.includes("+15551234567"), false);
});

// ---------------------------------------------------------------------------
// Duplicates + aggregate report
// ---------------------------------------------------------------------------

test("findDuplicates: only values seen more than once, empty ignored", () => {
  const d = findDuplicates(["a@x.com", "b@x.com", "a@x.com", "", "", "c@x.com", "a@x.com"]);
  assert.deepEqual([...d].sort(), ["a@x.com"]);
});

test("buildPlanReport aggregates counts and masks duplicate groups", () => {
  const dupEmails = new Set(["dup@family.org"]);
  const users: AdultUserInput[] = [
    baseUser({ id: "11111111-1111-4111-8111-111111111111", email: "dup@family.org" }),
    baseUser({
      id: "33333333-3333-4333-8333-333333333333",
      email: "dup@family.org",
      role: "TEACHER",
      passwordHash: BCRYPT_DIGEST,
    }),
    baseUser({
      id: "44444444-4444-4444-8444-444444444444",
      email: "solo@family.org",
      passwordHash: null,
      verifiedPhones: ["+15550000012"],
      mfaEnabled: true,
      mfaMethod: "totp",
      hasTotpSecret: true,
    }),
    baseUser({
      id: "55555555-5555-4555-8555-555555555555",
      email: "gone@family.org",
      deactivated: true,
      hasWebauthn: true,
    }),
  ];
  const c = ctx({ duplicateEmails: dupEmails });
  const entries = users.map((u) => planUser(u, c));
  const excluded = [
    { userId: "66666666-6666-4666-8666-666666666666", emailMasked: "a***@aivo.dev", role: "PARENT", reason: "email_domain:aivo.dev" },
  ];
  const r = buildPlanReport(entries, excluded);

  assert.equal(r.totals.adults, 5);
  assert.equal(r.totals.included, 4);
  assert.equal(r.totals.excluded, 1);
  assert.deepEqual(r.totals.byRole, { PARENT: 3, TEACHER: 1 });
  assert.equal(r.totals.byHashScheme.argon2id, 2);
  assert.equal(r.totals.byHashScheme.bcrypt, 1);
  assert.equal(r.totals.byHashScheme.none, 1);
  assert.equal(r.totals.supportedHash, 3);
  assert.equal(r.totals.unsupportedHash, 1);
  assert.equal(r.totals.duplicateEmail, 2);
  assert.equal(r.totals.missingPhone, 3);
  assert.equal(r.totals.smsEligible, 1);
  assert.equal(r.totals.deactivated, 1);
  assert.equal(r.totals.mfa.mfaEnabled, 1);
  assert.equal(r.totals.mfa.totp, 1);
  assert.equal(r.totals.mfa.webauthn, 1);
  assert.deepEqual(r.totals.mfa.byMethod, { totp: 1 });

  assert.equal(r.duplicates.emails.length, 1);
  assert.equal(r.duplicates.emails[0]!.masked, "d***@family.org");
  assert.equal(r.duplicates.emails[0]!.count, 2);
  // Raw duplicate email never appears in the report.
  assert.equal(JSON.stringify(r).includes("dup@family.org"), false);
});

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

test("csvEscape quotes commas, quotes, and newlines", () => {
  assert.equal(csvEscape("plain"), "plain");
  assert.equal(csvEscape("a,b"), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape("line1\nline2"), '"line1\nline2"');
});

test("toCsv + planEntryCsvRow produce aligned, masked rows", () => {
  const e = planUser(baseUser({ verifiedPhones: ["+15551234567"] }), ctx());
  const row = planEntryCsvRow(e);
  assert.equal(row.length, PLAN_CSV_HEADERS.length);
  const csv = toCsv(PLAN_CSV_HEADERS, [row]);
  const lines = csv.trimEnd().split("\n");
  assert.equal(lines.length, 2);
  assert.equal(lines[0]!.startsWith("userId,role,emailMasked"), true);
  assert.equal(csv.includes("p***@gmail.com"), true);
  assert.equal(csv.includes("parent@gmail.com"), false);
  assert.equal(csv.includes("+15551234567"), false);
});

// ---------------------------------------------------------------------------
// Clerk error classification + redaction
// ---------------------------------------------------------------------------

function clerkError(status: number, codes: string[]): Error {
  const err = new Error("clerk api error") as Error & { status: number; errors: unknown[] };
  err.status = status;
  err.errors = codes.map((code) => ({ code, message: "identifier user@secret.example is taken" }));
  return err;
}

test("classifyClerkApiError: identifier-exists codes → collision", () => {
  assert.equal(classifyClerkApiError(clerkError(422, ["form_identifier_exists"])), "identifier_exists");
  assert.equal(classifyClerkApiError(clerkError(400, ["duplicate_record"])), "identifier_exists");
  assert.equal(classifyClerkApiError(clerkError(422, ["email_address_taken"])), "identifier_exists");
});

test("classifyClerkApiError: 429 and 5xx are retryable", () => {
  assert.equal(classifyClerkApiError(clerkError(429, ["rate_limit_exceeded"])), "retryable");
  assert.equal(classifyClerkApiError(clerkError(500, [])), "retryable");
  assert.equal(classifyClerkApiError(clerkError(503, [])), "retryable");
});

test("classifyClerkApiError: everything else is fatal", () => {
  assert.equal(classifyClerkApiError(clerkError(422, ["form_password_pwned"])), "fatal");
  assert.equal(classifyClerkApiError(new Error("boom")), "fatal");
  assert.equal(classifyClerkApiError(undefined), "fatal");
  assert.equal(classifyClerkApiError("string error"), "fatal");
});

test("redactError: keeps status/codes, drops messages (no identifiers leak)", () => {
  const redacted = redactError(clerkError(422, ["form_identifier_exists"]));
  assert.equal(redacted, "clerk_api status=422 codes=form_identifier_exists");
  assert.equal(redacted.includes("@"), false);
  assert.equal(redacted.includes("secret.example"), false);
});

test("redactError: plain errors reduce to name/code only", () => {
  assert.equal(redactError(new TypeError("email was ada@example.com")), "TypeError");
  const nodeErr = new Error("connect ECONNREFUSED 10.0.0.1:5432") as Error & { code: string };
  nodeErr.code = "ECONNREFUSED";
  assert.equal(redactError(nodeErr), "Error code=ECONNREFUSED");
  assert.equal(redactError(42), "unknown_error");
});

test("redactError output is bounded to the 512-char ledger column", () => {
  const codes = Array.from({ length: 100 }, (_, i) => `code_${i}_${"x".repeat(20)}`);
  assert.equal(redactError(clerkError(500, codes)).length <= 512, true);
});

// ---------------------------------------------------------------------------
// Ledger state machine
// ---------------------------------------------------------------------------

test("ledger: happy path pending → created → linked", () => {
  assert.equal(canTransitionLedger(null, "pending"), true);
  assert.equal(canTransitionLedger("pending", "created"), true);
  assert.equal(canTransitionLedger("created", "linked"), true);
});

test("ledger: failure/skip branches", () => {
  assert.equal(canTransitionLedger("pending", "failed"), true);
  assert.equal(canTransitionLedger("pending", "collision"), true);
  assert.equal(canTransitionLedger("pending", "quarantined"), true);
  assert.equal(canTransitionLedger("pending", "skipped"), true);
  assert.equal(canTransitionLedger("created", "collision"), true);
  assert.equal(canTransitionLedger("failed", "pending"), true);
  assert.equal(canTransitionLedger("skipped", "pending"), true);
  assert.equal(canTransitionLedger("quarantined", "pending"), true);
  assert.equal(canTransitionLedger("collision", "pending"), true);
});

test("ledger: linked is terminal without force", () => {
  const others: LedgerStatus[] = ["pending", "created", "failed", "skipped", "collision", "quarantined"];
  for (const to of others) {
    assert.equal(canTransitionLedger("linked", to), false, `linked → ${to} must be refused`);
  }
  assert.equal(canTransitionLedger("linked", "pending", { force: true }), true);
  assert.equal(canTransitionLedger("linked", "created", { force: true }), false);
});

test("ledger: no row can only open as pending/skipped/quarantined", () => {
  assert.equal(canTransitionLedger(null, "linked"), false);
  assert.equal(canTransitionLedger(null, "created"), false);
  assert.equal(canTransitionLedger(null, "collision"), false);
  assert.equal(canTransitionLedger(null, "skipped"), true);
  assert.equal(canTransitionLedger(null, "quarantined"), true);
});

test("ledger: same-state rewrite is idempotent", () => {
  const all: LedgerStatus[] = ["pending", "created", "linked", "failed", "skipped", "collision", "quarantined"];
  for (const s of all) assert.equal(canTransitionLedger(s, s), true);
});

// ---------------------------------------------------------------------------
// Backoff + name splitting
// ---------------------------------------------------------------------------

test("backoffDelayMs grows exponentially and caps (deterministic with zero jitter)", () => {
  const noJitter = () => 0;
  assert.equal(backoffDelayMs(1, 500, 15000, noJitter), 500);
  assert.equal(backoffDelayMs(2, 500, 15000, noJitter), 1000);
  assert.equal(backoffDelayMs(3, 500, 15000, noJitter), 2000);
  assert.equal(backoffDelayMs(10, 500, 15000, noJitter), 15000);
  // Full jitter adds at most 25%.
  assert.equal(backoffDelayMs(1, 500, 15000, () => 1), 625);
});

test("splitName splits first token from the rest", () => {
  assert.deepEqual(splitName("Ada Lovelace"), { firstName: "Ada", lastName: "Lovelace" });
  assert.deepEqual(splitName("Ada Byron King Lovelace"), { firstName: "Ada", lastName: "Byron King Lovelace" });
  assert.deepEqual(splitName("Cher"), { firstName: "Cher", lastName: null });
  assert.deepEqual(splitName("  spaced   out  "), { firstName: "spaced", lastName: "out" });
  assert.deepEqual(splitName(""), { firstName: null, lastName: null });
  assert.deepEqual(splitName(null), { firstName: null, lastName: null });
});

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

test("parseCliArgs: defaults are a dry run", () => {
  const o = parseCliArgs([]);
  assert.equal("error" in o, false);
  if ("error" in o) return;
  assert.equal(o.apply, false);
  assert.equal(o.checkpoint, null);
  assert.equal(o.user, null);
  assert.equal(o.out, "./migration-reports");
  assert.equal(o.limit, null);
  assert.equal(o.concurrency, 4);
  assert.equal(o.includeDeactivated, "skip");
  assert.equal(o.force, false);
});

test("parseCliArgs: full apply invocation", () => {
  const o = parseCliArgs([
    "--apply",
    "--checkpoint=run-1723800000-ab12cd",
    "--out=/tmp/reports",
    "--limit=250",
    "--concurrency=8",
    "--include-deactivated=quarantine",
  ]);
  assert.equal("error" in o, false);
  if ("error" in o) return;
  assert.equal(o.apply, true);
  assert.equal(o.checkpoint, "run-1723800000-ab12cd");
  assert.equal(o.out, "/tmp/reports");
  assert.equal(o.limit, 250);
  assert.equal(o.concurrency, 8);
  assert.equal(o.includeDeactivated, "quarantine");
});

test("parseCliArgs: validation failures", () => {
  assert.deepEqual(parseCliArgs(["--concurrency=9"]), {
    error: "--concurrency must be an integer between 1 and 8",
  });
  assert.deepEqual(parseCliArgs(["--concurrency=0"]), {
    error: "--concurrency must be an integer between 1 and 8",
  });
  assert.deepEqual(parseCliArgs(["--limit=-5"]), { error: "--limit must be a positive integer" });
  assert.deepEqual(parseCliArgs(["--limit=abc"]), { error: "--limit must be a positive integer" });
  assert.deepEqual(parseCliArgs(["--include-deactivated=purge"]), {
    error: "--include-deactivated must be 'skip' or 'quarantine'",
  });
  assert.deepEqual(parseCliArgs(["--user=not-a-uuid"]), { error: "--user must be an AIVO user UUID" });
  assert.deepEqual(parseCliArgs(["--nope"]), { error: "unknown option: --nope" });
  assert.deepEqual(parseCliArgs(["--force"]), { error: "--force is only valid together with --user" });
  assert.deepEqual(parseCliArgs(["--checkpoint=run-1"]), { error: "--checkpoint requires --apply" });
});

test("parseCliArgs: bare -- separators from pnpm pass-through are ignored", () => {
  const o = parseCliArgs(["--", "--", "--apply", "--limit=3"]);
  assert.equal("error" in o, false);
  if ("error" in o) return;
  assert.equal(o.apply, true);
  assert.equal(o.limit, 3);
});

test("parseCliArgs: --user accepts and lowercases a UUID; --force allowed with it", () => {
  const o = parseCliArgs(["--user=AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE", "--force"]);
  assert.equal("error" in o, false);
  if ("error" in o) return;
  assert.equal(o.user, "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
  assert.equal(o.force, true);
});

// ---------------------------------------------------------------------------
// Operator adoption: argument parsing
// ---------------------------------------------------------------------------

const AIVO_UUID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

test("parseCliArgs: adoption happy path (dry-run and apply)", () => {
  const dry = parseCliArgs([`--user=${AIVO_UUID}`, "--adopt-clerk-user=user_2abcDEF123"]);
  assert.equal("error" in dry, false);
  if ("error" in dry) return;
  assert.equal(dry.apply, false);
  assert.equal(dry.user, AIVO_UUID);
  assert.equal(dry.adoptClerkUser, "user_2abcDEF123");
  assert.equal(dry.privilegedEvidence, null);

  const apply = parseCliArgs([
    `--user=${AIVO_UUID}`,
    "--adopt-clerk-user=user_2abcDEF123",
    "--privileged-evidence=SUP-4821",
    "--apply",
  ]);
  assert.equal("error" in apply, false);
  if ("error" in apply) return;
  assert.equal(apply.apply, true);
  assert.equal(apply.privilegedEvidence, "SUP-4821");
});

test("parseCliArgs: --adopt-clerk-user without --user is an argument error", () => {
  assert.deepEqual(parseCliArgs(["--adopt-clerk-user=user_2abcDEF123"]), {
    error: "--adopt-clerk-user requires --user=<aivoUuid>",
  });
});

test("parseCliArgs: --adopt-clerk-user validates the Clerk user id shape", () => {
  const err = { error: "--adopt-clerk-user must be a Clerk user id (user_[A-Za-z0-9]+)" };
  assert.deepEqual(parseCliArgs([`--user=${AIVO_UUID}`, "--adopt-clerk-user=usr_2abc"]), err);
  assert.deepEqual(parseCliArgs([`--user=${AIVO_UUID}`, "--adopt-clerk-user=user_"]), err);
  assert.deepEqual(parseCliArgs([`--user=${AIVO_UUID}`, "--adopt-clerk-user=user_ab-cd"]), err);
  assert.deepEqual(parseCliArgs([`--user=${AIVO_UUID}`, `--adopt-clerk-user=${AIVO_UUID}`]), err);
  // Bounded to the ledger clerk_user_id column (64) — 60 id chars is too long.
  assert.deepEqual(
    parseCliArgs([`--user=${AIVO_UUID}`, `--adopt-clerk-user=user_${"a".repeat(60)}`]),
    err,
  );
});

test("parseCliArgs: --privileged-evidence requires --adopt-clerk-user and a sane shape", () => {
  assert.deepEqual(parseCliArgs([`--user=${AIVO_UUID}`, "--privileged-evidence=SUP-1"]), {
    error: "--privileged-evidence is only valid together with --adopt-clerk-user",
  });
  assert.deepEqual(
    parseCliArgs([
      `--user=${AIVO_UUID}`,
      "--adopt-clerk-user=user_2abc",
      "--privileged-evidence=has spaces",
    ]),
    { error: "--privileged-evidence must be a ticket reference (1-64 chars, [A-Za-z0-9._:/#-])" },
  );
  assert.deepEqual(
    parseCliArgs([`--user=${AIVO_UUID}`, "--adopt-clerk-user=user_2abc", "--privileged-evidence="]),
    { error: "--privileged-evidence must be a ticket reference (1-64 chars, [A-Za-z0-9._:/#-])" },
  );
});

test("parseCliArgs: adoption refuses batch-mode flags", () => {
  const err = {
    error: "--adopt-clerk-user cannot be combined with --checkpoint, --limit, or --force",
  };
  assert.deepEqual(
    parseCliArgs([`--user=${AIVO_UUID}`, "--adopt-clerk-user=user_2abc", "--limit=5"]),
    err,
  );
  assert.deepEqual(
    parseCliArgs([`--user=${AIVO_UUID}`, "--adopt-clerk-user=user_2abc", "--force"]),
    err,
  );
  assert.deepEqual(
    parseCliArgs([
      `--user=${AIVO_UUID}`,
      "--adopt-clerk-user=user_2abc",
      "--apply",
      "--checkpoint=run-1",
    ]),
    err,
  );
});

// ---------------------------------------------------------------------------
// Operator adoption: Clerk user projection
// ---------------------------------------------------------------------------

test("adoptionClerkView keeps only VERIFIED identifiers, normalized", () => {
  const view = adoptionClerkView({
    id: "user_2abc",
    externalId: "  ",
    emailAddresses: [
      { emailAddress: "Ada@Example.ORG", verification: { status: "verified" } },
      { emailAddress: "unverified@example.org", verification: { status: "unverified" } },
      { emailAddress: "none@example.org", verification: null },
    ],
    phoneNumbers: [
      { phoneNumber: "+1 (555) 010-0199", verification: { status: "verified" } },
      { phoneNumber: "+15550100200", verification: { status: "failed" } },
    ],
  });
  assert.deepEqual(view.verifiedEmails, ["ada@example.org"]);
  assert.deepEqual(view.verifiedPhones, ["+15550100199"]);
  // Whitespace-only externalId counts as unset.
  assert.equal(view.externalId, null);
  assert.equal(view.id, "user_2abc");
});

// ---------------------------------------------------------------------------
// Operator adoption: decision logic
// ---------------------------------------------------------------------------

function adoptionInput(overrides?: {
  aivoUser?: Partial<AdoptionPlanInput["aivoUser"]>;
  clerkUser?: Partial<AdoptionPlanInput["clerkUser"]>;
  conflicts?: Partial<AdoptionPlanInput["conflicts"]>;
  privilegedEvidence?: string | null;
  fixtureReason?: string | null;
}): AdoptionPlanInput {
  return {
    aivoUser: {
      id: AIVO_UUID,
      role: "PARENT",
      deactivated: false,
      email: "Ada@Example.ORG",
      verifiedEmails: [],
      verifiedPhones: [],
      clerkLinks: [],
      ledger: null,
      ...overrides?.aivoUser,
    },
    clerkUser: {
      id: "user_2abc",
      verifiedEmails: ["ada@example.org"],
      verifiedPhones: [],
      externalId: null,
      ...overrides?.clerkUser,
    },
    conflicts: {
      subjectLinkUserId: null,
      subjectLedgerUserId: null,
      ...overrides?.conflicts,
    },
    privilegedEvidence: overrides?.privilegedEvidence ?? null,
    fixtureReason: overrides?.fixtureReason ?? null,
  };
}

test("planAdoption: PARENT with verified email match adopts and sets externalId", () => {
  const d = planAdoption(adoptionInput());
  assert.deepEqual(d, {
    ok: true,
    action: "adopt",
    needsExternalIdSet: true,
    matchedBy: "email",
    matchedMasked: "a***@example.org",
    privileged: false,
  });
});

test("planAdoption: externalId already carrying the AIVO uuid needs no Clerk write", () => {
  const d = planAdoption(adoptionInput({ clerkUser: { externalId: AIVO_UUID } }));
  assert.ok(d.ok && d.action === "adopt");
  if (!(d.ok && d.action === "adopt")) return;
  assert.equal(d.needsExternalIdSet, false);
});

test("planAdoption: externalId set to a DIFFERENT value refuses", () => {
  const d = planAdoption(
    adoptionInput({ clerkUser: { externalId: "11111111-2222-4333-8444-555555555555" } }),
  );
  assert.ok(!d.ok);
  if (d.ok) return;
  assert.equal(d.reason, "external_id_conflict");
});

test("planAdoption: verified phone via user_contact_methods matches across formatting", () => {
  const d = planAdoption(
    adoptionInput({
      aivoUser: { email: null, verifiedPhones: ["+15550100199"] },
      clerkUser: { verifiedEmails: [], verifiedPhones: ["+1 555 010 0199"] },
    }),
  );
  assert.ok(d.ok && d.action === "adopt");
  if (!(d.ok && d.action === "adopt")) return;
  assert.equal(d.matchedBy, "phone");
  assert.equal(d.matchedMasked, "***99");
});

test("planAdoption: no verified identifier overlap refuses (unverified never counts)", () => {
  const d = planAdoption(adoptionInput({ clerkUser: { verifiedEmails: ["other@example.org"] } }));
  assert.ok(!d.ok);
  if (d.ok) return;
  assert.equal(d.reason, "identifier_mismatch");
  // Refusal detail never leaks a raw identifier.
  assert.equal(d.detail.includes("example.org"), false);
});

test("planAdoption: contact-method email counts as an AIVO-side identifier", () => {
  const d = planAdoption(
    adoptionInput({
      aivoUser: { email: "primary@example.org", verifiedEmails: ["Second@Example.org"] },
      clerkUser: { verifiedEmails: ["second@example.org"] },
    }),
  );
  assert.ok(d.ok && d.action === "adopt");
});

test("planAdoption: subject already linked to a DIFFERENT AIVO user refuses", () => {
  const d = planAdoption(
    adoptionInput({ conflicts: { subjectLinkUserId: "99999999-9999-4999-8999-999999999999" } }),
  );
  assert.ok(!d.ok);
  if (d.ok) return;
  assert.equal(d.reason, "subject_linked_to_other_user");
});

test("planAdoption: subject claimed in the ledger for a DIFFERENT user refuses", () => {
  const d = planAdoption(
    adoptionInput({ conflicts: { subjectLedgerUserId: "99999999-9999-4999-8999-999999999999" } }),
  );
  assert.ok(!d.ok);
  if (d.ok) return;
  assert.equal(d.reason, "subject_ledgered_to_other_user");
});

test("planAdoption: user holding an ACTIVE clerk link to another subject refuses", () => {
  const d = planAdoption(
    adoptionInput({
      aivoUser: { clerkLinks: [{ externalId: "user_OTHER", status: "active" }] },
    }),
  );
  assert.ok(!d.ok);
  if (d.ok) return;
  assert.equal(d.reason, "user_linked_to_other_subject");
});

test("planAdoption: a dormant (non-active) clerk link blocks adoption for manual repair", () => {
  const d = planAdoption(
    adoptionInput({
      aivoUser: { clerkLinks: [{ externalId: "user_2abc", status: "unlinked" }] },
    }),
  );
  assert.ok(!d.ok);
  if (d.ok) return;
  assert.equal(d.reason, "user_link_inactive");
});

test("planAdoption: user ledger already linked to a different Clerk user refuses", () => {
  const d = planAdoption(
    adoptionInput({
      aivoUser: { ledger: { status: "linked", clerkUserId: "user_OTHER" } },
    }),
  );
  assert.ok(!d.ok);
  if (d.ok) return;
  assert.equal(d.reason, "user_ledger_linked_elsewhere");
});

test("planAdoption: non-linked ledger states do not block adoption", () => {
  for (const status of ["pending", "failed", "collision", "skipped"] as const) {
    const d = planAdoption(
      adoptionInput({ aivoUser: { ledger: { status, clerkUserId: "user_OTHER" } } }),
    );
    assert.ok(d.ok && d.action === "adopt", `status=${status}`);
  }
});

test("planAdoption: same pair already linked is idempotent — even for privileged roles", () => {
  const d = planAdoption(
    adoptionInput({
      aivoUser: {
        role: "DISTRICT_ADMIN",
        clerkLinks: [{ externalId: "user_2abc", status: "active" }],
      },
      conflicts: { subjectLinkUserId: AIVO_UUID },
    }),
  );
  assert.deepEqual(d, { ok: true, action: "already_linked" });
});

test("planAdoption: only PARENT adopts on identifier evidence alone", () => {
  assert.deepEqual([...ADOPTION_IDENTIFIER_ROLES], ["PARENT"]);
  const d = planAdoption(adoptionInput({ aivoUser: { role: "TEACHER" } }));
  assert.ok(!d.ok);
  if (d.ok) return;
  assert.equal(d.reason, "privileged_role_requires_evidence");
  assert.ok(d.detail.includes("--privileged-evidence"));
});

test("planAdoption: a platform-plane role NEVER adopts — evidence does not apply (red-team round 3)", () => {
  for (const role of ["PLATFORM_ADMIN", "SUPPORT", "SALES"]) {
    // Even with a ticket AND a perfect identifier match: refused outright.
    const d = planAdoption(
      adoptionInput({ aivoUser: { role }, privilegedEvidence: "SUP-4821" }),
    );
    assert.ok(!d.ok, `${role} must refuse`);
    if (d.ok) continue;
    assert.equal(d.reason, "platform_role_never_adopted");
    assert.ok(!d.detail.includes("--privileged-evidence=<"), "no evidence hint offered");
  }
});

test("planAdoption: privileged evidence authorizes but NEVER replaces the identifier check", () => {
  const ok = planAdoption(
    adoptionInput({ aivoUser: { role: "DISTRICT_ADMIN" }, privilegedEvidence: "SUP-4821" }),
  );
  assert.ok(ok.ok && ok.action === "adopt");
  if (!(ok.ok && ok.action === "adopt")) return;
  assert.equal(ok.privileged, true);

  const mismatch = planAdoption(
    adoptionInput({
      aivoUser: { role: "DISTRICT_ADMIN" },
      clerkUser: { verifiedEmails: ["other@example.org"] },
      privilegedEvidence: "SUP-4821",
    }),
  );
  assert.ok(!mismatch.ok);
  if (mismatch.ok) return;
  assert.equal(mismatch.reason, "identifier_mismatch");
});

test("planAdoption: learners, fixtures, and deactivated users always refuse", () => {
  const learner = planAdoption(adoptionInput({ aivoUser: { role: "LEARNER" } }));
  assert.ok(!learner.ok && learner.reason === "user_is_learner");
  const fixture = planAdoption(adoptionInput({ fixtureReason: "email_domain:aivo.dev" }));
  assert.ok(!fixture.ok && fixture.reason === "user_is_fixture");
  const deactivated = planAdoption(adoptionInput({ aivoUser: { deactivated: true } }));
  assert.ok(!deactivated.ok && deactivated.reason === "user_deactivated");
});

test("email-first migration holds every unlinked adult without a verified email", () => {
  for (const passwordHash of [ARGON2ID_DIGEST, BCRYPT_DIGEST, "scrypt$legacy", null]) {
    const adult = baseUser({ email: null, passwordHash, verifiedPhones: ["+12025550123"] });
    assert.equal(planUser(adult, ctx({ emailOnly: true })).plannedAction, "hold_verified_email");
  }
  const unverified = baseUser({ emailVerified: false });
  assert.equal(planUser(unverified, ctx({ emailOnly: true })).plannedAction, "hold_verified_email");
});

test("migration report identifies contacts and factors to replace without unlinking existing adults", () => {
  const adult = baseUser({ email: null, hasActiveClerkLink: true, verifiedPhones: ["+12025550123"] });
  const linked = planUser(adult, ctx({ emailOnly: true }));
  assert.equal(linked.plannedAction, "skip_already_linked");
  assert.deepEqual(linked.transitionHolds, ["verified_email"]);
  const sms = baseUser({ emailVerified: true, mfaEnabled: true, mfaMethod: "sms", hasTotpSecret: false, hasWebauthn: false });
  assert.equal(planUser(sms, ctx({ emailOnly: true })).plannedAction, "hold_factor_transition");
  assert.deepEqual(planUser({ ...sms, hasTotpSecret: true }, ctx({ emailOnly: true })).transitionHolds, []);
  const both = planUser({ ...sms, email: null, hasActiveClerkLink: true }, ctx({ emailOnly: true }));
  assert.deepEqual(buildPlanReport([both], []).totals.transitionHolds, { verifiedEmail: 1, allowedFactor: 1, both: 1, alreadyLinked: 1 });
  const email = "chosen@example.test";
  const alternate = planUser(baseUser({ email, emailVerified: false, verifiedContactEmails: ["backup@example.test"] }), ctx({ emailOnly: true }));
  assert.equal(alternate.hasAlternateVerifiedEmail, true);
  assert.equal(alternate.plannedAction, "hold_verified_email");
  const verified = planUser(baseUser({ email, emailVerified: false, verifiedContactEmails: [email] }), ctx({ emailOnly: true }));
  assert.equal(verified.emailVerified, true);
  assert.deepEqual(verified.transitionHolds, []);
});
