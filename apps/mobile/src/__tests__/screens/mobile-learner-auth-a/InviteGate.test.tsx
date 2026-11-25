import { incomingInvitation } from "../../../adultJourney/links";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("InviteGate renders an invitation state without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/InviteGate", "InviteGate");
  expectEmojiFree(toJSON());
});

test("the invitation parser ignores empty links and recognizes addressed invitations", () => {
  const held = incomingInvitation("aivo://accept-invite?token=fixture-held");
  expect(held?.kind).toBe("token");
  for (const url of [
    "aivo://accept-invite",
    "/accept-invite?revision=2",
    "https://app.aivolearning.com/accept-invite?email=%20",
  ]) {
    expect(incomingInvitation(url)).toBeNull();
  }
  expect(incomingInvitation("/accept-invite?email=adult%40example.test")?.kind).toBe("message");
  expect(incomingInvitation("/accept-invite?invite=fixture-row")?.kind).toBe("record");
});
