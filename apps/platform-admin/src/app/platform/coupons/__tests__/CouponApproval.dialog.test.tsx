// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clientMessages } from "@/i18n/messages";
import en from "../../../../../messages/en.json";
import { CouponApproval, type CouponAttempt } from "../CouponApproval";

const labels = en.paA.coupons;
const operator = { name: "Finance desk", email: "", initials: "FD", role: "finance" as const, canReadAudit: false };
const bulk: CouponAttempt = { key: "test-batch-request", input: { couponType: "PROVISIONING", prefix: "TEST", count: 2 } };
const single: CouponAttempt = { key: "test-single-request", input: { couponType: "SUBSCRIPTION", code: "TRIAL", grantsDurationDays: 2 } };
let root: Root;

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function review(attempt: CouponAttempt, outcome: () => Promise<Response>) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Keep the real step-up exchange, UI and coupon transport. Only HTTP is simulated.
  const send = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ factor: "totp", challengeToken: "test-challenge" }))
    .mockResolvedValueOnce(Response.json({ token: "test-grant" }))
    .mockImplementationOnce(outcome);
  vi.stubGlobal("fetch", send);
  const onComplete = vi.fn();
  const onCancel = vi.fn();
  const onEdit = vi.fn();
  const dialog = document.body.appendChild(document.createElement("div"));
  dialog.setAttribute("role", "dialog");
  root = createRoot(dialog);
  await act(async () => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={clientMessages(en) as typeof en}>
        <CouponApproval attempt={attempt} operator={operator} onComplete={onComplete}
          onCancel={onCancel} onEdit={onEdit} />
      </NextIntlClientProvider>,
    );
  });
  const button = (label: string) => Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent?.trim() === label);
  async function verify(label: string) {
    await act(async () => button(label)!.click());
    await act(async () => button(en.auth.stepUp.totpButton)!.click());
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: { getData: () => "123456" } });
    await act(async () => { dialog.querySelector("input")!.dispatchEvent(paste); });
  }
  await verify(labels.verifyCreate);
  expect(send.mock.calls.map(([url]) => url)).toEqual([
    "/api/auth/step-up", "/api/auth/step-up",
    "/api/bff/billing/api/billing/admin/coupons" + ("count" in attempt.input ? "/bulk" : ""),
  ]);
  expect(new Headers(send.mock.calls[2]![1]?.headers).get("x-step-up-token")).toBe("test-grant");
  return { dialog, button, verify, send, onComplete, onCancel, onEdit };
}

describe("uncertain coupon writes", () => {
  it.each([
    ["a server error", async () => Response.json({}, { status: 503 })],
    ["a timeout", async () => Response.json({}, { status: 408 })],
    ["a lost response", async () => { throw new TypeError("offline"); }],
    ["an incomplete receipt", async () => Response.json({ ok: true, count: 2, codes: ["TEST-1"] })],
    ["a server error with a step-up marker", async () => Response.json({ code: "step_up_required" }, { status: 500 })],
  ] as const)("offers only the list after a bulk write with %s", async (_, outcome) => {
    const { dialog, button, send, onComplete, onCancel, onEdit } = await review(bulk, outcome);
    expect(button(labels.verifyAndRetry)).toBeUndefined();
    expect(button(labels.verifyCreate)).toBeUndefined();
    expect(dialog.querySelector('[role="alert"]')?.textContent).toBe(labels.bulkUnconfirmed);
    expect(dialog.querySelectorAll("button")).toHaveLength(1);
    expect(document.activeElement).toBe(button(labels.checkCodes));
    await act(async () => button(labels.checkCodes)!.click());
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onComplete).not.toHaveBeenCalled();
    expect(onEdit).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("keeps the same named code and request key on retry with fresh verification", async () => {
    const { button, verify, send, onComplete } = await review(single, async () => Response.json({}, { status: 503 }));
    expect(button(labels.verifyAndRetry)).toBeDefined();
    send.mockResolvedValueOnce(Response.json({ factor: "totp", challengeToken: "new-challenge" }))
      .mockResolvedValueOnce(Response.json({ token: "new-grant" }))
      .mockResolvedValueOnce(Response.json({ ok: true, code: "TRIAL", replayed: true }));
    await verify(labels.verifyAndRetry);
    expect(send).toHaveBeenCalledTimes(6);
    for (const index of [2, 5]) {
      const init = send.mock.calls[index]![1];
      expect(JSON.parse(String(init?.body))).toEqual(single.input);
      expect(new Headers(init?.headers).get("idempotency-key")).toBe(single.key);
    }
    expect(new Headers(send.mock.calls[5]![1]?.headers).get("x-step-up-token")).toBe("new-grant");
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ code: "TRIAL", replayed: true }));
  });

  it.each([{ error: "duplicate_code" }, { code: "duplicate_code" }])(
    "sends a duplicate on retry to the list without offering another write (%j)",
    async (conflict) => {
      const { dialog, button, verify, send, onComplete, onCancel, onEdit } =
        await review(single, async () => Response.json({}, { status: 503 }));
      send.mockResolvedValueOnce(Response.json({ factor: "totp", challengeToken: "new-challenge" }))
        .mockResolvedValueOnce(Response.json({ token: "new-grant" }))
        .mockResolvedValueOnce(Response.json(conflict, { status: 409 }));
      await verify(labels.verifyAndRetry);
      expect(new Headers(send.mock.calls[5]![1]?.headers).get("idempotency-key")).toBe(single.key);
      expect(dialog.querySelector('[role="alert"]')?.textContent).toBe(labels.codeUnconfirmed);
      expect(button(labels.verifyAndRetry)).toBeUndefined();
      expect(dialog.querySelectorAll("button")).toHaveLength(1);
      expect(document.activeElement).toBe(button(labels.checkCodes));
      await act(async () => button(labels.checkCodes)!.click());
      expect(onCancel).toHaveBeenCalledOnce();
      expect(onEdit).not.toHaveBeenCalled();
      expect(onComplete).not.toHaveBeenCalled();
      expect(send).toHaveBeenCalledTimes(6);
    },
  );

  it("keeps an initial duplicate editable when there was no uncertain write", async () => {
    const { button, onEdit } = await review(single, async () => Response.json({ error: "duplicate_code" }, { status: 409 }));
    expect(button(labels.checkCodes)).toBeUndefined();
    await act(async () => button(labels.goBack)!.click());
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it("makes no second write when verification finishes at the 24-hour replay boundary", async () => {
    const start = Date.now();
    const now = vi.spyOn(Date, "now").mockReturnValue(start);
    const { button, dialog, verify, send, onComplete } =
      await review(single, async () => Response.json({}, { status: 503 }));
    send.mockResolvedValueOnce(Response.json({ factor: "totp", challengeToken: "new-challenge" }))
      .mockImplementationOnce(async () => {
        now.mockReturnValue(start + 24 * 60 * 60 * 1000);
        return Response.json({ token: "new-grant" });
      });
    await verify(labels.verifyAndRetry);
    expect(send).toHaveBeenCalledTimes(5);
    expect(onComplete).not.toHaveBeenCalled();
    expect(button(labels.verifyAndRetry)).toBeUndefined();
    expect(dialog.querySelector('[role="alert"]')?.textContent).toBe(labels.codeUnconfirmed);
    expect(document.activeElement).toBe(button(labels.checkCodes));
  });

  it("ignores a grant from a cancelled challenge even after a replacement opens", async () => {
    const { button, verify, send, onComplete } =
      await review(single, async () => Response.json({}, { status: 503 }));
    let finish!: (response: Response) => void;
    const delayed = new Promise<Response>((resolve) => { finish = resolve; });
    send.mockResolvedValueOnce(Response.json({ factor: "totp", challengeToken: "cancelled" }))
      .mockReturnValueOnce(delayed);
    await verify(labels.verifyAndRetry);
    expect(send).toHaveBeenCalledTimes(5);
    await act(async () => button(en.auth.stepUp.cancel)!.click());
    await act(async () => button(labels.verifyAndRetry)!.click());
    await act(async () => finish(Response.json({ token: "late-grant" })));
    expect(send).toHaveBeenCalledTimes(5);
    expect(onComplete).not.toHaveBeenCalled();
    expect(button(en.auth.stepUp.totpButton)).toBeDefined();
  });

  it("still lets an operator verify again when billing refused the bulk request before writing", async () => {
    const { button, onComplete } = await review(bulk, async () => Response.json({ code: "step_up_required" }, { status: 401 }));
    expect(button(labels.verifyCreate)?.disabled).toBe(false);
    expect(onComplete).not.toHaveBeenCalled();
  });
});
