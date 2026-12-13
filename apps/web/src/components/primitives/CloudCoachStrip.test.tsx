// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CloudCoachStrip } from "./CloudCoachStrip";

afterEach(cleanup);

describe("Cloud Coach artwork", () => {
  const names = ["adult", "break", "hint", "icon", "listening", "pointing", "presenting", "quiet", "reading", "teen", "wave", "well-done"];
  const assets = resolve(process.cwd(), "public/assets/cloud-coach");
  const master = resolve(process.cwd(), "../../design/samples/2026-12-clean/cloud-coach");

  it("ships the complete approved drawing set", () => {
    expect(readdirSync(assets).filter((n) => n.endsWith(".svg")).sort()).toEqual(names.map((n) => n + ".svg"));
  });

  it.each(names)("keeps %s identical to the approved, static master", (pose) => {
    const file = pose + ".svg";
    const bytes = readFileSync(resolve(assets, file));
    expect(bytes).toEqual(readFileSync(resolve(master, file)));
    expect(bytes.length).toBeLessThan(pose === "icon" ? 4000 : 20000);
    expect(bytes.toString()).not.toMatch(/<(image|text|foreignObject|script|style|animate\w*|set)\b|href=|url\(/i);
  });
});

describe("Cloud Coach guidance", () => {
  it.each([
    [96, false, false, "hint"], [58, false, true, "teen"],
    [96, true, true, "quiet"], [48, true, true, "icon"],
  ] as const)("resolves %i px quiet=%s teen=%s to %s", (size, quiet, teen, pose) => {
    const { container } = render(<CloudCoachStrip subject="Math" message="Try a pair." pose="hint" size={size} quiet={quiet} teen={teen} />);
    const image = container.querySelector("img")!;
    expect(image.getAttribute("src")).toBe(`/assets/cloud-coach/${pose}.svg`);
    expect(image.alt).toBe("");
    expect(image.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("button")).toBeNull();
  });

  it("keeps help optional and preserves focus and the host's disabled state across updates", () => {
    const hint = vi.fn();
    const view = (message: string) => (
      <div dir="rtl">
        <CloudCoachStrip subject="الرياضيات" message={message} pose="pointing" help={{
          label: "مساعدة",
          controls: <><button type="button" onClick={hint}>تلميح</button><button type="button" disabled>مثال</button></>,
        }} />
      </div>
    );
    const { container, getByRole, rerender } = render(view("اختر مجموعة"));
    const button = getByRole("button", { name: "تلميح" });
    button.focus();
    fireEvent.click(button);
    rerender(view("جرّب طريقة أخرى"));
    expect(document.activeElement).toBe(button);
    expect(hint).toHaveBeenCalledTimes(1);
    expect(getByRole("group", { name: "مساعدة" }).querySelectorAll("button")).toHaveLength(2);
    expect(getByRole("button", { name: "مثال" }).hasAttribute("disabled")).toBe(true);
    expect(container.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe("جرّب طريقة أخرى");
  });
});
