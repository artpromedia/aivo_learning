import * as React from "react";
import { api } from "@mobile/shared";
import type { Notification } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { useApp } from "@mobile/AppContext";
import { Body, Button, Card, H2 } from "./Parts";
import { preparationInboxTarget } from "@aivo/prelearner";
import { useTranslations } from "@mobile/i18n";

/** The app shell dispatches directly to its held private-link gate without serializing the token in history. */
export const PreparationLinkDispatch = React.createContext<
  ((path: string) => void) | null
>(null);
export function RequestInbox({ learnerId }: { learnerId?: string } = {}) {
  const { currentUser } = useApp();
  const open = React.useContext(PreparationLinkDispatch);
  const tActions = useTranslations("common.actions");
  const tPrep = useTranslations("mobilePreparation");
  const tEco = useTranslations("assessmentEcosystem");
  const notifications = useData<Notification[]>(
    () => api.listNotifications(),
    [currentUser?.userId, currentUser?.tenantId],
    [],
  );
  if (!open || !currentUser) return null;
  if (learnerId && notifications.status === "error") return null;
  if (notifications.status === "error")
    return (
      <Card>
        <H2>{learnerId ? tPrep("myDiscovery") : tPrep("inbox.updatesTitle")}</H2>
        <Body>{tPrep("inbox.loadFailed")}</Body>
        <Button label={tActions("tryAgain")} act={notifications.reload} />
      </Card>
    );
  const rows = (notifications.data ?? []).flatMap((n) => {
    const target = preparationInboxTarget(n.destination, learnerId);
    return target ? [{ ...target, id: n.id, at: n.at }] : [];
  });
  if (!rows.length) return null;
  return (
    <Card>
      <H2>{learnerId ? tPrep("myDiscovery") : tPrep("inbox.updatesTitle")}</H2>
      {rows.map((n) => (
        <Button
          key={n.id}
          label={tEco(n.labelKey) + " · " + new Date(n.at).toLocaleString()}
          act={() => {
            open(n.path);
          }}
        />
      ))}
    </Card>
  );
}
