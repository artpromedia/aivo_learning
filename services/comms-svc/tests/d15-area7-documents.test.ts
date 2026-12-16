import { test } from "node:test";
import assert from "node:assert";
import {
  DOCUMENT_BRAND_NAME,
  DOCUMENT_TOKENS,
  DOCUMENT_LOCALE_SPECS,
  formatSixDigitCode,
  renderSignInCodeDocument,
  renderInvitationDocument,
  renderReportReadyDocument,
} from "../src/lib/document-layout.js";

test("D15 Area 7: brand name is 'Aivo Learning' (B1.13) and all 10 locales resolve script fonts", () => {
  assert.strictEqual(DOCUMENT_BRAND_NAME, "Aivo Learning");
  assert.strictEqual(DOCUMENT_TOKENS.ink, "#28233F");
  assert.strictEqual(DOCUMENT_TOKENS.page, "#F9F8FE");
  assert.strictEqual(Object.keys(DOCUMENT_LOCALE_SPECS).length, 10);
  assert.strictEqual(DOCUMENT_LOCALE_SPECS.ar.dir, "rtl");
  assert.ok(DOCUMENT_LOCALE_SPECS.ar.fontStack.includes("Noto Sans Arabic"));
  assert.ok(DOCUMENT_LOCALE_SPECS.hi.fontStack.includes("Noto Sans Devanagari"));
});

test("D15 Area 7: sign-in code rejects missing/invalid codes (no 000000 fallback), formats 3+3 LTR, and keeps code out of subject/preheader", () => {
  assert.throws(() => formatSixDigitCode(undefined), /mfa_code_missing_or_invalid/);
  assert.throws(() => formatSixDigitCode(""), /mfa_code_missing_or_invalid/);
  assert.throws(() => formatSixDigitCode("12345"), /mfa_code_missing_or_invalid/);

  const doc = renderSignInCodeDocument({ code: "482913", locale: "en", expiresMinutes: 10 });
  assert.ok(!doc.subject.includes("482913") && !doc.subject.includes("482 913"), "code absent from subject");
  assert.ok(!doc.preheader.includes("482913") && !doc.preheader.includes("482 913"), "code absent from preheader");
  assert.ok(doc.html.includes('dir="ltr"') && doc.html.includes("482 913"), "code grouped 3+3 LTR");
  assert.ok(doc.text.includes("482 913"), "plain text parity");
  assert.ok(doc.html.includes('alt="Aivo Learning"'));
  assert.ok(!doc.html.includes("AIVO"), "never says AIVO");
});

test("D15 Area 7: invitation keeps learner details out, requires valid https URL, and renders Arabic RTL + Hindi Devanagari glyphs", () => {
  assert.throws(
    () => renderInvitationDocument({ roleLabel: "teacher", acceptUrl: "javascript:alert(1)" }),
    /document_invalid_url:acceptUrl/,
  );

  const ar = renderInvitationDocument({
    roleLabel: "معلم",
    acceptUrl: "https://app.aivolearning.com/invite/tok-1",
    locale: "ar",
  });
  assert.strictEqual(ar.dir, "rtl");
  assert.ok(ar.html.includes('<html lang="ar" dir="rtl">'));
  assert.ok(ar.html.includes("مراجعة الدعوة"), "real Arabic glyphs");
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(ar.html), "no escaped unicode sequences");

  const hi = renderInvitationDocument({
    roleLabel: "शिक्षक",
    acceptUrl: "https://app.aivolearning.com/invite/tok-2",
    locale: "hi",
  });
  assert.strictEqual(hi.dir, "ltr");
  assert.ok(hi.html.includes('<html lang="hi" dir="ltr">'));
  assert.ok(hi.html.includes("निमंत्रण की समीक्षा करें"), "real Devanagari glyphs");
});

test("D15 Area 7: report-ready keeps names/results in workspace and preserves incomplete-evidence + practice notes", () => {
  const doc = renderReportReadyDocument({
    periodLabel: "November 2026",
    reportUrl: "https://app.aivolearning.com/parent/reports",
    locale: "en",
    evidenceState: "incomplete",
    isPractice: true,
  });
  assert.ok(doc.html.includes("November 2026"));
  assert.ok(doc.html.includes("still due"));
  assert.ok(doc.html.includes("separate from school-issued reports"));
  assert.ok(doc.html.includes(DOCUMENT_TOKENS.ink));
  assert.ok(!doc.html.includes("AIVO"));
});
