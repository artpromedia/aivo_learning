// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PAD_DEPOSIT_STATES,
  type PadRefundReceipt,
} from "@aivo/admin-contracts/pad-deposit";
import {
  PadRefundDialog,
  PadStatusChip,
} from "@/app/platform/pad-waitlist/PadRefundDialog";
import { adaptPadRow } from "../pad-waitlist";
import type { PadWaitlistRowState } from "../types";
import messages from "../../../../messages/en.json";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
const wireRow = (status: PadWaitlistRowState = "held") => ({
  id: "reservation-a",
  reservationId: "reservation-a",
  maskedEmail: "a•••@example.com",
  live: true,
  country: "US",
  relationship: "parent",
  plan: "deposit",
  depositCents: 7500,
  color: "aivo-violet",
  colorName: "Violet",
  createdAt: "2026-10-31T00:00:00Z",
  status,
  refundable: status === "held" || status === "refund_failed",
  refund: status.startsWith("refund")
    ? {
        status: status === "refund_failed" ? "failed" : "pending",
        attempt: 2,
        requestedVia: "parent",
        requestedAt: "2026-10-31T00:01:00Z",
        confirmedAt: null,
        failureReason: status === "refund_failed" ? "provider_declined" : null,
      }
    : null,
});
const receipt: PadRefundReceipt = {
  reservationId: "reservation-a",
  refundId: "refund-a",
  state: "refunded",
  operationStatus: "succeeded",
  attempt: 2,
  amountCents: 7500,
  currency: "USD",
  providerRefundId: "re_a",
  failureReason: null,
  sandbox: true,
  requestedAt: "2026-10-31T00:00:00Z",
  confirmedAt: "2026-10-31T00:02:00Z",
};
let root: Root;
let host: HTMLDivElement;
let current: ReturnType<typeof wireRow>;
let transport: ReturnType<typeof vi.fn>;
let mutation: () => Promise<Response>;
let onChange: ReturnType<typeof vi.fn>;
let readResponse: (() => Promise<Response>) | undefined;
async function render(operatorId = "operator-a", canManage = true) {
  await act(async () =>
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
        <PadRefundDialog
          reservationId="reservation-a"
          operatorId={operatorId}
          canManage={canManage}
          onClose={vi.fn()}
          onChange={onChange}
        />
      </NextIntlClientProvider>,
    ),
  );
}
function button(text: string) {
  return Array.from(host.querySelectorAll("button")).find(
    (b) => b.textContent === text,
  );
}
async function click(text: string) {
  const b = button(text);
  expect(b, text).toBeDefined();
  await act(async () => b!.click());
}
async function reason(value = "Duplicate reservation requested by parent") {
  const field = host.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
beforeEach(() => {
  sessionStorage.clear();
  current = wireRow();
  onChange = vi.fn();
  readResponse = undefined;
  mutation = async () => json({ error: "unconfigured" }, 503);
  transport = vi.fn(async (_path: string, init?: RequestInit) =>
    init?.method === "POST"
      ? mutation()
      : readResponse
        ? readResponse()
        : json({ rows: [current] }),
  );
  vi.stubGlobal("fetch", transport);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const posts = () =>
  transport.mock.calls.filter(([, init]) => init?.method === "POST");

describe("operator Pad refund recovery through the shipping HTTP adapters", () => {
  it.each([...PAD_DEPOSIT_STATES, "subscribed" as const])(
    "renders %s without collapsing it",
    async (state) => {
      await act(async () =>
        root.render(
          <NextIntlClientProvider locale="en" messages={messages}>
            <PadStatusChip state={state} />
          </NextIntlClientProvider>,
        ),
      );
      expect(host.textContent).toBe(messages.padDeposits.status[state]);
      expect(
        adaptPadRow({ ...wireRow(state), refundable: true }).refundable,
      ).toBe(state === "held" || state === "refund_failed");
    },
  );
  it("treats an unrecognized state as unknown even when the server says refundable", () => {
    expect(
      adaptPadRow({ ...current, status: "future_state", refundable: true }),
    ).toMatchObject({ status: "unknown", refundable: false });
  });
  it("requires an explicit reason and never posts for a read-only operator", async () => {
    await render();
    expect(button("Request refund")?.disabled).toBe(true);
    await reason("ok");
    expect(button("Request refund")?.disabled).toBe(true);
    await reason();
    expect(button("Request refund")?.disabled).toBe(false);
    await render("operator-a", false);
    expect(button("Request refund")).toBeUndefined();
    expect(host.querySelector("textarea")).toBeNull();
    expect(posts()).toHaveLength(0);
  });
  it("prevents duplicate clicks and announces only a matching confirmed receipt", async () => {
    const pending = deferred<Response>();
    mutation = () => pending.promise;
    await render();
    await reason();
    await click("Request refund");
    expect(button("Checking…")?.disabled).toBe(true);
    await click("Checking…");
    expect(posts()).toHaveLength(1);
    current = wireRow("refunded");
    await act(async () =>
      pending.resolve(json({ ok: true, status: "refunded", receipt })),
    );
    expect(host.textContent).toContain(
      "The payment provider confirmed the deposit refund.",
    );
    expect(button("Request refund")).toBeUndefined();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it("uses the reconcile endpoint after 202, never another refund", async () => {
    mutation = async () => {
      current = wireRow("refund_pending");
      return json(
        {
          ok: false,
          status: "refund_pending",
          receipt: {
            ...receipt,
            state: "refund_pending",
            operationStatus: "pending",
            providerRefundId: null,
          },
        },
        202,
      );
    };
    await render();
    await reason();
    await click("Request refund");
    expect(host.textContent).toContain(
      messages.padDeposits.pendingConfirmation,
    );
    expect(host.textContent).not.toContain(messages.padDeposits.refunded);
    expect(button("Request refund")).toBeUndefined();
    mutation = async () => {
      current = wireRow("refunded");
      return json({ status: "refunded", receipt });
    };
    await click("Check refund status");
    expect(posts().map(([url]) => url)).toEqual([
      "/api/bff/admin/api/admin-svc/pad-waitlist/reservations/reservation-a/refund",
      "/api/bff/admin/api/admin-svc/pad-waitlist/reservations/reservation-a/reconcile",
    ]);
  });
  it("retains refusal details and the same reason on retry and reopen", async () => {
    mutation = async () => {
      current = wireRow("refund_failed");
      return json(
        {
          status: "refund_failed",
          receipt: {
            ...receipt,
            state: "refund_failed",
            operationStatus: "failed",
          },
        },
        502,
      );
    };
    await render();
    await reason();
    await click("Request refund");
    expect(host.textContent).toContain("provider_declined");
    expect(host.textContent).toContain("Attempt: 2");
    expect(host.textContent).toContain("Requested by: Parent");
    expect(host.textContent).toContain(messages.padDeposits.providerRefused);
    await act(async () => root.unmount());
    root = createRoot(host);
    await render();
    expect(host.querySelector("textarea")?.value).toBe(
      "Duplicate reservation requested by parent",
    );
    await click("Request refund");
    expect(posts()).toHaveLength(2);
    expect(posts()[0][1].body).toBe(posts()[1][1].body);
    expect(posts()[0][0]).toBe(posts()[1][0]);
  });
  it("reads back 504 uncertainty before offering another action", async () => {
    const readback = deferred<Response>();
    mutation = async () => {
      readResponse = () => readback.promise;
      return json({ status: "unknown", reread: true }, 504);
    };
    await render();
    await reason();
    await click("Request refund");
    expect(button("Request refund")).toBeUndefined();
    expect(host.textContent).toContain(messages.padDeposits.reconciling);
    await act(async () =>
      readback.resolve(json({ rows: [wireRow("refund_reconciling")] })),
    );
    expect(button("Check refund status")).toBeDefined();
    expect(posts()).toHaveLength(1);
    expect(host.querySelector("textarea")?.value).toBe(
      "Duplicate reservation requested by parent",
    );
  });
  it("blocks retries after failed readback and recovers by a read, not an automatic write", async () => {
    mutation = async () => {
      readResponse = async () => json({}, 503);
      throw new Error("offline");
    };
    await render();
    await reason();
    await click("Request refund");
    expect(button("Request refund")).toBeUndefined();
    expect(host.textContent).toContain(messages.padDeposits.unavailable);
    readResponse = undefined;
    await click("Refresh status");
    expect(button("Request refund")).toBeDefined();
    expect(posts()).toHaveLength(1);
  });
  it("never turns a malformed success into confirmed completion", async () => {
    mutation = async () =>
      json({
        status: "refunded",
        receipt: { ...receipt, reservationId: "someone-else" },
      });
    await render();
    await reason();
    await click("Request refund");
    expect(host.textContent).not.toContain(messages.padDeposits.refunded);
  });
  it("suppresses further writes after a server authorization denial", async () => {
    mutation = async () => json({ error: "forbidden" }, 403);
    await render();
    await reason();
    await click("Request refund");
    expect(host.textContent).toContain(messages.padDeposits.denied);
    expect(button("Request refund")).toBeUndefined();
    await click("Refresh status");
    expect(button("Request refund")).toBeUndefined();
    expect(posts()).toHaveLength(1);
  });
  it("ignores a late receipt when the operator account changes", async () => {
    const pending = deferred<Response>();
    mutation = () => pending.promise;
    await render();
    await reason();
    await click("Request refund");
    await render("operator-b");
    expect(host.querySelector("textarea")?.value).toBe("");
    await act(async () =>
      pending.resolve(json({ status: "refunded", receipt })),
    );
    expect(host.textContent).not.toContain(messages.padDeposits.refunded);
    expect(onChange).not.toHaveBeenCalled();
  });
});
