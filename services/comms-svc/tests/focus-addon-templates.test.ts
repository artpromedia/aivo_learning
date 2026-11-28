/**
 * AIVO Focus add-on template rendering (pure, no DB).
 *
 * Invariants under test (design handoff + @aivo/billing-entitlements addons.ts):
 *   - all three lifecycle templates are registered,
 *   - the price is rendered ONLY from the passed amount variables (integer
 *     cents + currency) — never a hardcoded "$9.99" and never a bogus "$0.00"
 *     when no amount is supplied (device_included/contract origins),
 *   - purchase copy carries the add-on facts (per learner, no content change,
 *     linked devices, AIVO Pad included, cancel independently),
 *   - cancellation keeps access until period end and leaves the base plan
 *     unchanged,
 *   - the payment-issue notice is supportive: Focus STAYS ON while we retry —
 *     no punitive language.
 */
import { test } from "node:test";
import assert from "node:assert";
import { renderTemplate, AVAILABLE_TEMPLATES } from "../src/lib/templates.js";

test("all three focus add-on templates are registered", () => {
  for (const id of ["focus_addon_purchased", "focus_addon_cancel_scheduled", "focus_addon_payment_issue"]) {
    assert.ok(AVAILABLE_TEMPLATES.some((t) => t.id === id), `${id} missing from registry`);
  }
});

test("focus_addon_purchased renders the price from the passed cents, plus the add-on facts", () => {
  const r = renderTemplate("focus_addon_purchased", {
    name: "Jordan",
    learnerName: "Maya",
    amountCents: 999,
    currency: "usd",
    currentPeriodEnd: "2026-09-01T00:00:00.000Z",
    manageBillingLink: "https://app.aivolearning.com/parent/settings?tab=billing",
  });
  assert.match(r.subject, /AIVO Focus is active for Maya/);
  // Price comes from the variable (999 cents), formatted per learner per month.
  assert.ok(r.html.includes("$9.99 per learner per month"), "formatted per-learner price present");
  assert.ok(r.text.includes("$9.99 per learner per month"));
  // The add-on facts: devices covered, no content change, renewal date,
  // independent cancellation. The Pad is not mentioned for a learner without one.
  assert.match(r.text, /linked personal devices/);
  assert.doesNotMatch(r.text, /AIVO Pad/);
  assert.doesNotMatch(r.html, /AIVO Pad/);
  assert.match(r.text, /changes no learning content/);
  assert.ok(r.text.includes("September 1, 2026"), "renewal date formatted");
  assert.match(r.text, /cancel anytime, independently of your base plan/);
  assert.ok(r.html.includes("https://app.aivolearning.com/parent/settings?tab=billing"), "manage CTA link");
});

test("focus_addon emails mention the AIVO Pad only for a learner who has one", () => {
  const withPad = renderTemplate("focus_addon_purchased", { name: "Jordan", learnerName: "Maya", learnerHasAivoPad: true });
  assert.match(withPad.text, /Focus is included on their AIVO Pad/);
  const cancelWithPad = renderTemplate("focus_addon_cancel_scheduled", { name: "Jordan", learnerName: "Maya", learnerHasAivoPad: true });
  assert.match(cancelWithPad.text, /Focus stays included on Maya's AIVO Pad/);
  const cancelNoPad = renderTemplate("focus_addon_cancel_scheduled", { name: "Jordan", learnerName: "Maya" });
  assert.doesNotMatch(cancelNoPad.text, /AIVO Pad/);
  assert.doesNotMatch(cancelNoPad.html, /AIVO Pad/);
});

test("focus_addon_purchased never invents a price when no amount is passed", () => {
  // device_included / contract origins are never charged — the template must
  // not fabricate "$9.99" (hardcoded) or "$0.00" (formatted zero).
  const r = renderTemplate("focus_addon_purchased", { name: "Jordan", learnerName: "Maya" });
  assert.ok(!r.html.includes("$9.99"), "no hardcoded catalog price");
  assert.ok(!r.html.includes("$0.00"), "no fabricated zero price");
  assert.ok(!r.text.includes("$"), "text carries no price at all without an amount");
});

test("focus_addon_cancel_scheduled keeps access until period end, base plan unchanged", () => {
  const r = renderTemplate("focus_addon_cancel_scheduled", {
    name: "Jordan",
    learnerName: "Maya",
    effectiveAt: "2026-09-15T00:00:00.000Z",
    manageBillingLink: "https://app.aivolearning.com/parent/settings?tab=billing",
  });
  assert.match(r.subject, /cancellation for Maya is confirmed/);
  assert.match(r.text, /Focus stays on until September 15, 2026/);
  assert.match(r.text, /learning plan is unchanged/);
  assert.match(r.text, /never touches the base plan/);
  assert.ok(r.text.includes("https://app.aivolearning.com/parent/settings?tab=billing"), "resume link");
});

test("focus_addon_payment_issue is supportive: Focus stays on while we retry", () => {
  const r = renderTemplate("focus_addon_payment_issue", {
    name: "Jordan",
    learnerName: "Maya",
    amountDueCents: 999,
    currency: "usd",
    manageBillingLink: "https://app.aivolearning.com/parent/settings?tab=billing",
    hostedInvoiceUrl: "https://invoice.stripe.test/i/in_focus_1",
  });
  assert.match(r.subject, /Focus stays on for Maya/);
  // Amount from the variable, dunning-style.
  assert.ok(r.html.includes("$9.99"), "formatted amount present");
  // The supportive grace invariant (verbatim design intent).
  assert.match(r.text, /Focus stays on for Maya while you fix it/);
  assert.match(r.text, /sessions are not interrupted/);
  // No punitive language anywhere.
  for (const banned of [/suspended/i, /locked out/i, /penalt/i, /overdue/i]) {
    assert.ok(!banned.test(r.text), `punitive word ${banned} in text`);
    assert.ok(!banned.test(r.html), `punitive word ${banned} in html`);
  }
  assert.ok(r.html.includes("https://invoice.stripe.test/i/in_focus_1"), "hosted invoice link");
  assert.ok(r.html.includes("https://app.aivolearning.com/parent/settings?tab=billing"), "update-card CTA link");
});
