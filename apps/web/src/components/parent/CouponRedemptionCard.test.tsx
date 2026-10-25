// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const state = vi.hoisted(() => ({ locale: "es" }));

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const load = (locale: string) =>
    JSON.parse(nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", `${locale}.json`), "utf8")) as Record<string, unknown>;
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = `${ns ? `${ns}.` : ""}${key}`;
      const found = full.split(".").reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], load(state.locale));
      let s = typeof found === "string" ? found : full;
      if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
    useLocale: () => state.locale,
  };
});

const validateCoupon = vi.fn();
const redeemCoupon = vi.fn();
vi.mock("@/lib/api", () => ({
  validateCoupon: (code: string) => validateCoupon(code),
  redeemCoupon: (...args: unknown[]) => redeemCoupon(...args),
}));

const { CouponRedemptionCard } = await import("./CouponRedemptionCard");

let root: Root | null = null;
let host: HTMLElement;

async function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<CouponRedemptionCard tenantId="tenant-1" />);
  });
}

function typeCode(value: string) {
  const input = host.querySelector("input") as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function clickButton() {
  await act(async () => {
    (host.querySelector("button") as HTMLButtonElement).click();
  });
  await act(async () => {});
}

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  host?.remove();
  vi.clearAllMocks();
});

describe("CouponRedemptionCard i18n (F08)", () => {
  it("renders the card and an invalid-code reason in Spanish", async () => {
    state.locale = "es";
    validateCoupon.mockResolvedValue({ status: "success", data: { valid: false, reason: "expired" } });
    await mount();
    expect(host.textContent).toContain("¿Tienes un código piloto o promocional?");
    expect(host.querySelector("input")?.getAttribute("aria-label")).toBe("Código de cupón o piloto");
    await act(async () => typeCode("PILOT-ABC"));
    await clickButton();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Este código ha caducado.");
    expect(host.textContent).not.toContain("Have a pilot or promo code?");
  });

  it("asks for a code in Arabic when none was entered", async () => {
    state.locale = "ar";
    await mount();
    await clickButton();
    expect(validateCoupon).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("أدخل رمزًا أولًا.");
  });

  it("maps a customer_restricted redemption failure to the reserved-for-another-account copy", async () => {
    state.locale = "es";
    validateCoupon.mockResolvedValue({ status: "success", data: { valid: true, couponType: "DISCOUNT", discountPct: 20 } });
    redeemCoupon.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "forbidden", details: { reason: "customer_restricted" } } });
    await mount();
    await act(async () => typeCode("PROMO-20"));
    await clickButton();
    expect(host.textContent).toContain("20% de descuento en tu suscripción al pagar");
    await clickButton();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      "Este código está reservado para otra cuenta. Inicia sesión con el correo al que se envió el código.",
    );
  });
});
