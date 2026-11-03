import type { ComponentProps } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadMessages, scopedClientMessages } from "@/i18n/messages";
import { SourcesClient } from "../SourcesClient";

const messages = scopedClientMessages(await loadMessages("de"), ["intel", "intelRights", "intelRoles"]) as ComponentProps<
  typeof NextIntlClientProvider
>["messages"];

describe("Intel sources German rendering", () => {
  it("renders the translated truthful-empty copy without the English source", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="de" timeZone="UTC" messages={messages}>
        <SourcesClient initial={[]} readState="empty" reasonCode={null} intelRole="auditor" operatorName="Admin" cards={[]} />
      </NextIntlClientProvider>,
    );

    expect(html).toContain("Noch keine Quellen registriert");
    expect(html).not.toContain("No sources registered yet");
  });
});
