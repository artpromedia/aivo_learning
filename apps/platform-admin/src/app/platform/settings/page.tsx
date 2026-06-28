import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import {
  getActiveSessions, getApiKeys, getWebhooks, getIntegrations, getNotificationPrefs,
} from "@/lib/platform-api/server";
import { SettingsClient } from "./SettingsClient";

/**
 * /platform/settings — operator self-service: profile, sessions, API keys,
 * webhooks, integrations, notification preferences. Data is fetched server-side
 * and handed to the tabbed client island; mutations go through the BFF.
 */
export default async function SettingsPage() {
  const session = await requireConsole("settings");
  const [sessions, keys, webhooks, integrations, prefs] = await Promise.all([
    getActiveSessions(), getApiKeys(), getWebhooks(), getIntegrations(), getNotificationPrefs(),
  ]);

  return (
    <>
      <PageHeader title="Settings & integrations" subtitle="Your operator profile, sessions, keys, webhooks, integrations, and notifications." />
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
