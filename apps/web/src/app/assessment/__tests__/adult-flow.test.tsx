// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import InviteePage from "../[learnerId]/page";
import RequestPage from "../../assessment-request/[token]/page";

const { session, flags } = vi.hoisted(() => ({ session: vi.fn(), flags: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: session }));
vi.mock("@/server/services/tenant-flags", () => ({ resolveWebTenantFlags: flags }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error("redirect " + url); },
  notFound: () => { throw new Error("not found"); },
  usePathname: () => "/assessment/synthetic",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const adult = { role: "teacher", tenantId: "school-test", userId: "adult-test" };
const token = "a".repeat(43);
const invitee = () => InviteePage({
  params: Promise.resolve({ learnerId: "synthetic" }),
  searchParams: Promise.resolve({ name: "Sam" }),
});
const request = () => RequestPage({ params: Promise.resolve({ token }) });
const messagesFor = (locale: string) =>
  JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../../../messages", locale + ".json"), "utf8"));
const english = messagesFor("en");

function mount(node: React.ReactNode, locale = "en", messages = english) {
  return render(<NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">{node}</NextIntlClientProvider>);
}

const transport = vi.fn(async (input: string, init?: RequestInit) => {
  if (input === "/api/assessments/synthetic") {
    return Response.json({ status: "success", data: { id: "form", answers: {}, submitted: false } });
  }
  if (init?.method === "PATCH") return Response.json({ status: "success", data: { saved: true } });
  return Response.json({}, { status: 401 });
});

beforeEach(() => {
  session.mockResolvedValue(adult);
  flags.mockResolvedValue({ oneProductIep: true });
  vi.stubGlobal("fetch", transport);
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it.each([false, true])("keeps the instrument, provenance, save and exit when the switch is %s", async (enabled) => {
  flags.mockResolvedValue({ oneProductIep: enabled });
  const { container } = mount(await invitee());
  const copy = english.assessmentEcosystem;
  const first = (await screen.findAllByRole("button", { name: copy.instrument.knowledge.not_observed }))[0];
  expect(flags).toHaveBeenCalledWith(adult.tenantId);
  expect(!!container.querySelector('[data-assessment-flow="runner"]')).toBe(enabled);
  expect(!!screen.queryByTestId("lp-trigger")).toBe(enabled);
  expect(screen.getAllByRole("img", { name: english.brand.logoAlt })).toHaveLength(1);
  expect(screen.getByText(copy.roleRunner.provenance.teacher)).toBeTruthy();
  expect(screen.getByRole("link", { name: copy.roleRunner.saveExit }).getAttribute("href")).toBe("/teacher");
  // The runner replaces its answers with the loaded draft when the load
  // settles; click only after that, as a loaded CI runner can lag.
  await waitFor(() => expect(transport.mock.calls.some(([url]) => url === "/api/assessments/synthetic")).toBe(true));
  await act(async () => {
    await Promise.allSettled(transport.mock.results.map((r) => r.value));
  });
  fireEvent.click(first);
  expect(first.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: copy.roleRunner.saveContinue }));
  await waitFor(() => expect(transport.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true));
  const writes = transport.mock.calls.filter(([, init]) => init?.method === "PATCH");
  expect(writes).toHaveLength(1);
  expect(writes[0][0]).toMatch(/^\/api\/assessments\/synthetic\//);
  expect(String(writes[0][1]?.body)).toContain('"k":"not_observed"');
  expect(await screen.findByText(copy.roleRunner.autosaved)).toBeTruthy();
});

it.each([false, true])("keeps private invitation access and its current account when the switch is %s", async (enabled) => {
  flags.mockResolvedValue({ oneProductIep: enabled });
  const { container } = mount(await request());
  expect(!!container.querySelector('[data-assessment-flow="request"]')).toBe(enabled);
  expect(!!screen.queryByTestId("lp-trigger")).toBe(enabled);
  expect(screen.getAllByRole("img", { name: english.brand.logoAlt })).toHaveLength(enabled ? 1 : 2);
  expect(screen.getByRole("link", { name: "Back" }).getAttribute("href")).toBe("/teacher");
  expect(screen.getByRole("button", { name: "Open private request" })).toBeTruthy();
  expect(container.textContent).not.toContain(token);
  expect(transport.mock.calls.some(([url]) => String(url).includes(token))).toBe(false);
});

it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"])("offers a localized request with one logo and language choice in %s", async (locale) => {
  const messages = messagesFor(locale);
  mount(await request(), locale, messages);
  const panel = screen.getByRole("main");
  const copy = messages.assessmentEcosystem.adultFlow;
  expect(within(panel).getByRole("heading", { name: copy.invitation })).toBeTruthy();
  expect(within(panel).getByRole("button", { name: copy.open })).toBeTruthy();
  expect(screen.getAllByRole("img", { name: messages.brand.logoAlt })).toHaveLength(1);
  expect(screen.getByTestId("lp-trigger").getAttribute("aria-label")).toBeTruthy();
});

it("retains the neutral anonymous invitation and does not resolve tenant flags", async () => {
  session.mockResolvedValue(null);
  mount(await request());
  expect(flags).not.toHaveBeenCalled();
  expect(screen.queryByTestId("lp-trigger")).toBeNull();
  expect(screen.getByRole("button", { name: "Open private request" })).toBeTruthy();
});

it("checks role and link validity before consulting the flag", async () => {
  session.mockResolvedValue({ ...adult, role: "learner" });
  await expect(invitee()).rejects.toThrow("redirect /learner");
  await expect(RequestPage({ params: Promise.resolve({ token: "invalid" }) })).rejects.toThrow("not found");
  expect(flags).not.toHaveBeenCalled();
  expect(transport).not.toHaveBeenCalled();
});

it.each([false, true])("uses the same private inspection and account-switch return when the switch is %s", async (enabled) => {
  flags.mockResolvedValue({ oneProductIep: enabled });
  const post = vi.fn(async (url: string, init?: RequestInit) =>
    url === "/api/prelearner/command" && init?.method === "POST"
      ? Response.json({ status: "wrong_account" })
      : Response.json({}, { status: 401 }),
  );
  vi.stubGlobal("fetch", post);
  const { container } = mount(await request());
  const open = await screen.findByRole("button", { name: "Open private request" });
  await waitFor(() => expect(open.hasAttribute("disabled")).toBe(false));
  fireEvent.click(open);
  expect(await screen.findByRole("heading", { name: "Use the invited account" })).toBeTruthy();
  const inspected = post.mock.calls.filter(([url]) => url === "/api/prelearner/command");
  expect(inspected).toHaveLength(1);
  expect(inspected[0][1]).toMatchObject({ credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer" });
  expect(JSON.parse(String(inspected[0][1]?.body))).toEqual({ op: "inspectLink", args: [token] });
  expect(container.querySelector('input[name="preparationReturn"]')?.getAttribute("value")).toBe("/assessment-request/" + token);
  expect(container.textContent).not.toContain(token);
  expect(screen.queryByRole("button", { name: "Continue with my account" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back to message" }));
  expect(await screen.findByRole("button", { name: "Open private request" })).toBeTruthy();
});

it("preserves tenantless recovery and the learner view without entering the adult flow", async () => {
  session.mockResolvedValue({ ...adult, tenantId: "" });
  const recovery = mount(await request());
  expect(screen.getByRole("heading", { name: "Account access is unavailable" })).toBeTruthy();
  expect(screen.queryByTestId("lp-trigger")).toBeNull();
  recovery.unmount();
  session.mockResolvedValue({ ...adult, role: "learner" });
  mount(await request());
  expect(screen.queryByTestId("lp-trigger")).toBeNull();
  expect(flags).not.toHaveBeenCalled();
});
