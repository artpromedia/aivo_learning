// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { AccountDeletionSection } from "./AccountDeletionSection";

vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => Object.assign(
    (key: string, values?: { id?: string }) => [ns, key, values?.id].filter(Boolean).join("."),
    { raw: () => [] },
  ),
}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api", () => ({ getAccountDeletionRequest: get }));

afterEach(() => { vi.unstubAllGlobals(); });

it.each([
  ["held", "parent.privacy.childDeletion.held"],
  ["completed", "parent.privacy.childDeletion.receipt.receipt-7"],
  ["processing", "common.accountDeletion.processingNote"],
  ["pending", "parent.privacy.childDeletion.eligible"],
])("never offers to cancel a %s record past its grace period", async (status, message) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  get.mockResolvedValue({
    status: "success",
    data: {
      id: "request-1", scope: "account", status, requestedAt: "2020-01-01T12:00:00.000Z",
      eligibleAt: "2020-01-31T12:00:00.000Z", receipt: status === "completed" ? "receipt-7" : null,
    },
  });
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => { root.render(<AccountDeletionSection />); });
    expect(container.textContent).toContain(message);
    expect(container.textContent).not.toContain("common.accountDeletion.cancelRequest");
    expect(container.textContent).not.toContain("common.accountDeletion.pendingBody");
    expect(container.textContent).not.toContain("common.accountDeletion.requestButton");
  } finally {
    act(() => root.unmount());
  }
});
