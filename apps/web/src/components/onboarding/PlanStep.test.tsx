// @vitest-environment jsdom
/**
 * h4 (P05 review) — the WEB plan station honours a typed SUBSCRIPTION_ACTIVE
 * that names THIS learner, like the mobile PlanStep does.
 *
 * Before: `continueFree` turned every Free failure into the generic
 * "We couldn't save your Free selection" error — including billing-svc's
 * typed answer that this very child is already covered by a live paid or
 * sponsored plan. A covered learner had no continuation on the web.
 *
 * The real signup client (lib/api/signupPlan.ts) runs against `fetch`
 * stubbed at the wire with the bodies billing-svc sends; only the
 * per-learner plan read (`getLearnerPlan`) is a module stub.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

const h = vi.hoisted(() => ({
  push: vi.fn(),
  getLearnerPlan: vi.fn(),
  activateAnswer: { status: 200, body: {} as unknown },
}));

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  const cache = new Map<string, (key: string, vals?: Record<string, unknown>) => string>();
  return {
    useLocale: () => "en",
    useTranslations: (ns: string) => {
      let t = cache.get(ns);
      if (!t) {
        t = (key: string, vals?: Record<string, unknown>) => {
          const raw = lookup(`${ns}.${key}`);
          if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
          return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
        };
        cache.set(ns, t);
      }
      return t;
    },
  };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: h.push }),
  useSearchParams: () => new URLSearchParams(`learnerId=${LEARNER}&name=Alex&plan=free`),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/api", () => ({ getLearnerPlan: (id: string) => h.getLearnerPlan(id) }));

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

const fetchMock = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
  const url = String(input);
  if (url.includes("/free/activate")) return respond(h.activateAnswer.status, h.activateAnswer.body);
  // The live catalog is not the subject here: the step falls back to PLAN_CATALOG.
  return respond(404, null);
});

let container: HTMLDivElement;
let root: Root;

async function flush() {
  for (let i = 0; i < 6; i++) await act(async () => { await Promise.resolve(); });
}

async function mount() {
  const { PlanStep } = await import("./PlanStep");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<PlanStep tenantId="t-1" />); });
  await flush();
}

async function clickButton(label: string) {
  const b = [...container.querySelectorAll("button")].find((el) => el.textContent?.trim() === label);
  if (!b) throw new Error(`no button "${label}" in: ${container.textContent}`);
  await act(async () => { (b as HTMLButtonElement).click(); });
  await flush();
}

const FREE_ERR = "We couldn’t save your Free selection — please try again.";

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  h.push.mockReset();
  h.getLearnerPlan.mockReset();
  try { window.sessionStorage.clear(); } catch { /* ignore */ }
});
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
});

describe("web PlanStep — Free answered 'already covered'", () => {
  it("a typed SUBSCRIPTION_ACTIVE naming THIS learner shows the plan-active continuation, not the Free error", async () => {
    h.activateAnswer = {
      status: 409,
      body: { error: "Learner is already covered by an active paid plan", code: "SUBSCRIPTION_ACTIVE", plan: "premium", status: "active", source: "assignment", learnerId: LEARNER },
    };
    await mount();
    await clickButton("Continue with Free");
    const activation = fetchMock.mock.calls.find(([u]) => String(u).includes("/free/activate"));
    expect(JSON.parse(String(activation![1]?.body))).toEqual({ tenantId: "t-1", learnerId: LEARNER });

    expect(container.querySelector('[data-testid="onboarding-plan-active"]')).not.toBeNull();
    expect(container.textContent).toContain("Your plan is already active");
    expect(container.textContent).toContain("Alex is covered by your existing plan");
    expect(container.textContent).not.toContain(FREE_ERR);
    // Free was never claimed.
    expect(container.textContent).not.toContain("You’re all set on Aivo Free");
    await clickButton("Continue to assessment");
    expect(h.push).toHaveBeenCalledWith(`/onboarding/assessment?learnerId=${LEARNER}&name=Alex`);
    expect(h.getLearnerPlan).not.toHaveBeenCalled();
  });

  it("a verdict naming ANOTHER learner is the honest Free error — never 'this child is covered'", async () => {
    h.activateAnswer = {
      status: 409,
      body: { error: "Learner is already covered", code: "SUBSCRIPTION_ACTIVE", plan: "pro", status: "active", source: "assignment", learnerId: OTHER },
    };
    await mount();
    await clickButton("Continue with Free");
    expect(container.querySelector('[data-testid="onboarding-plan-active"]')).toBeNull();
    expect(container.textContent).toContain(FREE_ERR);
  });

  it("SPONSORSHIP_ENDED naming THIS learner is the honest Free error — never 'covered', never 'all set on Free' (h4)", async () => {
    // billing-svc: an organization's ended sponsorship still governs this
    // learner, so Free was NOT activated and nothing covers them.
    h.activateAnswer = {
      status: 409,
      body: {
        error: "No active subscription covers this learner: the sponsor's contract has ended",
        code: "SPONSORSHIP_ENDED",
        plan: "enterprise",
        status: "expired",
        source: "tenant",
        sponsorshipType: "enterprise",
        learnerId: LEARNER,
      },
    };
    await mount();
    await clickButton("Continue with Free");
    expect(container.querySelector('[data-testid="onboarding-plan-active"]')).toBeNull();
    expect(container.textContent).not.toContain("You’re all set on Aivo Free");
    expect(container.textContent).toContain(FREE_ERR);
    expect(h.push).not.toHaveBeenCalled();
  });

  it("a TENANT-level verdict re-reads THIS learner's plan: live coverage continues, a lapsed plan is the Free error", async () => {
    h.activateAnswer = {
      status: 409,
      body: { error: "Tenant has an active subscription; cancel it to downgrade to Free", plan: "pro", status: "active" },
    };
    h.getLearnerPlan.mockResolvedValueOnce({ status: "success", data: { learnerId: LEARNER, planId: "pro", status: "trialing", source: "tenant" } });
    await mount();
    await clickButton("Continue with Free");
    expect(h.getLearnerPlan).toHaveBeenCalledWith(LEARNER);
    expect(container.querySelector('[data-testid="onboarding-plan-active"]')).not.toBeNull();

    act(() => root.unmount());
    container.remove();
    h.getLearnerPlan.mockResolvedValueOnce({ status: "success", data: { learnerId: LEARNER, planId: "pro", status: "canceled", source: "tenant" } });
    await mount();
    await clickButton("Continue with Free");
    expect(container.querySelector('[data-testid="onboarding-plan-active"]')).toBeNull();
    expect(container.textContent).toContain(FREE_ERR);
  });

  it("an ordinary success still records Free at $0", async () => {
    h.activateAnswer = { status: 200, body: { status: "activated", tenantId: "t-1", learnerId: LEARNER, plan: "free", amountCents: 0, requiresPaymentMethod: false } };
    await mount();
    await clickButton("Continue with Free");
    expect(container.textContent).toContain("You’re all set on Aivo Free");
    expect(container.querySelector('[data-testid="onboarding-plan-active"]')).toBeNull();
  });
});

describe("web PlanStep — catalog mismatch", () => {
  it("withholds paid prices and selection while leaving Free selectable", async () => {
    fetchMock.mockResolvedValueOnce(
      respond(200, {
        plans: [{ id: "free" }, { id: "pro", amountCents: 1 }, { id: "premium" }],
      }),
    );
    await mount();

    const radios = [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    expect(radios).toHaveLength(3);
    expect(radios.find((radio) => radio.textContent?.includes("Aivo Free"))?.disabled).toBe(false);
    expect(radios.find((radio) => radio.textContent?.includes("Aivo Pro"))?.disabled).toBe(true);
    expect(radios.find((radio) => radio.textContent?.includes("Aivo Premium"))?.disabled).toBe(true);
    expect(container.textContent).toContain("We couldn't confirm current prices");
    expect(container.textContent).not.toContain("$119.00");
    expect(container.textContent).not.toContain("$149.99");
  });
});
