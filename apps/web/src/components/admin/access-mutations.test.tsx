// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within, cleanup } from "@testing-library/react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import messages from "../../../messages/en.json";
import { ToastProvider } from "@/components/primitives/Toast";
import { SchoolStaff } from "./SchoolStaff";
import { AccessMutationDialog } from "./AccessMutationDialog";
import DistrictStaffDetailPage from "@/app/admin/district/staff/[id]/page";

const reads = vi.hoisted(() => ({ district: vi.fn(), school: vi.fn() }));
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "staff-1" }) }));
vi.mock("./SavedViewsMenu", () => ({ SavedViewsMenu: () => null }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/api")>(),
  getDistrictStaffMember: reads.district, fetchSchoolStaffPage: reads.school,
}));
const receipt = {
  operationId: "operation-1", actionKey: "district.staff.deactivate",
  actor: { id: "hidden-actor", displayName: null }, at: "2026-11-02T11:16:19.478Z",
  result: "ok", auditStatus: "delayed", deliveryStatus: "queued", receiptPath: "/admin/receipts/operation-1",
};
const success = { success: true, user: { id: "staff-1", deactivatedAt: "2026-11-02T11:16:19.478Z" }, sessionsRevoked: 1, receipt };
let replies: Array<{ body: unknown; status: number }>;
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
  replies = [];
  reads.district.mockResolvedValue({ status: "success", data: {
    user: { id: "staff-1", name: "Example Staff", email: "staff@example.test", role: "TEACHER", deactivatedAt: null, lastLoginAt: null },
    schoolAssignments: [],
  } });
  reads.school.mockResolvedValue({ status: "success", data: {
    rows: [{ id: "staff-1", name: "Example Teacher", email: "teacher@example.test", deactivatedAt: null, lastLoginAt: null }],
    total: 1, offset: 0, asOf: "2026-11-02T00:00:00Z", pendingInvites: [{
      id: "invite-1", name: "Invited Teacher", email: "invite@example.test", expiresAt: "2030-01-01T00:00:00Z",
      createdAt: "2026-11-02T00:00:00Z", delivery: null, state: "persisted",
    }],
  } });
  fetcher = vi.fn(async (url: string) => {
    const reply = url.endsWith("/step-up/initiate") ? { status: 200, body: { factor: "totp", challengeToken: "challenge" } }
      : url.endsWith("/step-up/verify") ? { status: 200, body: { stepUpToken: "issued-grant" } } : replies.shift()!;
    return { ok: reply.status < 400, status: reply.status, json: async () => reply.body };
  });
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
function mount(node: ReactNode) {
  return render(<NextIntlClientProvider locale="en" timeZone="UTC" messages={messages as unknown as AbstractIntlMessages}><ToastProvider>{node}</ToastProvider></NextIntlClientProvider>);
}
function mutationCalls() { return fetcher.mock.calls.filter(([url]) => !url.includes("/api/auth/step-up/")); }
async function openAction(kind: "district" | "school" | "invite") {
  mount(kind === "district" ? <DistrictStaffDetailPage /> : <SchoolStaff schoolId="school-1" />);
  const label = kind === "invite" ? messages.admin.school.pages.revoke : messages.accessMutations.deactivate;
  const buttons = await screen.findAllByRole("button", { name: label });
  fireEvent.click(buttons[0]);
  return screen.findByRole("dialog");
}
async function confirm(dialog: HTMLElement, invite = false) {
  fireEvent.click(within(dialog).getByRole("button", { name: invite ? messages.accessMutations.revoke : messages.accessMutations.deactivate }));
}
describe("district/school access actions", () => {
  it.each(["district", "school", "invite"] as const)("completes %s using the existing real step-up dialog, then refreshes with a truthful receipt", async (kind) => {
    replies.push({ status: 403, body: { code: "STEP_UP_REQUIRED", error: "Step-up required", scope: "access:revoke" } }, { status: 200, body: success });
    const dialog = await openAction(kind);
    if (kind !== "invite") fireEvent.change(within(dialog).getByLabelText(messages.accessMutations.reason), { target: { value: "Access no longer needed" } });
    await confirm(dialog, kind === "invite");
    await waitFor(() => expect(document.querySelector("#stepup-code")).not.toBeNull());
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    const initiate = fetcher.mock.calls.find(([url]) => url.endsWith("/step-up/initiate"))!;
    expect(JSON.parse(initiate[1].body).scope).toBe("access:revoke");
    fireEvent.change(document.querySelector("#stepup-code")!, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: messages.admin.stepUp.verify }));
    await screen.findByText("operation-1");
    expect(screen.getByText("Actor name not recorded")).toBeTruthy();
    expect(screen.getByText("Audit delayed")).toBeTruthy();
    expect(screen.getByText("Delivery queued")).toBeTruthy();
    expect(screen.queryByText("Delivered", { exact: true })).toBeNull();
    expect(screen.queryByText("hidden-actor")).toBeNull();
    expect(screen.getByRole("link", { name: messages.accessMutations.receipt.open }).getAttribute("href")).toBe("/admin/receipts/operation-1");
    const calls = mutationCalls();
    expect(calls).toHaveLength(2);
    const [first, retry] = calls.map(([, init]) => init);
    expect(first.headers["idempotency-key"]).toBeTruthy();
    expect(retry.headers["idempotency-key"]).toBe(first.headers["idempotency-key"]);
    expect(first.headers["x-step-up-token"]).toBeUndefined();
    expect(retry.headers["x-step-up-token"]).toBe("issued-grant");
    expect(first.body).toBe(retry.body);
    if (kind !== "invite") expect(JSON.parse(first.body).reason).toBe("Access no longer needed");
    expect(kind === "district" ? reads.district.mock.calls.length : reads.school.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
  it("blocks a reason longer than 500 characters with labelled inline feedback", async () => {
    const dialog = await openAction("district");
    const field = within(dialog).getByLabelText(messages.accessMutations.reason);
    fireEvent.change(field, { target: { value: "x".repeat(501) } });
    await confirm(dialog);
    expect(screen.getByRole("alert").textContent).toBe(messages.accessMutations.reasonInvalid);
    expect(field.getAttribute("aria-describedby")).toContain("access-mutation-error");
    expect(mutationCalls()).toHaveLength(0);
  });
  it("cancels the confirmation without sending a write", async () => {
    const dialog = await openAction("district");
    fireEvent.click(within(dialog).getByRole("button", { name: messages.accessMutations.cancel }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mutationCalls()).toHaveLength(0);
  });
  it("cancels elevation without retrying the refused write", async () => {
    replies.push({ status: 403, body: { code: "STEP_UP_REQUIRED" } });
    const dialog = await openAction("invite");
    await confirm(dialog, true);
    await waitFor(() => expect(document.querySelector("#stepup-code")).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: messages.admin.stepUp.cancel }));
    await waitFor(() => expect(document.querySelector("#stepup-code")).toBeNull());
    expect(mutationCalls()).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("shows receipt unavailable after a successful mutation with malformed receipt", async () => {
    replies.push({ status: 200, body: { ...success, receipt: {} } });
    const dialog = await openAction("school");
    await confirm(dialog);
    expect(await screen.findByText("Receipt unavailable")).toBeTruthy();
    expect(screen.queryByText("Delivered", { exact: true })).toBeNull();
  });
  it.each(["staff_not_found", "self_action", "district_admin_protected", "already_deactivated", "invite_not_found", "invite_already_accepted"] as const)("maps %s to localized inline feedback", async (code) => {
    replies.push({ status: code === "already_deactivated" ? 409 : code.endsWith("not_found") ? 404 : code === "invite_already_accepted" ? 400 : 403, body: { code } });
    mount(<AccessMutationDialog id="staff-1" kind={code.startsWith("invite") ? "invite" : "district"} onClose={vi.fn()} onSuccess={vi.fn()} />);
    await confirm(screen.getByRole("dialog"), code.startsWith("invite"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(messages.accessMutations.errors[code]));
    expect(screen.queryByText("operation-1")).toBeNull();
  });
});
