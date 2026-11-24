import * as React from "react";
import { useRouteIntent } from "@mobile/AppContext";
import { NativeDiscoveryReview as NativeDiscoveryReviewImpl } from "../discovery/Review";

export interface NativeDiscoveryReviewScreenProps {
  legacy?: React.ReactNode;
}

export function NativeDiscoveryReview({
  legacy,
}: NativeDiscoveryReviewScreenProps) {
  const intent = useRouteIntent("discovery-review");
  const learnerId = intent?.params.learnerId ?? intent?.query.learnerId;
  const sessionId = intent?.query.sessionId;
  const reportId = intent?.query.reportId;
  void learnerId;
  void sessionId;
  void reportId;
  return <NativeDiscoveryReviewImpl legacy={legacy} />;
}
