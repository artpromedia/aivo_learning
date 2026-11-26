import type { AbstractIntlMessages } from "next-intl";
import type { Locale } from "./config";

/** Compose one shipped locale before applying any English fallback. */
export async function loadCatalog(locale: Locale): Promise<AbstractIntlMessages> {
  const [base, access] = await Promise.all([
    import(`../../messages/${locale}.json`),
    import(`../../messages/access/${locale}.json`),
  ]);
  const messages = base.default as AbstractIntlMessages;
  return { ...messages, auth: { ...(messages.auth as AbstractIntlMessages), access: access.default } };
}
