import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { useTranslations } from "next-intl";
import { loadMessages } from "@/i18n/messages";
import { ScopedClientMessages } from "@/i18n/ScopedClientMessages";
import Layout from "../layout";
import SupportLayout from "../support-view-state/layout";

vi.mock("next-intl/server", () => ({ getLocale: async () => "de", getMessages: async () => loadMessages("de") }));
function Probe({ support = false }: { support?: boolean }) {
  const t = useTranslations();
  return <p>{support ? t("platformB.supportViewState.title") : t("platformB.impersonation.client.endSession")}<span>{String(t.has("platformB.impersonation.client.endSession"))}</span></p>;
}
describe("impersonation segment message boundaries", () => {
  it("delivers the impersonation client namespace through the actual segment layout", async () => {
    const layout = Layout({ children: <Probe /> });
    const provider = await ScopedClientMessages(layout.props);
    const html = renderToStaticMarkup(provider);
    const messages = await loadMessages("de") as typeof import("../../../../../messages/en.json");
    expect(html).toContain(messages.platformB.impersonation.client.endSession);
    expect(html).toContain("true");
  });
  it("retains support-view-state's own nested payload without inheriting impersonation copy", async () => {
    const child = SupportLayout({ children: <Probe support /> });
    const provider = await ScopedClientMessages(child.props);
    const parent = Layout({ children: provider });
    const html = renderToStaticMarkup(await ScopedClientMessages(parent.props));
    const messages = await loadMessages("de") as typeof import("../../../../../messages/en.json");
    expect(html).toContain(messages.platformB.supportViewState.title);
    expect(html).toContain("false");
    expect(html).not.toContain(messages.platformB.impersonation.client.endSession);
  });
});
