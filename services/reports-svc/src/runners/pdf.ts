/**
 * PDF rendering (Sprint 10).
 *
 * Production renders the branded HTML template (templates/report.html) to PDF
 * with Playwright in a separate worker pod, applying the tenant logo + colors
 * fetched from tenant-svc. In environments without a browser (CI unit tests,
 * dev), we return the rendered HTML bytes so the pipeline stays exercised and
 * the run still completes; `contentType` reflects what was actually produced.
 *
 * The Playwright path is loaded dynamically so the dependency stays optional.
 */
import type { ReportColumn } from "../registry/types.js";

export interface Branding {
  tenantName?: string;
  logoUrl?: string;
  primaryColor?: string;
  locale?: string;
}

/** D1 design tokens (packages/design-tokens/src/generated/tokens.css:5-24). */
export const REPORT_DOCUMENT_BRAND_NAME = "Aivo Learning" as const;
const REPORT_INK = "#28233F";
const REPORT_MUTED = "#5D5671";
const REPORT_LINE = "#E4E0EC";

const REPORT_LOCALE_FONTS: Record<string, { lang: string; dir: "ltr" | "rtl"; font: string }> = {
  en: { lang: "en", dir: "ltr", font: "'Inter',system-ui,sans-serif" },
  es: { lang: "es", dir: "ltr", font: "'Inter',system-ui,sans-serif" },
  fr: { lang: "fr", dir: "ltr", font: "'Inter',system-ui,sans-serif" },
  de: { lang: "de", dir: "ltr", font: "'Inter',system-ui,sans-serif" },
  pt: { lang: "pt", dir: "ltr", font: "'Inter',system-ui,sans-serif" },
  zh: { lang: "zh", dir: "ltr", font: "'Noto Sans SC','Inter',system-ui,sans-serif" },
  ja: { lang: "ja", dir: "ltr", font: "'Noto Sans JP','Inter',system-ui,sans-serif" },
  ko: { lang: "ko", dir: "ltr", font: "'Noto Sans KR','Inter',system-ui,sans-serif" },
  ar: { lang: "ar", dir: "rtl", font: "'Noto Sans Arabic','Inter',system-ui,sans-serif" },
  hi: { lang: "hi", dir: "ltr", font: "'Noto Sans Devanagari','Inter',system-ui,sans-serif" },
};

export type ReportLocale = keyof typeof REPORT_LOCALE_FONTS;

/**
 * F7 (#607 review): the only locales a report PDF renders in are the keys of
 * REPORT_LOCALE_FONTS. Anything else (absent, unknown, malformed) is English.
 */
export function resolveReportLocale(value: unknown): ReportLocale {
  if (typeof value !== "string") return "en";
  const primary = value.trim().toLowerCase().split(/[-_]/)[0] ?? "";
  return Object.prototype.hasOwnProperty.call(REPORT_LOCALE_FONTS, primary) ? primary : "en";
}

/**
 * The request's language (Accept-Language, forwarded by the web BFF): the
 * highest-weighted supported tag wins; a header with no supported tag, or no
 * header, is English. q=0 means "not acceptable" and is skipped.
 */
export function reportLocaleFromAcceptLanguage(header: unknown): ReportLocale {
  const raw = Array.isArray(header) ? header.join(",") : header;
  if (typeof raw !== "string" || !raw.trim()) return "en";
  const ranked = raw
    .split(",")
    .slice(0, 32)
    .map((part, index) => {
      const [tag, ...attrs] = part.trim().split(";");
      const qAttr = attrs.map((a) => a.trim()).find((a) => a.startsWith("q="));
      const q = qAttr === undefined ? 1 : Number(qAttr.slice(2));
      return { tag: (tag ?? "").trim(), q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((t) => t.tag && t.tag !== "*" && t.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const t of ranked) {
    const primary = t.tag.toLowerCase().split(/[-_]/)[0] ?? "";
    if (Object.prototype.hasOwnProperty.call(REPORT_LOCALE_FONTS, primary)) return primary;
  }
  return "en";
}

/** D15 Area 7 (IA-28): keep filenames free of learner names. */
export function buildProgressReportFilename(date: Date = new Date()): string {
  const iso = date.toISOString().slice(0, 10);
  return `progress-${iso}.pdf`;
}

export function renderReportHtml(
  title: string,
  columns: ReportColumn[],
  rows: Array<Record<string, unknown>>,
  branding: Branding = {},
): string {
  const accent = branding.primaryColor ?? REPORT_INK;
  const localeSpec = REPORT_LOCALE_FONTS[resolveReportLocale(branding.locale)];
  const brandLabel = branding.tenantName ?? REPORT_DOCUMENT_BRAND_NAME;
  const textAlign = localeSpec.dir === "rtl" ? "right" : "left";
  const lineHeight = localeSpec.lang === "ar" ? "1.55" : "1.4";
  const head = columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join("");
  const body = rows
    .map(
      (r) =>
        `<tr>${columns.map((c) => `<td>${escapeHtml(String(r[c.key] ?? ""))}</td>`).join("")}</tr>`,
    )
    .join("");
  return `<!doctype html><html lang="${localeSpec.lang}" dir="${localeSpec.dir}"><head><meta charset="utf-8"><style>
    @page{margin:15mm 16mm}
    body{font-family:${localeSpec.font};color:${REPORT_INK};background:#fff;margin:0;padding:15mm 16mm;font-size:11pt;line-height:${lineHeight}}
    header{display:flex;align-items:center;gap:12px;border-bottom:2px solid ${accent};padding-bottom:12px}
    h1{font-size:20pt;margin:0;color:${REPORT_INK}}
    table{width:100%;border-collapse:collapse;margin-top:16px;font-size:11pt}
    thead{display:table-header-group}
    tr{break-inside:avoid}
    th{background:${accent};color:#fff;text-align:${textAlign};padding:8px 10px}
    td{padding:8px 10px;border-bottom:1px solid ${REPORT_LINE};text-align:${textAlign}}
    .meta{color:${REPORT_MUTED};font-size:10.5pt;margin-top:4px}
  </style></head><body>
    <header>
      ${branding.logoUrl ? `<img src="${escapeHtml(branding.logoUrl)}" height="32" alt="${escapeHtml(brandLabel)}">` : ""}
      <div><h1>${escapeHtml(title)}</h1>
      <div class="meta">${escapeHtml(brandLabel)} · ${new Date().toISOString()}</div></div>
    </header>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
  </body></html>`;
}

export interface PdfResult {
  buffer: Buffer;
  /** application/pdf when Playwright rendered, else text/html. */
  contentType: string;
}

export async function renderReportPdf(
  title: string,
  columns: ReportColumn[],
  rows: Array<Record<string, unknown>>,
  branding: Branding = {},
): Promise<PdfResult> {
  const html = renderReportHtml(title, columns, rows, branding);
  try {
    // Variable specifier keeps `playwright` an optional runtime dep (not a
    // build-time dependency of reports-svc — it lives in the PDF worker pod).
    const playwrightModule = "playwright";
    const mod = (await import(playwrightModule)) as unknown as {
      chromium?: { launch: () => Promise<any> };
    };
    if (mod.chromium) {
      const browser = await mod.chromium.launch();
      try {
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: "load" });
        const buffer: Buffer = await page.pdf({ format: "A4", printBackground: true });
        return { buffer, contentType: "application/pdf" };
      } finally {
        await browser.close();
      }
    }
  } catch {
    // Playwright unavailable → fall back to HTML bytes.
  }
  return { buffer: Buffer.from(html, "utf8"), contentType: "text/html; charset=utf-8" };
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
