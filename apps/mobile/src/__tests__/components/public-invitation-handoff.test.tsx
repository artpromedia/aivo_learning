import type { ComponentProps, PropsWithChildren } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { previewInvite } from "../../auth";
import { clearPendingInviteToken } from "../../pendingLink";
import { AccountInvitation } from "../../screens/AccountInvitation";
import { InviteGate } from "../../screens/InviteGate";

jest.mock("../../auth", () => ({ previewInvite: jest.fn() }));
jest.mock("../../pendingLink", () => ({ clearPendingInviteToken: jest.fn() }));
jest.mock("../../i18n", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("../../icons", () => ({ Icon: () => null }));
jest.mock("../../screens/AccountEntry", () => ({ AccountEntry: () => null }));
jest.mock("../../screens/ClerkAuth", () => ({
  ClerkCard: ({ children }: PropsWithChildren) => children,
}));
jest.mock("../../components/mobile-foundation", () => {
  const { Pressable } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    MobileButton: ({ testID, onPress }: ComponentProps<typeof Pressable>) => <Pressable testID={testID} onPress={onPress} />,
    MobileThemeProvider: ({ children }: PropsWithChildren) => children,
  };
});
jest.mock("@/lib/api/wire/base", () => ({ apiUrl: (path: string) => path }));

const token = "opaque-family-invitation-link";
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; jest.clearAllMocks(); });

test("a public context miss hands the token to the pre-auth gate without accepting or dismissing", async () => {
  global.fetch = jest.fn().mockResolvedValue({ status: 404, ok: false });
  const onMissingContext = jest.fn(), onClose = jest.fn(), onAccepted = jest.fn();
  render(<AccountInvitation token={token} onMissingContext={onMissingContext} onClose={onClose} onAccepted={onAccepted} />);
  await waitFor(() => expect(onMissingContext).toHaveBeenCalledTimes(1));
  expect(global.fetch).toHaveBeenCalledWith("/api/mobile/invitations/context", expect.objectContaining({
    method: "POST", body: JSON.stringify({ token }),
  }));
  expect(onAccepted).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

test("an unclassified public link offers sign-in without confirming it or discarding the hold", async () => {
  jest.mocked(previewInvite).mockResolvedValue({ ok: false, reason: "unknown", status: 404, message: "" });
  const onSignIn = jest.fn(), onIdentityInvite = jest.fn();
  const ui = render(<InviteGate token={token} onIdentityInvite={onIdentityInvite} onSignIn={onSignIn} onBack={jest.fn()} />);
  expect(await ui.findByText("signInToCheck")).toBeTruthy();
  expect(ui.queryByText("signInBody")).toBeNull();
  fireEvent.press(ui.getByTestId("auth-invite-gate-signin-cta"));
  expect(onSignIn).toHaveBeenCalledTimes(1);
  expect(previewInvite).toHaveBeenCalledWith(token);
  expect(clearPendingInviteToken).not.toHaveBeenCalled();
  expect(onIdentityInvite).not.toHaveBeenCalled();
});

test.each([["expired", 410], ["consumed", 409], ["revoked", 403], ["invalid", 0]] as const)(
  "a known %s outcome stays terminal", async (reason, status) => {
    jest.mocked(previewInvite).mockResolvedValue({ ok: false, reason, status, message: "" });
    const ui = render(<InviteGate token={token} onIdentityInvite={jest.fn()} onSignIn={jest.fn()} onBack={jest.fn()} />);
    expect(await ui.findByTestId("auth-invite-unavailable-" + reason)).toBeTruthy();
    expect(ui.queryByTestId("auth-invite-gate-signin-cta")).toBeNull();
    expect(clearPendingInviteToken).toHaveBeenCalledTimes(1);
  },
);
