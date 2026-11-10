// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { LinguaTeachingStudio } from "./index";
import { LINGUA_SPECS, generateLinguaTeachingSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/lingua";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
it.each(Object.values(LINGUA_SPECS))("renders and guides $kind without scoring or sending", spec => {
  const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "web" })!;
  const onDone = vi.fn();
  const request = vi.spyOn(globalThis, "fetch");
  const host = document.createElement("div"); document.body.appendChild(host);
  let root = createRoot(host);
  const cursorKey = `lingua-test-${spec.kind}`;
  sessionStorage.removeItem(cursorKey);
  const props = { segment, interestSlug: "trains", largeText: true, reducedMotion: true, awaitingNext: false, cursorKey, onDone } as unknown as TeachingStudioProps;
  act(() => root.render(<LinguaTeachingStudio {...props} />));
  const click = (selector: string) => act(() => { const node = host.querySelector(selector) as HTMLButtonElement; expect(node, selector).toBeTruthy(); node.click(); });
  const button = (text: string) => act(() => { const node = [...host.querySelectorAll("button")].find(b => b.textContent === text)!; expect(node, text).toBeTruthy(); node.click(); });
  expect(host.querySelector("[data-testid=lingua-scene]")).toBeTruthy();
  expect(host.textContent).toContain(spec.demo.lines[0]!.text);
  if (spec.demo.interaction) {
    expect(host.querySelector("[data-testid=lingua-interaction]")?.textContent).toContain("Simulation only — nothing is sent or purchased.");
    expect(host.textContent).toContain(spec.demo.interaction.relationship);
    expect(host.textContent).toContain(spec.demo.interaction.selfKnowledge[0]!.value);
    expect(host.querySelector("[data-testid=lingua-repair]")?.textContent).toBe(segment.model.beats[0]!.state.display.interaction!.repair);
  }
  expect(host.textContent).toContain("simulation"); expect(host.textContent).toContain("unavailable");
  expect([...host.querySelectorAll("button")].some(b => b.textContent === "play")).toBe(false);
  button("plain"); expect(host.textContent).toContain(spec.demo.lines[0]!.text);
  button("allSteps"); expect(host.textContent).toContain(segment.model.beats[1]!.caption); button("backToPlayer");
  click("[data-testid=lingua-next]");
  act(() => root.unmount()); root = createRoot(host);
  act(() => root.render(<LinguaTeachingStudio {...props} />));
  expect(host.textContent).toContain(segment.model.beats[1]!.caption);
  if (spec.demo.interaction) expect(host.textContent).toContain(spec.demo.interaction.alternative.message);
  click("[data-testid=lingua-next]");
  click("[data-testid=lingua-choice-0]"); expect(onDone).not.toHaveBeenCalled();
  expect(host.querySelector("[data-testid=lingua-response]")?.textContent).toContain(segment.model.guided.choices[0]!.label);
  click("[data-testid=lingua-choice-1]"); click("[data-testid=lingua-guided-next]");
  button("noItIsNot"); button("showWhy"); click("[data-testid=lingua-next]");
  expect(host.textContent).toContain(spec.fresh.prompt);
  click("[data-testid=lingua-choice-1]"); click("[data-testid=lingua-guided-next]");
  expect(onDone).not.toHaveBeenCalled(); button("readyToPractice"); button("readyToPractice");
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith();
  expect(request).not.toHaveBeenCalled(); request.mockRestore();
  act(() => root.unmount()); host.remove(); sessionStorage.removeItem(cursorKey);
});
