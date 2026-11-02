// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { loadMessages } from "@/i18n/messages";
import { ProvisionWizard } from "../ProvisionWizard";

const api = vi.hoisted(() => ({ createPilot: vi.fn() }));
vi.mock("@/lib/platform-api", () => api);
vi.mock("@/components/auth/useStepUp", () => ({
  useStepUp: () => ({
    run: (_key: string, _label: string, operation: (stepUpToken?: string) => Promise<unknown>) => operation(),
    node: null,
  }),
}));

let messages: ComponentProps<typeof NextIntlClientProvider>["messages"];
let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(async () => {
  messages = (await loadMessages("en")) as ComponentProps<typeof NextIntlClientProvider>["messages"];
  vi.clearAllMocks();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function mount() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <ProvisionWizard canManage operator={{ name: "Operator", email: "operator@example.test", initials: "OP" }} />
      </NextIntlClientProvider>,
    );
  });
}

const button = (label: string) =>
  [...document.querySelectorAll("button")].find((element) => element.textContent?.trim() === label) as HTMLButtonElement;
const click = async (element: Element) =>
  act(async () => element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const fill = async (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

describe("provision wizard", () => {
  it("does not show a success result until the server confirms creation", async () => {
    let resolveRequest!: (value: unknown) => void;
    const request = new Promise((resolve) => { resolveRequest = resolve; });
    api.createPilot.mockReturnValue(request);
    await mount();

    expect(document.body.textContent).not.toContain("Organization provisioned");
    await click(button("Next"));
    await fill(document.querySelector('input[placeholder="Riverside USD"]')!, "Riverside USD");
    await fill(document.querySelector('input[placeholder="Jane Okafor"]')!, "Jane Okafor");
    await fill(document.querySelector('input[placeholder="admin@org.org"]')!, "admin@riverside.example");
    await click(button("Next"));
    await click(button("Next"));
    await click(button("Next"));
    await click(button("Confirm & provision"));

    expect(api.createPilot).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).not.toContain("Organization provisioned");
    expect(document.body.textContent).toContain("Provisioning…");

    await act(async () => {
      resolveRequest({
        status: "success",
        data: {
          district: { id: "district-1", name: "Riverside USD" },
          invite: { id: "invite-1", email: "admin@riverside.example" },
          pilot: { seatLimit: 250 },
        },
      });
      await request;
    });

    expect(document.body.textContent).toContain("Organization provisioned");
  });
});
