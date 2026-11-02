import { renderToStaticMarkup } from "react-dom/server";
import { WEB_VARS } from "@aivo/design-tokens";
import { describe, expect, it } from "vitest";
import { Button } from "./Button";

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter! + 0.05) / (darker! + 0.05);
}

describe("Button danger variant", () => {
  it("uses the danger-confirm token with white text at WCAG AA contrast", () => {
    const markup = renderToStaticMarkup(<Button variant="danger">Escalate</Button>);

    expect(markup).toContain("bg-[var(--admin-danger-confirm)]");
    expect(markup).toContain("text-white");
    expect(contrast("#FFFFFF", WEB_VARS["--admin-danger-confirm"]!)).toBeGreaterThanOrEqual(4.5);
  });
});
