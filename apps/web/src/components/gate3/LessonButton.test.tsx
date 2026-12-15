// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import LessonButton from "./LessonButton";
import familyMessages from "./familyMessages.json";

const previews: Record<keyof typeof familyMessages, string> = {
  en: "Preview",
  es: "Vista previa",
  fr: "Aperçu",
  de: "Vorschau",
  pt: "Prévia",
  ar: "معاينة",
  hi: "पूर्वावलोकन",
  zh: "预览",
  ja: "プレビュー",
  ko: "미리보기",
};

afterEach(cleanup);

describe("Public lesson preview", () => {
  it.each(Object.keys(familyMessages) as Array<keyof typeof familyMessages>)(
    "identifies the preview in %s before opening and throughout the English demo",
    (locale) => {
      const { marketing } = JSON.parse(
        readFileSync(resolve(__dirname, `../../../messages/${locale}.json`), "utf8"),
      );
      const preview = previews[locale];
      render(
        <NextIntlClientProvider locale={locale} messages={{ marketing }} timeZone="UTC">
          <LessonButton>{familyMessages[locale].demo}</LessonButton>
        </NextIntlClientProvider>,
      );
      const launch = screen.getByRole("button");
      expect(launch.textContent).toContain(preview);
      // Keep the existing action name while announcing the preview as its description.
      expect(screen.getByRole("button", { name: familyMessages[locale].demo, description: preview })).toBe(launch);
      // jsdom does not implement the native dialog's showModal().
      const dialog = screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement;
      dialog.showModal = () => { dialog.open = true; };
      fireEvent.click(launch);
      expect(screen.getByRole("dialog", { description: new RegExp(preview) })).toBe(dialog);
      expect(dialog.lang).toBe("en");
      expect(within(dialog).getByText(preview).lang).toBe(locale);
      fireEvent.click(within(dialog).getByRole("button", { name: "Adult view" }));
      expect(within(dialog).getByText(preview).lang).toBe(locale);
    },
  );
});
