// @vitest-environment jsdom
/**
 * AG1-7 (MI-07 interim): When the scratchpad action only prefills/opens chat
 * (rather than submitting a step answer), label it "Send to chat" instead of
 * "Turn in work". Also verify LessonShellClient wires `submitsAnswer` so only
 * ink/speak/intake steps advertise "Turn in work".
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import enMessages from "../../../../messages/en.json";
import { ScratchpadOverlay } from "./ScratchpadOverlay";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (ns?: string) => (key: string) => {
    const lookup = (obj: unknown, p: string): string | undefined => {
      let cur = obj as Record<string, unknown> | undefined;
      for (const seg of p.split(".")) {
        if (!cur || typeof cur !== "object") return undefined;
        cur = cur[seg] as Record<string, unknown> | undefined;
      }
      return typeof cur === "string" ? cur : undefined;
    };
    const full = ns ? `${ns}.${key}` : key;
    return lookup(enMessages, full) ?? full;
  },
}));

vi.mock("@aivo/learner-ui", () => ({
  CanvasInk: () => <div data-testid="mock-canvas-ink" />,
}));

vi.mock("@aivo/overlay-kit", () => ({
  useFocusTrap: () => React.useRef<HTMLDivElement | null>(null),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("AG1-7 ScratchpadOverlay honest turn-in label (MI-07 interim)", () => {
  it('labels the button "Send to chat" when submitsAnswer={false} and "Turn in work" when submitsAnswer={true}', () => {
    act(() => {
      root.render(
        <ScratchpadOverlay
          sessionId="s-chat"
          reducedMotion
          submitsAnswer={false}
          onTurnIn={vi.fn()}
          onClose={vi.fn()}
        />,
      );
    });
    const chatBtn = container.querySelector('[data-testid="scratchpad-turn-in-button"]');
    expect(chatBtn?.textContent?.trim()).toBe("Send to chat");

    act(() => {
      root.render(
        <ScratchpadOverlay
          sessionId="s-answer"
          reducedMotion
          submitsAnswer
          onTurnIn={vi.fn()}
          onClose={vi.fn()}
        />,
      );
    });
    const submitBtn = container.querySelector('[data-testid="scratchpad-turn-in-button"]');
    expect(submitBtn?.textContent?.trim()).toBe("Turn in work");
  });

  it("wires submitsAnswer in LessonShellClient and defines sendToChat/sentToChat in all 10 locales", () => {
    const shellSrc = readFileSync(path.resolve(__dirname, "./LessonShellClient.tsx"), "utf8");
    expect(shellSrc).toMatch(/submitsAnswer=\{\s*step\.kind === "ink" \|\| step\.kind === "speak" \|\| step\.kind === "intake"\s*\}/);

    const messagesDir = path.resolve(__dirname, "../../../../messages");
    for (const locale of ["en", "es", "fr", "de", "pt", "ar", "hi", "ja", "ko", "zh"]) {
      const json = JSON.parse(readFileSync(path.join(messagesDir, `${locale}.json`), "utf8"));
      const turnIn = json.learner.lesson.scratchpadTurnIn as Record<string, string>;
      expect(turnIn.sendToChat, `${locale}.scratchpadTurnIn.sendToChat`).toBeTruthy();
      expect(turnIn.sentToChat, `${locale}.scratchpadTurnIn.sentToChat`).toBeTruthy();
    }
  });
});
