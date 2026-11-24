import * as React from "react";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Baseline } from "@mobile/screens/Baseline";
import { Body } from "@mobile/preparation/Parts";
import { Surface } from "./Surface";

/** Shared web-shaped entry for links from the preparation board or a coordinator. */
export function LinkedAssessment() {
  const { role, currentUser, intent, setScreen } = useApp();
  const t = useTranslations("mobileDiscovery");
  const tp = useTranslations("mobilePreparation");
  const request = intent?.learnerContext;
  const learnerId = role === "learner" ? currentUser?.userId : request;
  if (
    !learnerId ||
    !currentUser ||
    (role === "learner" && request && request !== learnerId) ||
    (role !== "parent" && role !== "teacher" && role !== "learner")
  ) {
    return (
      <Surface section={tp("myDiscovery")} title={t("linked.cannotOpen")}>
        <Body>{t("linked.openFromWorkspace")}</Body>
      </Surface>
    );
  }
  const source = intent?.query.preparationSource;
  const cycle = intent?.query.preparationCycle;
  return (
    <Baseline
      learnerId={learnerId}
      name={role === "learner" ? (currentUser.firstName ?? "") : ""}
      audience={role === "parent" ? "parent" : "learner"}
      initialPhase={role === "parent" ? "guardianConsent" : undefined}
      preparation={
        cycle && (source === "district" || source === "family")
          ? { source, cycleId: cycle }
          : undefined
      }
      onOutcome={() => setScreen("home")}
    />
  );
}
