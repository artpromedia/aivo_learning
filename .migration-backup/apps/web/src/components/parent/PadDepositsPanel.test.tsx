// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PAD_DEPOSIT_STATES,
  type PadRefundReceipt,
} from "@aivo/admin-contracts/pad-deposit";
import type { PadDeposit, Result } from "@/lib/contracts/types";
import messages from "../../../messages/en.json";
import { PadDepositsPanel } from "./PadDepositsPanel";
import styles from "./PadDepositsPanel.module.css";

const { get, refund, toast } = vi.hoisted(() => ({
  get: vi.fn(),
  refund: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("@/lib/api", () => ({
  getMyPadDeposits: get,
  refundPadDeposit: refund,
}));
vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast }),
}));
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const deposit = (state: PadDeposit["state"] = "held"): PadDeposit => ({
  id: "reservation-a",
  code: "RSV-A",
  maskedEmail: "a•••@example.com",
  color: "aivo-violet",
  colorName: "Aivo Violet",
  amountCents: 7500,
  currency: "USD",
  gateway: "stripe",
  status: "held",
  state,
  refundable: state === "held" || state === "refund_failed",
  refund: null,
  createdAt: "2026-10-31T00:00:00Z",
});
const success = (
  ...deposits: PadDeposit[]
): Result<{ deposits: PadDeposit[] }> => ({
  status: "success",
  data: { deposits },
});
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
const receipt: PadRefundReceipt = {
  reservationId: "reservation-a",
  refundId: "refund-a",
  state: "refunded",
  operationStatus: "succeeded",
  attempt: 1,
  amountCents: 7500,
  currency: "USD",
  providerRefundId: "re_a",
  failureReason: null,
  sandbox: true,
  requestedAt: "2026-10-31T00:00:00Z",
  confirmedAt: "2026-10-31T00:01:00Z",
};
let root: Root;
let host: HTMLDivElement;
async function render(actor = "actor-a") {
  await act(async () =>
    root.render(
      <NextIntlClientProvider
        locale="en"
        timeZone="UTC"
        messages={{
          parent: {
            settings: { padDeposits: messages.parent.settings.padDeposits },
          },
          common: { actions: messages.common.actions },
        }}
      >
        <PadDepositsPanel actorId={actor} tenantId="family" />
      </NextIntlClientProvider>,
    ),
  );
}
async function click(text: string) {
  const scope = document.querySelector('[role="dialog"]') ?? document;
  const button = Array.from(scope.querySelectorAll("button")).find(
    (b) => b.textContent === text,
  );
  expect(button, text).toBeDefined();
  await act(async () => button!.click());
}
beforeEach(() => {
  vi.resetAllMocks();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  get.mockResolvedValue(success(deposit()));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("Pad deposit refund truth", () => {
  it.each(PAD_DEPOSIT_STATES)("keeps %s distinct", async (state) => {
    get.mockResolvedValue(success(deposit(state)));
    await render();
    expect(
      host.querySelector("article")?.getAttribute("data-deposit-state"),
    ).toBe(state);
    expect(host.textContent).toContain(
      messages.parent.settings.padDeposits.status[state],
    );
    expect(host.textContent?.includes("Request refund")).toBe(
      state === "held" || state === "refund_failed",
    );
  });
  it("does not mistake an unreadable or malformed list for empty", async () => {
    get.mockResolvedValue({ status: "success", data: null });
    await render();
    expect(host.textContent).toContain("Deposit status unavailable");
    expect(host.textContent).not.toContain("No deposits yet");
  });
  it("waits for readback after refusal and retries the same reservation", async () => {
    const readback = deferred<Result<{ deposits: PadDeposit[] }>>();
    get
      .mockResolvedValueOnce(success(deposit()))
      .mockReturnValueOnce(readback.promise)
      .mockResolvedValue(success(deposit("refund_failed")));
    refund.mockResolvedValue({
      status: "error",
      error: { code: "REFUND_FAILED" },
    });
    await render();
    await click("Request refund");
    await click("Request refund");
    expect(refund).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain("provider refused");
    await click("Checking…");
    expect(refund).toHaveBeenCalledTimes(1);
    await act(async () => readback.resolve(success(deposit("refund_failed"))));
    await click("Request refund");
    expect(refund.mock.calls).toEqual([["reservation-a"], ["reservation-a"]]);
    expect(toast).not.toHaveBeenCalled();
  });
  it("does not offer another refund when uncertain readback fails", async () => {
    get
      .mockResolvedValueOnce(success(deposit()))
      .mockResolvedValue({ status: "error" });
    refund.mockRejectedValue(new Error("timeout"));
    await render();
    await click("Request refund");
    await click("Request refund");
    const button = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent === "Request refund",
    )!;
    expect(button.disabled).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });
  it("announces success only for a matching provider-confirmed receipt", async () => {
    refund.mockResolvedValue({
      status: "success",
      data: { refunded: true, receipt },
    });
    get
      .mockResolvedValueOnce(success(deposit()))
      .mockResolvedValue(success(deposit("refunded")));
    await render();
    await click("Request refund");
    await click("Request refund");
    expect(toast).toHaveBeenCalledWith(
      messages.parent.settings.padDeposits.refunded,
      { tone: "success" },
    );
    expect(
      host.querySelector("article")?.getAttribute("data-deposit-state"),
    ).toBe("refunded");
  });
  it("keeps a 202 pending and never announces a refund", async () => {
    refund.mockResolvedValue({
      status: "success",
      data: {
        refunded: false,
        receipt: {
          ...receipt,
          state: "refund_pending",
          operationStatus: "pending",
        },
      },
    });
    get
      .mockResolvedValueOnce(success(deposit()))
      .mockResolvedValue(success(deposit("refund_pending")));
    await render();
    await click("Request refund");
    await click("Request refund");
    expect(host.textContent).toContain(
      "Provider confirmation is still pending",
    );
    expect(toast).not.toHaveBeenCalled();
  });
  it("keeps token-based focus styling on panel and portal actions", async () => {
    await render();
    expect(
      host.querySelector("section")?.classList.contains(styles.controls),
    ).toBe(true);
    await click("Request refund");
    expect(
      document
        .querySelector('[role="dialog"]')
        ?.classList.contains(styles.controls),
    ).toBe(true);
  });
  it("rejects late GETs after an account switch", async () => {
    const old = deferred<Result<{ deposits: PadDeposit[] }>>();
    get.mockReturnValueOnce(old.promise).mockResolvedValue(success());
    await render();
    await render("actor-b");
    await act(async () => old.resolve(success(deposit())));
    expect(host.textContent).toContain("No deposits yet");
    expect(host.textContent).not.toContain("RSV-A");
  });
  it("rejects a late refund receipt after an account switch", async () => {
    const old = deferred<unknown>();
    refund.mockReturnValue(old.promise);
    await render();
    await click("Request refund");
    await click("Request refund");
    get.mockResolvedValue(success());
    await render("actor-b");
    await act(async () =>
      old.resolve({ status: "success", data: { refunded: true, receipt } }),
    );
    expect(toast).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain("RSV-A");
  });
});
