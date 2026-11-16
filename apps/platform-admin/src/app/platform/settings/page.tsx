import { getTranslations } from "next-intl/server";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import {
  getActiveSessions, getApiKeys, getWebhooksWithMeta, getIntegrationsFleet, getNotificationPrefs,
} from "@/lib/platform-api/server";
import { languageAnnouncements } from "@/i18n/announcements";
import { LanguageSettingsCard } from "./LanguageSettingsCard";
import { roleLabel } from "@/lib/rbac/role-labels";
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
    getActiveSessions(), getApiKeys(), getWebhooksWithMeta(), getIntegrationsFleet(), getNotificationPrefs(),
    languageAnnouncements(), getTranslations("settings"),
  ]);
  const integrationRows = (integrations.data ?? []).map((row) => ({
    provider: row.provider,
    kind: row.kind,
    status:
      row.health === "error"
        ? "error" as const
        : row.health === "disconnected"
          ? "disconnected" as const
          : row.health === "unknown"
            ? "unknown" as const
            : "connected" as const,
    lastSync: row.lastSuccessfulSync,
  }));
  const canManageWebhooks =
    hasPermission(session.permissions, Permission.SecurityWrite) &&
    (webhooks.status === "ok" ? webhooks.manageWebhooks : false);

  return (
    <>
      <PageHeader title={t("pageTitle")} subtitle={t("pageSubtitle")} />
      <LanguageSettingsCard announcements={announcements} />
      <SettingsClient
        operator={{ name: session.name, email: session.email, role: roleLabel(t, session.wireRole) }}
        sessions={sessions.status === "ok" ? sessions.items : []}
        sessionsUnavailable={sessions.status === "unavailable"}
        keys={keys.status === "ok" ? keys.items : []}
        keysUnavailable={keys.status === "unavailable"}
        webhooks={webhooks.status === "ok" ? webhooks.items : []}
        webhooksUnavailable={webhooks.status === "unavailable"}
        webhookDeliveries={webhooks.status === "ok" ? webhooks.deliveries : []}
        canManageWebhooks={canManageWebhooks}
        integrations={integrationRows}
        integrationsUnavailable={integrations.data == null}
        prefs={prefs.status === "ok" ? prefs.items : []}
        prefsUnavailable={prefs.status === "unavailable"}
      />
    </>
  );
}
