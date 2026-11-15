/**
 * X22 — `audit_events` rows from every writer key set verify as intact.
 *
 * `appendAudit(db, "audit_events", auditEvents, row)` hashes
 * `Object.keys(row)` (no call site passes `payloadKeys`), so the hashed key
 * set is the call site's object literal. Each fixture below is one of those
 * literals as a real writer builds it (the file named on each), hashed
 * exactly as `appendAudit` hashes it, then read back the way Postgres
 * returns it: every column present, `undefined` stored as NULL, an omitted
 * `details` stored as the column default `{}`.
 */
import { describe, it, expect } from "vitest";
import { computeAuditHash } from "@aivo/security";
import { AUDIT_CHAIN_PROFILES, chainRowMatchesProfiles, verifyChainRows, type ChainRow } from "../audit-chain-verify.js";

const PROFILES = AUDIT_CHAIN_PROFILES.audit_events;
const TENANT = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const COLUMNS = ["tenantId", "userId", "onBehalfOfId", "eventType", "resourceType", "resourceId", "details", "ipAddress", "userAgent"];

/** Hash a writer literal as appendAudit does and read the row back as Postgres stores it. */
function chain(literals: Array<Record<string, unknown>>): ChainRow[] {
  let prev = "";
  return literals.map((literal, i) => {
    const payload: Record<string, unknown> = {};
    for (const k of Object.keys(literal)) payload[k] = literal[k];
    const hash = computeAuditHash(prev, payload);
    const stored: Record<string, unknown> = {};
    for (const c of COLUMNS) stored[c] = literal[c] === undefined ? (c === "details" ? {} : null) : literal[c];
    const row = { seq: i + 1, prevHash: prev, hash, ...stored } as ChainRow;
    prev = hash;
    return row;
  });
}

/** One literal per writer key set, shaped as the named writer shapes it. */
const WRITERS: Record<string, Record<string, unknown>> = {
  // identity-svc routes/auth.ts login events (8 keys).
  eightKeyClientContext: {
    tenantId: TENANT,
    userId: USER,
    eventType: "auth.login",
    resourceType: "user",
    resourceId: USER,
    details: { method: "password" },
    ipAddress: "203.0.113.7",
    userAgent: null,
  },
  // identity-svc routes/users.ts admin events (9 keys, onBehalfOfId explicit null).
  nineKeyImpersonationLink: {
    tenantId: TENANT,
    userId: ADMIN,
    onBehalfOfId: null,
    eventType: "user.updated",
    resourceType: "user",
    resourceId: USER,
    details: { fields: ["name"] },
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
  },
  // service lib/audit.ts helpers, packages/db seed-ops-fixtures (6 keys).
  sixKeyServiceSide: {
    tenantId: TENANT,
    userId: USER,
    eventType: "assessment.completed",
    resourceType: "assessment",
    resourceId: "a-1",
    details: {},
  },
  // billing-svc routes/adjustment-policies.ts, data-governance privacy execution (5 keys, no tenantId).
  fiveKeyNoTenant: {
    userId: ADMIN,
    eventType: "billing.adjustment_policy.created",
    resourceType: "adjustment_policy",
    resourceId: "p-1",
    details: { version: 1 },
  },
  // identity-svc routes/auth.ts (5 keys, no details: stored as the column default).
  fiveKeyNoDetails: {
    tenantId: TENANT,
    userId: USER,
    eventType: "auth.mfa.disabled",
    resourceType: "user",
    resourceId: USER,
  },
  // family-svc services/care-support-evidence.ts (7 keys).
  sevenKeyImpersonationNoContext: {
    tenantId: TENANT,
    userId: ADMIN,
    onBehalfOfId: USER,
    eventType: "care_support.evidence.recorded",
    resourceType: "learner",
    resourceId: "l-1",
    details: { kind: "note" },
  },
  // identity-svc routes/auth.ts (7 keys, client context, no details).
  sevenKeyClientContextNoDetails: {
    tenantId: TENANT,
    userId: USER,
    eventType: "auth.logout",
    resourceType: "session",
    resourceId: "s-1",
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
  },
  // A writer that passes a possibly-undefined value (`userAgent: req.headers["user-agent"]`
  // with no header): canonicalize drops it, Postgres stores NULL.
  eightKeyUndefinedUserAgent: {
    tenantId: null,
    userId: USER,
    eventType: "auth.token.refreshed",
    resourceType: "user",
    resourceId: USER,
    details: { via: "refresh" },
    ipAddress: "203.0.113.7",
    userAgent: undefined,
  },
};

/** The single 8-key list admin-svc audit-verify.ts used before X22. */
const OLD_SINGLE_PROFILE = [["tenantId", "userId", "eventType", "resourceType", "resourceId", "details", "ipAddress", "userAgent"]];

describe("audit_events writer profiles (X22)", () => {
  it("a column outside a writer's key set was never hashed, so it is not covered (recorded, not a regression)", () => {
    // The 8-key writers never pass onBehalfOfId; their hash does not commit to
    // it, and no verifier can detect a later change to it. The old single
    // 8-key list had the same blind spot for every row.
    const [row] = chain([WRITERS.eightKeyClientContext]);
    row.onBehalfOfId = ADMIN;
    expect(chainRowMatchesProfiles(row, "", PROFILES)).toBe(true);
    // Likewise `details` on the writers that omit it.
    const [noDetails] = chain([WRITERS.fiveKeyNoDetails]);
    noDetails.details = { injected: true };
    expect(chainRowMatchesProfiles(noDetails, "", PROFILES)).toBe(true);
  });

  it("a chain mixing every writer key set verifies intact", () => {
    const rows = chain(Object.values(WRITERS));
    expect(verifyChainRows(rows, PROFILES, undefined)).toMatchObject({
      intact: true,
      checkedRows: rows.length,
      brokenAtSeq: null,
      anchored: true,
    });
  });

  it("each writer's row matches the recorded profiles on its own", () => {
    for (const [name, literal] of Object.entries(WRITERS)) {
      const [row] = chain([literal]);
      expect(chainRowMatchesProfiles(row, "", PROFILES), name).toBe(true);
    }
  });

  it("the old single 8-key list reported the 9-, 6- and 5-key writers' genuine rows as broken", () => {
    // The old verifier recomputed one payload from the 8 keys, NULLs included.
    const oldVerifierAccepts = (row: ChainRow) => {
      const payload: Record<string, unknown> = {};
      for (const k of OLD_SINGLE_PROFILE[0]) payload[k] = row[k];
      return computeAuditHash("", payload) === row.hash;
    };
    for (const name of ["nineKeyImpersonationLink", "sixKeyServiceSide", "fiveKeyNoTenant", "fiveKeyNoDetails", "eightKeyUndefinedUserAgent"]) {
      const [row] = chain([WRITERS[name]]);
      expect(oldVerifierAccepts(row), name).toBe(false);
    }
    const [genuine8] = chain([WRITERS.eightKeyClientContext]);
    expect(oldVerifierAccepts(genuine8)).toBe(true);
  });

  it("tampering is still detected for every writer key set", () => {
    for (const [name, literal] of Object.entries(WRITERS)) {
      // A changed value.
      const [changed] = chain([literal]);
      changed.eventType = "tampered.event";
      expect(chainRowMatchesProfiles(changed, "", PROFILES), `${name}: changed value`).toBe(false);
      // A value replaced by NULL (the NULL-as-absent fallback must not admit it).
      const [nulled] = chain([literal]);
      nulled.resourceId = null;
      expect(chainRowMatchesProfiles(nulled, "", PROFILES), `${name}: value nulled`).toBe(false);
      // Any NULL the writer hashed (as null or as an absent undefined) replaced by a value.
      for (const k of Object.keys(literal).filter((key) => literal[key] == null)) {
        const [filled] = chain([literal]);
        filled[k] = ADMIN;
        expect(chainRowMatchesProfiles(filled, "", PROFILES), `${name}: NULL ${k} filled`).toBe(false);
      }
      // details replaced, for every writer that hashed details.
      if ("details" in literal) {
        const [details] = chain([literal]);
        details.details = { injected: true };
        expect(chainRowMatchesProfiles(details, "", PROFILES), `${name}: details changed`).toBe(false);
      }
    }
    // A writer that hashed onBehalfOfId (as null) is covered on it.
    const [linked] = chain([WRITERS.nineKeyImpersonationLink]);
    linked.onBehalfOfId = USER;
    expect(chainRowMatchesProfiles(linked, "", PROFILES)).toBe(false);
    const rows = chain(Object.values(WRITERS));
    rows[3].resourceId = "swapped";
    expect(verifyChainRows(rows, PROFILES, undefined)).toMatchObject({ intact: false, brokenAtSeq: 4 });
  });
});
