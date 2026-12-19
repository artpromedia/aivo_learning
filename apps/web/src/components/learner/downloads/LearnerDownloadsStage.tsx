"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { StageAction } from "@/components/learner/stage/StageAction";
import { getOfflineCatalog, type OfflineCatalog } from "@/lib/api/learning-experience/offline";
import styles from "./LearnerDownloadsStage.module.css";

const WEB_REASON_KEYS: Record<string, string> = {
  browser_storage_may_be_evicted: "reasonStorageEvicted",
  no_background_download: "reasonNoBackgroundDownload",
  offline_restart_not_guaranteed: "reasonRestartNotGuaranteed",
  storage_quota_varies_by_browser: "reasonStorageQuotaVaries",
};

export function LearnerDownloadsStage({
  learnerId,
  enabled,
}: {
  learnerId: string;
  enabled: boolean;
}) {
  const t = useTranslations("learningExperience.offline");
  const ts = useTranslations("learningExperience.shared");
  const [catalog, setCatalog] = React.useState<OfflineCatalog | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [retry, setRetry] = React.useState(0);

  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    void getOfflineCatalog(learnerId).then((result) => {
      if (!active) return;
      if (result.status === "success" && result.data) {
        setCatalog(result.data);
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, [enabled, learnerId, retry]);

  if (!enabled || failed) {
    return (
      <main className={styles.root} data-learner-stage="" data-theme="light" data-testid="learner-downloads-stage">
        <section className={styles.card}>
          <h1 className={styles.heading}>{ts("unavailable.title")}</h1>
          <p className={styles.subtitle}>{ts("unavailable.body")}</p>
          <div className={styles.actionsRow}>
            <StageAction
              actionId="downloads-retry"
              label={ts("actions.tryAgain")}
              primary
              minimumTarget={T.geometry.target}
              onPress={() => {
                if (enabled) setRetry((n) => n + 1);
                else window.location.reload();
              }}
            >
              {ts("actions.tryAgain")}
            </StageAction>
            <Link
              href="/learner"
              className={styles.actionLink}
              style={{ minHeight: "var(--stage-geometry-target, 64px)" }}
            >
              {ts("actions.goBack")}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (!catalog) {
    return (
      <main className={styles.root} data-learner-stage="" data-theme="light" data-testid="learner-downloads-stage">
        <p role="status" className={styles.subtitle}>
          {t("loading")}
        </p>
      </main>
    );
  }

  const web = catalog.platforms.web;

  return (
    <main className={styles.root} data-learner-stage="" data-theme="light" data-testid="learner-downloads-stage">
      <header className={styles.header}>
        <h1 className={styles.heading}>{t("title")}</h1>
        <p className={styles.subtitle}>{t("purpose")}</p>
      </header>

      <section className={styles.card} data-offline-support={web.support}>
        <h2 className={styles.cardTitle}>{t("webLimited")}</h2>
        <ul className={styles.reasonList}>
          {web.reasons.map((reason) => (
            <li key={reason}>{WEB_REASON_KEYS[reason] ? t(WEB_REASON_KEYS[reason] as never) : reason}</li>
          ))}
        </ul>
      </section>

      {catalog.packages.map((item) => (
        <article key={`${item.packageId}:${item.version}`} className={styles.card}>
          <h2 className={styles.cardTitle}>{item.title}</h2>
          <p className={styles.detail}>
            {t("size")}: {new Intl.NumberFormat().format(item.totalBytes)} {t("bytes")}
          </p>
          <p className={styles.detail}>
            {t("languages")}: {item.languages.join(", ")}
          </p>
          <p className={styles.detail}>
            {t("accessModes")}: {item.accessModes.join(", ")}
          </p>
          <p className={styles.detail}>
            {t("supports")}: {item.worksOffline.length}; {t("unsupported")}: {item.notAvailableOffline.length}
          </p>
        </article>
      ))}

      <div className={styles.actionsRow}>
        <Link
          href="/learner"
          className={styles.actionLink}
          style={{ minHeight: "var(--stage-geometry-target, 64px)" }}
        >
          {ts("actions.goBack")}
        </Link>
      </div>
    </main>
  );
}
