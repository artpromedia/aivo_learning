import { dirForLocale, type Locale } from "../i18n/config";

/** Wrap the marketing tree; sets lang + dir so Arabic renders RTL end-to-end. */
export function LocaleHtml({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <html lang={locale} dir={dirForLocale(locale)}>
      <body className="bg-subtle font-body text-ink-2">{children}</body>
    </html>
  );
}
