/**
 * Probe 2: replay the requests the real BFF built (captured-bff-requests.json,
 * from 01-bff-capture.probe.test.ts) against the real identity-svc route
 * POST /api/users/learners on real Postgres, and write identity-svc's real
 * answers to identity-responses.json (fed back into the BFF by probe 3).
 * Run from services/identity-svc:
 *   DATABASE_URL=... npx tsx --test <this file>
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const H = "/home/user/AIVO-LEARNING-ENTERPRISE-READY/services/identity-svc/tests/helpers/dob-grade.ts";
const { buildApp, closeApp, seedParent } = await import(H);
const DIR = path.dirname(new URL(import.meta.url).pathname);
const captured = JSON.parse(fs.readFileSync(path.join(DIR, "captured-bff-requests.json"), "utf8"));

let ctx: any = null;
after(() => closeApp(ctx));

test("identity-svc accepts every request the BFF builds for a client body", async () => {
  ctx = await buildApp();
  const out: any[] = [];
  const failures: string[] = [];
  for (const c of captured) {
    if (!c.method) { out.push({ label: c.label, skipped: "BFF answered first", bff: c.body }); continue; }
    const fam = await seedParent(ctx.db);
    const headers: Record<string, string> = { ...c.headers, authorization: `Bearer ${fam.token}` };
    const res = await ctx.app.inject({ method: "POST", url: "/api/users/learners", headers, payload: c.body });
    let body: any = null; try { body = res.json(); } catch { body = res.body; }
    // Same key, same body again: the retry the client makes after an uncertain save.
    const again = await ctx.app.inject({ method: "POST", url: "/api/users/learners", headers, payload: c.body });
    out.push({ label: c.label, request: c.body, status: res.statusCode, response: body, replayStatus: again.statusCode, replayed: again.headers["idempotency-replayed"], sameLearner: (() => { try { return again.json()?.learner?.id === body?.learner?.id; } catch { return null; } })() });
    console.log(`${res.statusCode} replay=${again.statusCode}/${again.headers["idempotency-replayed"]} ${c.label} -> ${JSON.stringify(body).slice(0, 330)}`);
    if (res.statusCode !== 200) failures.push(`${c.label}: ${res.statusCode} ${JSON.stringify(body).slice(0, 200)}`);
  }
  fs.writeFileSync(path.join(DIR, "identity-responses.json"), JSON.stringify(out, null, 2));
  assert.deepEqual(failures, [], "requests identity-svc did not accept");
});
