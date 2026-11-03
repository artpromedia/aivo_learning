// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStepUpMutation } from "./useStepUpMutation";
import type { Result } from "@/lib/contracts/types";
import type { AccessMutationOptions } from "@/lib/api/stepup";

type Dialog = { scope: string; onClose: () => void; onVerified: (token: string) => Promise<void> };
const state = vi.hoisted(() => ({ dialog: null as Dialog | null }));
vi.mock("./StepUpDialog", () => ({ StepUpDialog: (props: Dialog) => { state.dialog = props; return <div role="dialog" />; } }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;
let runner: ReturnType<typeof useStepUpMutation>;
function Harness() { runner = useStepUpMutation(); return runner.node; }
const refusal = (status = 403, scope?: string): Result<{ success: boolean }> => ({
  status: "error", error: { code: "STEP_UP_REQUIRED", message: "", details: { httpStatus: status, scope } },
});
const ok: Result<{ success: boolean }> = { status: "success", data: { success: true } };
beforeEach(async () => {
  state.dialog = null;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => root.render(<Harness />));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks(); });
async function start(fn: (options: AccessMutationOptions) => Promise<Result<{ success: boolean }>>) {
  let result!: Promise<Result<{ success: boolean }>>;
  await act(async () => { result = runner.run("Deactivate", fn); });
  return { result };
}
describe("web step-up runner", () => {
  it.each([401, 403])("handles HTTP %s typed refusal with one retry and the same Idempotency-Key", async (status) => {
    const fn = vi.fn().mockResolvedValueOnce(refusal(status, "staff:revoke")).mockResolvedValueOnce(ok);
    const { result } = await start(fn);
    expect(state.dialog?.scope).toBe("staff:revoke");
    expect(fn).toHaveBeenCalledOnce();
    expect(fn.mock.calls[0][0].stepUpToken).toBeUndefined();
    const dialog = state.dialog!;
    await act(async () => { await Promise.all([dialog.onVerified("grant"), dialog.onVerified("duplicate")]); });
    expect(await result).toBe(ok);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn.mock.calls[0][0].idempotencyKey).toBeTruthy();
    expect(fn.mock.calls[1][0]).toEqual({ idempotencyKey: fn.mock.calls[0][0].idempotencyKey, stepUpToken: "grant" });
  });
  it("fails a second refusal with no third call", async () => {
    const fn = vi.fn().mockResolvedValue(refusal());
    const { result } = await start(fn);
    expect(state.dialog?.scope).toBe("access:revoke");
    await act(async () => { await state.dialog!.onVerified("grant"); });
    expect(await result).toMatchObject({ status: "error", error: { code: "STEP_UP_FAILED" } });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });
  it("cancels with no retry, including a grant arriving after cancellation", async () => {
    const fn = vi.fn().mockResolvedValue(refusal());
    const { result } = await start(fn);
    const dialog = state.dialog!;
    await act(async () => { dialog.onClose(); });
    expect(await result).toMatchObject({ status: "error", error: { code: "STEP_UP_CANCELLED" } });
    await act(async () => { await dialog.onVerified("late-grant"); });
    expect(fn).toHaveBeenCalledOnce();
  });
  it.each(["SVC_401", "SESSION_EXPIRED"])("returns other-401 %s unchanged to the existing session handling", async (code) => {
    const original = { status: "error" as const, error: { code, message: "expired" } };
    const fn = vi.fn().mockResolvedValue(original);
    const { result } = await start(fn);
    expect(await result).toBe(original);
    expect(fn).toHaveBeenCalledOnce();
    expect(state.dialog).toBeNull();
  });
  it("does not elevate an unrelated HTTP status with the same marker", async () => {
    const original = refusal(500);
    const fn = vi.fn().mockResolvedValue(original);
    const { result } = await start(fn);
    expect(await result).toBe(original);
    expect(state.dialog).toBeNull();
  });
  it("returns a failure when the elevated write throws", async () => {
    const fn = vi.fn().mockResolvedValueOnce(refusal()).mockRejectedValueOnce(new Error("offline"));
    const { result } = await start(fn);
    await act(async () => { await state.dialog!.onVerified("grant"); });
    expect(await result).toMatchObject({ status: "error", error: { code: "REQUEST_FAILED" } });
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
