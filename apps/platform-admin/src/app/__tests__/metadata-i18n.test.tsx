import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { createTranslator } from "next-intl";
import { loadMessages } from "@/i18n/messages";
import { generateMetadata } from "../layout";

vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));
vi.mock("next-intl/server", () => ({ getTranslations: async (namespace: string) => createTranslator({ locale: "de", messages: await loadMessages("de"), namespace }) }));

describe("localized document metadata", () => {
  it("localizes the administration title while retaining Aivo and noindex protections", async () => {
    const messages = await loadMessages("de") as typeof import("../../../messages/en.json");
    const metadata = await generateMetadata();
    expect(metadata.title).toBe(messages.platformB.metadata.title);
    expect(metadata.title).toContain("Aivo");
    expect(metadata.description).toBe(messages.shell.meta.description);
    expect(metadata.robots).toEqual({ index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } });
  });
});
