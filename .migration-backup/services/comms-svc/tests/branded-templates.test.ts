/**
 * Branded email archetypes — reference pair (welcome = 01, collaboration_invite = 02).
 * Asserts the shared email-safe layout, the archetype markup + merge fields, role-awareness,
 * data escaping, and that the (correct, role-aware) subject + plain-text parts are preserved.
 */
import { test } from "node:test";
import assert from "node:assert";
import { renderTemplate, AVAILABLE_TEMPLATES } from "../src/lib/templates.js";

const sharedLayoutAsserts = (html: string) => {
  // hybrid-responsive shell shared by every archetype
  assert.ok(html.includes('class="em-main"'), "fluid 600px-capped table");
  assert.ok(html.includes("@media only screen and (max-width:600px)"), "responsive media query");
  // branded, CDN-hosted logo (absolute https — Postmark won't bundle local files)
  assert.match(html, /https:\/\/[^"']+\/aivo-logo-purple\.png/);
  // pill CTA
  assert.ok(html.includes("border-radius:9999px"), "pill button");
  // every merge field resolved — no mustache leaks
  assert.ok(!html.includes("{{"), "no unresolved {{mustache}}");
};

test("welcome + collaboration_invite are registered", () => {
  assert.ok(AVAILABLE_TEMPLATES.some((t) => t.id === "welcome"));
  assert.ok(AVAILABLE_TEMPLATES.some((t) => t.id === "collaboration_invite"));
});

test("welcome (01) renders branded hero + steps, preserves subject/text", () => {
  const r = renderTemplate("welcome", { name: "Ada", dashboardUrl: "https://app.aivolearning.com/parent/home" });
  // subject + text unchanged from the service contract
  assert.strictEqual(r.subject, "Welcome to AIVO Learning, Ada!");
  assert.ok(r.text.startsWith("Welcome to AIVO Learning!"));
  assert.ok(r.text.includes("parent assessment"));
  // branded archetype markup
  sharedLayoutAsserts(r.html);
  assert.ok(r.html.includes("Welcome to AIVO, Ada!"), "hero greeting");
  assert.ok(r.html.includes("Go to Dashboard"), "CTA label");
  assert.ok(r.html.includes("https://app.aivolearning.com/parent/home"), "CTA href = dashboardUrl");
  assert.ok(r.html.includes("COPPA"), "trust strip");
  assert.match(r.html, /https:\/\/[^"']+\/cloud-coach\.png/, "mascot hero art");
});

test("collaboration_invite (02) is role-aware and preserves subject/text", () => {
  const r = renderTemplate("collaboration_invite", {
    inviterName: "Sarah Hill",
    learnerName: "Liam",
    role: "teacher",
    acceptUrl: "https://app.aivolearning.com/invite/abc123",
  });
  assert.strictEqual(r.subject, "Sarah Hill invited you to Liam's learning team");
  assert.ok(r.text.includes("as a teacher"));
  sharedLayoutAsserts(r.html);
  // role-aware badge (uppercased) + content
  assert.ok(r.html.includes("YOU'RE INVITED AS TEACHER"), "role badge");
  assert.ok(r.html.includes("Sarah Hill invited you to support Liam"));
  assert.ok(r.html.includes("WHAT YOU'LL BE ABLE TO SEE"), "info card");
  assert.ok(r.html.includes("Accept &amp; join the team"), "CTA label");
  assert.ok(r.html.includes("https://app.aivolearning.com/invite/abc123"), "CTA href = acceptUrl");
});

test("a different role swaps the badge wording (role passthrough)", () => {
  const r = renderTemplate("collaboration_invite", { inviterName: "P", learnerName: "L", role: "therapist", acceptUrl: "#" });
  assert.ok(r.html.includes("YOU'RE INVITED AS THERAPIST"));
});

test("caller data is HTML-escaped (no injection into the email body)", () => {
  const r = renderTemplate("welcome", { name: "Tom & <Jerry>", dashboardUrl: 'https://x/"onerror' });
  assert.ok(r.html.includes("Tom &amp; &lt;Jerry&gt;"), "name escaped in HTML");
  assert.ok(!r.html.includes("<Jerry>"), "no raw angle-bracket injection");
  assert.ok(!r.html.includes('"onerror'), "attribute-context quote escaped");
});

test("every registered template renders the shared branded shell (all 38 ids)", () => {
  const sample: Record<string, unknown> = {
    name: "Ada", learnerName: "Liam", learnerFirstName: "Liam", inviterName: "Sarah Hill", role: "teacher",
    dashboardUrl: "https://app.x/d", acceptUrl: "https://app.x/a", inviteUrl: "https://app.x/i",
    resetUrl: "https://app.x/r", verifyUrl: "https://app.x/v", reviewUrl: "https://app.x/rev",
    iepUrl: "https://app.x/iep", sessionUrl: "https://app.x/s", contributeUrl: "https://app.x/c",
    contributionsUrl: "https://app.x/cu", renewalUrl: "https://app.x/p", url: "https://app.x/u",
    loginUrl: "https://app.x/l", code: "123456", tempPassword: "Temp#1234", milestone: "a 10-day streak",
    tutorName: "Sage", goalName: "Phonics", topTitle: "Raise delivery level", districtName: "Oakland USD",
    schoolName: "Lincoln Elementary", childName: "Liam", teacherName: "Ms. Alvarez", roleLabel: "teacher",
    section: "Goals", snippet: "Great progress this week", summary: "Read-aloud is now on", response: "approved",
    period: "this week", decision: "eligible", count: 2, daysLeft: 3, hoursLeft: 6, kind: "teacher",
    trialEndDate: "2026-07-01", title: "Heads up", message: "Something happened.", actionUrl: "https://app.x/g",
    items: [{ label: "Read-aloud", reasoning: "helps focus" }],
  };
  for (const t of AVAILABLE_TEMPLATES) {
    const r = renderTemplate(t.id, sample);
    assert.ok(r.subject.length > 0, `${t.id}: non-empty subject`);
    assert.equal(typeof r.text, "string", `${t.id}: text part present`);
    assert.ok(r.html.includes('class="em-main"'), `${t.id}: branded shell`);
    assert.ok(r.html.includes("@media only screen and (max-width:600px)"), `${t.id}: responsive`);
    assert.match(r.html, /https:\/\/[^"']+\/aivo-logo-purple\.png/, `${t.id}: branded logo`);
    assert.ok(!r.html.includes("{{"), `${t.id}: no unresolved mustache`);
    assert.ok(!r.html.includes('class="title"') && !r.html.includes('class="body-text"'), `${t.id}: no legacy markup`);
  }
});
