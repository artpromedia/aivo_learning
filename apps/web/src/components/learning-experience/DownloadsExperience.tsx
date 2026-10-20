"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { getOfflineCatalog, type OfflinePackage } from "@/lib/api/learning-experience/offline";
import { isLxEnabled, useLxCapabilities } from "@/lib/api/learning-experience/capabilities";
import { LxUnavailable } from "./LxUnavailable";

export function DownloadsExperience({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learningExperience.offline");
  const read = useLxCapabilities(learnerId);
  const [packages, setPackages] = React.useState<OfflinePackage[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [retry, setRetry] = React.useState(0);
  const webEnabled = isLxEnabled(read, "offlinePackages") && !!read.caps?.offlinePackages.platforms.includes("web");

  React.useEffect(() => {
    if (!webEnabled) return;
    void getOfflineCatalog(learnerId).then((result) => {
      if (result.ok) setPackages(result.data.packages);
      else setFailed(true);
    });
  }, [learnerId, retry, webEnabled]);

  if (read.status === "loading") return <main className="p-5"><p role="status">{t("loading")}</p></main>;
  if (read.status === "failed") return <LxUnavailable onRetry={() => window.location.reload()} backHref="/learner" />;
  if (!webEnabled) return <main className="mx-auto max-w-3xl space-y-4 p-5">
    <h1 className="text-2xl font-black">{t("title")}</h1>
    <p className="rounded-2xl border border-default bg-card p-5">{t("appOnly")}</p>
  </main>;
  if (failed) return <LxUnavailable onRetry={() => { setFailed(false); setPackages(null); setRetry((value) => value + 1); }} backHref="/learner" />;
  if (!packages) return <main className="p-5"><p role="status">{t("loading")}</p></main>;
  return <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
    <h1 className="text-2xl font-black">{t("title")}</h1>
    {packages.map((item) => <article key={`${item.packageId}:${item.version}`} className="space-y-2 rounded-2xl border border-default bg-card p-5">
      <h2 className="text-lg font-bold">{item.title}</h2>
      <p>{t("size")}: {new Intl.NumberFormat().format(item.sizeBytes)} {t("bytes")}</p>
      <p>{t("languages")}: {item.languages.join(", ")}</p>
      <p>{t("accessModes")}: {item.accessModes.join(", ")}</p>
      <div>
        <p className="font-semibold">{t("supports")}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt>{t("localPractice")}</dt><dd>{item.supports.localPractice ? t("yes") : t("no")}</dd>
          <dt>{t("artifactEditing")}</dt><dd>{item.supports.artifactEditing ? t("yes") : t("no")}</dd>
          <dt>{t("speech")}</dt><dd>{t(item.supports.speech === "on_device" ? "onDeviceSpeech" : "unsupported")}</dd>
          <dt>{t("generation")}</dt><dd>{t("unsupported")}</dd>
        </dl>
      </div>
      <p className="font-semibold">{t("availableInApp")}</p>
    </article>)}
  </main>;
}
