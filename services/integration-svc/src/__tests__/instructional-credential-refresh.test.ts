/**
 * R03 (2026-09-17 recheck): the instructional runner decrypted credentials
 * directly and never called the shared refresh helper, so a scheduled
 * classwork job depended on a ROSTER job having refreshed the token first.
 *
 * This case pins the fix: an instructional job with an expired/absent
 * access token refreshes through the SAME refreshOAuthCredsIfNeeded path
 * (serialized per connection), uses the fresh token for its provider calls,
 * and persists the rotation so the next job starts from the new grant.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { runInstructionalJob } from "../instructional/sync-runner.js";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

afterEach(() => {
  vi.unstubAllEnvs();
});

/**
 * Minimal drizzle-shaped stub for the discovery flow: advisory locks via
 * execute(), thenable select chains resolving empty, insert/update chains
 * recording credential persistence.
 */
function makeDb() {
  const persisted: any[] = [];
  const chain = () => {
    const q: any = {
      from: () => q,
      innerJoin: () => q,
      where: () => q,
      orderBy: () => q,
      limit: () => Promise.resolve([]),
      then: (res: any, rej: any) => Promise.resolve([]).then(res, rej),
    };
    return q;
  };
  return {
    persisted,
    execute: async () => [{ locked: true }],
    select: () => chain(),
    selectDistinct: () => chain(),
    insert: () => ({
      values: (v: any) => ({
        returning: () => Promise.resolve([{ id: "row-1", ...v }]),
        onConflictDoUpdate: () => Promise.resolve(undefined),
        then: (res: any, rej: any) => Promise.resolve(undefined).then(res, rej),
      }),
    }),
    update: () => ({
      set: (v: any) => ({
        where: () => {
          persisted.push(v);
          return {
            returning: () => Promise.resolve([]),
            then: (res: any, rej: any) => Promise.resolve([]).then(res, rej),
            catch: () => Promise.resolve([]),
          };
        },
      }),
    }),
  } as any;
}

describe("instructional runner credential refresh (R03)", () => {
  it("refreshes an expired grant itself and calls the provider with the fresh token", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "true");
    vi.stubEnv("GOOGLE_CLIENT_ID", "gid");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "gsecret");

    const db = makeDb();
    const providerAuthHeaders: string[] = [];
    let tokenCalls = 0;
    const fetchImpl = (async (url: string, init?: any) => {
      const u = String(url);
      if (u.startsWith(GOOGLE_TOKEN_URL)) {
        tokenCalls += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: "fresh-token", expires_in: 3600 }),
          headers: { get: () => null },
        } as unknown as Response;
      }
      providerAuthHeaders.push(String(init?.headers?.authorization ?? init?.headers?.Authorization ?? ""));
      return {
        ok: true,
        status: 200,
        json: async () => ({ courses: [] }),
        headers: { get: () => null },
        text: async () => "{}",
      } as unknown as Response;
    }) as unknown as typeof fetch;

    const connection = {
      id: "conn-1",
      tenantId: "tenant-1",
      connectorId: "google_classroom",
      status: "active",
      // Plaintext credential row (decrypt passes it through): NO access
      // token, only a refresh grant — the pre-fix runner sent no/dead auth.
      credentials: {
        refreshToken: "refresh-1",
        scope: "https://www.googleapis.com/auth/classroom.courses.readonly",
      },
      config: { syncMode: "classwork" },
    };

    const result = await runInstructionalJob(db, connection, { type: "instructional.discovery" }, { fetchImpl });

    expect(tokenCalls).toBe(1);
    expect(result.status).toBe("completed");
    // Every provider call used the refreshed token, not the stored void.
    expect(providerAuthHeaders.length).toBeGreaterThan(0);
    for (const header of providerAuthHeaders) {
      expect(header).toBe("Bearer fresh-token");
    }
    // The rotation was persisted (encrypted envelope) for the NEXT job.
    const credentialWrites = db.persisted.filter((p: any) => p.credentials);
    expect(credentialWrites.length).toBe(1);
    expect(JSON.stringify(credentialWrites[0].credentials)).not.toContain("fresh-token");
  });

  it("a valid token skips the refresh entirely", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "true");
    vi.stubEnv("GOOGLE_CLIENT_ID", "gid");

    const db = makeDb();
    let tokenCalls = 0;
    const fetchImpl = (async (url: string) => {
      if (String(url).startsWith(GOOGLE_TOKEN_URL)) {
        tokenCalls += 1;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ courses: [] }),
        headers: { get: () => null },
      } as unknown as Response;
    }) as unknown as typeof fetch;

    const connection = {
      id: "conn-2",
      tenantId: "tenant-1",
      connectorId: "google_classroom",
      status: "active",
      credentials: {
        accessToken: "still-good",
        refreshToken: "refresh-1",
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        scope: "https://www.googleapis.com/auth/classroom.courses.readonly",
      },
      config: { syncMode: "classwork" },
    };

    const result = await runInstructionalJob(db, connection, { type: "instructional.discovery" }, { fetchImpl });
    expect(tokenCalls).toBe(0);
    expect(result.status).toBe("completed");
    expect(db.persisted.filter((p: any) => p.credentials)).toHaveLength(0);
  });
});
