/**
 * Branded, email-safe shared layout (AIVO Design System — email handoff archetypes).
 *
 * Table-based markup, inline styles, web fonts (Fredoka headings / Nunito body) with Arial
 * fallback, and the hybrid-responsive pattern from the designs: every email table is fluid
 * (`.em-main` width:100% capped at 600px) so it scales even in clients that drop CSS, plus a
 * `@media (max-width:600px)` block in the head that Postmark preserves. Render fns compose these
 * partials with their content block + merge fields so the 12 archetypes don't duplicate markup.
 *
 * Images must be absolute https URLs (Postmark won't bundle local files); they're hosted under
 * EMAIL_ASSET_BASE_URL — a public CDN/bucket configured per environment.
 */
const BRAND = "#7C3AED";
const BRAND_DEEP = "#5B21B6";
export const BRAND_NAME = "AIVO Learning";

const ASSET_BASE_URL = (process.env.EMAIL_ASSET_BASE_URL || "https://assets.aivolearning.com/email").replace(/\/+$/, "");
const APP_BASE_URL = (process.env.EMAIL_APP_BASE_URL || "https://app.aivolearning.com").replace(/\/+$/, "");
export const LOGO_URL = `${ASSET_BASE_URL}/aivo-logo-purple.png`;
export const MASCOT_URL = `${ASSET_BASE_URL}/cloud-coach.png`;
export const HELP_URL = `${APP_BASE_URL}/help`;
export const PREFERENCES_URL = `${APP_BASE_URL}/settings/notifications`;

const FONT_HEAD = "'Fredoka',Arial,sans-serif";
const FONT_BODY = "'Nunito',Arial,sans-serif";

/** Escape interpolated caller data for HTML text + double-quoted attribute contexts. */
export function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Full email document: doctype + head (reset + responsive @media + web fonts) + centered card. */
export function emailShell(opts: { title: string; preheader?: string; pageBg?: string; cardBg?: string; rows: string }): string {
  const { title, preheader = "", pageBg = "#F1F5F9", cardBg = "#ffffff", rows } = opts;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;background:${pageBg};}
  img{border:0;line-height:100%;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}
  table{border-collapse:collapse;}
  a{text-decoration:none;}
  .em-main{width:100%;max-width:600px;}
  @media only screen and (max-width:600px){
    .em-main{width:100%!important;}
    .em-main > tbody > tr > td{padding-left:22px!important;padding-right:22px!important;}
    .em-h1{font-size:20px!important;line-height:1.3!important;}
  }
</style>
</head>
<body>
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;opacity:0;">${esc(preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${pageBg};">
  <tr><td align="center" style="padding:32px 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="em-main" style="background:${cardBg};border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,0.1);">
${rows}
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/** Logo header row (optionally with a bottom hairline, archetypes 02/04). */
export function brandHeader(opts: { width?: number; bordered?: boolean } = {}): string {
  const { width = 118, bordered = false } = opts;
  const pad = bordered ? "28px 40px 22px" : "28px 40px 0";
  const border = bordered ? "border-bottom:1px solid #F1F5F9;" : "";
  return `      <tr><td style="padding:${pad};${border}"><img src="${LOGO_URL}" alt="${BRAND_NAME}" width="${width}" style="display:block;"></td></tr>`;
}

/** Purple gradient hero band (archetypes 01/08) — mascot or emoji + title (+ subtitle).
 *  `title`/`subtitle` are pre-built HTML; callers escape any merge data first. */
export function heroBand(opts: { title: string; subtitle?: string; mascot?: boolean; emoji?: string }): string {
  const { title, subtitle = "", mascot = false, emoji = "" } = opts;
  const art = mascot
    ? `<img src="${MASCOT_URL}" alt="" width="116" style="display:block;margin:0 auto 6px;">`
    : emoji
      ? `<div style="font-size:42px;line-height:1;">${emoji}</div>`
      : "";
  return `      <tr><td style="padding:24px 40px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(135deg,${BRAND},${BRAND_DEEP});border-radius:20px;">
          <tr><td style="padding:32px 36px 28px;text-align:center;">
            ${art}
            <div class="em-h1" style="font-family:${FONT_HEAD};font-weight:700;font-size:26px;color:#ffffff;line-height:1.2;">${title}</div>
            ${subtitle ? `<div style="font-family:${FONT_BODY};font-size:15px;color:#E9D5FF;margin-top:8px;line-height:1.5;">${subtitle}</div>` : ""}
          </td></tr>
        </table>
      </td></tr>`;
}

/** White rounded body card (archetypes 01/08). `innerHtml` is pre-built HTML. */
export function bodyCard(innerHtml: string): string {
  return `      <tr><td style="padding:24px 40px 6px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:20px;">
          <tr><td style="padding:30px 34px;font-family:${FONT_BODY};">${innerHtml}</td></tr>
        </table>
      </td></tr>`;
}

/** Soft info card (archetype 02 "what you'll see", 03 stats, 07 detail). */
export function infoCard(innerHtml: string, opts: { bg?: string; border?: string } = {}): string {
  const { bg = "#F8FAFC", border = "#F1F5F9" } = opts;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};border:1px solid ${border};border-radius:16px;">
  <tr><td style="padding:18px 22px;font-family:${FONT_BODY};">${innerHtml}</td></tr>
</table>`;
}

/** Centered pill CTA (padded anchor on a rounded cell — renders in Outlook). */
export function pillButton(href: string, label: string, opts: { shadow?: boolean } = {}): string {
  const shadow = opts.shadow === false ? "" : "box-shadow:0 8px 20px rgba(124,58,237,0.3);";
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto;"><tr>
  <td style="border-radius:9999px;background:${BRAND};${shadow}">
    <a href="${href}" style="display:inline-block;padding:15px 34px;font-family:${FONT_HEAD};font-weight:600;font-size:16px;color:#ffffff;text-decoration:none;">${label}</a>
  </td></tr></table>`;
}

/** Trust strip (archetype 01) — compliance reassurance line. */
export function trustStrip(text = "COPPA &nbsp;·&nbsp; FERPA &nbsp;·&nbsp; SOC 2 &nbsp;·&nbsp; Your family's data stays private"): string {
  return `      <tr><td style="padding:18px 40px 6px;"><div style="text-align:center;font-family:${FONT_BODY};font-size:12px;font-weight:700;color:#64748B;letter-spacing:0.04em;">${text}</div></td></tr>`;
}

/** Footer rows — centered fine print + brand line + links. `lines` are pre-built HTML. */
export function brandFooter(opts: { lines?: string[]; links?: { label: string; href: string }[]; topBorder?: boolean } = {}): string {
  const { lines = [], links = [], topBorder = false } = opts;
  const border = topBorder ? "border-top:1px solid #F1F5F9;" : "";
  const linkHtml = links.map((l) => `<a href="${l.href}" style="color:${BRAND};text-decoration:none;">${l.label}</a>`).join(" &nbsp;·&nbsp; ");
  const blocks = [...lines, linkHtml]
    .filter(Boolean)
    .map((t) => `<p style="margin:0 0 4px;font-family:${FONT_BODY};font-size:12px;line-height:1.6;color:#94A3B8;text-align:center;">${t}</p>`)
    .join("");
  return `      <tr><td style="padding:20px 40px 30px;${border}">${blocks}</td></tr>`;
}
