/**
 * B05 (G-062) — per-template open/click tracking policy, applied by both
 * provider senders. Default off; on only for newsletter_confirmation.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Models } from "postmark";
import { _sendEmailDirect, _sendTemplateEmailDirect } from "../src/lib/postmark.js";
import { _sendEmailViaSendgrid } from "../src/providers/sendgrid.js";
import { AVAILABLE_TEMPLATES, templateTracking } from "../src/lib/templates.js";

function fakePostmark() {
  const calls: any[] = [];
  const ok = async (msg: any) => {
    calls.push(msg);
    return { ErrorCode: 0, MessageID: `pm-${calls.length}`, Message: "OK" };
  };
  return { calls, client: { sendEmail: ok, sendEmailWithTemplate: ok, sendEmailBatch: async () => [] } as any };
}

function fakeSendgridFetch() {
  const bodies: any[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 202, headers: { "x-message-id": `sg-${bodies.length}` } });
  }) as unknown as typeof fetch;
  return { bodies, fetchImpl };
}

const SG_ENV = { SENDGRID_API_KEY: "SG.test", INTERNAL_SERVICE_KEY: "k" } as NodeJS.ProcessEnv;

for (const tag of ["iep_update", "mfa_code"]) {
  test(`${tag}: Postmark sends with TrackOpens false and TrackLinks None`, async () => {
    const pm = fakePostmark();
    await _sendEmailDirect({ to: "p@example.test", subject: "s", htmlBody: "<a href='https://app.test/x'>x</a>", tag }, pm.client);
    assert.equal(pm.calls[0].TrackOpens, false);
    assert.equal(pm.calls[0].TrackLinks, Models.LinkTrackingOptions.None);
    assert.equal(pm.calls[0].Headers, undefined, "transactional mail carries no List-Unsubscribe");
  });

  test(`${tag}: SendGrid sends with click and open tracking disabled`, async () => {
    const sg = fakeSendgridFetch();
    await _sendEmailViaSendgrid(
      { to: "p@example.test", subject: "s", htmlBody: "<p>x</p>", tag },
      sg.fetchImpl,
      { ...SG_ENV, SENDGRID_LINK_BRANDING_SSL: "true" },
    );
    assert.deepEqual(sg.bodies[0].tracking_settings, {
      click_tracking: { enable: false, enable_text: false },
      open_tracking: { enable: false },
    });
    assert.equal(sg.bodies[0].headers, undefined);
  });
}

test("mfa_code as a Postmark server-template send is untracked too", async () => {
  const pm = fakePostmark();
  await _sendTemplateEmailDirect({ to: "p@example.test", templateAlias: "mfa_code", templateModel: { code: "1" } }, pm.client);
  assert.equal(pm.calls[0].TrackOpens, false);
  assert.equal(pm.calls[0].TrackLinks, Models.LinkTrackingOptions.None);
});

test("newsletter_confirmation: tracking on (Postmark)", async () => {
  const pm = fakePostmark();
  await _sendEmailDirect({ to: "n@example.test", subject: "s", htmlBody: "<p>x</p>", tag: "newsletter_confirmation" }, pm.client);
  assert.equal(pm.calls[0].TrackOpens, true);
  assert.equal(pm.calls[0].TrackLinks, Models.LinkTrackingOptions.HtmlAndText);
});

test("newsletter_confirmation: tracking on (SendGrid, once link-branding SSL is declared ready)", async () => {
  const on = fakeSendgridFetch();
  await _sendEmailViaSendgrid(
    { to: "n@example.test", subject: "s", htmlBody: "<p>x</p>", tag: "newsletter_confirmation" },
    on.fetchImpl,
    { ...SG_ENV, SENDGRID_LINK_BRANDING_SSL: "true" },
  );
  assert.deepEqual(on.bodies[0].tracking_settings, {
    click_tracking: { enable: true, enable_text: true },
    open_tracking: { enable: true },
  });

  // Without the SSL flag the tracked links would be broken, so SendGrid stays off.
  const off = fakeSendgridFetch();
  await _sendEmailViaSendgrid(
    { to: "n@example.test", subject: "s", htmlBody: "<p>x</p>", tag: "newsletter_confirmation" },
    off.fetchImpl,
    SG_ENV,
  );
  assert.equal(off.bodies[0].tracking_settings.click_tracking.enable, false);
  assert.equal(off.bodies[0].tracking_settings.open_tracking.enable, false);
});

test("policy table: only newsletter_confirmation is tracked; unknown and untagged mail is not", () => {
  const tracked = AVAILABLE_TEMPLATES.map((t) => t.id).filter((id) => templateTracking(id) === "on");
  assert.deepEqual(tracked, ["newsletter_confirmation"]);
  for (const id of ["password_reset", "verify_email", "staff_credentials", "parent_invite", "payment_failed", "iep_anything"]) {
    assert.equal(templateTracking(id), "off", id);
  }
  assert.equal(templateTracking(undefined), "off");
  assert.equal(templateTracking("custom"), "off");
});
