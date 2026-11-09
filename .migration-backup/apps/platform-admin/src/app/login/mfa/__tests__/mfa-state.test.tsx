// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en.json";
import { MfaForm } from "../MfaForm";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
afterEach(() => vi.unstubAllGlobals());
it.each(["CHALLENGE_EXPIRED", "ROLE_NOT_AUTHORIZED"])("blocks verification after %s and retains Back", async code => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ code }) }));
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => root.render(<NextIntlClientProvider locale="en" messages={messages}><MfaForm /></NextIntlClientProvider>));
    const inputs = Array.from(container.querySelectorAll("input"));
    await act(async () => {
      inputs.forEach((input, i) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, String(i + 1));
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
    // OTP auto-submits when all six digits are entered.
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    const verify = Array.from(container.querySelectorAll("button")).find(b => b.textContent === messages.auth.mfa.verify);
    expect(verify?.disabled).toBe(true);
    expect(Array.from(container.querySelectorAll("button")).find(b => b.textContent?.includes(messages.auth.mfa.back))?.disabled).toBe(false);
  } finally { act(() => root.unmount()); }
});
