// @vitest-environment jsdom
/**
 * D06 — parent AIVO Pad deposits panel renders the canonical server state.
 *   • every state has its own label; only a provider-confirmed refund reads
 *     "Refunded", and unsettled/uncertain states carry an explanation;
 *   • the refund action follows `refundable` (held, or held after a declined
 *     refund, labelled "Try refund again");
 *   • a 202 answer says "requested", a 502 says "declined", a network failure
 *     says "couldn't confirm", and each re-reads the list.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import en from "../../../messages/en.json";
import { ToastProvider } from "@/components/primitives/Toast";
import { PadDepositsPanel } from "./PadDepositsPanel";
import { padRefundAnswer, padStatePresentation, PAD_STATE_PRESENTATION } from "./padDepositPresentation";
import { PAD_DEPOSIT_STATES } from "@aivo/admin-contracts/pad-deposit";

const deposit = (id: string, state: string, refundable = false) => ({
  id,
  code: `RSV-${id}`,
  maskedEmail: "ow•••@example.com",
  color: "aivo-violet",
  colorName: "AIVO Violet",
  amountCents: 10000,
  currency: "USD",
  gateway: "stripe",
  status: "held",
  state,
  refundable,
  refund: null,
  createdAt: "2026-10-01T00:00:00.000Z",
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type RefundReply = { ok: boolean; status: number; body: unknown } | "network";

async function renderPanel(deposits: unknown[], refundReply?: RefundReply) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/api/waitlist/reservations")) {
        return { ok: true, status: 200, json: async () => ({ status: "success", data: { deposits } }) } as unknown as Response;
      }
      if (url.includes("/refund")) {
        if (!refundReply || refundReply === "network") throw new TypeError("Failed to fetch");
        return { ok: refundReply.ok, status: refundReply.status, json: async () => refundReply.body } as unknown as Response;
      }
      throw new Error(`unexpected fetch ${url}`);
    }),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={en as unknown as AbstractIntlMessages}>
        <ToastProvider>
          <PadDepositsPanel />
        </ToastProvider>
      </NextIntlClientProvider>,
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return calls;
}

const text = () => document.body.textContent ?? "";
const pd = (en as unknown as { parent: { settings: { padDeposits: Record<string, any> } } }).parent.settings.padDeposits;

async function clickButton(label: string) {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
  expect(btn, `button ${label}`).toBeTruthy();
  await act(async () => {
    btn!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

describe("padDepositPresentation", () => {
  it("covers every canonical state with an English label", () => {
    for (const state of PAD_DEPOSIT_STATES) {
      const p = PAD_STATE_PRESENTATION[state];
      expect(pd.status[p.label], state).toBeTruthy();
      if (p.detail) expect(pd.detail[p.detail], state).toBeTruthy();
    }
    expect(padStatePresentation("something-new").label).toBe("unknown");
  });

  it("maps refund answers without ever inventing a refund", () => {
    expect(padRefundAnswer({ status: "success", data: { refunded: true } }).message).toBe("refunded");
    expect(padRefundAnswer({ status: "success", data: { refunded: false } }).message).toBe("refundRequested");
    expect(padRefundAnswer({ status: "error", error: { code: "REFUND_FAILED" } }).message).toBe("refundDeclined");
    expect(padRefundAnswer({ status: "error", error: { code: "PAYMENT_REFERENCE_MISSING" } }).message).toBe("refundNeedsSupport");
    expect(padRefundAnswer({ status: "error", error: { code: "NOT_REFUNDABLE" } }).message).toBe("refundStale");
    expect(padRefundAnswer({ status: "error", error: { code: "NETWORK" } }).message).toBe("refundUncertain");
    expect(padRefundAnswer({ status: "error", error: { code: "INTERNAL" } }).message).toBe("refundUncertain");
  });
});

describe("PadDepositsPanel", () => {
  it("renders each state distinctly and offers refunds only where the server allows", async () => {
    await renderPanel([
      deposit("a", "held", true),
      deposit("b", "refund_pending"),
      deposit("c", "refund_reconciling"),
      deposit("d", "refund_failed", true),
      deposit("e", "refunded"),
      deposit("f", "refund_unverified"),
      deposit("g", "mystery"),
    ]);
    for (const label of ["Held", "Refund pending", "Confirming refund", "Refund declined", "Refunded", "Refund being verified", "Status unavailable"]) {
      expect(text()).toContain(label);
    }
    expect(text()).toContain(pd.detail.refundFailed);
    expect(text()).toContain(pd.detail.refundUnverified);
    // Exactly one "Refunded" chip: the provider-confirmed one.
    const chips = [...document.querySelectorAll("span")].filter((s) => s.textContent === "Refunded");
    expect(chips).toHaveLength(1);
    const buttons = [...document.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(buttons.filter((b) => b === "Refund")).toHaveLength(1);
    expect(buttons.filter((b) => b === "Try refund again")).toHaveLength(1);
  });

  it("a 202 answer says the refund was requested, not refunded, and re-reads", async () => {
    const calls = await renderPanel([deposit("a", "held", true)], {
      ok: true,
      status: 202,
      body: { status: "success", data: { refunded: false, receipt: { state: "refund_pending" } } },
    });
    await clickButton("Refund");
    await clickButton(pd.confirmYes);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(text()).toContain(pd.refundRequested);
    expect(text()).not.toContain(pd.refunded);
    expect(calls.filter((c) => c.endsWith("/api/waitlist/reservations")).length).toBe(2);
  });

  it("a provider decline and a lost response are reported as what they are", async () => {
    await renderPanel([deposit("a", "held", true)], {
      ok: false,
      status: 502,
      body: { status: "error", error: { code: "REFUND_FAILED", message: "declined", ref: "AIVO-502-REFUND_FAILED" } },
    });
    await clickButton("Refund");
    await clickButton(pd.confirmYes);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(text()).toContain(pd.refundDeclined);
    act(() => root!.unmount());
    root = null;
    container?.remove();

    await renderPanel([deposit("a", "held", true)], "network");
    await clickButton("Refund");
    await clickButton(pd.confirmYes);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(text()).toContain(pd.refundUncertain);
  });
});
