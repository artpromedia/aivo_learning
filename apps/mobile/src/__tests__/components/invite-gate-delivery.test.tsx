import type { ComponentProps, PropsWithChildren } from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { previewInvite, requestNewInvite, type PreviewResult } from "../../auth";
import { clearPendingInviteToken } from "../../pendingLink";
import { InviteGate } from "../../screens/InviteGate";

jest.mock("../../auth", () => ({ previewInvite: jest.fn(), requestNewInvite: jest.fn() }));
jest.mock("../../pendingLink", () => ({ clearPendingInviteToken: jest.fn() }));
jest.mock("../../i18n", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("../../icons", () => ({ Icon: () => null }));
jest.mock("../../components/mobile-foundation", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    MobileButton: ({ testID, onPress, label }: ComponentProps<typeof Pressable> & { label: string }) =>
      <Pressable testID={testID} onPress={onPress}><Text>{label}</Text></Pressable>,
    MobileThemeProvider: ({ children }: PropsWithChildren) => children,
  };
});
jest.mock("@/lib/api/wire/base", () => ({ apiUrl: (path: string) => path }));

const expired = { ok: false, reason: "expired", status: 410, message: "" } as const;
const collaboration = { ok: false, reason: "collaboration", status: 404, message: "" } as const;
const previous = {
  ok: true, reason: "identity_valid",
  invite: { email: "old@example.invalid", role: "teacher", name: null, schoolName: null, districtName: null },
} as const;
function deferred<T>() {
  let finish!: (value: T) => void;
  const promise = new Promise<T>(resolve => { finish = resolve; });
  return { promise, finish };
}
afterEach(() => { jest.resetAllMocks(); });

test.each([expired, previous])("a late $reason preview cannot replace or clear a newer invitation", async result => {
  const first = deferred<PreviewResult>();
  jest.mocked(previewInvite).mockReturnValueOnce(first.promise).mockResolvedValueOnce(collaboration);
  const handlers = { onIdentityInvite: jest.fn(), onSignIn: jest.fn(), onBack: jest.fn() };
  const ui = render(<InviteGate token="first-invite" {...handlers} />);
  ui.rerender(<InviteGate token="second-invite" {...handlers} />);
  expect(await ui.findByTestId("auth-invite-gate-signin")).toBeTruthy();
  await act(async () => { first.finish(result); });
  expect(clearPendingInviteToken).not.toHaveBeenCalled();
  expect(handlers.onIdentityInvite).not.toHaveBeenCalled();
  expect(ui.getByTestId("auth-invite-gate-signin")).toBeTruthy();
});

test("a dismissed preview cannot erase a hold saved after leaving the gate", async () => {
  const first = deferred<PreviewResult>();
  jest.mocked(previewInvite).mockReturnValueOnce(first.promise);
  const ui = render(<InviteGate token="first-invite" onIdentityInvite={jest.fn()} onSignIn={jest.fn()} onBack={jest.fn()} />);
  ui.unmount();
  await act(async () => { first.finish(expired); });
  expect(clearPendingInviteToken).not.toHaveBeenCalled();
});

test("a late replacement request cannot disable the next invitation's request button", async () => {
  const request = deferred<boolean>();
  jest.mocked(previewInvite).mockResolvedValue(expired);
  jest.mocked(requestNewInvite).mockReturnValueOnce(request.promise);
  const handlers = { onIdentityInvite: jest.fn(), onSignIn: jest.fn(), onBack: jest.fn() };
  const ui = render(<InviteGate token="first-invite" {...handlers} />);
  fireEvent.press(await ui.findByTestId("auth-invite-gate-request-new"));
  expect(requestNewInvite).toHaveBeenCalledWith("first-invite");
  ui.rerender(<InviteGate token="second-invite" {...handlers} />);
  expect(await ui.findByTestId("auth-invite-unavailable-expired")).toBeTruthy();
  await act(async () => { request.finish(true); });
  expect(ui.getByText("requestNew")).toBeTruthy();
});
