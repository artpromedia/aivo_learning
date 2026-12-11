// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import type { PlaneNavigation } from "@/components/nav/control-plane-nav";
import en from "../../../../messages/en.json";
import { PlaneFrame } from "../PlaneFrame";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/platform/tenants/private-id",
}));

let root: Root;
let container: HTMLDivElement;
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  const navigation: PlaneNavigation = {
    groups: [{
      groupKey: "customers", label: "Customers", pillLabel: "Customers",
      items: [
        { navKey: "tenants", label: "Tenants", href: "/platform/tenants" },
        { navKey: "support", label: "Support", href: "/platform/support" },
      ],
    }],
    children: {},
    actions: [],
  };
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={en}>
        <PlaneFrame navigation={navigation} observedAt={Date.now()} stepUpUntil={0}
          language={null} sessionBand={null} env="production"
          operator={{ name: "Example", email: "example@example.com", role: "Care", initials: "E" }}>
          <p>Content</p>
        </PlaneFrame>
      </NextIntlClientProvider>
    );
  });
}

describe("control plane frame", () => {
  it("uses the approved mark, highlights the parent safely and lets operators change row density", async () => {
    await render();
    expect(container.querySelector('aside img')?.getAttribute("src")).toBe("/assets/aivo-logo-white-sm.png");
    expect(container.querySelector('aside a[aria-current="page"]')?.getAttribute("href")).toBe("/platform/tenants");
    expect(container.textContent).not.toContain("private-id");
    expect(container.querySelector('[data-env="production"]')).toBeTruthy();
    expect(container.querySelector('[role="timer"]')).toBeNull();
    const frame = container.querySelector('[data-control-plane="v2"]')!;
    const density = frame.querySelector("select")!;
    expect(frame.getAttribute("data-density")).toBe("compact");
    act(() => {
      density.value = "comfortable";
      density.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(frame.getAttribute("data-density")).toBe("comfortable");
  });
  it.each(["ctrlKey", "metaKey"])("keeps %s + K scoped, with unavailable record search explicit", async (modifier) => {
    await render();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", [modifier]: true }));
    });
    const dialog = container.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector('[role="combobox"]')).toBe(document.activeElement);
    expect(dialog.textContent).toContain(en.shell.controlPlane.noRecords);
    expect(dialog.textContent).not.toMatch(/impersonation|inviteOperator|generateKey/);
  });
});
