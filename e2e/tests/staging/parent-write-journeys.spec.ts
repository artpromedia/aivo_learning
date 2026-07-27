import { test, expect, type APIResponse } from "@playwright/test";

/**
 * WS7b — WRITE-PATH journey evidence against the deployed environment
 * (AIVO-P1-13). The original staging matrix proved only read-only surfaces;
 * this file proves the deployment can take an authenticated WRITE, persist it
 * durably, and return it on a FRESH request — through the production login,
 * the BFF, and assessment-svc.
 *
 * Journeys (all through the REAL deployed stack, no fixture injection):
 *   1. authenticated adaptive-baseline START with access preferences — the
 *      server opens a session and serves a render-safe item (and the payload
 *      is checked for answer-key/IRT leakage);
 *   2. RESPOND — a server-scored write against the served item;
 *   3. PERSISTENCE — a fresh start request RESUMES the same session with the
 *      answer count intact (the reload-and-reassert proof the old matrix
 *      lacked). The run is deliberately NOT finalized, so the staging fixture
 *      learner stays reusable run over run;
 *   4. NEGATIVE cross-tenant — the same authenticated parent is refused on a
 *      learner outside their family (fail closed, no data in the error).
 *
 * Required staging provisioning (cert mode fails CLOSED without them —
 * an unprovisioned prerequisite is a red gate, not a skip):
 *   E2E_STAGING_PARENT_EMAIL / _PASSWORD — the fixture parent;
 *   E2E_STAGING_LEARNER_ID             — a learner of that parent;
 *   E2E_STAGING_FOREIGN_LEARNER_ID     — a learner of a DIFFERENT tenant.
 */

const BASE = process.env.E2E_BASE_URL;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
const LEARNER_ID = process.env.E2E_STAGING_LEARNER_ID;
const FOREIGN_LEARNER_ID = process.env.E2E_STAGING_FOREIGN_LEARNER_ID;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(
      `E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — refusing to certify ` +
        `a release whose ${what} journey never ran. Set ${how}.`,
    );
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

const BFF = (learnerId: string, leaf: string) =>
  `/api/bff/assessment/api/baseline/${encodeURIComponent(learnerId)}/${leaf}`;

function assertNoLeakage(payload: unknown, where: string) {
  const text = JSON.stringify(payload);
  for (const needle of ['"answerKey"', '"correct"', '"irt', '"difficulty"', '"discrimination"']) {
    expect(text, `${where} must not leak ${needle}`).not.toContain(needle);
  }
}

test.describe("write-path staging journeys (authenticated, durable, fresh-read)", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");

  test.beforeEach(async ({ page }) => {
    if (!!PARENT_EMAIL !== !!PARENT_PASSWORD) {
      throw new Error("E2E_STAGING_PARENT_EMAIL and E2E_STAGING_PARENT_PASSWORD must be set together");
    }
    requireOrSkip(!PARENT_EMAIL, "staging parent credentials", "E2E_STAGING_PARENT_EMAIL/_PASSWORD");
    requireOrSkip(!LEARNER_ID, "a staging fixture learner", "E2E_STAGING_LEARNER_ID");
    await page.goto("/signin");
    await page.locator('input[name="email"]').fill(PARENT_EMAIL!);
    await page.locator('input[name="password"]').fill(PARENT_PASSWORD!);
    await page.getByRole("button", { name: /sign in/i }).first().click();
    await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
  });

  test("adaptive baseline start persists a session and serves a render-safe item", async ({ page }) => {
    const res = await page.request.post(BFF(LEARNER_ID!, "start"), {
      data: { accessPreferences: { responseMode: "touch", readAloud: "onRequest" } },
    });
    expect(res.status(), await res.text()).toBe(200);
    const body = (await res.json()) as {
      sessionId: string;
      item: { servedActivityId: string; choices: Array<{ id: string }> } | null;
      done: boolean;
    };
    expect(body.sessionId).toBeTruthy();
    assertNoLeakage(body, "start payload");
    test.info().annotations.push({ type: "sessionId", description: body.sessionId });
  });

  test("respond writes server-side and a FRESH start resumes the same run", async ({ page }) => {
    // Open (or resume) the run.
    const start = await page.request.post(BFF(LEARNER_ID!, "start"), { data: {} });
    expect(start.status(), await start.text()).toBe(200);
    const s1 = (await start.json()) as {
      sessionId: string;
      item: { servedActivityId: string; choices: Array<{ id: string }> } | null;
      itemsAnswered?: number;
      phase?: string;
    };
    expect(s1.item, "the run must serve an item to answer").toBeTruthy();
    const before = s1.itemsAnswered ?? 0;

    // The WRITE: answer the served item (any choice — scoring is server-side).
    const respond: APIResponse = await page.request.post(BFF(LEARNER_ID!, "respond"), {
      data: {
        sessionId: s1.sessionId,
        servedActivityId: s1.item!.servedActivityId,
        response: s1.item!.choices[0]!.id,
        responseTimeMs: 2000,
        ...(s1.phase === "supported_retest" ? { supported: true } : {}),
      },
    });
    expect(respond.status(), await respond.text()).toBe(200);
    const r = (await respond.json()) as { itemsAnswered: number };
    expect(r.itemsAnswered).toBeGreaterThan(before);
    assertNoLeakage(r, "respond payload");

    // THE PERSISTENCE PROOF: a fresh request resumes the SAME durable session
    // with the answer retained — not a new run, not in-memory state.
    const again = await page.request.post(BFF(LEARNER_ID!, "start"), { data: {} });
    expect(again.status()).toBe(200);
    const s2 = (await again.json()) as { sessionId: string; resumed?: boolean; itemsAnswered?: number };
    expect(s2.sessionId).toBe(s1.sessionId);
    expect(s2.resumed).toBe(true);
    expect(s2.itemsAnswered ?? 0).toBeGreaterThanOrEqual(r.itemsAnswered);
    // Deliberately NOT finalized: the fixture learner stays resumable for the
    // next certification run.
  });

  test("cross-tenant learner access fails closed for an authenticated parent", async ({ page }) => {
    requireOrSkip(!FOREIGN_LEARNER_ID, "a foreign-tenant fixture learner", "E2E_STAGING_FOREIGN_LEARNER_ID");
    const res = await page.request.post(BFF(FOREIGN_LEARNER_ID!, "start"), { data: {} });
    expect([403, 404]).toContain(res.status());
    const text = await res.text();
    expect(text).not.toContain("sessionId");
    assertNoLeakage(text, "cross-tenant error body");
  });
});
