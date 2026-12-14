// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../../messages/en.json";
import { CommandPalette } from "../CommandPalette";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const id = "11111111-1111-4111-8111-111111111111";
const href = "/platform/tenants?record=" + id;
const source = {
  state: "ok",
  source: "admin-svc.tenants",
  readAt: new Date().toISOString(),
  sourceAsOf: null,
  reasonCode: null,
  missingSources: [],
};
const hit = { ref: id, href, label: "Private label" };
let root: Root;
let host: HTMLDivElement;
const send = vi.fn();
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function render(kinds?: readonly ("case" | "tenant")[]) {
  vi.stubGlobal("fetch", send);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={en}>
        <CommandPalette
          groups={[{ label: "Customers", items: [{ label: "Tenants", href: "/platform/tenants" }] } as never]}
          actions={[]}
          onClose={vi.fn()}
          recordNotice="Unavailable"
          recordKinds={kinds}
        />
      </NextIntlClientProvider>,
    );
  });
  const input = host.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Lakeview");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("explicit owner-authorized record search", () => {
  it.each([{ kinds: undefined }, { kinds: ["case"] as const }])(
    "does not probe when no destination is authorized",
    async ({ kinds }) => {
      await render(kinds);
      expect(send).not.toHaveBeenCalled();
      expect(host.querySelector("button")).toBeNull();
      expect(host.textContent).toContain("Unavailable");
    },
  );
  it("posts only on command, validates and opens only the exact neutral record link", async () => {
    await render(["case", "tenant"]);
    expect(send).not.toHaveBeenCalled();
    send.mockResolvedValueOnce(
      Response.json({ groups: [{ kind: "tenant", result: { ...source, data: [hit] } }], nextCursor: null }),
    );
    await act(async () => {
      host.querySelector("button")!.click();
    });
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0]!;
    expect(url).toBe("/api/bff/admin/api/staff/v1/search");
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body)).toEqual({ q: "Lakeview", kinds: ["tenant"], limit: 15 });
    expect(host.textContent).not.toContain(hit.label);
    expect(host.textContent).toContain(id);
    await act(async () => {
      host.querySelector<HTMLElement>('[role="option"]')!.click();
    });
    expect(push).toHaveBeenCalledWith(href);
  });
  it("drops mismatched destinations and never retries against legacy search", async () => {
    await render(["tenant"]);
    send.mockResolvedValueOnce(
      Response.json({
        groups: [
          {
            kind: "tenant",
            result: { ...source, data: [{ ...hit, href: "/platform/support?record=" + id }] },
          },
        ],
        nextCursor: null,
      }),
    );
    await act(async () => {
      host.querySelector("button")!.click();
    });
    expect(host.querySelector('[role="option"]')).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
    expect(host.textContent).not.toContain(id);
    expect(push).not.toHaveBeenCalled();
  });
});
