"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createPrelearnerApi, type Source } from "@aivo/prelearner";
import { LearnerBaselineClient } from "./LearnerBaselineClient";

const service = createPrelearnerApi((path, init) =>
  fetch(path, { ...init, cache: "no-store", credentials: "same-origin" }),
);
/** The learner login UUID can differ from the canonical child record UUID.
 * Resolve on the authenticated service before the existing scored runner reads either from the URL. */
export function PreparedBaseline({
  accountId,
  firstName,
  source,
  cycleId,
  urlLearnerId,
  urlName,
}: {
  accountId: string;
  firstName: string;
  source: Source;
  cycleId: string;
  urlLearnerId?: string;
  urlName?: string;
}) {
  const t = useTranslations("learner.discoveryReady.prepared");
  const tPrep = useTranslations("assessmentEcosystem.preparation.notices");
  const router = useRouter(),
    [verified, setVerified] = useState(""),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  const key = JSON.stringify([
    accountId,
    source,
    cycleId,
    urlLearnerId,
    urlName,
  ]);
  useEffect(() => {
    let current = true;
    setFailed(false);
    service
      .findScope(accountId, source)
      .then((scope) => {
        if (!current) return;
        if (scope.source !== source || scope.cycleId !== cycleId) {
          setFailed(true);
          return;
        }
        if (scope.learnerId !== urlLearnerId || urlName !== firstName) {
          router.replace(
            "/learner/baseline?" +
              new URLSearchParams({
                learnerId: scope.learnerId,
                name: firstName,
                preparationSource: source,
                preparationCycle: cycleId,
              }).toString(),
          );
          return;
        }
        setVerified(key);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [
    accountId,
    source,
    cycleId,
    urlLearnerId,
    urlName,
    firstName,
    key,
    retry,
    router,
  ]);
  if (failed)
    return (
      <section>
        <h1>{tPrep("discoveryGettingReady")}</h1>
        <p>{t("comeBackLater")}</p>
        <button type="button" onClick={() => setRetry((n) => n + 1)}>
          {t("checkAgain")}
        </button>
      </section>
    );
  return verified === key ? (
    <LearnerBaselineClient />
  ) : (
    <p role="status">{t("opening")}</p>
  );
}
