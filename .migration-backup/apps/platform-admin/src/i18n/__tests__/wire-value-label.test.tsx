import { describe, expect, it } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages, useTranslations } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import deMessages from "../../../messages/de.json";
import { wireValueLabel } from "@/i18n/wire-value-label";

function Labels({ values }: { values: string[] }) {
  const common = useTranslations("platformB.common");
  return (
    <ul>
      {values.map((value) => (
        <li key={value}>{wireValueLabel(value, (key) => common(key as never))}</li>
      ))}
    </ul>
  );
}

function render(element: ReactNode) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale="de"
      timeZone="UTC"
      messages={deMessages as AbstractIntlMessages}
    >
      {element}
    </NextIntlClientProvider>,
  );
}

describe("wire-value labels", () => {
  it("localizes known statuses and uses the localized unavailable fallback", () => {
    const html = render(<Labels values={["active", "past_due", "unknown-wire-value"]} />);

    expect(html).toContain(deMessages.platformB.common.statuses.active);
    expect(html).toContain(deMessages.platformB.common.statuses.pastDue);
    expect(html).toContain(deMessages.platformB.common.unavailable);
    expect(html).not.toContain("active");
    expect(html).not.toContain("past_due");
    expect(html).not.toContain("unknown-wire-value");
  });

  it("uses an explicit localized unknown-state fallback for unmapped values", () => {
    const label = wireValueLabel("unknown-wire-value", (key) => {
      if (key === "unknownState") return "Unbekannter Zustand";
      return key;
    }, "unknownState");

    expect(label).toBe("Unbekannter Zustand");
    expect(label).not.toContain("unknown-wire-value");
  });
});
