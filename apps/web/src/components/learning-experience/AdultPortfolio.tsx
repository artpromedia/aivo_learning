"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { PortfolioRevisionContent, type PortfolioRevisionState } from "@/components/learning-experience/PortfolioRevisionContent";
import {
  getPortfolioEntryRevision,
  listPortfolioSharedWithMe,
  type PortfolioEntry,
} from "@/lib/api/learning-experience/projects";

export function AdultPortfolio() {
  const t = useTranslations("learningExperience");
  const [entries, setEntries] = useState<PortfolioEntry[] | null>(null);
  const [revisions, setRevisions] = useState<Record<string, PortfolioRevisionState>>({});
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const reload = useCallback(async () => {
    const result = await listPortfolioSharedWithMe();
    if (result.ok) {
      const revisionResults = await Promise.all(result.data.entries.map(async (entry) => ({
        entryId: entry.entryId,
        result: await getPortfolioEntryRevision(entry.entryId),
      })));
      const nextRevisions: Record<string, PortfolioRevisionState> = {};
      for (const { entryId, result: revisionResult } of revisionResults) {
        nextRevisions[entryId] = revisionResult.ok
          ? { status: "ready", revision: revisionResult.data }
          : revisionResult.kind === "forbidden" ? { status: "unshared" } : { status: "unavailable" };
      }
      setEntries(result.data.entries);
      setRevisions(nextRevisions);
      setFailed(false);
      setOffline(revisionResults.some(({ result: revisionResult }) => !revisionResult.ok && revisionResult.kind === "offline"));
    } else {
      setEntries(null);
      setRevisions({});
      setFailed(true);
      setOffline(result.kind === "offline");
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/parent/home" />;
  if (failed || !entries) return <LxUnavailable onRetry={() => void reload()} backHref="/parent/home" />;
  return (
    <section className="space-y-4">
      <header>
        <h1 className="font-heading text-3xl font-bold text-ink">{t("portfolio.sharedWork")}</h1>
        <p className="mt-1 text-sm text-muted">{t("portfolio.sharedWorkDescription")}</p>
      </header>
      {entries.length === 0 ? <Card><p className="text-sm text-muted">{t("portfolio.noSharedWork")}</p></Card> : null}
      <ul className="space-y-3">{entries.map((entry) => <li key={entry.entryId}><Card>
        <h2 className="font-heading text-xl font-bold text-ink">{entry.title}</h2>
        <p className="mt-1 text-sm text-muted">{t("portfolio.pinnedVersion")}</p>
        <PortfolioRevisionContent state={revisions[entry.entryId]} />
        {entry.reflection ? <p className="mt-3 text-sm">{entry.reflection}</p> : null}
      </Card></li>)}</ul>
    </section>
  );
}
