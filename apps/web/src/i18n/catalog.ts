import type { AbstractIntlMessages } from "next-intl";
import type { Locale } from "./config";

/** Compose one shipped locale before applying any English fallback. */
export async function loadCatalog(locale: Locale): Promise<AbstractIntlMessages> {
  const [base, access] = await Promise.all([
    import(`../../messages/${locale}.json`),
    import(`../../messages/access/${locale}.json`),
  ]);
  const messages = base.default as AbstractIntlMessages;
  // Auth-only pages receive a limited catalog. Preserve the same translated
  // labels without sending the onboarding, caregiver or parent sections.
  const authAccess = {
    ...access.default,
    pinChild: base.default.onboarding.yourChild,
    invitedBy: base.default.caregiver.access.invitedBy,
    invitationRole: base.default.parent.settings.account.profile.role,
  };
  return { ...messages, auth: { ...(messages.auth as AbstractIntlMessages), access: authAccess } };
}
