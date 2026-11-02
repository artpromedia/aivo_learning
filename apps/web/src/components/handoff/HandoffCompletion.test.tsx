// @vitest-environment jsdom
import { StrictMode } from "react";
import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HandoffCompletion } from "./HandoffCompletion";

let id: string | null;
const complete = vi.fn().mockResolvedValue({ status: "success" });
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => id }) }));
vi.mock("@/lib/api", () => ({ completeWebHandoff: (...args: unknown[]) => complete(...args) }));
beforeEach(() => { complete.mockClear(); });
describe("HandoffCompletion", () => {
  it("completes a UUID once even in StrictMode and on rerender, without blocking content", async () => {
    id = "00000000-0000-4000-8000-000000000001";
    const view = render(<StrictMode><HandoffCompletion /></StrictMode>);
    view.rerender(<StrictMode><HandoffCompletion /></StrictMode>);
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    expect(complete).toHaveBeenCalledWith(id);
    expect(view.container.textContent).toBe("");
    view.unmount();
  });
  it.each([null, "", "not-uuid", "javascript:alert(1)"])("ignores invalid callback ids %j", (value) => {
    id = value;
    const view = render(<HandoffCompletion />);
    expect(complete).not.toHaveBeenCalled();
    view.unmount();
  });
});
