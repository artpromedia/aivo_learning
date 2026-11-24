import * as React from "react";
import { useRouteIntent } from "@mobile/AppContext";
import { LinkedAssessment as LinkedAssessmentImpl } from "../discovery/LinkedAssessment";

export function LinkedAssessment() {
  const intent = useRouteIntent("linked-discovery");
  const learnerId = intent?.query.learnerId;
  const preparationSource = intent?.query.preparationSource;
  const preparationCycle = intent?.query.preparationCycle;
  void learnerId;
  void preparationSource;
  void preparationCycle;
  return <LinkedAssessmentImpl />;
}
