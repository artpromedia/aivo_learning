/**
 * Shared harness for the LJ wave acceptance journeys
 * (docs/redteam-learner-journeys-2026-11-28, README 6.6).
 *
 * Gate: every journey skips unless AIVO_LJ_ACCEPTANCE=1. They target UI and
 * service behaviour other lanes are still building, so they must never turn
 * CI red; CI typechecks them and `--list` proves they load.
 *
 * Two harnesses, chosen by file name:
 *   - `*.discovery.spec.ts`: the FD-2 discovery stack (production web build,
 *     real baseline services, scratch Postgres). Runtime from
 *     DISCOVERY_UI_RUNTIME_JSON, read lazily so collection needs no stack.
 *   - `*.staging.spec.ts`: a staging deployment with the seeded synthetic
 *     personas. Ids and signed-in sessions from AIVO_LJ_FIXTURES_JSON, built by
 *     `node scripts/ops/seed-staging-personas-lj.mjs --fixtures-out ...`.
 *
 * Each spec declares the fixture section it reads, so specs from different
 * workstreams never edit a shared fixture type.
 */
import { test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import type { BaselineStack, SeededUser } from "../../utils/baseline-stack/client";
import { seedLearner, seedPremiumPlan, seedTenant, seedUser } from "../../utils/baseline-stack/client";
import { readDiscoveryUiRuntime, sealSessionCookie, stackFromRuntime, type DiscoveryUiRuntime } from "../../discovery-ui/runtime";
import { visitWithSession } from "../../persona/fixtures";

export const LJ_ACCEPTANCE = process.env.AIVO_LJ_ACCEPTANCE === "1";
export const LJ_GATE_REASON =
  "LJ acceptance journey: set AIVO_LJ_ACCEPTANCE=1 once the owning lanes have landed (see the spec header)";

/** Call at the top of a describe block: skips every test in it unless the gate is open. */
export function ljGate(): void {
  test.skip(!LJ_ACCEPTANCE, LJ_GATE_REASON);
}

/* ------------------------- discovery stack harness ------------------------- */

let discovery: { runtime: DiscoveryUiRuntime; stack: BaselineStack } | null = null;

/** The FD-2 stack the launcher booted. Read on first use, never at collection. */
export function discoveryStack(): { runtime: DiscoveryUiRuntime; stack: BaselineStack } {
  if (!discovery) {
    const runtime = readDiscoveryUiRuntime();
    discovery = { runtime, stack: stackFromRuntime(runtime) };
  }
  return discovery;
}

export interface LjFamily {
  tenantId: string;
  learnerId: string;
  learnerName: string;
  parent: SeededUser;
  parentToken: string;
}

/** A synthetic family with one learner at `gradeLevel` on a Premium plan. */
export async function createLjFamily(label: string, gradeLevel: string): Promise<LjFamily> {
  const { stack } = discoveryStack();
  const tenantId = await seedTenant(stack, `lj-${label}`);
  const parent = await seedUser(stack, tenantId, "PARENT", `LJ ${label} Parent`);
  const learnerName = `LJ ${label} Learner`;
  const learnerId = await seedLearner(stack, tenantId, parent.id, learnerName, gradeLevel);
  await seedPremiumPlan(stack, learnerId, tenantId, parent.id);
  const parentToken = await stack.signJwt({ sub: parent.id, role: "PARENT", tenantId, email: parent.email });
  return { tenantId, learnerId, learnerName, parent, parentToken };
}

/** A browser context signed in as `user` through the web's own sealed session cookie. */
export async function principalContext(
  browser: Browser,
  user: SeededUser,
  role: string,
  tenantId: string,
  accessToken: string,
  options: Parameters<Browser["newContext"]>[0] = {},
): Promise<{ context: BrowserContext; page: Page; close: () => Promise<void> }> {
  const { runtime } = discoveryStack();
  const context = await browser.newContext({ baseURL: runtime.webUrl, ...options });
  await context.addCookies([{
    name: "aivo_session",
    value: sealSessionCookie(
      { userId: user.id, role: role.toLowerCase(), tenantId, email: user.email, accessToken },
      runtime.cookieSecret,
    ),
    url: runtime.webUrl,
    httpOnly: true,
    sameSite: "Lax",
  }]);
  const page = await context.newPage();
  return { context, page, close: () => context.close() };
}

/* ----------------------------- staging harness ----------------------------- */

type Session = Awaited<ReturnType<BrowserContext["storageState"]>>;

export interface LjFixtures {
  /** Playwright storage state per actor, from a real UI sign-in of a synthetic persona. */
  actors: Record<string, Session>;
  [section: string]: unknown;
}

function assertStagingHost(baseURL: string): void {
  const host = new URL(baseURL).hostname;
  if (!["staging.aivolearning.com", "localhost", "127.0.0.1", "[::1]"].includes(host)) {
    throw new Error("LJ persona journeys write data: they run only against the AIVO staging host or loopback");
  }
}

export function ljFixtures(baseURL: string): LjFixtures {
  assertStagingHost(baseURL);
  const raw = process.env.AIVO_LJ_FIXTURES_JSON;
  if (!raw) throw new Error("Missing AIVO_LJ_FIXTURES_JSON (node scripts/ops/seed-staging-personas-lj.mjs --fixtures-out ...)");
  return JSON.parse(raw) as LjFixtures;
}

/** One fixture section, typed by the spec that reads it. */
export function ljSection<T>(baseURL: string, key: string): T {
  const value = ljFixtures(baseURL)[key];
  if (value === undefined || value === null) throw new Error(`AIVO_LJ_FIXTURES_JSON has no "${key}" section`);
  return value as T;
}

export async function visitAsLj<T>(browser: Browser, baseURL: string, actor: string, run: (page: Page) => Promise<T>): Promise<T> {
  const session = ljFixtures(baseURL).actors?.[actor];
  if (!session?.cookies?.length) throw new Error(`AIVO_LJ_FIXTURES_JSON has no signed-in session for ${actor}`);
  return visitWithSession(browser, baseURL, actor, session, run);
}
