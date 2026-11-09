// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { EchoTeachingStudio } from "./index";
import { ECHO_TOPIC_MAP, generateEchoTeachingSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/echo";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
it.each(["aivo.speech.k.two-symbol-messages", "ccss.ela.k.sl.3", "asha.speech.k.vocabulary", "asha.speech.1.grammar", "ccss.ela.2.sl.2", "asha.school.prag.repair", "asha.school.narr.story", "aivo.speech.k.produce-k-g-f", "aivo.speech.5.vary-pitch-loudness", "aivo.speech.12.maintenance-plan"])("renders and guides %s through a fresh unscored turn", skillId => {
  const row = ECHO_TOPIC_MAP.find(r => r.skillId === skillId)!;
  const request = row.family === "echo-10" ? vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response()) : undefined;
  const segment = generateEchoTeachingSegment(row.kind!, row.spec!, { segmentId: "web" })!;
  const onDone = vi.fn();
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host);
  const props = { segment, interestSlug: "trains", largeText: true, reducedMotion: true, awaitingNext: false, onDone } as unknown as TeachingStudioProps;
  act(() => root.render(<EchoTeachingStudio {...props} />));
  const click = (selector: string) => act(() => { const node = host.querySelector(selector) as HTMLButtonElement; expect(node, selector).toBeTruthy(); node.click(); });
  const textButton = (text: string) => act(() => { const node = [...host.querySelectorAll("button")].find(b => b.textContent === text)!; expect(node).toBeTruthy(); node.click(); });
  expect(host.querySelector("[data-testid=echo-scene]")).toBeTruthy();
  const bridge = row.kind === "aac_board" ? "train map" : "train route";
  expect(host.textContent).toContain(bridge); textButton("plain"); expect(host.textContent).not.toContain(bridge);
  textButton("allSteps"); expect(host.textContent).toContain(segment.model.beats[1]!.caption); textButton("backToPlayer");
  click("[data-testid=echo-next]"); click("[data-testid=echo-next]");
  click("[data-testid=echo-choice-0]"); expect(onDone).not.toHaveBeenCalled();
  if (row.family === "echo-08") expect(host.textContent).toContain("visualOnly");
  if (row.family === "echo-09") expect(host.textContent).toContain("optionalVoice");
  if (row.family === "echo-10") expect(host.textContent).toContain("previewOnly");
  if (["echo-06", "echo-07", "echo-08", "echo-09", "echo-10"].includes(row.family!)) expect(host.querySelector("[data-testid=echo-response]")?.textContent).toContain(segment.model.guided.choices[0]!.label);
  click("[data-testid=echo-choice-1]"); click("[data-testid=echo-guided-next]");
  textButton("noItIsNot"); textButton("showWhy"); click("[data-testid=echo-next]");
  click("[data-testid=echo-choice-1]"); click("[data-testid=echo-guided-next]");
  expect(onDone).not.toHaveBeenCalled(); textButton("readyToPractice"); textButton("readyToPractice");
  expect(onDone).toHaveBeenCalledTimes(1); expect(onDone).toHaveBeenCalledWith();
  act(() => (host.querySelector("summary") as HTMLElement).click());
  textButton("typed"); expect(host.querySelector("textarea")).toBeTruthy();
  textButton("spoken"); expect(host.textContent).toContain("noRecording");
  textButton("practised"); expect(host.textContent).toContain("participation");
  expect(onDone).toHaveBeenCalledTimes(1);
  if (["echo-06", "echo-07", "echo-08", "echo-09", "echo-10"].includes(row.family!)) {
    textButton("watchAgain"); click("[data-testid=echo-next]"); click("[data-testid=echo-next]"); textButton("skipTogether");
    expect(host.textContent).toContain(segment.model.misconception.prompt);
    expect(onDone).toHaveBeenCalledTimes(1);
  }
  expect(request?.mock.calls.length ?? 0).toBe(0); request?.mockRestore();
  act(() => root.unmount()); host.remove();
});
