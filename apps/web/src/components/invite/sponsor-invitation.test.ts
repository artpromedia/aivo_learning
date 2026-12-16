import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createTranslator } from "next-intl";
import { expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";

it.each(SUPPORTED_LOCALES)("names the product, inviter and organization in the %s sponsor invitation", (locale) => {
  const { team } = JSON.parse(readFileSync(resolve(__dirname, "../../../messages", locale + ".json"), "utf8"));
  const t = createTranslator({
    locale,
    messages: { team },
    onError: (error) => {
      throw error;
    },
  });
  const text = t("team.accept.blurb.sponsor_admin", { inviter: "Casey", learner: "Sample Foundation" });
  expect(text).toContain("Aivo Learning");
  expect(text).toContain("Casey");
  expect(text).toContain("Sample Foundation");
});
