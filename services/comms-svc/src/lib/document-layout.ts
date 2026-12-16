/**
 * D15 Area 7 — One-product document layout & localized email renderers
 * (one-product/document-design-handoff.md, B1.13, B1.28, MT-13).
 *
 * Constants are derived directly from packages/design-tokens/src/generated/tokens.css:5-24
 * until the lead coordinates a generated @aivo/design-tokens/document export.
 */
import { esc, escUrl, HELP_URL, LOGO_URL } from "./email-layout.js";

/** Owner decision B1.13 (2026-12-16): product name in text and logo alt text. */
export const DOCUMENT_BRAND_NAME = "Aivo Learning" as const;

/** D1 design tokens from packages/design-tokens/src/generated/tokens.css:5-24. */
export const DOCUMENT_TOKENS = {
  page: "#F9F8FE",
  surface: "#FFFFFF",
  soft: "#F1F0F6",
  line: "#E4E0EC",
  ink: "#28233F",
  muted: "#5D5671",
  accent: "#6331C8",
  focus: "#1649AD",
  actionText: "#FFFFFF",
} as const;

export type DocumentLocale = "en" | "es" | "fr" | "de" | "pt" | "zh" | "ja" | "ko" | "ar" | "hi";

export interface DocumentLocaleSpec {
  locale: DocumentLocale;
  dir: "ltr" | "rtl";
  fontStack: string;
}

const SYSTEM_FALLBACK = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";

export const DOCUMENT_LOCALE_SPECS: Record<DocumentLocale, DocumentLocaleSpec> = {
  en: { locale: "en", dir: "ltr", fontStack: `'Inter',${SYSTEM_FALLBACK}` },
  es: { locale: "es", dir: "ltr", fontStack: `'Inter',${SYSTEM_FALLBACK}` },
  fr: { locale: "fr", dir: "ltr", fontStack: `'Inter',${SYSTEM_FALLBACK}` },
  de: { locale: "de", dir: "ltr", fontStack: `'Inter',${SYSTEM_FALLBACK}` },
  pt: { locale: "pt", dir: "ltr", fontStack: `'Inter',${SYSTEM_FALLBACK}` },
  zh: { locale: "zh", dir: "ltr", fontStack: `'Noto Sans SC','Inter',${SYSTEM_FALLBACK}` },
  ja: { locale: "ja", dir: "ltr", fontStack: `'Noto Sans JP','Inter',${SYSTEM_FALLBACK}` },
  ko: { locale: "ko", dir: "ltr", fontStack: `'Noto Sans KR','Inter',${SYSTEM_FALLBACK}` },
  ar: { locale: "ar", dir: "rtl", fontStack: `'Noto Sans Arabic','Inter',${SYSTEM_FALLBACK}` },
  hi: { locale: "hi", dir: "ltr", fontStack: `'Noto Sans Devanagari','Inter',${SYSTEM_FALLBACK}` },
};

export function resolveDocumentLocale(locale?: string): DocumentLocaleSpec {
  const norm = (locale ?? "en").trim().toLowerCase().split("-")[0] as DocumentLocale;
  return DOCUMENT_LOCALE_SPECS[norm] ?? DOCUMENT_LOCALE_SPECS.en;
}

function assertValidHttpsUrl(url: string, fieldName: string): string {
  const trimmed = (url ?? "").trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`document_invalid_url:${fieldName}`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`document_invalid_url:${fieldName}`);
  }
  return trimmed;
}

/** Format a 6-digit verification code as `3 + 3` LTR (`123 456`). Throws on missing/invalid code. */
export function formatSixDigitCode(raw: string | undefined | null): string {
  const digits = (raw ?? "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(digits)) {
    throw new Error("mfa_code_missing_or_invalid");
  }
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)}`;
}

interface DocumentStrings {
  codeType: string;
  codeSubject: string;
  codeHeading: string;
  codeIntro: string;
  codeExpiry: (mins: number) => string;
  codeWarning: string;
  inviteType: string;
  inviteSubject: (role: string) => string;
  inviteHeading: (role: string) => string;
  inviteBody: (role: string) => string;
  inviteNoAccess: string;
  inviteCta: string;
  reportType: string;
  reportSubject: (period: string) => string;
  reportHeading: (period: string) => string;
  reportBody: string;
  reportIncomplete: string;
  reportPracticeNote: string;
  reportCta: string;
  helpLabel: string;
}

const STRINGS: Record<DocumentLocale, DocumentStrings> = {
  en: {
    codeType: "Sign-in code",
    codeSubject: `Your ${DOCUMENT_BRAND_NAME} sign-in code`,
    codeHeading: "Use this code to sign in",
    codeIntro: `Enter this one-time code on ${DOCUMENT_BRAND_NAME} to finish signing in.`,
    codeExpiry: (m) => `This code expires in ${m} minutes.`,
    codeWarning: `${DOCUMENT_BRAND_NAME} will never ask you for this code. If you did not request it, you can safely ignore this email.`,
    inviteType: "Invitation",
    inviteSubject: (role) => `You are invited to ${DOCUMENT_BRAND_NAME} as a ${role}`,
    inviteHeading: (role) => `Review your ${role} invitation`,
    inviteBody: (role) => `You have been invited to join ${DOCUMENT_BRAND_NAME} as a ${role}. Sign in with the invited email address to review the invitation before accepting.`,
    inviteNoAccess: "Opening this email does not grant access. You will review the offered role before accepting.",
    inviteCta: "Review invitation",
    reportType: "Progress report",
    reportSubject: (p) => `Your ${DOCUMENT_BRAND_NAME} progress report for ${p} is ready`,
    reportHeading: (p) => `Progress report ready (${p})`,
    reportBody: "Sign in to your workspace to read the full report. Learner names and results stay inside your signed-in workspace.",
    reportIncomplete: "Some evidence for this period is still due and is marked as incomplete inside the report.",
    reportPracticeNote: "Practice summaries are separate from school-issued reports.",
    reportCta: "Open workspace",
    helpLabel: "Help center",
  },
  ar: {
    codeType: "رمز تسجيل الدخول",
    codeSubject: `رمز تسجيل الدخول إلى ${DOCUMENT_BRAND_NAME}`,
    codeHeading: "استخدم هذا الرمز لتسجيل الدخول",
    codeIntro: `أدخل هذا الرمز المؤقت في ${DOCUMENT_BRAND_NAME} لإكمال تسجيل الدخول.`,
    codeExpiry: (m) => `تنتهي صلاحية هذا الرمز خلال ${m} دقيقة.`,
    codeWarning: `لن تطلب منك ${DOCUMENT_BRAND_NAME} هذا الرمز أبداً. إذا لم تطلبه، يمكنك تجاهل هذه الرسالة.`,
    inviteType: "دعوة",
    inviteSubject: (role) => `دعوة للانضمام إلى ${DOCUMENT_BRAND_NAME} بدور ${role}`,
    inviteHeading: (role) => `راجع دعوتك بدور ${role}`,
    inviteBody: (role) => `تمت دعوتك للانضمام إلى ${DOCUMENT_BRAND_NAME} بدور ${role}. سجّل الدخول بالبريد المدعو لمراجعة الدعوة قبل قبولها.`,
    inviteNoAccess: "فتح هذه الرسالة لا يمنح صلاحية وصول. ستراجع الدور المعروض قبل القبول.",
    inviteCta: "مراجعة الدعوة",
    reportType: "تقرير التقدم",
    reportSubject: (p) => `تقرير التقدم في ${DOCUMENT_BRAND_NAME} للفترة ${p} جاهز`,
    reportHeading: (p) => `تقرير التقدم جاهز (${p})`,
    reportBody: "سجّل الدخول إلى مساحة العمل لقراءة التقرير الكامل. تبقى أسماء المتعلمين والنتائج داخل مساحة العمل.",
    reportIncomplete: "لا تزال بعض الشواهد لهذه الفترة قيد الاستكمال وهي مميزة كغير مكتملة داخل التقرير.",
    reportPracticeNote: "ملخصات التدريب منفصلة عن التقارير الصادرة عن المدرسة.",
    reportCta: "فتح مساحة العمل",
    helpLabel: "مركز المساعدة",
  },
  hi: {
    codeType: "साइन-इन कोड",
    codeSubject: `आपका ${DOCUMENT_BRAND_NAME} साइन-इन कोड`,
    codeHeading: "साइन इन करने के लिए इस कोड का उपयोग करें",
    codeIntro: `साइन इन पूरा करने के लिए ${DOCUMENT_BRAND_NAME} पर यह एक-बार का कोड दर्ज करें।`,
    codeExpiry: (m) => `यह कोड ${m} मिनट में समाप्त हो जाएगा।`,
    codeWarning: `${DOCUMENT_BRAND_NAME} आपसे यह कोड कभी नहीं मांगेगा। यदि आपने इसका अनुरोध नहीं किया है, तो इस ईमेल को अनदेखा करें।`,
    inviteType: "निमंत्रण",
    inviteSubject: (role) => `आपको ${DOCUMENT_BRAND_NAME} पर ${role} के रूप में आमंत्रित किया गया है`,
    inviteHeading: (role) => `अपने ${role} निमंत्रण की समीक्षा करें`,
    inviteBody: (role) => `आपको ${DOCUMENT_BRAND_NAME} में ${role} के रूप में शामिल होने के लिए आमंत्रित किया गया है। स्वीकार करने से पहले आमंत्रित ईमेल से साइन इन करके समीक्षा करें।`,
    inviteNoAccess: "इस ईमेल को खोलने से कोई पहुंच नहीं मिलती। स्वीकार करने से पहले आप भूमिका की समीक्षा करेंगे।",
    inviteCta: "निमंत्रण की समीक्षा करें",
    reportType: "प्रगति रिपोर्ट",
    reportSubject: (p) => `${p} के लिए आपकी ${DOCUMENT_BRAND_NAME} प्रगति रिपोर्ट तैयार है`,
    reportHeading: (p) => `प्रगति रिपोर्ट तैयार है (${p})`,
    reportBody: "पूरी रिपोर्ट पढ़ने के लिए अपने कार्यक्षेत्र में साइन इन करें। शिक्षार्थी के नाम और परिणाम सुरक्षित कार्यक्षेत्र में रहते हैं।",
    reportIncomplete: "इस अवधि के कुछ साक्ष्य अभी लंबित हैं और रिपोर्ट में अपूर्ण के रूप में चिह्नित हैं।",
    reportPracticeNote: "अभ्यास सारांश विद्यालय द्वारा जारी रिपोर्ट से अलग होते हैं।",
    reportCta: "कार्यक्षेत्र खोलें",
    helpLabel: "सहायता केंद्र",
  },
  // Remaining 7 locales fall back to English catalogue strings until native review lands
  es: null as unknown as DocumentStrings,
  fr: null as unknown as DocumentStrings,
  de: null as unknown as DocumentStrings,
  pt: null as unknown as DocumentStrings,
  zh: null as unknown as DocumentStrings,
  ja: null as unknown as DocumentStrings,
  ko: null as unknown as DocumentStrings,
};

function stringsFor(locale: DocumentLocale): DocumentStrings {
  return STRINGS[locale] ?? STRINGS.en;
}

function renderDocumentShell(opts: {
  locale: DocumentLocaleSpec;
  title: string;
  preheader: string;
  docType: string;
  heading: string;
  sentAtLabel?: string;
  bodyHtml: string;
  cta?: { href: string; label: string };
  guidanceHtml?: string;
  helpLabel: string;
}): string {
  const { locale, title, preheader, docType, heading, sentAtLabel, bodyHtml, cta, guidanceHtml, helpLabel } = opts;
  const align = locale.dir === "rtl" ? "right" : "left";
  const ctaBlock = cta
    ? `<div style="margin:22px 0 0;"><a href="${escUrl(cta.href)}" style="display:inline-block;min-height:44px;line-height:44px;padding:0 24px;border-radius:12px;background:${DOCUMENT_TOKENS.ink};color:${DOCUMENT_TOKENS.actionText};font-family:${locale.fontStack};font-size:16px;font-weight:600;text-decoration:none;">${esc(cta.label)}</a></div>`
    : "";
  const guidanceBlock = guidanceHtml
    ? `<div style="margin:22px 0 0;padding:16px 18px;border-radius:12px;background:${DOCUMENT_TOKENS.soft};color:${DOCUMENT_TOKENS.ink};font-size:14px;line-height:1.55;">${guidanceHtml}</div>`
    : "";
  return `<!DOCTYPE html>
<html lang="${locale.locale}" dir="${locale.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:${DOCUMENT_TOKENS.page};color:${DOCUMENT_TOKENS.ink};font-family:${locale.fontStack};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${DOCUMENT_TOKENS.page};">
  <tr><td align="center" style="padding:24px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:680px;background:${DOCUMENT_TOKENS.surface};border:1px solid ${DOCUMENT_TOKENS.line};border-radius:16px;">
      <tr><td align="${align}" style="padding:28px 32px;font-family:${locale.fontStack};font-size:16px;line-height:1.55;color:${DOCUMENT_TOKENS.ink};">
        <img src="${LOGO_URL}" alt="${DOCUMENT_BRAND_NAME}" width="112" style="display:block;border:0;margin-bottom:20px;">
        <div style="font-size:14px;font-weight:600;color:${DOCUMENT_TOKENS.muted};margin:0 0 6px;">${esc(docType)}</div>
        <h1 style="margin:0 0 8px;font-size:26px;line-height:1.25;font-weight:700;color:${DOCUMENT_TOKENS.ink};">${esc(heading)}</h1>
        ${sentAtLabel ? `<div style="font-size:14px;color:${DOCUMENT_TOKENS.muted};margin:0 0 18px;">${esc(sentAtLabel)}</div>` : ""}
        <div style="margin:14px 0 0;">${bodyHtml}</div>
        ${ctaBlock}
        ${guidanceBlock}
        <div style="margin-top:24px;padding-top:16px;border-top:1px solid ${DOCUMENT_TOKENS.line};font-size:14px;color:${DOCUMENT_TOKENS.muted};">
          ${DOCUMENT_BRAND_NAME} &nbsp;·&nbsp; <a href="${escUrl(HELP_URL)}" style="color:${DOCUMENT_TOKENS.ink};text-decoration:underline;">${esc(helpLabel)}</a>
        </div>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

export interface RenderedDocumentEmail {
  subject: string;
  preheader: string;
  html: string;
  text: string;
  locale: DocumentLocale;
  dir: "ltr" | "rtl";
}

export function renderSignInCodeDocument(input: {
  code: string | undefined | null;
  locale?: string;
  expiresMinutes?: number;
  sentAtLabel?: string;
}): RenderedDocumentEmail {
  const formattedCode = formatSixDigitCode(input.code);
  const spec = resolveDocumentLocale(input.locale);
  const s = stringsFor(spec.locale);
  const expiryLine =
    typeof input.expiresMinutes === "number" && input.expiresMinutes > 0
      ? s.codeExpiry(input.expiresMinutes)
      : "";
  const bodyHtml = `<p style="margin:0 0 16px;">${esc(s.codeIntro)}</p>
<div dir="ltr" style="display:inline-block;padding:14px 24px;border-radius:12px;background:${DOCUMENT_TOKENS.soft};border:1px solid ${DOCUMENT_TOKENS.line};font-family:'JetBrains Mono','Courier New',monospace;font-size:28px;font-weight:700;letter-spacing:0.12em;color:${DOCUMENT_TOKENS.ink};">${esc(formattedCode)}</div>
${expiryLine ? `<p style="margin:14px 0 0;font-size:14px;color:${DOCUMENT_TOKENS.muted};">${esc(expiryLine)}</p>` : ""}`;
  const html = renderDocumentShell({
    locale: spec,
    title: s.codeSubject,
    preheader: s.codeHeading,
    docType: s.codeType,
    heading: s.codeHeading,
    sentAtLabel: input.sentAtLabel,
    bodyHtml,
    guidanceHtml: esc(s.codeWarning),
    helpLabel: s.helpLabel,
  });
  const text = [
    s.codeSubject,
    "",
    s.codeIntro,
    formattedCode,
    expiryLine,
    s.codeWarning,
  ]
    .filter(Boolean)
    .join("\n");
  return { subject: s.codeSubject, preheader: s.codeHeading, html, text, locale: spec.locale, dir: spec.dir };
}

export function renderInvitationDocument(input: {
  roleLabel: string;
  acceptUrl: string;
  locale?: string;
  sentAtLabel?: string;
}): RenderedDocumentEmail {
  const safeUrl = assertValidHttpsUrl(input.acceptUrl, "acceptUrl");
  const roleLabel = input.roleLabel.trim() || "team member";
  const spec = resolveDocumentLocale(input.locale);
  const s = stringsFor(spec.locale);
  const subject = s.inviteSubject(roleLabel);
  const heading = s.inviteHeading(roleLabel);
  const body = s.inviteBody(roleLabel);
  const html = renderDocumentShell({
    locale: spec,
    title: subject,
    preheader: heading,
    docType: s.inviteType,
    heading,
    sentAtLabel: input.sentAtLabel,
    bodyHtml: `<p style="margin:0;">${esc(body)}</p>`,
    cta: { href: safeUrl, label: s.inviteCta },
    guidanceHtml: esc(s.inviteNoAccess),
    helpLabel: s.helpLabel,
  });
  const text = [subject, "", body, s.inviteNoAccess, `${s.inviteCta}: ${safeUrl}`].join("\n");
  return { subject, preheader: heading, html, text, locale: spec.locale, dir: spec.dir };
}

export function renderReportReadyDocument(input: {
  periodLabel: string;
  reportUrl: string;
  locale?: string;
  evidenceState?: "complete" | "incomplete";
  isPractice?: boolean;
  sentAtLabel?: string;
}): RenderedDocumentEmail {
  const safeUrl = assertValidHttpsUrl(input.reportUrl, "reportUrl");
  const periodLabel = input.periodLabel.trim() || "current period";
  const spec = resolveDocumentLocale(input.locale);
  const s = stringsFor(spec.locale);
  const subject = s.reportSubject(periodLabel);
  const heading = s.reportHeading(periodLabel);
  const guidanceParts: string[] = [];
  if (input.evidenceState === "incomplete") guidanceParts.push(s.reportIncomplete);
  if (input.isPractice) guidanceParts.push(s.reportPracticeNote);
  const html = renderDocumentShell({
    locale: spec,
    title: subject,
    preheader: heading,
    docType: s.reportType,
    heading,
    sentAtLabel: input.sentAtLabel,
    bodyHtml: `<p style="margin:0;">${esc(s.reportBody)}</p>`,
    cta: { href: safeUrl, label: s.reportCta },
    guidanceHtml: guidanceParts.length ? guidanceParts.map(esc).join("<br>") : undefined,
    helpLabel: s.helpLabel,
  });
  const text = [subject, "", s.reportBody, ...guidanceParts, `${s.reportCta}: ${safeUrl}`].join("\n");
  return { subject, preheader: heading, html, text, locale: spec.locale, dir: spec.dir };
}
