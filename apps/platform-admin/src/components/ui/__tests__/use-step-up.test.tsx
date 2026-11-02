// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { useStepUp } from "@/components/auth/useStepUp";
import { createProvider } from "@/app/platform/integrations/providers/providers-api";
import type { ConfirmOutcome } from "../ConfirmDialog";

type Dialog = { operation: string; onClose: () => void; onElevated: (token: string) => Promise<void> };
const mocks = vi.hoisted(() => ({ refresh: vi.fn(), dialog: null as Dialog | null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/components/auth/StepUpDialog", () => ({
  StepUpDialog: (props: Dialog) => { mocks.dialog = props; return <div role="dialog" />; },
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const OP = "integration.provider.create";
let runner: ReturnType<typeof useStepUp>;
let root: Root;
let host: HTMLDivElement;
function Harness() {
  runner = useStepUp({ name: "Operator", email: "operator@example.test", initials: "OP" });
  return runner.node;
}
beforeEach(async () => {
  mocks.dialog = null;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(<NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}><Harness /></NextIntlClientProvider>));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove(); vi.unstubAllGlobals(); vi.clearAllMocks();
});
function response(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body };
}
async function start() {
  const key = crypto.randomUUID();
  const action = vi.fn((token?: string) => createProvider({ canonicalId: "provider", displayName: "Provider", adapterFamily: "canvas_lms" }, token, key));
  let outcome!: Promise<ConfirmOutcome>;
  await act(async () => { outcome = runner.run(OP, "Create draft", action); });
  return { outcome, action, key };
}
describe("existing useStepUp runner", () => {
  it.each([undefined, OP])("requests the call site's operation and retries exactly once with the grant (server operation %s)", async (operation) => {
    const fetcher = vi.fn().mockResolvedValueOnce(response({ code: "step_up_required", operation, scope: "config:update" }, 401))
      .mockResolvedValueOnce(response({ provider: { id: "created" } }));
    vi.stubGlobal("fetch", fetcher);
    const { action, outcome, key } = await start();
    expect(mocks.dialog?.operation).toBe(OP);
    expect(action).toHaveBeenCalledOnce();
    expect(action).toHaveBeenCalledWith();
    const dialog = mocks.dialog!;
    await act(async () => { await dialog.onElevated("single-use-grant"); });
    expect(await outcome).toEqual({ status: "succeeded" });
    expect(action.mock.calls).toEqual([[], ["single-use-grant"]]);
    expect(fetcher.mock.calls).toHaveLength(2);
    const [first, retry] = fetcher.mock.calls.map((call) => call[1]);
    expect(first.headers["x-step-up-token"]).toBeUndefined();
    expect(retry.headers["x-step-up-token"]).toBe("single-use-grant");
    expect(first.headers["idempotency-key"]).toBe(key);
    expect(retry.headers["idempotency-key"]).toBe(key);
    expect(first.body).toBe(retry.body);
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });
  it("fails a second refusal with no third call, even if elevation completion fires twice", async () => {
    const fetcher = vi.fn().mockResolvedValue(response({ error: "STEP_UP_REQUIRED" }, 403));
    vi.stubGlobal("fetch", fetcher);
    const { action, outcome } = await start();
    const dialog = mocks.dialog!;
    await act(async () => { await Promise.all([dialog.onElevated("grant"), dialog.onElevated("grant")]); });
    expect((await outcome).status).toBe("failed");
    expect(action).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });
  it("cancels without retrying the original refused write", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ error: "step_up_required" }, 401)));
    const { action, outcome } = await start();
    const dialog = mocks.dialog!;
    await act(async () => dialog.onClose());
    expect(await outcome).toEqual({ status: "step_up_cancelled" });
    await act(async () => { await dialog.onElevated("late-grant"); });
    expect(action).toHaveBeenCalledOnce();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
  it("fails an operation mismatch before showing a dialog or requesting a grant", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ code: "step_up_required", operation: "integration.provider.publish" }, 401)));
    const { action, outcome } = await start();
    expect((await outcome).status).toBe("failed");
    expect(action).toHaveBeenCalledOnce();
    expect(mocks.dialog).toBeNull();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
  it.each([{ error: "invalid_token" }, { error: "session_expired", code: "SESSION_EXPIRED" }])("leaves non-step-up 401 handling unchanged: %j", async (body) => {
    const fetcher = vi.fn().mockResolvedValue(response(body, 401));
    vi.stubGlobal("fetch", fetcher);
    const { outcome } = await start();
    expect(await outcome).toEqual({ status: "failed", message: messages.confirmDialog.failedFallback });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(mocks.dialog).toBeNull();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});
