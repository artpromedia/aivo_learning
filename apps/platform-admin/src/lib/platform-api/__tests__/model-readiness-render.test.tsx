import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CapacityPosture } from "@/app/platform/model-readiness/CapacityPosture";
import { adaptModelReadiness } from "../model-readiness";

const render = (models: unknown[]) =>
  renderToStaticMarkup(<CapacityPosture rows={adaptModelReadiness({ models })} />);

describe("capacity posture rendering", () => {
  it("shows a signed ceiling and unknown learner availability without claiming availability", () => {
    const html = render([
      {
        modelId: "aivo-rerank",
        servable: true,
        reasonCodes: [],
        observed: null,
        ceiling: { name: "production-hold", maxStage: "canary" },
      },
    ]);

    expect(html).toContain("production-hold · max stage canary");
    expect(html).toContain("Unknown — capacity read model not published");
    expect(html).not.toMatch(/\bAvailable\b/);
  });

  it("shows held pools as blocked and publishes only unavailable action descriptions", () => {
    const html = render([
      {
        modelId: "aivo-educore",
        servable: false,
        reasonCodes: ["never-deployed", "serving-ceiling-active"],
        observed: null,
        ceiling: null,
      },
    ]);

    expect(html).toContain("Blocked (never-deployed, serving-ceiling-active)");
    for (const action of [
      "Dry-run plan",
      "Approved prewarm",
      "Bounded policy update",
      "Pause overflow",
      "Drain",
      "Rollback",
      "Emergency stop",
    ]) {
      expect(html).toContain(action);
    }
    expect(html).toContain("Unavailable — no server operation route yet");
    expect(html).toContain("docs/handoffs/capacity-recovery-dv-gaps.md (G2/G3)");
    expect(html).not.toMatch(/<(button|a|form)\b/i);
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/\b0\b/);
  });
});
