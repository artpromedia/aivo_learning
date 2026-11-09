// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { scopedClientMessages } from "@/i18n/messages";
import { PrivacyJobsClient } from "../PrivacyJobsClient";
import deMessages from "../../../../../../messages/de.json";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const mocks = vi.hoisted(() => ({ catalog: vi.fn(), policies: vi.fn() }));
vi.mock("@/components/auth/useStepUp", () => ({ useStepUp: () => ({ run: vi.fn(), node: null }) }));
vi.mock("@/lib/platform-api/privacy-execution", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/platform-api/privacy-execution")>(),
  readPrivacyCatalog: mocks.catalog,
  readPrivacyPolicies: mocks.policies,
}));
let root: Root | undefined;
let container: HTMLDivElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  mocks.catalog.mockReset();
  mocks.policies.mockReset();
});
async function render() {
  mocks.policies.mockResolvedValue({ state: "permission-limited", error: "HTTP_403" });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="de" timeZone="UTC" messages={scopedClientMessages(deMessages, []) as AbstractIntlMessages}>
        <PrivacyJobsClient canManage={false} operatorId="ops-id" operator={{ name: "Ops", email: "ops@example.test", initials: "OP" }} />
      </NextIntlClientProvider>,
    );
  });
  return container.textContent ?? "";
}
describe("privacy jobs with globally scoped German messages", () => {
  it("keeps an empty catalog scoped and unavailable policy controls truthful", async () => {
    mocks.catalog.mockResolvedValue({ state: "ok", data: { scope: "raw-scope", classes: [] } });
    const text = await render();
    expect(text).toContain(deMessages.d05Operations.privacyJobs.noClasses);
    expect(text).toContain(deMessages.d05Operations.privacyJobs.readOnlyControls);
    expect(text).toContain(deMessages.d05Operations.privacyJobs.policyTitle);
    expect(text).toContain("fullPhysicalCoverageCertified: false");
    expect(text).toContain("raw-scope");
    expect(text).not.toContain("d05Operations.privacyJobs.");
  });
  it("translates catalog failure framing without altering server errors", async () => {
    mocks.catalog.mockResolvedValue({ state: "unavailable", error: "RAW_OFFLINE" });
    const text = await render();
    expect(text).toContain("RAW_OFFLINE");
    expect(text).toContain(deMessages.d05Operations.privacyJobs.catalogTitle);
    expect(text).toContain(deMessages.d05Operations.privacyJobs.inspect);
    expect(text).not.toContain("Execution catalog");
    expect(text).not.toContain(deMessages.d05Operations.privacyJobs.noClasses);
  });
});
