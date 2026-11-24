import * as React from "react";
import type { Route } from "@aivo/adult-journeys";
import { useRouteIntent } from "@mobile/AppContext";
import {
  AdultJourneyEntry,
  AdultJourneyWorkspace as AdultJourneyWorkspaceImpl,
  useOpenAdultJourney,
} from "../adultJourney/AdultJourneyWorkspace";
import { nativeWorkspaceRoute } from "../adultJourney/links";

export { AdultJourneyEntry, useOpenAdultJourney };

export interface AdultJourneyWorkspaceScreenProps {
  initial?: Route;
  secret?: { recordId: string; token: string };
  onExit?: () => void;
  onSwitchAccount?: () => void;
}

export function AdultJourneyWorkspace({
  initial,
  secret,
  onExit,
  onSwitchAccount,
}: AdultJourneyWorkspaceScreenProps) {
  const intent = useRouteIntent("adult-workspace");
  const resolvedInitial = React.useMemo<Route>(() => {
    if (initial) return initial;
    const query: Record<string, string> = {};
    if (intent?.query.screen) query.screen = intent.query.screen;
    if (intent?.query.learnerId) query.learnerId = intent.query.learnerId;
    if (intent?.query.source) query.source = intent.query.source;
    if (intent?.query.recordId) query.recordId = intent.query.recordId;
    if (intent?.query.subview) query.subview = intent.query.subview;
    if (intent?.query.revision) query.revision = intent.query.revision;
    return nativeWorkspaceRoute(query);
  }, [initial, intent]);

  return (
    <AdultJourneyWorkspaceImpl
      initial={resolvedInitial}
      secret={secret}
      onExit={onExit}
      onSwitchAccount={onSwitchAccount}
    />
  );
}
