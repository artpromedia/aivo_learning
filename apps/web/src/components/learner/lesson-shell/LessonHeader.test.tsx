// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LessonHeader } from "./LessonHeader";
import { tutorOrFallback } from "./identity";

afterEach(cleanup);

describe("official lesson identity", () => {
  for (const [locale, dir] of [["en", "ltr"], ["ar", "rtl"]] as const) {
    it.each([false, true])(`keeps the labelled asset in ${locale}, embedded=%s`, (embedded) => {
      const messages = JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"));
      const exit = vi.fn();
      const sound = vi.fn();
      const { container, getByRole, getByTestId, queryByTestId } = render(
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
          <div dir={dir}>
            <LessonHeader
              embedded={embedded}
              tutor={tutorOrFallback(null, "homework")}
              lessonTitle={null}
              stageIndex={2}
              minutesLeft={null}
              sessionState="saved"
              onExit={exit}
              onToggleSound={sound}
            />
          </div>
        </NextIntlClientProvider>,
      );

      const mark = getByRole("img", { name: messages.brand.logoAlt });
      expect(messages.brand.logoAlt).toMatch(/\bAivo\b/i);
      expect(mark.closest("header")).toBe(container.querySelector("header"));
      expect(mark.getAttribute("src")).toBe("/assets/aivo-logo-purple-sm.png");
      expect(mark.getAttribute("width")).toBe("640");
      expect(mark.getAttribute("height")).toBe("258");
      expect(createHash("sha256").update(readFileSync("public/assets/aivo-logo-purple-sm.png")).digest("hex"))
        .toBe("3b7eb36dc8e24deee1d8587ba08ca77f33d1480cb56b0b0f0a32b97f350f1ed5");
      fireEvent.click(getByRole("button", { name: messages.learner.lesson.a11y.soundToggle }));
      expect(sound).toHaveBeenCalledTimes(1);
      if (embedded) expect(queryByTestId("lesson-exit")).toBeNull();
      else {
        fireEvent.click(getByTestId("lesson-exit"));
        expect(exit).toHaveBeenCalledTimes(1);
      }
    });
  }
});
