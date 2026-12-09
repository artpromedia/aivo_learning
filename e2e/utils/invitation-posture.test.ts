import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Locator, Page } from "@playwright/test";
import {
  V2_INVITATION_HEADING,
  deadInvitationDisclosureProblems,
  exactAddress,
  invitationPosture,
  isSignInRedirect,
  liveCardDisclosureProblems,
} from "./invitation-posture.ts";

/**
 * A browser-free page: `visibleOnPoll` maps a surface ("v1", "heading",
 * "dead") to the first poll on which it renders; `url` is what page.url()
 * reads. Each waitForTimeout ends one poll.
 */
function fakePage({ url = "https://staging.example.test/invite/access", visibleOnPoll = {} as Record<string, number> } = {}) {
  let poll = 0;
  const calls = { waits: 0, headings: [] as string[] };
  const surface = (name: string) =>
    ({ isVisible: async () => visibleOnPoll[name] !== undefined && poll >= visibleOnPoll[name] }) as unknown as Locator;
  const page = {
    url: () => url,
    getByRole(role: string, options: { name: string }) {
      assert.equal(role, "heading");
      calls.headings.push(options.name);
      return surface("heading");
    },
    getByTestId: (id: string) => surface(id),
    async waitForTimeout() {
      calls.waits += 1;
      poll += 1;
    },
  };
  return { page: page as unknown as Page, calls, surface };
}

describe("invitation posture is read from what the page renders", () => {
  it("reports v2 when the card heading renders, waiting for it", async () => {
    const { page, calls } = fakePage({ visibleOnPoll: { heading: 3 } });
    assert.equal(await invitationPosture(page, page.getByTestId("v1"), "test link"), "v2");
    assert.deepEqual(calls.headings, [V2_INVITATION_HEADING]);
    assert.equal(calls.waits, 3);
  });

  it("reports v1 for its marker, checked before the card on every poll", async () => {
    const { page } = fakePage({ visibleOnPoll: { "invite-preview": 1, heading: 1 } });
    assert.equal(await invitationPosture(page, page.getByTestId("invite-preview"), "test link"), "v1");
  });

  it("takes a predicate as the v1 marker (the signed-out sign-in gate)", async () => {
    const { page } = fakePage({ url: "https://staging.example.test/signin?returnTo=%2Faccept-invite%3Ftoken%3Dsecret" });
    assert.equal(await invitationPosture(page, isSignInRedirect, "test link"), "v1");
  });

  it("takes another v2 surface (the dead state) in place of the card heading", async () => {
    const { page, surface, calls } = fakePage({ visibleOnPoll: { dead: 0 } });
    assert.equal(await invitationPosture(page, isSignInRedirect, "test link", { v2Marker: surface("dead") }), "v2");
    assert.deepEqual(calls.headings, []);
  });

  it("fails by name, without the token-bearing URL, when neither renders", async () => {
    const { page } = fakePage({ url: "https://staging.example.test/invite/secret-token-value" });
    await assert.rejects(
      invitationPosture(page, page.getByTestId("v1"), "the collaboration link", { timeout: 0 }),
      (error: Error) => error.message.startsWith("the collaboration link: neither") && !error.message.includes("secret-token-value"),
    );
  });

  it("a sign-in page without a returnTo is not the invitation gate", () => {
    assert.equal(isSignInRedirect({ url: () => "https://staging.example.test/signin" } as unknown as Page), false);
    assert.equal(isSignInRedirect({ url: () => "https://staging.example.test/invite/access?returnTo=x" } as unknown as Page), false);
  });

  it("exactAddress matches the whole address only, case-insensitively, with its metacharacters escaped", () => {
    const re = exactAddress("e2e-clerk-collab+clerk_test@example.test");
    assert.ok(re.test("E2E-Clerk-Collab+clerk_test@example.test"));
    assert.ok(!re.test("x e2e-clerk-collab+clerk_test@example.test"));
    assert.ok(!re.test("e2e-clerk-collabbclerk_test@example.test"));
  });
});

const facts = {
  address: "e2e-clerk-collab+clerk_test@example.test",
  inviter: "Pat Parent",
  role: "Caregiver",
  learnerId: "0b9f3c1e-5d2a-4b7e-9c1d-2e3f4a5b6c7d",
  learnerNames: ["E2E Collaboration", "Collaboration"],
};

describe("D1 disclosure on the signed-out card", () => {
  const live = "You're invited\nCaregiver\nPat Parent\ne2e-clerk-collab+clerk_test@example.test\nSign in\nSet up sign-in";

  it("a live card shows the role, the inviter and the full invited address, and no learner", () => {
    assert.deepEqual(liveCardDisclosureProblems(live, facts), []);
  });

  it("the staging fixture: a learner last name that is part of the permitted address is not a shown learner", () => {
    const staging = {
      address: "e2e.maestro.parent+e2e-collab+clerk_test@example.test",
      inviter: "Maestro Parent",
      role: "Caregiver",
      learnerId: facts.learnerId,
      learnerNames: ["Collab E2E", "E2E"],
    };
    const card = `You're invited\nCaregiver\nMaestro Parent\n${staging.address}\nSign in\nSet up sign-in`;
    assert.deepEqual(liveCardDisclosureProblems(card, staging), []);
    // The name anywhere outside the permitted address or inviter is still a leak.
    assert.deepEqual(liveCardDisclosureProblems(`${card}\nfor Collab E2E`, staging), ["the learner name is shown before sign-in"]);
    assert.deepEqual(liveCardDisclosureProblems(`${card}\nE2E`, staging), ["the learner name is shown before sign-in"]);
  });

  it("names each missing or leaked clause, never its value", () => {
    const problems = liveCardDisclosureProblems(`You're invited\nfor E2E Collaboration (${facts.learnerId})`, facts);
    assert.deepEqual(problems, [
      "the role is not shown",
      "the inviter is not shown",
      "the invited address is not shown",
      "the learner id is shown before sign-in",
      "the learner name is shown before sign-in",
    ]);
    assert.ok(problems.every((p) => !p.includes(facts.address) && !p.includes(facts.inviter)));
  });

  it("a dead invitation shows none of the address, the inviter or the learner", () => {
    const { role: _role, ...dead } = facts;
    assert.deepEqual(deadInvitationDisclosureProblems("This invitation has expired\nAsk for a new one", dead), []);
    assert.deepEqual(deadInvitationDisclosureProblems(live, dead), ["the invited address is shown", "the inviter is shown"]);
  });
});
