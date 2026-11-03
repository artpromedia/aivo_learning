import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { useTranslations } from "next-intl";
import { clientMessages, loadMessages, type Messages } from "@/i18n/messages";
import { ScopedClientMessages } from "@/i18n/ScopedClientMessages";
import PilotsLayout from "../layout";
import LearnersLayout from "../../learners/layout";

vi.mock("next-intl/server", () => ({ getLocale: async () => "de", getMessages: async () => loadMessages("de") }));

function Probe({ namespace }: { namespace: "pilots" | "learners" }) {
  const t = useTranslations(`platformB.${namespace}`);
  return <p>{namespace === "pilots" ? t("newPilot") : t("loadingAuditedProfile")}</p>;
}

describe("swept console message boundaries", () => {
  it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"] as const)("excludes console and new metadata copy from the global %s payload", async locale => {
    const payload = clientMessages(await loadMessages(locale));
    for (const namespace of ["pilots", "learners", "billing", "systemHealth", "featureFlags", "accessPage", "metadata"]) {
      expect(payload.platformB).not.toHaveProperty(namespace);
    }
    for (const namespace of ["pilots", "learners", "billing", "systemHealth", "featureFlags"]) {
      expect(payload.paA).not.toHaveProperty(namespace);
    }
    expect(payload.operatorLifecycle).not.toHaveProperty("page");
    expect(payload.shell).not.toHaveProperty("meta.title");
    expect(payload.shell).toHaveProperty("meta.description");
    expect(payload.platformB).toHaveProperty("common.charts");
    expect(payload.platformB).toHaveProperty("common.drawer");
  });

  it.each(["pilots", "learners"] as const)("delivers %s copy through its actual ancestor layout", async namespace => {
    const Layout = namespace === "pilots" ? PilotsLayout : LearnersLayout;
    const layout = Layout({ children: <Probe namespace={namespace} /> });
    const provider = await ScopedClientMessages(layout.props);
    const payload = provider.props.messages as Messages;
    expect(payload.platformB).toHaveProperty(namespace);
    expect(payload.platformB).not.toHaveProperty(namespace === "pilots" ? "learners" : "pilots");
    expect(payload.platformB).not.toHaveProperty("billing");
    const catalog = await loadMessages("de") as typeof import("../../../../../messages/en.json");
    expect(renderToStaticMarkup(provider)).toContain(namespace === "pilots" ? catalog.platformB.pilots.newPilot : catalog.platformB.learners.loadingAuditedProfile);
  });
});
