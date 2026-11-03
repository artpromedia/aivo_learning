import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { scopedClientMessages } from "@/i18n/messages";
import de from "../../../../messages/de.json";
import { ScopedBanner } from "../StatStrip";
describe("globally scoped workspace banner", () => {
  it.each(["Betrieb", ""])("translates the scope and permission explanation for role %s", (roleLabel) => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(de, []) as AbstractIntlMessages}>
        <ScopedBanner roleLabel={roleLabel} color="#123456" />
      </NextIntlClientProvider>,
    );
    expect(html).toContain(de.platformOverview.scopedWorkspace.replace("{role}", roleLabel));
    expect(html).toContain(de.platformOverview.scopedPermissions);
    expect(html).not.toContain("Scoped workspace");
  });
});
