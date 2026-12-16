import { readFileSync } from "node:fs";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { renderServerMarkup } from "@/test-utils/render-server";
import { describe, expect, it, vi } from "vitest";
import { scopedClientMessages, type Messages } from "@/i18n/messages";

vi.mock("server-only", () => ({}));

vi.mock("next-intl/server", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const catalog = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "messages/de.json"), "utf8")) as Messages;
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async (namespace: string) =>
      createTranslator({
        locale: "de",
        messages: catalog,
        namespace,
        timeZone: "UTC",
        onError: (error) => {
          throw new Error(`Missing German page message in ${namespace}: ${error.message}`);
        },
      }),
  };
});

vi.mock("@/lib/auth/console", () => ({
  // A full-access operator: with AIVO_PLATFORM_CONTROL_PLANE_V2 on, each intel
  // page checks the operator's permissions and shows the restricted stage to
  // one without them (pipeline-render.test.tsx covers that refusal).
  requireConsole: async () => ({ role: "super", wireRole: "PLATFORM_ADMIN", permissions: ["*"], name: "Test operator", email: "operator@example.com", operatorId: "op-1" }),
  mayManage: () => true,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn() }),
}));

vi.mock("@/lib/platform-api/intel", () => {
  const result = (data: unknown) => ({ data, state: "empty", source: "test", readAt: "2025-01-01T00:00:00.000Z" });
  return {
    getIntelBaseModels: async () => result([]),
    getIntelCandidates: async () => result([]),
    getIntelLicenses: async () => result({ needsAttention: [], current: [] }),
    getIntelSourceCards: async () => result([]),
    getIntelSources: async () => result([]),
  };
});

vi.mock("../evals/registry-read", () => ({
  EVALUATION_REGISTRY_NOT_SERVED: "EVALUATION_REGISTRY_ENDPOINT_NOT_SERVED",
  getEvaluationRegistry: async () => ({
    data: { suites: [], holdoutSets: [], benchmarks: [], contaminationChecks: [] },
    state: "empty",
    source: "test",
    readAt: "2025-01-01T00:00:00.000Z",
  }),
}));

import IntelEvalsPage from "../evals/page";
import IntelLicensesPage from "../licenses/page";
import IntelSourcesPage from "../sources/page";

const catalog = JSON.parse(readFileSync(new URL("../../../../../messages/de.json", import.meta.url), "utf8")) as Messages;
const messages = scopedClientMessages(catalog, [
  "intel",
  "intelRights",
  "intelPages",
  "intelExecution",
  "intelRoles",
]) as ComponentProps<typeof NextIntlClientProvider>["messages"];
const renderPage = (children: ReactNode) =>
  renderServerMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={messages}>
      {children}
    </NextIntlClientProvider>,
  );

describe("Intel server page German copy", () => {
  it("renders the German evaluations heading", async () => {
    const html = await renderPage(await IntelEvalsPage());
    expect(html).toContain("Evaluierungen");
    expect(html).not.toContain("Base-model evaluation (registry) and derivative candidate qualification");
  });

  it("renders the German licenses heading", async () => {
    const html = await renderPage(await IntelLicensesPage());
    expect(html).toContain("Lizenzen");
    expect(html).not.toContain("Every source's rights grant");
  });

  it("renders the German sources heading", async () => {
    const html = await renderPage(await IntelSourcesPage());
    expect(html).toContain("Lehrplanquellen");
    expect(html).not.toContain("The verified authority registry behind curriculum sync");
  });
});
