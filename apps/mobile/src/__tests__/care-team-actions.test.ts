/**
 * Care team screen: what Remind and Remove call. The screen shares the web
 * API client (apps/web/src/lib/api), so the request each call makes is pinned
 * by the web suite (team-page-actions.test.tsx); these cases pin that the
 * native screen makes the same calls for every row it lists.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

// Paths are anchored to this test file so the suite runs identically from the
// repo root and from apps/mobile.
const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const careTeam = read("src/screens/CareTeam.tsx");
const client = read("../web/src/lib/api/index.ts");
const between = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to));

test("Remove goes to the per-learner removal route for every role, a co-parent row included", () => {
  // No role argument: the route finds the member by id in any role table. The
  // older call passed the row's role as memberType, which the service refused
  // for "parent".
  const remove = between(careTeam, "const remove = async", "// Honest guard");
  assert.match(remove, /api\.revokeTeamMember\(id, m\.id\)/);
  const fn = between(client, "export const revokeTeamMember", "// Flipped → family-svc invite-by-token");
  assert.match(fn, /`\/api\/learners\/\$\{encodeURIComponent\(learnerId\)\}\/team\/members\/\$\{encodeURIComponent\(memberId\)\}`/);
  assert.doesNotMatch(fn, /memberType/);
});

test("Remind sends the row's own role as the kind", () => {
  const remind = between(careTeam, "const remind = async", "const remove = async");
  assert.match(remind, /api\.remindTeamMember\(id, m\.teamRole, m\.id\)/);
});

test("no Remove on the primary parent's own seat, which the service never removes", () => {
  assert.match(careTeam, /ACTIVE_STATUS\.includes\(m\.status\) && !m\.isPrimary \?/);
});

test("a reminder whose email did not go out is a failure, not \"We nudged\"", () => {
  const remind = between(careTeam, "const remind = async", "const remove = async");
  // The client's `reminded` carries family-svc's delivery outcome; a 2xx
  // alone only says the link was reissued.
  assert.match(remind, /res\.status === "error" \|\| !res\.data\?\.reminded\) \{[\s\S]*remindFailed[\s\S]*\} else flash\(t\("remindSent"/);
  const fn = between(client, "export const remindTeamMember", "// Flipped → the current per-learner removal route");
  assert.match(fn, /reminded: reminderWentOut\(emailDelivery\.status\)/);
});

test("the device flow names the invited seat by its card, not by the address alone", () => {
  // Remove revokes a seat and the service keeps listing it ("Access removed"),
  // so from the second run on the invited address is on two cards: the earlier
  // removal and the new invitation. The card that holds BOTH the address and
  // the invited status is the only id for the seat an invitation creates.
  const flow = read(".maestro/flows/care-team-invitation-access.yaml");
  const steps = between(flow, '- tapOn:\n    id: "care-team-invite-send"', 'ROLE_LABEL: "Caregiver"');
  const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const CARD = [
    'id: "care-team-seat-[0-9a-f-]{36}"',
    "containsDescendants:",
    '- id: "care-team-seat-email-${MAESTRO_CARE_TEAM_INVITE_EMAIL}"',
    '- id: "care-team-seat-.*-status-invited"',
  ].map(esc).join("\\s+");
  const inCard = (id: string) => `${esc(`id: "${id}"`)}\\s+childOf:\\s+${CARD}`;

  // The wait for the invitation (its full 30 s), the status check and Remove
  // all look inside that card.
  assert.match(steps, new RegExp(`- scrollUntilVisible:\\s+element:\\s+${inCard("care-team-seat-.*-status-invited")}\\s+direction: DOWN\\s+timeout: 30000`));
  assert.match(steps, new RegExp(`- assertVisible:\\s+${inCard("care-team-seat-.*-status-invited")}`));
  assert.match(steps, new RegExp(`- tapOn:\\s+${inCard("care-team-seat-.*-remove")}`));
  // After Remove it is that card that must be gone.
  assert.match(steps, new RegExp(`- extendedWaitUntil:\\s+notVisible:\\s+${CARD}\\s+timeout: 30000`));

  // Never the address on its own: the earlier removal's card answers a wait on
  // it at once after Send, and keeps it on screen after Remove. In the flow the
  // address appears only as one of a card's two descendants.
  const addressLines = steps.split("\n").filter((line) => line.includes("care-team-seat-email-"));
  assert.equal(addressLines.length, 4);
  for (const line of addressLines) assert.match(line, /^\s+- id: "care-team-seat-email-\$\{MAESTRO_CARE_TEAM_INVITE_EMAIL\}"$/);

  // The screen gives the flow those ids: the card, and inside it the address,
  // the status and Remove.
  assert.match(careTeam, /<ParentCard key=\{m\.id\} testID=\{`care-team-seat-\$\{m\.id\}`\}>/);
  assert.match(careTeam, /testID=\{`care-team-seat-email-\$\{m\.email\}`\}/);
  assert.match(careTeam, /testID=\{`care-team-seat-\$\{m\.id\}-status-\$\{m\.status\}`\}/);
  assert.match(careTeam, /testID=\{`care-team-seat-\$\{m\.id\}-remove`\}/);
});
