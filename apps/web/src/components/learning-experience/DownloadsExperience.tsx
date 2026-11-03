"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { getOfflineCatalog, type OfflineCatalog } from "@/lib/api/learning-experience/offline";
import { LxUnavailable } from "./LxUnavailable";

const WEB_REASON_KEYS: Record<string, string> = {
  browser_storage_may_be_evicted: "reasonStorageEvicted",
  no_background_download: "reasonNoBackgroundDownload",
  offline_restart_not_guaranteed: "reasonRestartNotGuaranteed",
  storage_quota_varies_by_browser: "reasonStorageQuotaVaries",
};

export function DownloadsExperience({ learnerId, enabled }: { learnerId: string; enabled: boolean }) {
  const t = useTranslations("learningExperience.offline");
  const [catalog, setCatalog] = React.useState<OfflineCatalog | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [retry, setRetry] = React.useState(0);

  React.useEffect(() => {
    if (!enabled) return;
    void getOfflineCatalog(learnerId).then((result) => {
      if (result.status === "success" && result.data) setCatalog(result.data);
      else setFailed(true);
    });
  }, [enabled, learnerId, retry]);

  if (!enabled || failed) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/learner" />;
  if (!catalog) return <main className="p-5"><p role="status">{t("loading")}</p></main>;
  const web = catalog.platforms.web;
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
    <header className="border-b border-subtle pb-6">
      <h1 className="font-heading text-2xl font-semibold">{t("title")}</h1>
      <p className="mt-2 max-w-prose text-sm text-muted">{t("purpose")}</p>
      </header>
    <section className="rounded-2xl border border-default bg-card p-5" data-offline-support={web.support}>
      <h2 className="font-bold">{t("webLimited")}</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {web.reasons.map((reason) => <li key={reason}>{WEB_REASON_KEYS[reason] ? t(WEB_REASON_KEYS[reason] as never) : reason}</li>)}
      </ul>
    </section>
    {catalog.packages.map((item) => <article key={`${item.packageId}:${item.version}`} className="space-y-2 rounded-2xl border border-default bg-card p-5">
      <h2 className="text-lg font-bold">{item.title}</h2>
      <p>{t("size")}: {new Intl.NumberFormat().format(item.totalBytes)} {t("bytes")}</p>
      <p>{t("languages")}: {item.languages.join(", ")}</p>
      <p>{t("accessModes")}: {item.accessModes.join(", ")}</p>
      <p>{t("supports")}: {item.worksOffline.length}; {t("unsupported")}: {item.notAvailableOffline.length}</p>
    </article>)}
  </main>;
}
