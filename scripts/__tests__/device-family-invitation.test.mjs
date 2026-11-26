import assert from "node:assert/strict";
import { test } from "node:test";
import { deviceFamilyInvitation } from "../ops/device-family-invitation.mts";

const issuer = { userId: "issuer" }, recipient = { userId: "recipient" };
const source = { issuer, learnerId: "learner" };
const email = "caregiver@example.test";

function workspace() {
  const invitations = [], members = [{ memberPrincipalId: issuer.userId, isVerifiedParent: true }];
  const receipts = new Map(), writes = [];
  const request = async (actor, method, path, body) => {
    if (path.endsWith("/team?source=family")) return { principalId: issuer.userId, subject: { source: "family", learnerId: "learner" }, invitations, members };
    if (path === "/invitations/resolve") {
      assert.equal(actor, recipient);
      return receipts.get(body.token || body.recordId);
    }
    assert.equal(actor, issuer);
    writes.push({ method, path, body });
    if (path.endsWith("/invitations")) {
      const id = "inv-" + (invitations.length + 1), token = "private-" + id;
      const receipt = { kind: "family-invitation", flow: body.flow, recordId: id, revision: "1", verifiedRecipientId: recipient.userId,
        link: "active", subject: { source: body.source, learnerId: "learner" }, scopes: body.scopes.map(id => ({ id })), durationLabel: "30 days", activeMembership: null };
      invitations.push({ recordId: id, revision: "1", issuerId: actor.userId, flow: body.flow, recipientLabel: body.recipientLabel, status: "pending" });
      receipts.set(id, receipt); receipts.set(token, receipt);
      return { recordId: id, revision: "1", token, receipt: "created" };
    }
    return {};
  };
  const run = mode => deviceFamilyInvitation(request, source, recipient, email, mode);
  return { run, receipts, invitations, members, writes };
}

test("device lease binds the single caregiver scope and fails closed on wrong source or principal", async () => {
  const ws = workspace();
  const offer = await ws.run("rotate");
  assert.ok(offer.token);
  assert.deepEqual(await ws.run("observe"), { id: offer.id });
  const receipt = ws.receipts.get(offer.token);
  for (const change of [{ verifiedRecipientId: "other" }, { revision: "3" }, { subject: { source: "district", learnerId: "learner" } }, { scopes: [{ id:"progress" }, { id:"goals" }] }]) {
    ws.receipts.set(offer.id, { ...receipt, ...change });
    await assert.rejects(ws.run("cleanup"), /verification/);
  }
  assert.equal(ws.writes.length, 1);
});

test("cleanup removes only a live membership proven by the matching accepted caregiver offer", async () => {
  const ws = workspace();
  const offer = await ws.run("rotate");
  const member = { recordId: "granted", revision: "7", memberPrincipalId: recipient.userId, canRemove: true, isVerifiedParent:false, relationshipLabel: "Caregiver" };
  ws.members.push(member);
  ws.invitations[0].status = "accepted";
  ws.invitations[0].revision = "2";
  Object.assign(ws.receipts.get(offer.id), { link: "consumed", revision: "2",
    activeMembership: { membershipId: member.recordId, principalId: recipient.userId, role:"caregiver", verifiedParent:false } });
  ws.invitations.push({ ...ws.invitations[0], recordId: "unrelated", recipientLabel: "Private invitation", status: "pending" });
  await ws.run("cleanup");
  assert.deepEqual(ws.writes.slice(1), [{ method:"DELETE", path:"/learners/learner/memberships/granted", body:{source:"family",revision:"7"} }]);
});

test("lease rotation refuses a pre-existing grant to its recipient when no fixture offer proves ownership", async () => {
  const ws = workspace();
  ws.members.push({ recordId:"previous", memberPrincipalId:recipient.userId, isVerifiedParent:false });
  await assert.rejects(ws.run("rotate"), /outside this fixture/);
  assert.deepEqual(ws.writes, []);
});
