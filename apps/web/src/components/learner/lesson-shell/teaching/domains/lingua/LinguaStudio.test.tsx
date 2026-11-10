// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { TeachingStudioProps } from "../../TeachingStudio";
import { LinguaTeachingStudio } from "./index";
import { cases, skillIds } from "./test-cases";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
it("covers every mapped row across all ten web studios", () => {
  expect(skillIds).toHaveLength(228); expect(new Set(skillIds).size).toBe(228);
  expect(cases).toHaveLength(228); expect(new Set(cases.map(c => c.spec.kind)).size).toBe(10);
});
it.each(cases)("renders and guides $kind without scoring or sending", ({ segment, spec }) => {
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
  if (spec.demo.display.mediation) {
    const mediation = spec.demo.display.mediation;
    expect(host.querySelector("[data-testid=lingua-mediation]")?.getAttribute("dir")).toBe("ltr");
    expect(host.textContent).toContain("Fictional authored source cards");
    expect(host.textContent).toContain(mediation.audience); expect(host.textContent).toContain(mediation.purpose);
    const cards = [...host.querySelectorAll("[data-testid=lingua-mediation-source]")];
    expect(cards).toHaveLength(mediation.cards.length);
    for (const [i, card] of mediation.cards.entries()) {
      expect(cards[i]?.getAttribute("lang")).toBe("es"); expect(cards[i]?.getAttribute("dir")).toBe("ltr");
      for (const text of [card.title, card.who, card.where, card.when, card.text]) expect(cards[i]?.textContent).toContain(text);
    }
    expect(host.querySelector("[data-testid=lingua-mediation-relay]")).toBeNull();
    expect(host.querySelector("textarea, input, audio, video")).toBeNull();
  }
  if (spec.demo.display.composer) {
    const composer = spec.demo.display.composer;
    expect(host.querySelector("[data-testid=lingua-composer-original]")?.textContent).toBe(composer.original);
    expect(host.querySelector("[data-testid=lingua-composer-original]")?.getAttribute("lang")).toBe("es");
    expect(host.querySelector("[data-testid=lingua-composer]")?.getAttribute("dir")).toBe("ltr");
    expect(host.textContent).toContain("Fictional authored model draft");
    expect(host.textContent).toContain("Form errors are intentional");
    for (const line of composer.plan) expect(host.textContent).toContain(line);
    for (const source of composer.sources) { expect(host.textContent).toContain(source.label); expect(host.textContent).toContain(source.excerpt); }
    expect(host.querySelector("[data-testid=lingua-composer-meaning]")).toBeNull();
    expect(host.querySelector("[data-testid=lingua-composer-form]")).toBeNull();
    expect(host.querySelector("textarea, input, audio, video")).toBeNull();
  }
  if (spec.demo.display.script) {
    const script = spec.demo.display.script;
    expect(host.querySelector("[data-testid=lingua-script]")?.getAttribute("dir")).toBe("ltr");
    expect(host.querySelector("[data-testid=lingua-script-text]")?.getAttribute("lang")).toBe("es");
    expect(host.querySelector("[data-testid=lingua-script-text]")?.textContent).toBe(script.text);
    expect(host.textContent).toContain("Handwriting is not assessed");
    expect(host.querySelector("[data-testid=lingua-script-convention]")?.textContent).toBe(script.convention);
    for (const [i, sample] of script.samples.entries()) {
      expect(host.querySelector(`[data-testid=lingua-script-word-${i}]`)?.textContent).toBe(sample.word);
      expect(host.querySelector(`[data-testid=lingua-script-word-${i}]`)?.getAttribute("lang")).toBe("es");
      expect(host.querySelector(`[data-testid=lingua-script-word-${i}] [data-testid=lingua-script-unit]`)?.textContent).toBe(sample.unit);
      expect(host.querySelector(`[data-testid=lingua-script-syllables-${i}]`)?.textContent ?? "").toBe(sample.syllables.join(" · "));
    }
    expect(host.querySelector("[data-testid=lingua-script-transcript]")?.textContent ?? "").toBe(script.transcript);
    expect([...host.querySelectorAll("[data-testid=lingua-script-dictionary] li")].map(n => n.textContent)).toEqual(script.dictionary);
    expect(host.querySelector("[data-testid=lingua-script-selected]")).toBeNull();
    expect(host.querySelector("audio, video, canvas")).toBeNull();
  }
  if (spec.demo.display.lexical) {
    const lexical = spec.demo.display.lexical;
    expect(host.querySelector("[data-testid=lingua-lexical]")).toBeTruthy();
    expect(host.querySelector("[data-testid=lingua-lexical-word]")?.getAttribute("lang")).toBe("es");
    expect(host.querySelector("[data-testid=lingua-lexical-word]")?.textContent).toBe(lexical.word);
    expect(host.querySelector("[data-testid=lingua-lexical-context]")?.textContent).toBe(lexical.context);
    expect(host.textContent).toContain(lexical.medium);
    for (const [i, referent] of lexical.referents.entries()) {
      const card = host.querySelector(`[data-testid=lingua-referent-${i}]`)!;
      expect(card.textContent).toContain(referent.meaning); expect(card.textContent).toContain(referent.description);
      expect(card.textContent).toContain(referent.category); expect(card.textContent).toContain(referent.quantity);
      expect(card.querySelector("[aria-hidden=true]")?.textContent).toContain(referent.glyph);
    }
    for (const evidence of lexical.evidence) expect([...host.querySelectorAll(`[lang=${evidence.language}]`)].some(node => node.textContent === evidence.span)).toBe(true);
    expect(!!host.querySelector("[data-testid=lingua-lexical-family]")).toBe(lexical.family.length > 0);
    expect(host.querySelector("[data-testid=lingua-lexical-selected]")).toBeNull();
    expect(host.querySelector("audio, video")).toBeNull();
  }
  if (spec.demo.display.form) {
    const form = spec.demo.display.form;
    expect(host.querySelector("[data-testid=lingua-form]")).toBeTruthy();
    expect(host.querySelector("[data-testid=lingua-form-context]")?.getAttribute("lang")).toBe("es");
    expect(host.querySelector("[data-testid=lingua-form-cue]")?.textContent).toBe(form.cue);
    expect(host.querySelector("[data-testid=lingua-form-link]")?.textContent).toBe(form.link);
    expect(host.querySelector("[data-testid=lingua-form-sentence]")).toBeNull();
  }
  if (spec.demo.display.entry) {
    const entry = spec.demo.display.entry;
    expect(host.querySelector("[data-testid=lingua-entry]")).toBeTruthy();
    expect(host.textContent).toContain(entry.target); expect(host.textContent).toContain(entry.instruction);
    expect(host.querySelector("[data-testid=lingua-comparison]")?.textContent).toBe(entry.comparison);
    expect(host.querySelector("[data-testid=lingua-practice]")?.textContent).toBe(entry.practice);
    for (const card of entry.cards) expect([...host.querySelectorAll(`[lang=${card.language}]`)].some(node => node.textContent === card.text)).toBe(true);
    expect([...host.querySelectorAll("h4")].some(node => node.textContent === "transcript")).toBe(false);
  }
  if (spec.demo.display.speech) {
    expect(host.querySelector("[data-testid=lingua-speech]")).toBeTruthy();
    expect(host.querySelector("[data-testid=lingua-stress]")?.textContent).toBe(spec.demo.display.speech.focus);
    button("syllables"); expect(host.querySelector("[data-testid=lingua-syllables]")).toBeTruthy();
    button("syllables"); expect(host.querySelector("[data-testid=lingua-syllables]")).toBeNull();
    expect(host.querySelector("textarea")?.getAttribute("aria-label")).toBe("typedEquivalent");
    button("practised"); expect(host.querySelector("[data-testid=lingua-participation]")?.textContent).toBe("participationNote");
    expect(host.textContent).toContain("accentNote"); expect(host.textContent).toContain("practiceOptions");
  }
  if (spec.demo.display.reading) {
    const reading = spec.demo.display.reading;
    expect(host.querySelector("[data-testid=lingua-reading]")).toBeTruthy();
    click("[data-testid=lingua-span-1]");
    expect(host.querySelector("[data-testid=lingua-selected-evidence]")?.textContent).toContain(reading.spans[0]!.label);
    click("[data-testid=lingua-span-1]");
    expect(host.querySelector("[data-testid=lingua-span-1]")?.getAttribute("aria-pressed")).toBe("false");
    if (reading.glosses.length) { button("showGlosses"); expect(host.querySelector("[data-testid=lingua-glosses]")).toBeTruthy(); expect(host.textContent).toContain(spec.demo.lines[0]!.text); button("hideGlosses"); expect(host.querySelector("[data-testid=lingua-glosses]")).toBeNull(); } else { expect([...host.querySelectorAll("button")].some(b => b.textContent === "showGlosses")).toBe(false); }
  }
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
  if (spec.demo.display.mediation) {
    const selected = segment.model.beats[1]!.state.display.mediation!;
    expect(host.querySelector("[data-testid=lingua-mediation-selected]")?.textContent).toBe(selected.selected);
    expect(host.querySelector("[data-testid=lingua-mediation-selected]")?.getAttribute("lang")).toBe(selected.selectedLanguage);
    for (const citation of selected.citations) expect(host.querySelector("[data-testid=lingua-mediation-evidence]")?.textContent).toContain(citation.text);
  }
  if (spec.demo.display.script) expect(host.querySelector("[data-testid=lingua-script-selected]")?.textContent).toBe(segment.model.beats[1]!.state.display.script!.selected);
  if (spec.demo.display.lexical) expect(host.querySelector("[data-testid=lingua-lexical-selected]")?.textContent).toContain(segment.model.beats[1]!.state.display.lexical!.selected!.meaning);
  if (spec.demo.display.form) {
    expect(host.querySelector("[data-testid=lingua-form-sentence]")?.textContent).toBe(segment.model.beats[1]!.state.display.form!.sentence);
    expect(host.querySelector("[data-testid=lingua-form-focus]")?.textContent).toBe(segment.model.beats[1]!.state.display.form!.focus);
  }
  if (spec.demo.interaction) expect(host.textContent).toContain(spec.demo.interaction.alternative.message);
  if (spec.demo.display.composer) {
    const meaning = segment.model.beats[1]!.state.display.composer!;
    expect(host.querySelector("[data-testid=lingua-composer-revised]")?.textContent).toBe(meaning.meaningDraft);
    expect(host.querySelector("[data-testid=lingua-composer-form]")).toBeNull();
    click("[data-testid=lingua-next]");
    const form = segment.model.beats[2]!.state.display.composer!;
    expect(host.textContent).toContain(segment.model.beats[2]!.caption);
    expect(host.querySelector("[data-testid=lingua-composer-final]")?.textContent).toBe(form.finalDraft);
    expect(host.querySelector("[data-testid=lingua-composer-final]")?.getAttribute("lang")).toBe("es");
    expect(host.querySelector("[data-testid=lingua-composer-correction]")?.textContent).toBe(`${form.formBefore} → ${form.formAfter}`);
    expect(host.textContent).toContain(form.formReason);
  }
  click("[data-testid=lingua-next]");
  if (spec.demo.display.composer) {
    click("[data-testid=lingua-choice-2]");
    expect(host.querySelector("[data-testid=lingua-choice-2]")?.getAttribute("lang")).toBe("es");
    expect(host.querySelector("[data-testid=lingua-response]")?.textContent).toContain(segment.model.guided.choices[2]!.state.display.composer!.effect);
    expect(onDone).not.toHaveBeenCalled();
  }
  click("[data-testid=lingua-choice-0]"); expect(onDone).not.toHaveBeenCalled();
  if (spec.demo.display.mediation) {
    expect(host.querySelector("[data-testid=lingua-choice-0]")?.getAttribute("lang")).toBe(segment.model.guided.choices[0]!.state.display.mediation!.selectedLanguage);
    expect(host.querySelector("[data-testid=lingua-choice-0]")?.getAttribute("dir")).toBe("ltr");
    expect(host.querySelector("[data-testid=lingua-mediation-selected]")?.textContent).toBe(segment.model.guided.choices[0]!.label);
  }
  if (spec.demo.display.script) expect(host.querySelector("[data-testid=lingua-choice-0]")?.getAttribute("lang")).toBe("es");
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

it("tracks the separate composer form beat and meaning choices without draft text in telemetry", () => {
  const { segment } = cases.find(c => c.spec.kind === "lingua_composer")!;
  const send = vi.fn(), host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host);
  const props = { segment, reducedMotion: true, onDone: vi.fn() } as unknown as TeachingStudioProps;
  act(() => root.render(<TeachingTelemetryProvider stepId="learn" onTeachingEvent={send}><LinguaTeachingStudio {...props} /></TeachingTelemetryProvider>));
  const click = (id: string) => act(() => { (host.querySelector(`[data-testid=${id}]`) as HTMLButtonElement).click(); });
  click("lingua-next"); click("lingua-next");
  expect(host.querySelector("[data-testid=lingua-composer-final]")).not.toBeNull();
  expect(send.mock.calls.filter(([event]) => event === "teaching_beat_viewed").map(([, , payload]) => payload.beat)).toEqual([0, 1, 2]);
  click("lingua-next"); click("lingua-choice-2"); click("lingua-choice-1");
  expect(send.mock.calls.filter(([event]) => event === "teaching_guided_attempt").map(([, , payload]) => payload.correct)).toEqual([false, true]);
  expect(JSON.stringify(send.mock.calls)).not.toContain(segment.model.beats[0]!.state.display.composer!.original);
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/answerText|learnerDraft|myDraft|mastery|score/);
  expect(host.querySelector("textarea, input")).toBeNull();
  act(() => root.unmount()); host.remove();
});

it("emits text-free mediation choice telemetry without sending source cards or relays", () => {
  const { segment } = cases.find(c => c.spec.kind === "lingua_mediation_bridge")!;
  const send = vi.fn(); const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host);
  const props = { segment, reducedMotion: true, onDone: vi.fn() } as unknown as TeachingStudioProps;
  act(() => root.render(<TeachingTelemetryProvider stepId="learn" onTeachingEvent={send}><LinguaTeachingStudio {...props} /></TeachingTelemetryProvider>));
  const click = (id: string) => act(() => (host.querySelector(`[data-testid=${id}]`) as HTMLButtonElement).click());
  click("lingua-next"); click("lingua-next"); click("lingua-choice-0"); click("lingua-choice-1");
  expect(send.mock.calls.filter(([event]) => event === "teaching_guided_attempt").map(([, , payload]) => payload.correct)).toEqual([false, true]);
  const payloads = JSON.stringify(send.mock.calls);
  for (const state of [segment.model.beats[0]!.state, segment.model.guided.state]) for (const card of state.display.mediation!.cards) expect(payloads).not.toContain(card.text);
  expect(payloads).not.toContain(segment.model.guided.choices[1]!.label);
  expect(payloads).not.toMatch(/answerText|learnerDraft|mastery|score/);
  expect(host.querySelector("textarea, input")).toBeNull();
  act(() => root.unmount()); host.remove();
});

it("keeps a self-attested practice tap out of guided and observed-speech telemetry", () => {
  const { segment } = cases.find(c => c.spec.kind === "lingua_speech_rehearsal")!;
  const send = vi.fn(); const onDone = vi.fn();
  const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host);
  const props = { segment, reducedMotion: true, onDone } as unknown as TeachingStudioProps;
  act(() => root.render(<TeachingTelemetryProvider stepId="learn" onTeachingEvent={send}><LinguaTeachingStudio {...props} /></TeachingTelemetryProvider>));
  const initial = send.mock.calls.length;
  const button = [...host.querySelectorAll("button")].find(b => b.textContent === "practised")!;
  act(() => button.click()); act(() => button.click());
  expect(button.disabled).toBe(true); expect(host.querySelectorAll("[data-testid=lingua-participation]")).toHaveLength(1);
  expect(send).toHaveBeenCalledTimes(initial); expect(onDone).not.toHaveBeenCalled();
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/observedSpeech|pronunciationScore/);
  act(() => root.unmount()); host.remove();
});

it("emits one unscored telemetry event per action and counts model and reteach beats separately", () => {
  const { segment } = cases.find(c => c.spec.kind === "lingua_register_roleplay")!;
  const send = vi.fn();
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host);
  const props = { segment, reducedMotion: true, onDone: vi.fn() } as unknown as TeachingStudioProps;
  const draw = () => root.render(<TeachingTelemetryProvider stepId="learn" onTeachingEvent={send}><LinguaTeachingStudio {...props} /></TeachingTelemetryProvider>);
  act(draw); act(draw);
  const click = (selector: string) => act(() => { (host.querySelector(selector) as HTMLButtonElement).click(); });
  const button = (label: string) => act(() => { [...host.querySelectorAll("button")].find(b => b.textContent === label)!.click(); });
  const events = (type: string) => send.mock.calls.filter(([event]) => event === type);
  expect(events("teaching_beat_viewed")).toHaveLength(1);
  click("[data-testid=lingua-next]");
  button("allSteps"); button("backToPlayer");
  expect(events("teaching_beat_viewed")).toHaveLength(2);
  click("[data-testid=lingua-next]");
  click("[data-testid=lingua-choice-0]"); click("[data-testid=lingua-choice-0]"); click("[data-testid=lingua-choice-1]");
  expect(events("teaching_guided_attempt").map(([, , payload]) => payload)).toEqual([
    { segmentId: segment.segmentId, taskId: segment.model.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
    { segmentId: segment.segmentId, taskId: segment.model.guided.id, pickedCount: 2, correct: false, hintIndex: 1 },
    { segmentId: segment.segmentId, taskId: segment.model.guided.id, pickedCount: 3, correct: true, hintIndex: 1 },
  ]);
  click("[data-testid=lingua-guided-next]"); button("noItIsNot"); button("showWhy");
  expect(events("teaching_misconception_answered")).toHaveLength(1);
  expect(events("teaching_misconception_answered")[0]![2].correct).toBe(true);
  expect(events("teaching_reteach_viewed")).toHaveLength(1);
  expect(events("teaching_beat_viewed").map(([, , payload]) => payload.beat)).toEqual([0, 1, 2]);
  click("[data-testid=lingua-next]");
  for (let i = 0; i < 101; i++) click("[data-testid=lingua-choice-0]");
  expect(events("teaching_guided_attempt")).toHaveLength(104);
  expect(events("teaching_guided_attempt").at(-1)![2].pickedCount).toBe(100);
  button("skipTogether");
  expect(events("teaching_skipped")).toEqual([["teaching_skipped", "learn", { segmentId: segment.segmentId, stage: "fresh" }]]);
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/score|mastery|answerText/);
  act(() => root.unmount()); host.remove();
});
