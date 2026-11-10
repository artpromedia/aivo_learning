// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generatePixelSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel.js";
import { moduleContractModelSchema } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-module-model.js";
import { MODULE_FOCUSES } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/pixel-module-scenarios.js";
import { PixelStudio } from "./PixelStudio";
import { pixelTeachingDomain } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const messages = (await import("../../../../../../../messages/en.json")).default;
  return { useTranslations: (ns: string) => (key: string, values?: Record<string, unknown>) => {
    const value = (ns + "." + key).split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], messages);
    if (typeof value !== "string") throw new Error("Missing translation: " + key);
    return Object.entries(values ?? {}).reduce((s, [k, v]) => s.replaceAll("{" + k + "}", String(v)), value);
  } };
});
let root: Root | undefined, host: HTMLDivElement;
const q = (id: string) => host.querySelector<HTMLElement>('[data-testid="' + id + '"]');
const click = (id: string) => { expect(q(id), id).not.toBeNull(); act(() => q(id)!.click()); };
afterEach(() => { act(() => root?.unmount()); host?.remove(); });
describe("pixel module studio", () => {
  it.each(MODULE_FOCUSES)("%s renders bindings, returns and object state and completes an unscored guided flow", focus => {
    const segment = generatePixelSegment({ kind: "module_contract", focus, scenario: "garden-module", gradeBand: "68" }, { segmentId: "web-module-" + focus })!;
    const model = moduleContractModelSchema.parse(segment.model), onDone = vi.fn();
    expect(pixelTeachingDomain.kinds).toContain("module_contract");
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    act(() => root!.render(<PixelStudio segment={segment} tutor={getTutorShell("pixel")!} interestSlug={null} largeText={false} reducedMotion awaitingNext={false} onDone={onDone} />));
    expect(q("pixel-module-state")).not.toBeNull();
    expect(q("pixel-module-return")!.textContent).toBe("");
    expect(q("pixel-module-bindings")!.querySelectorAll("code")).toHaveLength(0);
    expect(q("pixel-module-interfaces")!.textContent).toContain("defined=false");
    for (let i = 1; i < model.beats.length; i++) {
      click("teaching-next");
      if (model.beats[i]!.state.derived.stack.length) expect(q("pixel-module-stack")!.textContent).toContain(model.beats[i]!.state.derived.stack[0]);
    }
    const final = model.beats.at(-1)!.state.derived;
    expect(q("pixel-module-return")!.textContent).toBe(final.returnLabel);
    expect(q("pixel-module-caller")!.textContent).toBe(JSON.stringify(final.snapshot.variables));
    expect(q("pixel-module-object")!.textContent).toBe(JSON.stringify(final.snapshot.object));
    expect(q("pixel-module-console")!.textContent).toBe(final.snapshot.console.join(", "));
    expect(q("pixel-module-error")!.textContent).toBe(final.snapshot.error ?? "");
    click("teaching-skip");
    expect(q("pixel-module-return")!.textContent).toBe("");
    expect(q("pixel-module-error")!.textContent).toBe("");
    expect(q("pixel-module-bindings")!.querySelectorAll("code")).toHaveLength(0);
    expect(q("teaching-guided-next")!.hasAttribute("disabled")).toBe(true);
    click("teaching-choice-" + (model.guided.correct + 1) % 3);
    expect(q("teaching-hint")!.textContent).toContain(model.guided.choices[(model.guided.correct + 1) % 3]!.feedback);
    click("teaching-choice-" + model.guided.correct);
    expect(q("teaching-guided-right")).not.toBeNull();
    click("teaching-guided-next"); click("teaching-claim-yes");
    expect(host.textContent).toContain(model.misconception.feedbackYes);
    click("teaching-reteach"); click("teaching-next"); click("teaching-your-turn");
    click("teaching-choice-" + model.misconception.fresh.correct); click("teaching-guided-next");
    expect(onDone).not.toHaveBeenCalled();
    click("teaching-done"); click("teaching-done");
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
