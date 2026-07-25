import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getOrgScim, issueScimToken, listScimActivity, resolveScimGroup,
  revokeScimToken, rotateScimToken,
} from "../admin-scim";

/**
 * SCIM console client ↔ admin-svc contract (packet A8 re-point).
 *
 * Pins the wire facts the console depends on:
 *   - every call rides the BFF `admin` key to /api/admin-svc/scim-* — never
 *     integration-svc, and never with a client-supplied tenantId (admin-svc
 *     pins the tenant from the verified JWT);
 *   - the step-up grant travels as the x-step-up-token header, never in the
 *     body, so server-side enforcement can turn on without a client change;
 *   - getOrgScim composes org state from the three real GETs and fails the
 *     whole composition when any leg fails (no partial/fabricated state);
 *   - ids are percent-encoded into paths.
 *
 * Runs against a recording fetch stub — no live backend.
 */

afterEach(() => {
  vi.unstubAllGlobals();
});

type Stubbed = { url: string; init?: RequestInit };

function stubFetch(respond: (url: string) => { status?: number; body?: unknown } = () => ({})): Stubbed[] {
  const calls: Stubbed[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const { status = 200, body = {} } = respond(url);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as unknown as Response;
  }));
  return calls;
}

const parsedBody = (call: Stubbed) => JSON.parse(String(call.init?.body));
const headerOf = (call: Stubbed, name: string) =>
  (call.init?.headers as Record<string, string> | undefined)?.[name];

const TOKEN_ROW = {
  id: "tok-1", name: "Okta", scope: "both", createdAt: "2026-07-01T00:00:00Z",
  expiresAt: "2026-09-29T00:00:00Z", lastUsedAt: null, lastSourceIp: null,
  revokedAt: null, status: "active", prefix: "aivo-scim_abc", fingerprint: "sha256:deadbeef",
};

describe("getOrgScim composes org state from admin-svc's three reads", () => {
  it("hits the three real endpoints with no tenantId and merges honestly", async () => {
    const calls = stubFetch((url) => {
      if (url.includes("/scim-tokens")) return { body: { tokens: [TOKEN_ROW] } };
      if (url.includes("/scim-unmapped-groups")) {
        return { body: { groups: [{ id: "g1", displayName: "Grade 5", externalId: null, reason: "no_convention_match", memberCount: 12, firstSeenAt: "x", lastSeenAt: "y", seenCount: 3 }] } };
      }
      return { body: { counters: { SCIM_USER_CREATED: 4 }, lastSyncAt: "2026-07-20T10:00:00Z" } };
    });

    const res = await getOrgScim();
    expect(res.status).toBe("success");
    expect(res.data?.tokens).toHaveLength(1);
    expect(res.data?.unmappedGroups[0]?.displayName).toBe("Grade 5");
    expect(res.data?.counters.SCIM_USER_CREATED).toBe(4);
    expect(res.data?.lastSyncAt).toBe("2026-07-20T10:00:00Z");

    const urls = calls.map((c) => c.url).sort();
    expect(urls).toEqual([
      "/api/bff/admin/api/admin-svc/scim-activity",
      "/api/bff/admin/api/admin-svc/scim-tokens",
      "/api/bff/admin/api/admin-svc/scim-unmapped-groups",
    ]);
    for (const u of urls) expect(u).not.toMatch(/tenantId/i);
  });

  it("fails the whole composition when any leg fails (no partial state)", async () => {
    stubFetch((url) => (url.includes("/scim-unmapped-groups") ? { status: 500 } : { body: { tokens: [] } }));
    const res = await getOrgScim();
    expect(res.status).toBe("error");
    expect(res.data).toBeUndefined();
    expect(res.error?.code).toBe("SVC_500");
  });
});

describe("token mutations target admin-svc and carry step-up as a header", () => {
  it("issueScimToken posts {name, scope, expiryDays} only, grant in x-step-up-token", async () => {
    const calls = stubFetch(() => ({
      status: 201,
      body: { token: { ...TOKEN_ROW, status: undefined }, plaintext: "aivo-scim_PLAINTEXT", warning: "once" },
    }));
    const res = await issueScimToken({ name: "Okta", scope: "both", expiryDays: 90, stepUpToken: "grant-1" });
    expect(res.status).toBe("success");
    expect(res.data?.plaintext).toBe("aivo-scim_PLAINTEXT");

    expect(calls[0].url).toBe("/api/bff/admin/api/admin-svc/scim-tokens");
    expect(calls[0].init?.method).toBe("POST");
    // The grant is a header, never a body field; no ipRanges/tenantId either.
    expect(parsedBody(calls[0])).toEqual({ name: "Okta", scope: "both", expiryDays: 90 });
    expect(headerOf(calls[0], "x-step-up-token")).toBe("grant-1");
  });

  it("rotateScimToken posts {overlapDays} to the encoded id, grant in header", async () => {
    const calls = stubFetch(() => ({ status: 201, body: { token: TOKEN_ROW, plaintext: "p", warning: "w" } }));
    await rotateScimToken("t id/1?x", { overlapDays: 0, stepUpToken: "grant-2" });
    expect(calls[0].url).toBe(`/api/bff/admin/api/admin-svc/scim-tokens/${encodeURIComponent("t id/1?x")}/rotate`);
    expect(calls[0].url).not.toContain("t id/1?x");
    expect(parsedBody(calls[0])).toEqual({ overlapDays: 0 });
    expect(headerOf(calls[0], "x-step-up-token")).toBe("grant-2");
  });

  it("revokeScimToken posts {reason, emergency} and adapts the ok flag", async () => {
    const calls = stubFetch(() => ({ body: { ok: true } }));
    const res = await revokeScimToken("tok-1", { reason: "compromised laptop", emergency: true, stepUpToken: "grant-3" });
    expect(res.status).toBe("success");
    expect(res.data).toBe(true);
    expect(calls[0].url).toBe("/api/bff/admin/api/admin-svc/scim-tokens/tok-1/revoke");
    expect(parsedBody(calls[0])).toEqual({ reason: "compromised laptop", emergency: true });
    expect(headerOf(calls[0], "x-step-up-token")).toBe("grant-3");
  });
});

describe("activity + unmapped-group reads/writes", () => {
  it("listScimActivity reads the rows endpoint and threads the cursor", async () => {
    const calls = stubFetch(() => ({
      body: { rows: [{ id: "a1", at: "t", kind: "provision", subject: "s@d.org", outcome: "ok", errorClass: null, skippedWhy: null }], nextCursor: "c2" },
    }));
    const first = await listScimActivity();
    expect(first.status).toBe("success");
    expect(first.data).toEqual({
      rows: [{ id: "a1", at: "t", kind: "provision", subject: "s@d.org", outcome: "ok", errorClass: null, skippedWhy: null }],
      nextCursor: "c2",
    });
    await listScimActivity("c2/?=");
    expect(calls[0].url).toBe("/api/bff/admin/api/admin-svc/scim-activity/rows");
    expect(calls[1].url).toBe(`/api/bff/admin/api/admin-svc/scim-activity/rows?cursor=${encodeURIComponent("c2/?=")}`);
  });

  it("resolveScimGroup posts to the resolve route with no invented mapping body", async () => {
    const calls = stubFetch(() => ({ body: { ok: true } }));
    const res = await resolveScimGroup("g1");
    expect(res.status).toBe("success");
    expect(res.data).toBe(true);
    expect(calls[0].url).toBe("/api/bff/admin/api/admin-svc/scim-unmapped-groups/g1/resolve");
    expect(calls[0].init?.method).toBe("POST");
    // Backend marks reviewed only — the client sends no role/school mapping
    // it could not honor.
    expect(calls[0].init?.body).toBeUndefined();
  });

  it("mutations stay honest when the service is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    const res = await revokeScimToken("tok-1", { reason: "cleanup", emergency: false, stepUpToken: "g" });
    expect(res.status).toBe("error");
    expect(res.error?.code).toBe("SERVICE_UNREACHABLE");
    expect(res.data).toBeUndefined();
  });
});
