import { describe, expect, it } from "vitest";
import {
  ACTIVITY_TEMPLATES, ACTIVITY_TEMPLATES_V2, activityTemplateTag,
} from "@aivo/lesson-shell/client";
import { webRenderers, rendererFor, missingWebRenderers } from "./v2Renderers";

const planned = [...ACTIVITY_TEMPLATES, ...ACTIVITY_TEMPLATES_V2.filter(template => template.plannerEnabled)];

describe("web coverage of the planner catalogue", () => {
  it("has exactly the enabled and retained tags", () => {
    expect(missingWebRenderers(webRenderers)).toEqual([]);
    expect(Object.keys(webRenderers).sort()).toEqual(planned.map(activityTemplateTag).sort());
  });
  it.each(planned.map(template => [activityTemplateTag(template), template] as const))(
    "%s resolves to a renderer and its removal breaks coverage",
    (tag, template) => {
      expect(rendererFor(template)).toBeTruthy();
      const without = { ...webRenderers };
      delete without[tag];
      expect(missingWebRenderers(without)).toEqual([tag]);
    },
  );
  it("does not silently accept a disabled or unknown version", () => {
    for (const template of ACTIVITY_TEMPLATES_V2.filter(entry => !entry.plannerEnabled)) {
      expect(rendererFor(template)).toBeUndefined();
    }
    expect(rendererFor({ id: "look-back", version: 999 })).toBeUndefined();
  });
});
