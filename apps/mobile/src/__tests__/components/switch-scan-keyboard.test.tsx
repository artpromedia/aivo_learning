import { switchScanKeyboardAction } from "../../components/switchScanKeyboard";
import fs from "node:fs";
import path from "node:path";

describe("web switch keyboard dispatch", () => {
  it.each(["Space", "Enter"])("selects with an unmodified %s on the scan surface", (code) => {
    expect(switchScanKeyboardAction({ code })).toBe("select");
  });
  it("advances explicitly but preserves Tab and Shift-Tab focus navigation", () => {
    expect(switchScanKeyboardAction({ code: "ArrowRight" })).toBe("next");
    expect(switchScanKeyboardAction({ code: "Tab" })).toBeNull();
    expect(switchScanKeyboardAction({ code: "Tab", shiftKey: true })).toBeNull();
  });
  it.each(["ctrlKey", "altKey", "metaKey", "shiftKey", "isComposing", "repeat", "defaultPrevented"])("preserves %s combinations", (flag) => {
    expect(switchScanKeyboardAction({ code: "Space", [flag]: true })).toBeNull();
  });
  it.each(["input", "textarea", "select", "button", "a", '[role="textbox"]', '[role="button"]', '[role="combobox"]', '[contenteditable="true"]'])("does not intercept %s or its descendants", (selector) => {
    const closest = jest.fn((query: string) => query.includes(selector.split("=")[0]) ? {} : null);
    for (const code of ["Space", "Enter", "ArrowRight", "Tab"]) {
      expect(switchScanKeyboardAction({ code, target: { closest } as unknown as EventTarget })).toBeNull();
      expect(switchScanKeyboardAction({ code, target: { parentElement: { closest } } as unknown as EventTarget })).toBeNull();
    }
  });
  it("the actual web-only provider routes events through the guard, with native AT actions retained", () => {
    const source = fs.readFileSync(path.resolve(__dirname, "../../components/SwitchScan.tsx"), "utf8");
    expect(source).toContain("switchScanKeyboardAction(e)");
    expect(source).toContain('Platform.OS !== "web"');
    expect(source).toContain("onAccessibilityTap");
    expect(source).toContain("accessibilityActions");
    expect(source).not.toContain('e.code === "Tab"');
  });
});
