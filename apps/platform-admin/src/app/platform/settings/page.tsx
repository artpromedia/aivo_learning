import { getTranslations } from "next-intl/server";
import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import {
  getActiveSessions, getApiKeys, getWebhooks, getIntegrations, getNotificationPrefs,
} from "@/lib/platform-api/server";
import { languageAnnouncements } from "@/i18n/announcements";
import { LanguageSettingsCard } from "./LanguageSettingsCard";
import { SettingsClient } from "./SettingsClient";

/**
 * /platform/settings — operator self-service: interface language, profile,
 * sessions, API keys, webhooks, integrations, notification preferences. Data is
 * fetched server-side and handed to the tabbed client island; mutations go
 * through the BFF. The language row is its own section (device-scoped cookie,
 * not an account preference) and never mutates any other preference.
 */
export default async function SettingsPage() {
  const session = await requireConsole("settings");
  const [sessions, keys, webhooks, integrations, prefs, announcements, t] = await Promise.all([
    getActiveSessions(), getApiKeys(), getWebhooks(), getIntegrations(), getNotificationPrefs(),
    languageAnnouncements(), getTranslations("settings"),
  ]);

  return (
    <>
      <PageHeader title={t("pageTitle")} subtitle={t("pageSubtitle")} />
      <LanguageSettingsCard announcements={announcements} />
      <SettingsClient
        operator={{ name: session.name, email: session.email, role: session.wireRole }}
        sessions={sessions}
        keys={keys}
        webhooks={webhooks}
        integrations={integrations}
        prefs={prefs}
      />
    </>
  );
}
