// @vitest-environment jsdom
/**
 * Probe 5: the web create-PIN page (/onboarding/create-pin), which no repo
 * test renders. Real page, real English catalog; stand-ins: next/navigation
 * and the two client API calls (their BFF route is exercised in probe 3).
 */
import * as React from "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/node_modules/react/index.js";
import { NextIntlClientProvider } from "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/node_modules/next-intl/dist/index.react-client.js";
import en from "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/messages/en.json";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { pushed } from "next/navigation";

const setPin = vi.fn();
const addProfile = vi.fn(async () => ({ status: "success" }));
vi.mock("@/lib/api", () => ({ setLearnerPin: (...a: unknown[]) => setPin(...a), addDeviceLearnerProfile: (...a: unknown[]) => (addProfile as any)(...a) }));
const copy = (en as any).onboarding.createPin;
const type = (digits: string) => { for (const d of digits) fireEvent.click(screen.getByRole("button", { name: d })); };
async function mount(search: string) {
  (globalThis as any).__probeSearch = search;
  const Page = (await import("@/app/onboarding/create-pin/page")).default;
  render(React.createElement(NextIntlClientProvider as any, { locale: "en", messages: en }, React.createElement(Page)));
}
beforeEach(() => { setPin.mockReset(); addProfile.mockClear(); pushed.length = 0; });
afterEach(() => cleanup());

it("create + confirm saves the PIN once for the learner in the URL, registers the device, links the gate with the same learner", async () => {
  setPin.mockResolvedValue({ status: "success", data: { saved: true } });
  await mount("learnerId=learner-7&name=Mila");
  expect(screen.getByRole("heading").textContent).toBe("Create a PIN for Mila");
  type("4821");
  expect(screen.getByRole("heading").textContent).toBe(copy.confirmTitle);
  expect(setPin).not.toHaveBeenCalled();
  type("4821");
  await waitFor(() => expect(screen.getByRole("heading").textContent).toContain("all set"));
  expect(setPin.mock.calls).toEqual([["learner-7", "4821"]]);
  expect(addProfile).toHaveBeenCalledWith("learner-7");
  const link = screen.getByRole("link") as HTMLAnchorElement;
  expect(link.getAttribute("href")).toBe("/onboarding/pin-gate?learnerId=learner-7&name=Mila");
  fireEvent.click(screen.getByRole("button", { name: copy.backToDashboard }));
  await waitFor(() => expect(pushed).toEqual(["/parent/home"]));
});

it("a mismatch saves nothing and starts over with the mismatch line", async () => {
  await mount("learnerId=learner-7&name=Mila");
  type("4821"); type("4822");
  await waitFor(() => expect(document.body.textContent).toContain(copy.mismatch));
  expect(setPin).not.toHaveBeenCalled();
  expect(screen.getByRole("heading").textContent).toBe("Create a PIN for Mila");
});

it("a failed save (the BFF's 503 PIN_SERVICE_UNAVAILABLE) shows the save error and never the done card", async () => {
  setPin.mockResolvedValue({ status: "error", error: { code: "PIN_SERVICE_UNAVAILABLE", message: "x" } });
  await mount("learnerId=learner-7&name=Mila");
  type("4821"); type("4821");
  await waitFor(() => expect(document.body.textContent).toContain(copy.saveError));
  expect(document.body.textContent).not.toContain("all set");
  expect(addProfile).not.toHaveBeenCalled();
});

it("opened without a learnerId: records what the page does", async () => {
  setPin.mockResolvedValue({ status: "error", error: { code: "NOT_FOUND", message: "Learner not found" } });
  await mount("");
  const heading = screen.getByRole("heading").textContent;
  type("4821"); type("4821");
  await waitFor(() => expect(setPin).toHaveBeenCalled());
  console.log("NO-LEARNER create-pin: heading=", JSON.stringify(heading), "setLearnerPin args=", JSON.stringify(setPin.mock.calls));
  await waitFor(() => expect(document.body.textContent).toContain(copy.saveError));
});

it("Spanish catalog, no name in the URL: records the heading on create-pin and the greeting on pin-gate", async () => {
  const es = (await import("/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/messages/es.json")).default;
  (globalThis as any).__probeSearch = "learnerId=learner-7";
  const Create = (await import("@/app/onboarding/create-pin/page")).default;
  render(React.createElement(NextIntlClientProvider as any, { locale: "es", messages: es }, React.createElement(Create)));
  const heading = screen.getByRole("heading").textContent;
  cleanup();
  vi.doMock("@/lib/auth/actions", () => ({ signInLearner: vi.fn() }));
  const Gate = (await import("@/app/onboarding/pin-gate/page")).default;
  render(React.createElement(NextIntlClientProvider as any, { locale: "es", messages: es }, React.createElement(Gate)));
  const greeting = Array.from(document.querySelectorAll("span")).map((s) => s.textContent).find((t) => t && t.includes("your child"));
  console.log("ES create-pin heading:", JSON.stringify(heading), "| ES pin-gate greeting:", JSON.stringify(greeting));
  expect(heading).toContain("your child");
});
