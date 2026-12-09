// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { GuardianPinReset } from "./GuardianPinReset";
import { matchPinSelection, rememberPinSelection, takePinSelection } from "./learnerPinHandoff";

const { roster, save, signOut } = vi.hoisted(() => ({
  roster: vi.fn(), save: vi.fn(), signOut: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ listLearnersForParent: roster, setLearnerPin: save }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: signOut }));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, args?: { name?: string }) => args?.name ? key + " " + args.name : key,
}));

const siblings = [
  { id: "first-learner-id", firstName: "Alex" },
  { id: "second-learner-id", firstName: "Jordan" },
];

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  sessionStorage.clear();
  roster.mockResolvedValue({ status: "success", data: siblings });
  save.mockResolvedValue({ status: "success", data: { saved: true } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  sessionStorage.clear();
});

function submit(value: string) {
  fireEvent.change(document.getElementById("guardian-new-pin")!, { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "done" }));
}

describe("Guardian PIN reset", () => {
  it("keeps the selected sibling through two matching entries and a locked return", async () => {
    expect(await rememberPinSelection(siblings[1]!.id)).toBe(true);
    expect(JSON.stringify(sessionStorage)).not.toContain(siblings[1]!.id);
    render(<GuardianPinReset />);
    await screen.findByText("pinSet Jordan");
    expect(screen.queryByText(/Alex/)).toBeNull();
    expect(takePinSelection("reset")).toBeNull();
    submit("047291");
    expect(save).not.toHaveBeenCalled();
    submit("047291");
    await screen.findByRole("heading", { name: "pinSaved" });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("second-learner-id", "047291");
    expect(signOut).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /signOutDevice/ }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(signOut.mock.calls[0]![0].get("learnerHandoff")).toBe("1");
    const hint = takePinSelection("return");
    expect(hint).toBeTruthy();
    expect(await matchPinSelection(hint!, siblings)).toBe(siblings[1]);
    expect(takePinSelection("return")).toBeNull();
  });

  it("leaves the original PIN alone after a mismatch or cancellation", async () => {
    await rememberPinSelection(siblings[1]!.id);
    render(<GuardianPinReset />);
    await screen.findByText("pinSet Jordan");
    submit("9711");
    submit("9712");
    expect(screen.getByRole("alert").textContent).toBe("pinNoMatch");
    expect((document.getElementById("guardian-new-pin") as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: /pinCancel/ }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(save).not.toHaveBeenCalled();
  });

  it("never offers the first sibling when the intended learner is missing", async () => {
    await rememberPinSelection("different-id");
    render(<GuardianPinReset />);
    await screen.findByRole("heading", { name: "pinDenied" });
    expect(document.getElementById("guardian-new-pin")).toBeNull();
    expect(screen.queryByText(/Alex|Jordan/)).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses an expired selection before loading the roster", async () => {
    await rememberPinSelection(siblings[0]!.id);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 601000);
    render(<GuardianPinReset />);
    await screen.findByRole("heading", { name: "pinDenied" });
    expect(roster).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "error", error: { code: "NOT_FOUND" } }, "pinDenied"],
    [{ status: "error", error: { code: "PIN_SERVICE_UNAVAILABLE" } }, "service"],
    [{ status: "success", data: {} }, "service"],
  ])("requires the scoped server save receipt for %j", async (result, title) => {
    await rememberPinSelection(siblings[1]!.id);
    save.mockResolvedValueOnce(result);
    render(<GuardianPinReset />);
    await screen.findByText("pinSet Jordan");
    submit("2748");
    submit("2748");
    await screen.findByRole("heading", { name: title });
    expect(screen.queryByText("pinSaved")).toBeNull();
    expect(takePinSelection("return")).toBeNull();
  });
});
