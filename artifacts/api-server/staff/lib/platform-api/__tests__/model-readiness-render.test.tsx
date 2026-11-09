import { describe, expect, it, vi } from "vitest";
import { createTranslator } from "next-intl";
import enMessages from "../../../../messages/en.json";
import deMessages from "../../../../messages/de.json";
import { renderToStaticMarkup } from "react-dom/server";
import { CapacityPosture } from "@/app/platform/model-readiness/CapacityPosture";
import { adaptModelReadiness } from "../model-readiness";

const locale = vi.hoisted(() => ({ current: "en" }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => createTranslator({ locale: locale.current, messages: locale.current === "de" ? deMessages : enMessages, namespace }),
}));

const render = async (models: unknown[], language = "en") => {
  locale.current = language;
  return renderToStaticMarkup(await CapacityPosture({ rows: adaptModelReadiness({ models }) }));
};

describe("capacity posture rendering", () => {
  it("shows a signed ceiling and unknown learner availability without claiming availability", async () => {
    const html = await render([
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

  it("shows held pools as blocked and publishes only unavailable action descriptions", async () => {
    const html = await render([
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
  it("translates empty and held capacity surfaces on the server in German", async () => {
    const empty = await render([], "de");
    expect(empty).toContain(deMessages.platformB.modelReadiness.capacity.title);
    expect(empty).toContain(deMessages.platformB.modelReadiness.capacity.unavailable);
    expect(empty).not.toContain("Unknown — not published");
    const held = await render([{ modelId: "raw-model", servable: false, reasonCodes: ["not-ready"], observed: null, ceiling: null }], "de");
    expect(held).toContain(deMessages.platformB.modelReadiness.capacity.blocked);
    expect(held).toContain(deMessages.platformB.modelReadiness.capacity.none);
    expect(held).toContain("not-ready");
  });
});
