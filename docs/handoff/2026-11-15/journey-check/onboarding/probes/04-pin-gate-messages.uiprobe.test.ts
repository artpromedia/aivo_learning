// @vitest-environment jsdom
/**
 * Probe 4: the web parent-to-learner handoff gate (/onboarding/pin-gate).
 * signInLearner answers three distinct failures (apps/web/src/lib/auth/actions.ts:652,
 * 670/699 and 728: bad_pin, locked, unavailable). This renders the REAL page
 * with the REAL English catalog and records the line each failure shows.
 * Stand-ins: next/navigation (no router in jsdom) and the server action's result.
 * Run from apps/web: npx vitest run --config <dir>/vitest.ui.config.ts 04-pin-gate
 */
import * as React from "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/node_modules/react/index.js";
import { NextIntlClientProvider } from "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/node_modules/next-intl/dist/index.react-client.js";
import en from "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/messages/en.json";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const signIn = vi.fn();
vi.mock("@/lib/auth/actions", () => ({ signInLearner: (...a: unknown[]) => signIn(...a) }));
vi.mock("@/lib/api", () => ({ listLearnersForParent: vi.fn(async () => ({ status: "success", data: [] })), requestPinHelp: vi.fn() }));

afterEach(() => cleanup());

async function typePinAndRead(error: string) {
  (globalThis as any).__probeSearch = "learnerId=learner-1&name=Mila";
  signIn.mockReset();
  signIn.mockResolvedValue({ ok: false, error });
  const Page = (await import("@/app/onboarding/pin-gate/page")).default;
  render(React.createElement(NextIntlClientProvider as any, { locale: "en", messages: en }, React.createElement(Page)));
  for (const d of ["4", "8", "2", "1"]) fireEvent.click(screen.getByRole("button", { name: d }));
  await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
  const fd = signIn.mock.calls[0][0] as FormData;
  expect(fd.get("learnerId")).toBe("learner-1");
  expect(fd.get("pin")).toBe("4821");
  await waitFor(() => expect(document.querySelector(".text-red-600")).not.toBeNull());
  return document.querySelector(".text-red-600")!.textContent;
}

it("records the line shown for each signInLearner failure", async () => {
  const out: Record<string, string | null> = {};
  for (const e of ["bad_pin", "locked", "unavailable"]) { out[e] = await typePinAndRead(e); cleanup(); }
  console.log("PIN-GATE MESSAGES", JSON.stringify(out, null, 1));
  const wrongPin = (en as any).onboarding.pinGate.error;
  expect(out.bad_pin).toBe(wrongPin);
  // The defect: a locked gate and an unreachable PIN service both show the wrong-PIN line.
  expect(out.locked).toBe(wrongPin);
  expect(out.unavailable).toBe(wrongPin);
});
