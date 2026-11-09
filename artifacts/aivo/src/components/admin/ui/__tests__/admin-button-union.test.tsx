/**
 * AdminButton action-union contract (redesign Phase 10): a visible
 * customer-admin action MUST carry a real outcome — a handler-less button
 * is a COMPILE error, and navigation without a destination cannot be
 * expressed. The @ts-expect-error lines ARE the test: if the union ever
 * loosens, tsc fails this file.
 */
import { describe, expect, it } from "vitest";
import { AdminButton, AdminButtonLink, type AdminButtonProps } from "../AdminButton";

describe("AdminButton inert-by-construction union", () => {
  it("accepts the three legal action shapes", () => {
    const withClick: AdminButtonProps = { children: "go", onClick: () => {} };
    const withSubmit: AdminButtonProps = { children: "save", type: "submit" };
    const withAction: AdminButtonProps = { children: "run", formAction: async () => {} };
    expect(withClick).toBeTruthy();
    expect(withSubmit).toBeTruthy();
    expect(withAction).toBeTruthy();
  });

  it("rejects a handler-less button at compile time", () => {
    // @ts-expect-error — no onClick, no submit, no formAction: inert affordances cannot be expressed
    const inert: AdminButtonProps = { children: "dead button" };
    expect(inert).toBeTruthy();
  });

  it("rejects a plain type=button with no handler", () => {
    // @ts-expect-error — type "button" requires onClick
    const inert: AdminButtonProps = { children: "dead", type: "button" };
    expect(inert).toBeTruthy();
  });

  it("AdminButtonLink requires an href", () => {
    // @ts-expect-error — navigation without a destination cannot be expressed
    const nowhere: Parameters<typeof AdminButtonLink>[0] = { children: "go" };
    expect(nowhere).toBeTruthy();
    const somewhere: Parameters<typeof AdminButtonLink>[0] = { children: "go", href: "/admin" };
    expect(somewhere.href).toBe("/admin");
  });

  it("components exist and are functions", () => {
    expect(typeof AdminButton).toBe("function");
    expect(typeof AdminButtonLink).toBe("function");
  });
});
