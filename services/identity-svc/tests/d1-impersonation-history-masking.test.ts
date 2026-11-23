/**
 * Round 2 D1 — impersonation history no longer returns raw client IPs or
 * user agents.
 *
 * The console's history grid never reads `ip` / `ua`, and the raw values
 * are kept where an investigation needs them (the session row and the
 * hash-chained audit events, read under audit.read). The list read now
 * carries the /24 (IPv4) or /48 (IPv6) network in `ip` and the client
 * family in `ua`, with an additive `clientMasking` marker on the body.
 * Same keys, same types: string | null.
 *
 * In-memory store + real JWTs; no database needed.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import Fastify from "fastify";
import { initKeys, signJWT, type JWTPayload } from "@aivo/security";
import { registerImpersonationRoutes, type ImpersonationDeps } from "../src/routes/impersonation.js";
import { createInMemoryImpersonationStore } from "../src/lib/impersonation-store.js";
import { maskIp, uaFamily } from "../src/lib/client-masking.js";

before(async () => {
  await initKeys();
});

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.D1_CAPTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2) + "\n");
}

const CHROME_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36";
const SAFARI_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const FIREFOX_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0";
const EDGE_WIN =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.2792.79";

describe("client masking helpers", () => {
  it("maskIp keeps only the network prefix", () => {
    assert.equal(maskIp("203.0.113.57"), "203.0.113.0/24");
    assert.equal(maskIp("::ffff:198.51.100.9"), "198.51.100.0/24");
    assert.equal(maskIp("2001:db8:1234:5678:9abc:def0:1:2"), "2001:db8:1234::/48");
    assert.equal(maskIp("2001:db8::1"), "2001:db8:0::/48");
    assert.equal(maskIp("[2001:db8:aa::7]:443"), "2001:db8:aa::/48");
    assert.equal(maskIp("fe80::1%eth0"), "fe80:0:0::/48");
    assert.equal(maskIp("203.0.113.57, 10.0.0.1"), "203.0.113.0/24", "first x-forwarded-for hop");
    assert.equal(maskIp("::1"), "0:0:0::/48");
    for (const bad of ["", "   ", "999.1.1.1", "not-an-ip", "1.2.3", "1::2::3", null, undefined]) {
      assert.equal(maskIp(bad as any), null, String(bad));
    }
  });

  it("uaFamily names the client and OS, never versions", () => {
    assert.equal(uaFamily(CHROME_MAC), "Chrome on macOS");
    assert.equal(uaFamily(SAFARI_IOS), "Safari on iOS");
    assert.equal(uaFamily(FIREFOX_WIN), "Firefox on Windows");
    assert.equal(uaFamily(EDGE_WIN), "Edge on Windows");
    assert.equal(uaFamily("curl/8.4.0"), "curl");
    assert.equal(uaFamily("okhttp/4.12.0"), "Mobile app");
    assert.equal(uaFamily("SomethingElse/1.0"), "Other");
    assert.equal(uaFamily(""), null);
    assert.equal(uaFamily(null), null);
    for (const ua of [CHROME_MAC, SAFARI_IOS, FIREFOX_WIN, EDGE_WIN]) {
      assert.doesNotMatch(uaFamily(ua)!, /\d/, "no version digits");
    }
  });
});

describe("GET /api/impersonation/history masks ip and ua", () => {
  it("no raw IP or user agent leaves the read; keys and types are unchanged", async () => {
    const store = createInMemoryImpersonationStore();
    const at = Date.parse("2026-11-01T10:00:00.000Z");
    const seeds: Array<[string | null, string | null]> = [
      ["203.0.113.57", CHROME_MAC],
      ["2001:db8:1234:5678::9", SAFARI_IOS],
      [null, null],
    ];
    seeds.forEach(([ip, ua], i) =>
      store.create({
        actorId: "admin-1",
        subjectId: `learner-${i}`,
        tenantId: "t1",
        startedAt: new Date(at + i * 60_000).toISOString(),
        endsAt: new Date(at + i * 60_000 + 900_000).toISOString(),
        endedAt: new Date(at + i * 60_000 + 300_000).toISOString(),
        reason: `ticket SUP-5678-${2000 + i}`,
        allowWrites: false,
        consentBasis: "GUARDIAN_CONSENT",
        ip,
        ua,
        justificationTicketId: null,
      }),
    );
    const d: ImpersonationDeps = {
      store,
      resolveSubject: async () => null,
      resolveConsent: async () => ({
        hasSubjectConsent: false,
        hasGuardianConsent: false,
        justificationTicketId: null,
        platformOverride: false,
        breakGlassCode: null,
        hasOpenIncident: false,
      }),
      resolveTenantSettings: async () => ({ enabled: true }),
      audit: () => undefined,
      now: () => Date.parse("2026-11-02T09:00:00.000Z"),
    };
    const app = Fastify();
    registerImpersonationRoutes(app, d);
    try {
      const reviewer = await signJWT({ sub: "admin-9", tenantId: "t1", role: "PLATFORM_ADMIN" } as unknown as JWTPayload, "15m");
      const res = await app.inject({ url: "/api/impersonation/history", headers: { authorization: `Bearer ${reviewer}` } });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      capture("d1-impersonation-history.200", res.statusCode, body);
      assert.deepEqual(body.clientMasking, { ip: "network_prefix_v4_24_v6_48", ua: "client_family" });
      assert.deepEqual(body.items, body.sessions);
      const bySubject = new Map(body.sessions.map((s: any) => [s.subjectId, s]));
      assert.deepEqual(
        [0, 1, 2].map((i) => {
          const s: any = bySubject.get(`learner-${i}`);
          return [s.ip, s.ua];
        }),
        [
          ["203.0.113.0/24", "Chrome on macOS"],
          ["2001:db8:1234::/48", "Safari on iOS"],
          [null, null],
        ],
      );
      for (const s of body.sessions) {
        assert.ok("ip" in s && "ua" in s, "the keys are still there");
      }
      assert.ok(!res.body.includes("203.0.113.57"), "the raw IPv4 never appears");
      assert.ok(!res.body.includes("2001:db8:1234:5678"), "the raw IPv6 host part never appears");
      assert.ok(!res.body.includes("Chrome/129"), "the raw user agent never appears");
      // The stored row is untouched (raw kept for investigations).
      const stored = (await store.all()).find((s) => s.subjectId === "learner-0")!;
      assert.equal(stored.ip, "203.0.113.57");
      assert.equal(stored.ua, CHROME_MAC);
    } finally {
      await app.close();
    }
  });
});
