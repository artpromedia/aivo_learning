// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { P5_SCIENCE_SCENES } from "@aivo/content-pack/scenes";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { SCIENCE_GALLERY_FIXTURES } from "@aivo/content-pack/gallery";
import {
  correctSceneResponse,
  type SceneSpec,
  type TutorShellIdentity,
} from "@aivo/lesson-shell";
import { ScienceActivity } from "./index";

vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"),
  );
  return {
    useLocale: () => "en",
    useMessages: () => messages,
    NextIntlClientProvider: ({ children }: { children: React.ReactNode }) =>
      children,
    useTranslations:
      (namespace: string) =>
      (key: string, values?: Record<string, string | number>) => {
        let node: unknown = messages;
        for (const segment of `${namespace}.${key}`.split(".")) {
          node =
            node && typeof node === "object"
              ? (node as Record<string, unknown>)[segment]
              : undefined;
        }
        if (typeof node !== "string") return key;
        return node.replace(/\{(\w+)\}/g, (_match, name: string) =>
          String(values?.[name] ?? `{${name}}`),
        );
      },
  };
});

const tutor: TutorShellIdentity = {
  slug: "spark",
  name: "Spark",
  emoji: "✨",
  subject: "Science",
  color: "var(--color-action-primary)",
  tint: "var(--color-action-primary)",
  border: "var(--color-border-default)",
  promise: "Explore together",
  shell: "default",
};
const sound = { cue: vi.fn(), count: vi.fn(), note: vi.fn() };
let container: HTMLDivElement;
let root: Root;

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function mount(
  cardId: string,
  extras: Partial<React.ComponentProps<typeof ScienceActivity>> = {},
) {
  const entry = SCIENCE_GALLERY_FIXTURES.find(
    (fixture) => fixture.cardId === cardId,
  );
  if (!entry) throw new Error(`Missing fixture: ${cardId}`);
  const onSubmit = vi.fn(
    async (_response: { sceneResponse: SceneResponse }) => ({
      result: "correct" as const,
      feedback: "Server says correct",
    }),
  );
  act(() =>
    root.render(
      <ScienceActivity
        scene={entry.scene}
        tutor={tutor}
        awaitingNext={false}
        sound={sound}
        onSubmit={onSubmit}
        {...extras}
      />,
    ),
  );
  return { onSubmit };
}

function button(label: string) {
  const found = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes(label),
  );
  if (!found) throw new Error(`No button containing ${label}`);
  return found;
}

describe("ScienceActivity", () => {
  it.each(SCIENCE_GALLERY_FIXTURES.map(({ cardId }) => cardId))(
    "%s has a description and submits server-scored work",
    async (cardId) => {
      const { onSubmit } = mount(cardId);
      expect(
        container.querySelector('[aria-live="polite"]')?.textContent?.trim(),
      ).not.toBe("");
      if (cardId === "sci-genetics-codon") {
        expect(button("Check work").hasAttribute("disabled")).toBe(true);
        return;
      }
      act(() => button("Check work").click());
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ sceneResponse: expect.any(Object) }),
        expect.objectContaining({ hintsUsed: 0 }),
      );
    },
  );

  it("supports arrow-key selection as well as tap selection in the periodic grid", () => {
    mount("sci-periodic");
    const first =
      container.querySelector<HTMLButtonElement>('[data-element="1"]')!;
    act(() =>
      first.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      ),
    );
    expect(
      container
        .querySelector('[data-element="2"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    act(() =>
      container.querySelector<HTMLButtonElement>('[data-element="3"]')!.click(),
    );
    expect(
      container
        .querySelector('[data-element="3"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("names the scilab model figure from the catalog, not hard-coded English", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"));
    const figures = Object.values(messages.learningPatterns.science.figures as Record<string, string>);
    mount("sci-scilab");
    const figure = container.querySelector('[data-testid^="scilab-family-visual-"] svg[role="img"]');
    expect(figures).toContain(figure?.getAttribute("aria-label"));
  });

  it("uses learner-triggered steps when reduced motion is preferred", () => {
    mount("sci-scilab", { prefersReducedMotion: true });
    act(() => button("Run trial").click());
    expect(container.textContent).toContain("Trial notebook");
    expect(container.textContent).toContain("Trial 1");
    expect(
      container.querySelector('[data-prefers-reduced-motion="true"]'),
    ).toBeTruthy();
    expect(container.querySelector('[class*="animate-"]')).toBeNull();
    expect(container.querySelector('[class*="transition-"]')).toBeNull();
  });

  it.each(SCIENCE_GALLERY_FIXTURES.map(({ cardId }) => cardId))(
    "%s uses the localized PRE_SYMBOLIC cause-and-effect fallback",
    (cardId) => {
      mount(cardId, { presentationLevel: "PRE_SYMBOLIC" });
      expect(container.textContent).toContain(
        "These symbolic science patterns are not served for PRE_SYMBOLIC learners",
      );
      expect(
        container.querySelector('[data-science-activity="true"]'),
      ).not.toBeNull();
    },
  );

  it("submits learner-entered vector components instead of deriving them from authored forces", async () => {
    const { onSubmit } = mount("sci-vectors");
    act(() => button("Check work").click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      sceneResponse: { values: { netX: 0, netY: 0 } },
    });
  });

  it("converts a learner-entered 250 mL quantity to the canonical 0.25 L response", async () => {
    const stored = P5_SCIENCE_SCENES.find(
      (item) => item.sceneId === "p5-chemistry-stoichiometry-molarity",
    );
    if (!stored || stored.scienceActivity?.kind !== "stoich")
      throw new Error("Missing stoichiometry exemplar");
    const scene = {
      ...structuredClone(stored),
      scienceActivity: {
        ...stored.scienceActivity,
        start: { value: 250, unit: "mL", formula: "H2O" },
        targetUnit: "L",
      },
      answer: { kind: "range", target: 0.25, tolerance: 0.001 },
    } as unknown as SceneSpec;
    const onSubmit = vi.fn(
      async (_response: { sceneResponse: SceneResponse }) => ({
        result: "correct" as const,
        feedback: "Server says correct",
      }),
    );
    const clientScene = projectSceneForClient(scene);
    act(() =>
      root.render(
        <ScienceActivity
          scene={clientScene}
          tutor={tutor}
          awaitingNext={false}
          sound={sound}
          onSubmit={onSubmit}
        />,
      ),
    );

    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="Final quantity"]',
    );
    const unit = container.querySelector<HTMLSelectElement>(
      'select[aria-label="L Final unit"]',
    );
    expect(input).not.toBeNull();
    expect(unit).not.toBeNull();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(input, "250");
      input?.dispatchEvent(new Event("input", { bubbles: true }));
      unit!.value = "mL";
      unit!.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      button("Check work").click();
      await Promise.resolve();
      await Promise.resolve();
    });

    const response = onSubmit.mock.calls[0]?.[0].sceneResponse;
    expect(response).toEqual(correctSceneResponse(scene));
    expect(response?.value).toBe(0.25);
    expect(evaluateSceneAnswer(scene, response ?? {})).toBe("correct");
  });

  it("builds the codon response through DNA, mRNA, chart, and amino-acid picks", async () => {
    const scene = P5_SCIENCE_SCENES.find(
      (item) => item.sceneId === "p5-biology-codon-chain",
    )!;
    const onSubmit = vi.fn(
      async (_response: { sceneResponse: SceneResponse }) => ({
        result: "correct" as const,
        feedback: "Correct",
      }),
    );
    act(() =>
      root.render(
        <ScienceActivity
          scene={projectSceneForClient(scene)}
          tutor={tutor}
          awaitingNext={false}
          sound={sound}
          onSubmit={onSubmit}
        />,
      ),
    );

    for (const [index, base] of ["A", "U", "G", "A", "A", "A"].entries()) {
      act(() =>
        container
          .querySelector<HTMLButtonElement>(
            `[data-testid="mrna-${index}-${base}"]`,
          )!
          .click(),
      );
    }
    expect(container.textContent).toContain("mRNA: AUG AAA");
    expect(
      container.querySelector('[data-testid="science-description"]')
        ?.textContent,
    ).toContain("AUGAAA");
    expect(container.textContent).toContain("Methionine");
    expect(container.textContent).toContain("Lysine");
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="amino-0-Methionine"]')!
        .click();
      container
        .querySelector<HTMLButtonElement>('[data-testid="amino-1-Lysine"]')!
        .click();
    });
    await act(async () => {
      button("Check work").click();
      await Promise.resolve();
      await Promise.resolve();
    });
    const response = onSubmit.mock.calls[0]?.[0].sceneResponse;
    expect(response).toEqual(correctSceneResponse(scene));
    expect(evaluateSceneAnswer(scene, response ?? {})).toBe("correct");
  });
});
