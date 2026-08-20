/**
 * Corpus-driven PII fuzz harness for the auth analytics sanitizer (design
 * contract spec/12, §7 payload ban).
 *
 * For EVERY event in EVENT_ALLOWED_KEYS × EVERY allowed key of that event ×
 * a corpus of hostile identifier-shaped values, the serialized sanitized
 * event must not contain the corpus value as a substring. Unallowed keys are
 * fuzzed too (benign AND hostile values) and must be stripped entirely.
 *
 * The ONE documented boundary (pinned explicitly below, never silently
 * skipped): a pure-hex string of digest length passes through the
 * `domainHash` key by design — it fits the hex shape /^[a-f0-9]{8,64}$/i
 * that key is allowed to carry, and no filter can tell a smuggled hex token
 * apart from a legitimate SHA-256 domain digest.
 *
 * Bounded loops only — no property-testing dependency; the whole file runs
 * in well under a second.
 */
import { describe, it, expect } from "vitest";
import { sanitizeAuthEvent, EVENT_ALLOWED_KEYS, type AuthAnalyticsEvent } from "../analytics";

const EVENTS = Object.keys(EVENT_ALLOWED_KEYS) as AuthAnalyticsEvent[];

const b64url = (o: object): string => Buffer.from(JSON.stringify(o)).toString("base64url");

/** Three-part base64url JWT with a realistic Clerk session-token payload. */
const JWT = [
  b64url({ alg: "RS256", typ: "JWT" }),
  b64url({
    sub: "user_2abcDEFgh",
    sid: "sess_2abcDEFgh",
    azp: "https://app.aivo.test",
    email: "parent@example.com",
    exp: 1767225600,
  }),
  "MEUCIQDxq2hOa4tRz7wQhZk-fake-sig_aB3",
].join(".");

/** Hyphenless 32-hex (a UUID with the hyphens dropped). */
const HEX32 = "3f1c9c9a2b4d4e5f8a1b9c0d1e2f3a4b";
/** 64-hex, the shape of an invitation token AND of a full SHA-256 digest. */
const HEX64 = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";

/** Hostile corpus: every identifier class the contract bans from payloads. */
const CORPUS: ReadonlyArray<readonly [label: string, value: string]> = [
  ["raw email", "parent@example.com"],
  ["subaddressed email", "first.last+tag@sub.domain.co.uk"],
  ["E.164 phone", "+16124269213"],
  ["phone without plus", "16124269213"],
  ["6-digit OTP", "424242"],
  ["6-digit OTP sequential", "123456"],
  ["UUID lowercase", "3f1c9c9a-2b4d-4e5f-8a1b-9c0d1e2f3a4b"],
  ["UUID uppercase", "3F1C9C9A-2B4D-4E5F-8A1B-9C0D1E2F3A4B"],
  ["UUID hyphenless 32-hex", HEX32],
  ["JWT", JWT],
  ["Clerk subject", "user_2abcDEFgh"],
  ["invitation token 64-hex", HEX64],
  ["child name", "Tommy Smith"],
  ["child name in sentence", "Please help Tommy Smith log in"],
  ["session cookie", `aivo_session=${JWT}`],
];

/**
 * The documented domainHash pass-through set — values that ARE the hex-digest
 * shape the key is allowed to carry. ONLY these two are exempt from the main
 * product loop, and each is pinned explicitly in its own test below. Nothing
 * else (notably NOT the digit-only phone number) is exempt.
 */
const DOCUMENTED_DOMAINHASH_PASSTHROUGH: ReadonlySet<string> = new Set([HEX32, HEX64]);

const UNALLOWED_KEYS = [
  "email",
  "phone",
  "otp",
  "token",
  "learnerId",
  "childName",
  "password",
] as const;

describe("auth analytics PII fuzz harness", () => {
  it("no corpus value survives sanitization on ANY event x allowed key", () => {
    const violations: string[] = [];
    for (const event of EVENTS) {
      for (const key of EVENT_ALLOWED_KEYS[event]) {
        for (const [label, value] of CORPUS) {
          // The sole documented exemption: pure hex-digest shapes on the
          // domainHash key — pinned explicitly in the boundary test below.
          if (key === "domainHash" && DOCUMENTED_DOMAINHASH_PASSTHROUGH.has(value)) continue;
          const json = JSON.stringify(sanitizeAuthEvent(event, { [key]: value }));
          if (json.includes(value)) {
            violations.push(`${event} . ${key} <- ${label} ${JSON.stringify(value)}`);
          }
        }
      }
    }
    // Any entry here is a REAL leak: a banned identifier riding through an
    // allowed key. Do not exempt values to silence this — fix safeValue.
    expect(violations).toEqual([]);
  });

  it("unallowed keys are stripped entirely on every event, even with benign values", () => {
    for (const event of EVENTS) {
      for (const key of UNALLOWED_KEYS) {
        for (const benign of ["benignvalue", true, 7]) {
          const out = sanitizeAuthEvent(event, { [key]: benign });
          expect(out.payload, `${event}.${key}`).not.toHaveProperty(key);
          expect(JSON.stringify(out)).not.toContain("benignvalue");
        }
      }
    }
  });

  it("unallowed keys never leak hostile corpus values on any event", () => {
    for (const event of EVENTS) {
      for (const key of UNALLOWED_KEYS) {
        for (const [, value] of CORPUS) {
          const out = sanitizeAuthEvent(event, { [key]: value });
          expect(out.payload, `${event}.${key}`).not.toHaveProperty(key);
          expect(JSON.stringify(out)).not.toContain(value);
        }
      }
    }
  });

  it("documented boundary: hyphenless 32-hex (and 64-hex digest shape) pass through domainHash BY DESIGN", () => {
    // A hyphenless 32-hex string fits the hex shape /^[a-f0-9]{8,64}$/i that
    // domainHash is allowed to carry, so it passes through this ONE key by
    // design — pinned here so a future "fix" that widens or narrows the
    // domainHash shape shows up as a test change, not a silent drift.
    expect(sanitizeAuthEvent("auth_sso_started", { domainHash: HEX32 }).payload).toEqual({
      domainHash: HEX32,
    });
    // 64-hex is the same documented carve-out: it is literally the length and
    // alphabet of a SHA-256 digest — indistinguishable from a legitimate
    // domainHash value, so it rides through this key too.
    expect(sanitizeAuthEvent("auth_sso_started", { domainHash: HEX64 }).payload).toEqual({
      domainHash: HEX64,
    });
    // ...and the SAME strings are rejected on every non-domainHash key of
    // every event (digit-leading fails the enum shape; 64-hex fails length).
    for (const event of EVENTS) {
      for (const key of EVENT_ALLOWED_KEYS[event]) {
        if (key === "domainHash") continue;
        for (const hex of [HEX32, HEX64]) {
          const json = JSON.stringify(sanitizeAuthEvent(event, { [key]: hex }));
          expect(json, `${event}.${key}`).not.toContain(hex);
        }
      }
    }
  });

  it("numbers over 1000 and non-finite numbers are dropped; small numbers and booleans pass", () => {
    // 6124269213 is a phone number smuggled as a Number — must not survive.
    for (const bad of [1001, -1001, 424242, 6124269213, 1e15, Infinity, -Infinity, NaN]) {
      const out = sanitizeAuthEvent("auth_context_exchange_failed", { retry_count: bad });
      expect(out.payload, `retry_count=${bad}`).toEqual({});
    }
    for (const ok of [0, 1, -1, 3.5, 1000, -1000]) {
      expect(sanitizeAuthEvent("auth_context_exchange_failed", { retry_count: ok }).payload).toEqual(
        { retry_count: ok },
      );
    }
    expect(sanitizeAuthEvent("auth_otp_requested", { resend: true }).payload).toEqual({
      resend: true,
    });
    expect(sanitizeAuthEvent("auth_otp_requested", { resend: false }).payload).toEqual({
      resend: false,
    });
  });

  it("objects, arrays, functions, and other non-primitives are dropped on every allowed key", () => {
    const smuggled = { email: "parent@example.com", otp: "424242", name: "Tommy Smith" };
    const bads: unknown[] = [
      smuggled,
      ["+16124269213", "123456"],
      () => "424242",
      null,
      undefined,
      Symbol("424242"),
      10n,
      new Date("2026-01-01"),
    ];
    for (const event of EVENTS) {
      for (const key of EVENT_ALLOWED_KEYS[event]) {
        for (const bad of bads) {
          const out = sanitizeAuthEvent(event, { [key]: bad });
          expect(out.payload, `${event}.${key}`).not.toHaveProperty(key);
        }
        // embedded PII inside a rejected object never reaches the JSON
        const json = JSON.stringify(sanitizeAuthEvent(event, { [key]: smuggled }));
        expect(json).not.toContain("parent@example.com");
        expect(json).not.toContain("424242");
        expect(json).not.toContain("Tommy Smith");
      }
    }
  });
});
