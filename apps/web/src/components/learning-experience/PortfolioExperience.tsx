"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { PortfolioRevisionContent, type PortfolioRevisionState } from "@/components/learning-experience/PortfolioRevisionContent";
import { useLxCapabilities, isLxEnabled } from "@/lib/api/learning-experience/capabilities";
import { listSupportAudiences, type SupportAudience } from "@/lib/api/learning-experience/learner-voice";
import {
  getPortfolioEntryRevision,
  listPortfolio,
  revokePortfolioShare,
  sharePortfolioEntry,
  type PortfolioEntry,
} from "@/lib/api/learning-experience/projects";

const SHARE_KINDS = new Set(["guardian", "teacher", "care_team"]);

export function PortfolioExperience({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learningExperience");
  const capability = useLxCapabilities(learnerId);
  const enabled = isLxEnabled(capability, "projects");
  const [entries, setEntries] = useState<PortfolioEntry[] | null>(null);
  const [revisions, setRevisions] = useState<Record<string, PortfolioRevisionState>>({});
  const [audiences, setAudiences] = useState<SupportAudience[] | null>(null);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const [entryResult, audienceResult] = await Promise.all([listPortfolio(learnerId), listSupportAudiences(learnerId)]);
    if (entryResult.ok && audienceResult.ok) {
      const revisionResults = await Promise.all(entryResult.data.entries.map(async (entry) => ({
        entryId: entry.entryId,
        result: await getPortfolioEntryRevision(entry.entryId),
      })));
      const nextRevisions: Record<string, PortfolioRevisionState> = {};
      for (const { entryId, result } of revisionResults) {
        nextRevisions[entryId] = result.ok
          ? { status: "ready", revision: result.data }
          : result.kind === "forbidden" ? { status: "unshared" } : { status: "unavailable" };
      }
      setEntries(entryResult.data.entries);
      setRevisions(nextRevisions);
      setAudiences(audienceResult.data.audiences);
      setFailed(false);
      setOffline(revisionResults.some(({ result }) => !result.ok && result.kind === "offline"));
    } else {
      setEntries(null);
      setRevisions({});
      setAudiences(null);
      setFailed(true);
      setOffline(
        (!entryResult.ok && entryResult.kind === "offline")
        || (!audienceResult.ok && audienceResult.kind === "offline"),
      );
    }
  }, [enabled, learnerId]);

  useEffect(() => { void reload(); }, [reload]);

  if (capability.status === "loading") return <p className="p-6 text-muted">{t("portfolio.opening")}</p>;
  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/projects" />;
  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/learner/projects" />;
  if (failed || !entries || !audiences) return <LxUnavailable onRetry={() => void reload()} backHref="/learner/projects" />;

  return (
    <section className="space-y-5" data-testid="learner-portfolio">
      <header>
        <h1 className="font-heading text-3xl font-bold text-ink">{t("portfolio.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("portfolio.privateByDefault")}</p>
      </header>
      {entries.length === 0 ? <Card><p className="text-sm text-muted">{t("portfolio.empty")}</p></Card> : null}
      <ul className="space-y-4">
        {entries.map((entry) => {
          const audience = audiences.find((item) => item.relationshipId === selected[entry.entryId]);
          return (
            <li key={entry.entryId}>
              <Card>
                <h2 className="font-heading text-xl font-bold text-ink">{entry.title}</h2>
                <p className="mt-1 text-sm text-muted">{entry.visibility === "private" ? t("portfolio.private") : t("portfolio.shared")}</p>
                {entry.reflection ? <p className="mt-3 text-sm">{entry.reflection}</p> : null}
                <Button className="mt-3 min-h-11" size="sm" variant="secondary" onClick={() => setPreview(preview === entry.entryId ? null : entry.entryId)}>{t("portfolio.previewAsAudience")}</Button>
                {preview === entry.entryId ? (
                  <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                    <label className="block text-sm font-bold">Choose who may see this
                      <select className="mt-1 min-h-11 w-full rounded-input border border-default bg-card px-3" value={selected[entry.entryId] ?? ""} onChange={(event) => setSelected({ ...selected, [entry.entryId]: event.target.value })}>
                        <option value="">{t("portfolio.chooseSomeone")}</option>
                        {audiences.filter((item) => SHARE_KINDS.has(item.kind)).map((item) => <option key={item.relationshipId} value={item.relationshipId}>{item.label}</option>)}
                      </select>
                    </label>
                    {audience ? <p className="mt-3 rounded-lg bg-card p-3 text-sm">{t("portfolio.preview", { audience: audience.label, title: entry.title })}</p> : null}
                    <PortfolioRevisionContent state={revisions[entry.entryId]} />
                    <Button className="mt-3 min-h-11" size="sm" disabled={!audience} onClick={async () => {
                      if (!audience) return;
                      const result = await sharePortfolioEntry(entry.entryId, {
                        audience: [{ kind: audience.kind as "guardian" | "teacher" | "care_team", relationshipId: audience.relationshipId }],
                        revisionId: entry.revisionId,
                      });
                      if (result.ok) {
                        setEntries(entries.map((item) => item.entryId === entry.entryId ? { ...item, visibility: "shared", shares: [...item.shares, result.data] } : item));
                        setPreview(null);
                      }
                    }}>{t("portfolio.shareThisVersion")}</Button>
                  </div>
                ) : null}
                {entry.shares.length ? <ul className="mt-4 space-y-2">{entry.shares.map((share) => <li key={share.shareId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle p-3 text-sm">
                  <span>{share.audience.map((item) => item.label).join(", ")} · {share.state === "active" ? t("portfolio.shared") : t("portfolio.revoked")}{(share.downloadedCopies ?? 0) > 0 ? ` · ${t("portfolio.downloadedCopies", { count: share.downloadedCopies })}` : ""}</span>
                  {share.state === "active" ? <Button className="min-h-11" size="sm" variant="ghost" onClick={async () => {
                    const result = await revokePortfolioShare(share.shareId);
                    if (result.ok) setEntries(entries.map((item) => item.entryId === entry.entryId ? {
                      ...item,
                      shares: item.shares.map((shareItem) => shareItem.shareId === share.shareId ? { ...shareItem, state: "revoked" } : shareItem),
                      visibility: item.shares.every((shareItem) => shareItem.shareId === share.shareId || shareItem.state !== "active") ? "private" : item.visibility,
                    } : item));
                  }}>{t("portfolio.revoke")}</Button> : null}
                </li>)}</ul> : null}
                <p className="mt-3 text-xs text-muted">{t("portfolio.downloadedCopiesNotice")}</p>
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
