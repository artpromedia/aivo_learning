import { test, expect, type APIResponse, type Response } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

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
 *      lacked). An open run is deliberately NOT finalized, so the staging
 *      fixture learner stays reusable run over run; when the answer closes
 *      the run (its ladder ended), the same session must come back awaiting
 *      finalization, and the journey finalizes it so the next run can start;
 *   4. NEGATIVE cross-tenant (a-denied-b) — the same authenticated parent is
 *      refused on a learner outside their family (fail closed, no data in the
 *      error);
 *   5. NEGATIVE cross-tenant, the other direction (b-denied-a) — an actor of
 *      the SECOND tenant (the parent of the foreign family that owns
 *      E2E_STAGING_FOREIGN_LEARNER_ID) signs in through the same production
 *      login and is refused the FIRST tenant's learner on a read and on a
 *      write, while the same read of their own learner succeeds (the positive
 *      control that makes the denial an authorization decision, not a broken
 *      route or a signed-out session).
 *
 * Required staging provisioning (cert mode fails CLOSED without them —
 * an unprovisioned prerequisite is a red gate, not a skip):
 *   E2E_STAGING_PARENT_EMAIL / _PASSWORD — the fixture parent;
 *   E2E_STAGING_LEARNER_ID             — a learner of that parent;
 *   E2E_STAGING_FOREIGN_LEARNER_ID     — a learner of a DIFFERENT tenant.
 * The second tenant's parent signs in with E2E_STAGING_FOREIGN_EMAIL /
 * _PASSWORD when set, otherwise with the credentials the staging fixture
 * controller and provision-staging-e2e-fixtures.yml derive from the fixture
 * parent's when they create that family (<local>+e2e-foreign@<domain>,
 * <parent password>Fx9!) — never printed.
 */

const BASE = process.env.E2E_BASE_URL;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
const LEARNER_ID = process.env.E2E_STAGING_LEARNER_ID;
const FOREIGN_LEARNER_ID = process.env.E2E_STAGING_FOREIGN_LEARNER_ID;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

/** `<local>+<tag>@<domain>` — the staging fixture controller's derivation (scripts/ops/staging-fixture-controller-core.mts). */
function deriveTaggedEmail(email: string, tag: string): string {
  const at = email.indexOf("@");
  return at < 0 ? `${email}+${tag}` : `${email.slice(0, at)}+${tag}@${email.slice(at + 1)}`;
}
/** The second tenant's actor: the parent of the foreign family (see the header). */
const FOREIGN_EMAIL = process.env.E2E_STAGING_FOREIGN_EMAIL || (PARENT_EMAIL ? deriveTaggedEmail(PARENT_EMAIL, "e2e-foreign") : undefined);
const FOREIGN_PASSWORD = process.env.E2E_STAGING_FOREIGN_PASSWORD || (PARENT_PASSWORD ? `${PARENT_PASSWORD}Fx9!` : undefined);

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
/** The learner's baseline readiness — a READ of learner data through the same BFF and assessment-svc authorization. */
const READINESS = (learnerId: string) =>
  `/api/bff/assessment/api/assessments/baseline/${encodeURIComponent(learnerId)}/readiness`;

/** Sign in through the production legacy form (mode-safe: see the parent beforeEach below). */
async function signInLegacy(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/signin/legacy");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
}

/**
 * Baseline-readiness v2 (ADR 0014, `baseline-readiness-2.0`) gates NEW runs on
 * the family's prerequisites and answers 409 `baseline_prerequisites_incomplete`.
 * The fixture learner's long-lived run legitimately COMPLETES every N
 * certification cycles (adaptive ladders end); the next fresh start then hits
 * the gate until the fixture parent's own intake assessment exists. Satisfy it
 * the way a real parent would — POST the parent intake through the deployed
 * BFF as the signed-in parent — and retry ONCE. Only OUR OWN parent_assessment
 * blocker is self-completable; any other blocker is a hard red gate (the
 * readiness product working as designed, never something to skip past).
 */
async function startRun(
  page: import("@playwright/test").Page,
  data: Record<string, unknown> = {},
): Promise<APIResponse> {
  let start = await page.request.post(BFF(LEARNER_ID!, "start"), { data });

  // Self-heal the guardian-consent gate the way a real parent does. The journey
  // now records an in-app guardian attestation BEFORE the child's assessment
  // responses are collected (M06 consent-before-collection). The BFF answers
  // 409 COPPA_CONSENT_REQUIRED until that consent exists; grant it as the
  // signed-in parent (the same in-app attestation the runner records) and
  // retry once. This is a real journey step, not a skip — the gate itself is
  // proven by the cross-tenant test, which stays a pure 403/404 access denial.
  if (start.status() === 409) {
    const consentBody = (await start.json().catch(() => null)) as { error?: { code?: string } } | null;
    if (consentBody?.error?.code === "COPPA_CONSENT_REQUIRED") {
      const grant = await page.request.post("/api/compliance/consent", {
        data: {
          action: "grant",
          learnerId: LEARNER_ID!,
          method: "in_app_attestation",
          evidenceRef: "e2e/staging/journey-evidence#guardian-consent",
        },
      });
      expect(grant.ok(), `guardian consent grant failed: ${await grant.text()}`).toBe(true);
      start = await page.request.post(BFF(LEARNER_ID!, "start"), { data });
    }
  }

  // Then self-heal the baseline-readiness prerequisite gate (a distinct 409).
  if (start.status() !== 409) return start;
  const body = (await start.json().catch(() => null)) as {
    code?: string;
    readiness?: { blockers?: Array<{ evidenceType?: string; role?: string }> };
  } | null;
  if (body?.code !== "baseline_prerequisites_incomplete") return start;
  const blockers = body?.readiness?.blockers ?? [];
  const selfCompletable =
    blockers.length > 0 &&
    blockers.every((b) => b?.evidenceType === "parent_assessment" && b?.role === "parent");
  expect(
    selfCompletable,
    `baseline start blocked by prerequisites this journey cannot satisfy as the fixture parent: ${JSON.stringify(blockers)}`,
  ).toBe(true);
  const intake = await page.request.post("/api/bff/assessment/api/assessments/parent", {
    data: {
      learnerId: LEARNER_ID!,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
    },
  });
  expect(intake.ok(), `parent intake completion failed: ${await intake.text()}`).toBe(true);
  start = await page.request.post(BFF(LEARNER_ID!, "start"), { data });
  return start;
}

/**
 * Finalize the learner's run that is awaiting finalization (migration 0394: a
 * run whose responses are complete is answered by /start as the SAME session,
 * `awaitingFinalization: true`, until the client finalizes it — a new run is
 * never offered while it is pending). The durable fixture learner reaches this
 * state whenever its adaptive ladder ends.
 */
async function finalizeRun(page: import("@playwright/test").Page, sessionId: string): Promise<void> {
  const res = await page.request.post(BFF(LEARNER_ID!, "finalize"), { data: { sessionId } });
  expect(res.status(), `finalizing the completed fixture run failed: ${await res.text()}`).toBe(200);
}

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
    // identity-svc credentials drive the LEGACY form; /signin/legacy is
    // mode-safe (serves the form under dual/clerk, redirects to /signin —
    // which serves it — under legacy). See ADR 0022 dual rule.
    await signInLegacy(page, PARENT_EMAIL!, PARENT_PASSWORD!);
  });

  test("parent continuity opens the live school links and request history without writing", async ({ page }) => {
    const learnerId = LEARNER_ID!;
    const overview = `/parent/learners/${encodeURIComponent(learnerId)}/continuity`;
    const bff = "/api/bff/family/api/family/continuity/";
    const writes: string[] = [];
    page.on("request", req => {
      if (new URL(req.url()).pathname.startsWith(bff) && !["GET", "HEAD", "OPTIONS"].includes(req.method())) {
        writes.push(req.method());
      }
    });
    const read = (leaf: string, scoped = true) => page.waitForResponse((res: Response) => {
      const url = new URL(res.url());
      return res.request().method() === "GET" && url.pathname === bff + leaf &&
        (!scoped || url.searchParams.get("learnerId") === learnerId);
    });
    const [links, requests] = await Promise.all([read("links"), read("transitions"), page.goto(overview)]);
    for (const res of [links, requests]) expect(res.status(), "family service read").toBe(200);
    const linkRows = await links.json() as { links: { learnerId: string; status: string }[]; source: { service: string } };
    const history = await requests.json() as {
      transitions: { transition: { id: string; learnerId: string; status: string } }[]; source: { service: string };
    };
    expect(linkRows.source.service).toBe("family-svc");
    expect(history.source.service).toBe("family-svc");
    for (const row of [...linkRows.links, ...history.transitions.map(row => row.transition)]) expect(row.learnerId).toBe(learnerId);
    // Use the fixture account's actual language, including a saved non-English preference.
    const lang = (await page.locator("html").getAttribute("lang") ?? "").split("-")[0];
    expect(["en", "es", "fr", "de", "pt", "zh", "ar", "hi", "ja", "ko"]).toContain(lang);
    const { continuity: copy } = JSON.parse(readFileSync(path.join(__dirname, "../../../apps/web/messages", `${lang}.json`), "utf8"));
    const screen = page.getByRole("region", { name: copy.overview.title, exact: true });
    await expect(page.getByTestId("learner-detail-tab-continuity")).toHaveAttribute("aria-selected", "true");
    await expect(screen.getByRole("heading", { name: copy.overview.links, exact: true })).toBeVisible();
    await expect(screen.getByRole("heading", { name: copy.overview.history, exact: true })).toBeVisible();
    const active = linkRows.links.filter(row => row.status === "active").length;
    await expect(screen.getByRole("heading", { name: copy.overview.activeLink, exact: true })).toHaveCount(active);
    const expectEmptyState = async (heading: string, message: string) => {
      const section = screen.locator("section").filter({
        has: page.getByRole("heading", { name: heading, exact: true }),
      });
      const body = section.getByRole("status").getByRole("paragraph");
      await expect(body).toBeVisible();
      await expect(body).toHaveText(message);
    };
    if (!active) await expectEmptyState(copy.overview.links, copy.overview.noLinks);
    const first = history.transitions[0]?.transition;
    if (first) {
      const id = encodeURIComponent(first.id);
      const [detail] = await Promise.all([
        read(`transitions/${id}`, false), screen.locator(`a[href="${overview}/${id}"]`).last().click(),
      ]);
      expect(detail.status()).toBe(200);
      expect((await detail.json()).transition).toMatchObject({ id: first.id, learnerId });
      await expect(page.getByRole("heading", { name: copy.detail.preview, exact: true })).toBeVisible();
      await page.getByRole("link", { name: copy.actions.backToOverview, exact: true }).click();
    } else {
      await expectEmptyState(copy.overview.history, copy.overview.noHistory);
    }
    // A live request takes precedence. An empty/settled history permits opening a draft form.
    const ongoing = history.transitions.some(({ transition }) => !["committed", "cancelled", "compensated"].includes(transition.status));
    if (!ongoing) {
      await screen.locator(`a[href="${overview}/new?kind=payer_change"]`).click();
      await expect(page.getByRole("button", { name: copy.actions.createDraft, exact: true })).toBeEnabled();
      const payment = page.locator("fieldset section").filter({
        has: page.getByRole("heading", { name: copy.headings.paymentResponsibility, exact: true }),
      });
      await expect(payment.getByRole("paragraph")).toHaveText([
        copy.draft.householdTarget, copy.draft.householdPayer, copy.draft.sponsorUnavailable,
      ]);
    } else {
      await expect(screen.getByRole("link", { name: copy.actions.openTransition, exact: true })).toBeVisible();
      await expect(screen.locator('a[href*="/new?kind="]')).toHaveCount(0);
    }
    expect(writes).toEqual([]);
  });

  test("adaptive baseline start persists a session and serves a render-safe item", async ({ page }) => {
    const res = await startRun(page, {
      accessPreferences: { responseMode: "touch", readAloud: "onRequest" },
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
    // Open (or resume) the run; self-heal readiness if a completed prior run
    // left the family gated on the parent intake (see startRun).
    let start = await startRun(page);
    expect(start.status(), await start.text()).toBe(200);
    let s1 = (await start.json()) as {
      sessionId: string;
      item: {
        servedActivityId: string;
        // Instance-tracked sessions (frozen item instances) require the client
        // to echo this id on respond; legacy sessions do not carry it.
        servedItemId?: string;
        choices: Array<{ id: string }>;
      } | null;
      itemsAnswered?: number;
      phase?: string;
      done?: boolean;
      awaitingFinalization?: boolean;
    };
    if (!s1.item) {
      // The resumed run is at its terminal state and can serve nothing. A run
      // awaiting finalization keeps being returned by /start until it is
      // finalized, so finalize it first; then open a fresh run (readiness
      // already satisfied) so there is an item to answer.
      if (s1.awaitingFinalization === true) await finalizeRun(page, s1.sessionId);
      start = await startRun(page);
      expect(start.status(), await start.text()).toBe(200);
      s1 = (await start.json()) as typeof s1;
    }
    expect(s1.item, "the run must serve an item to answer").toBeTruthy();
    const before = s1.itemsAnswered ?? 0;
    // In the supported-retest phase the answer is recorded in the SEPARATE
    // retest ledger and itemsAnswered (independent θ-evidence volume) is
    // frozen by design — the durable fixture run crosses into this phase
    // once its independent ladder ends (deploy run 31580008423 failed here
    // the first day that happened). The counter assertion below must match
    // the phase the request itself already branches on.
    const inRetest = s1.phase === "supported_retest";

    // The WRITE: answer the served item (any choice — scoring is server-side).
    const respond: APIResponse = await page.request.post(BFF(LEARNER_ID!, "respond"), {
      data: {
        sessionId: s1.sessionId,
        servedActivityId: s1.item!.servedActivityId,
        // Frozen-instance sessions require the echo (400 served_item_id_required
        // otherwise); omit for legacy sessions that serve no servedItemId.
        ...(s1.item!.servedItemId ? { servedItemId: s1.item!.servedItemId } : {}),
        response: s1.item!.choices[0]!.id,
        responseTimeMs: 2000,
        ...(s1.phase === "supported_retest" ? { supported: true } : {}),
      },
    });
    expect(respond.status(), await respond.text()).toBe(200);
    const r = (await respond.json()) as { itemsAnswered: number; done?: boolean };
    if (inRetest) {
      // Frozen by design (see above) — the durable-write proof for a retest
      // answer is the resume branch below, not the independent counter.
      expect(r.itemsAnswered).toBe(before);
    } else {
      expect(r.itemsAnswered).toBeGreaterThan(before);
    }
    assertNoLeakage(r, "respond payload");

    // THE PERSISTENCE PROOF, branched on what the server said the write did:
    //  - run still open  → a fresh start resumes the SAME durable session with
    //    the answer retained (not a new run, not in-memory state);
    //  - answer CLOSED the run (adaptive ladders end; done:true) → the
    //    completed state must itself be durable: a fresh start returns 200 and
    //    opens a NEW session (a lost write would have left the old run open
    //    and resumed it). Either way the write provably survived the request.
    const again = await startRun(page);
    expect(again.status(), await again.text()).toBe(200);
    const s2 = (await again.json()) as {
      sessionId: string;
      resumed?: boolean;
      itemsAnswered?: number;
      done?: boolean;
      awaitingFinalization?: boolean;
      item?: unknown;
    };
    if (r.done === true) {
      // Migration 0394: the closed run is now AWAITING FINALIZATION, and a
      // fresh start returns that same session as done with the answer count
      // retained — a lost write would have re-served an item instead.
      expect(s2.sessionId, "the closed run must be the one awaiting finalization").toBe(s1.sessionId);
      expect(s2.awaitingFinalization, "a closed run must be awaiting finalization").toBe(true);
      expect(s2.done).toBe(true);
      expect(s2.item ?? null).toBeNull();
      expect(s2.itemsAnswered ?? 0).toBeGreaterThanOrEqual(r.itemsAnswered);
      // Completion came from the ladder, so finalize it: the next
      // certification run must be able to open a fresh run.
      await finalizeRun(page, s1.sessionId);
    } else {
      expect(s2.sessionId).toBe(s1.sessionId);
      expect(s2.resumed).toBe(true);
      expect(s2.itemsAnswered ?? 0).toBeGreaterThanOrEqual(r.itemsAnswered);
    }
    // An open run is deliberately NOT finalized: the fixture learner stays
    // resumable for the next certification run (completion only ever comes
    // from the ladder, which the branch above finalizes).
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

test.describe("second-tenant actor against the first tenant's learner (b-denied-a)", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");

  test.beforeEach(async ({ page }) => {
    requireOrSkip(
      !FOREIGN_EMAIL || !FOREIGN_PASSWORD,
      "second-tenant (foreign family) parent credentials",
      "E2E_STAGING_FOREIGN_EMAIL/_PASSWORD, or E2E_STAGING_PARENT_EMAIL/_PASSWORD to derive them",
    );
    requireOrSkip(!LEARNER_ID, "the first tenant's fixture learner", "E2E_STAGING_LEARNER_ID");
    requireOrSkip(!FOREIGN_LEARNER_ID, "the second tenant's fixture learner", "E2E_STAGING_FOREIGN_LEARNER_ID");
    await signInLegacy(page, FOREIGN_EMAIL!, FOREIGN_PASSWORD!);
  });

  test("a second-tenant parent is refused the first tenant's learner (read and write)", async ({ page }) => {
    // Positive control: this is a signed-in parent of the SECOND tenant, and
    // the same read of their OWN learner resolves through the same BFF and
    // assessment-svc authorization.
    const own = await page.request.get(READINESS(FOREIGN_LEARNER_ID!));
    expect(own.status(), `the second-tenant parent must read their own learner: ${await own.text()}`).toBe(200);
    expect(((await own.json()) as { learnerId?: string }).learnerId).toBe(FOREIGN_LEARNER_ID);

    // READ of the first tenant's learner: refused, and the refusal carries none of its data.
    const read = await page.request.get(READINESS(LEARNER_ID!));
    expect([403, 404]).toContain(read.status());
    const readText = await read.text();
    for (const field of ['"requirementSetId"', '"blockers"', '"policyHash"', '"canStart"']) {
      expect(readText, `the b-denied-a read refusal must not carry ${field}`).not.toContain(field);
    }

    // WRITE on the first tenant's learner: refused before any session opens.
    const write = await page.request.post(BFF(LEARNER_ID!, "start"), { data: {} });
    expect([403, 404]).toContain(write.status());
    const writeText = await write.text();
    expect(writeText).not.toContain("sessionId");
    assertNoLeakage(writeText, "b-denied-a write refusal body");
  });
});
