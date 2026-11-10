// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import enMessages from "../../../../messages/en.json";
import { CommandPalette } from "../CommandPalette";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let root: Root | null = null;
let container: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  push.mockReset();
});

async function render(onClose = vi.fn()) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={enMessages as AbstractIntlMessages}>
        <CommandPalette
          groups={[{ id: "ops", label: "Operations", items: [
            { label: "Jobs", href: "/platform/jobs" },
            { label: "Exports", href: "/platform/exports" },
            { label: "Seats", href: "/platform/seats" },
          ] } as never]}
          actions={[]}
          onClose={onClose}
        />
      </NextIntlClientProvider>,
    );
  });
  return onClose;
}

const input = () => container!.querySelector<HTMLInputElement>('input[role="combobox"]')!;
const key = async (k: string) => act(async () => {
  input().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
});
const active = () => document.getElementById(input().getAttribute("aria-activedescendant") ?? "")?.textContent;

describe("CommandPalette keyboard model (PD-06)", () => {
  it("exposes a combobox/listbox with the active option announced", async () => {
    await render();
    expect(input().getAttribute("aria-controls")).toBeTruthy();
    expect(container!.querySelectorAll('[role="option"]').length).toBe(3);
    expect(active()).toContain("Jobs");
  });

  it("moves with arrows, Home and End, and opens the active option on Enter", async () => {
    const onClose = await render();
    await key("ArrowDown");
    expect(active()).toContain("Exports");
    await key("End");
    expect(active()).toContain("Seats");
    await key("ArrowDown");
    expect(active()).toContain("Jobs");
    await key("Home");
    await key("ArrowUp");
    expect(active()).toContain("Seats");
    await key("Enter");
    expect(onClose).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/platform/seats");
  });
});
