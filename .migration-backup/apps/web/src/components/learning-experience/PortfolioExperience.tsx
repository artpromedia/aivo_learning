"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { PortfolioRevisionContent, type PortfolioRevisionState } from "@/components/learning-experience/PortfolioRevisionContent";
import { PORTFOLIO_SHARE_AUDIENCES, type PortfolioShareAudience } from "@aivo/aivo-intelligence-contracts";
import {
  getPortfolioEntryRevision,
  listPortfolio,
  previewPortfolioShare,
  revokePortfolioShare,
  sharePortfolioEntry,
  type PortfolioSharePreview,
  type PortfolioEntry,
} from "@/lib/api/learning-experience/projects";

export function PortfolioExperience({ learnerId, enabled }: { learnerId: string; enabled: boolean }) {
  const t = useTranslations("learningExperience");
  const [entries, setEntries] = useState<PortfolioEntry[] | null>(null);
  const [revisions, setRevisions] = useState<Record<string, PortfolioRevisionState>>({});
  const [selected, setSelected] = useState<Record<string, PortfolioShareAudience | "">>({});
  const [previews, setPreviews] = useState<Record<string, PortfolioSharePreview | undefined>>({});
  const [previewLoading, setPreviewLoading] = useState<Record<string, boolean>>({});
  const [preview, setPreview] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const entryResult = await listPortfolio(learnerId);
    if (entryResult.status === "success" && entryResult.data) {
      const revisionResults = await Promise.all(entryResult.data.entries.map(async (entry) => ({
        entryId: entry.entryId,
        result: await getPortfolioEntryRevision(entry.artifactId, entry.revisionId),
      })));
      const nextRevisions: Record<string, PortfolioRevisionState> = {};
      for (const { entryId, result } of revisionResults) {
        nextRevisions[entryId] = result.status === "success" && result.data
          ? { status: "ready", revision: result.data }
          : result.status === "error" && result.error?.code === "FORBIDDEN" ? { status: "unshared" } : { status: "unavailable" };
      }
      setEntries(entryResult.data.entries);
      setRevisions(nextRevisions);
      setFailed(false);
      setOffline(revisionResults.some(({ result }) => result.status === "error" && result.error?.code === "SERVICE_UNREACHABLE"));
    } else {
      setEntries(null);
      setRevisions({});
      setFailed(true);
      setOffline(entryResult.status === "error" && entryResult.error?.code === "SERVICE_UNREACHABLE");
    }
  }, [enabled, learnerId]);

  useEffect(() => { void reload(); }, [reload]);

  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/learner/projects" />;
  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/learner/projects" />;
  if (failed || !entries) return <LxUnavailable onRetry={() => void reload()} backHref="/learner/projects" />;

  return (
    <section className="space-y-5" data-testid="learner-portfolio">
      <header className="border-b border-subtle pb-6">
        <h1 className="font-heading text-3xl font-bold text-ink">{t("portfolio.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("portfolio.privateByDefault")}</p>
      </header>
      {entries.length === 0 ? <Card><p className="text-sm text-muted">{t("portfolio.empty")}</p></Card> : null}
      <ul className="grid items-start gap-4 lg:grid-cols-2">
        {entries.map((entry) => {
          const audience = selected[entry.entryId] || "";
          const sharePreview = previews[entry.entryId];
          const previewIsCurrent = sharePreview?.audience === audience
            && sharePreview.revision.revisionId === entry.revisionId;
          return (
            <li key={entry.entryId}>
              <Card>
                <h2 className="font-heading text-xl font-bold text-ink">{entry.title}</h2>
                <p className="mt-1 text-sm text-muted">{entry.visibility === "private" ? t("portfolio.private") : t("portfolio.shared")}</p>
                {entry.reflection ? <p className="mt-3 text-sm">{entry.reflection}</p> : null}
                <Button className="mt-3 min-h-12" size="sm" variant="secondary" onClick={() => setPreview(preview === entry.entryId ? null : entry.entryId)}>{t("portfolio.previewAsAudience")}</Button>
                {preview === entry.entryId ? (
                  <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                    <label className="block text-sm font-bold">{t("portfolio.chooseWhoCanSee")}
                      <select className="mt-1 min-h-12 w-full rounded-input border border-default bg-card px-3" value={selected[entry.entryId] ?? ""} onChange={(event) => {
                        setSelected({ ...selected, [entry.entryId]: event.target.value as PortfolioShareAudience | "" });
                        setPreviews((current) => ({ ...current, [entry.entryId]: undefined }));
                      }}>
                        <option value="">{t("portfolio.chooseSomeone")}</option>
                        {PORTFOLIO_SHARE_AUDIENCES.map((item) => <option key={item} value={item}>{t(`supportRequests.audiences.${item}`)}</option>)}
                      </select>
                    </label>
                    {audience ? <Button className="mt-3 min-h-12" size="sm" variant="secondary" disabled={previewLoading[entry.entryId]} onClick={async () => {
                      setPreviewLoading({ ...previewLoading, [entry.entryId]: true });
                      const result = await previewPortfolioShare(entry.entryId, audience as PortfolioShareAudience);
                      if (result.status === "success" && result.data) setPreviews({ ...previews, [entry.entryId]: result.data });
                      else setPreviews({ ...previews, [entry.entryId]: undefined });
                      setPreviewLoading({ ...previewLoading, [entry.entryId]: false });
                    }}>{previewLoading[entry.entryId] ? t("portfolio.loadingRevision") : t("portfolio.previewAs", { audience: t(`supportRequests.audiences.${audience}`) })}</Button> : null}
                    {sharePreview && previewIsCurrent ? (
                      <>
                        <p className="mt-3 rounded-lg bg-card p-3 text-sm">{t("portfolio.preview", { audience: sharePreview.members.map((member) => member.displayName).join(", ") || t(`supportRequests.audiences.${sharePreview.audience}`), title: entry.title })}</p>
                        <p className="mt-1 text-xs text-muted">{t("portfolio.pinnedVersion")}</p>
                        <PortfolioRevisionContent state={{ status: "ready", revision: sharePreview.revision }} />
                        <p className="mt-2 text-xs text-muted">{sharePreview.copyNotice}</p>
                      </>
                    ) : null}
                    {audience ? (
                      <Button className="mt-3 min-h-12" size="sm" disabled={!previewIsCurrent || !sharePreview?.audienceAvailable || !sharePreview?.mediaReady} onClick={async () => {
                          if (!previewIsCurrent) return;
                          const result = await sharePortfolioEntry(entry.entryId, audience as PortfolioShareAudience);
                          if (result.status === "success" && result.data) {
                            const share = result.data;
                            setEntries(entries.map((item) => item.entryId === entry.entryId ? { ...item, visibility: "shared", shares: [...item.shares, share] } : item));
                            setPreview(null);
                          }
                      }}>{t("portfolio.shareThisVersion")}</Button>
                    ) : null}
                  </div>
                ) : null}
                {entry.shares.length ? <ul className="mt-4 space-y-2">{entry.shares.map((share) => <li key={share.shareId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle p-3 text-sm">
                  <span>{share.audienceNames.join(", ") || t(`supportRequests.audiences.${share.audience}`)} · {share.state === "active" ? t("portfolio.shared") : t("portfolio.revoked")}</span>
                  {share.state === "active" ? <Button className="min-h-12" size="sm" variant="ghost" onClick={async () => {
                    const result = await revokePortfolioShare(share.shareId);
                    if (result.status === "success" && result.data) setEntries(entries.map((item) => item.entryId === entry.entryId ? {
                      ...item,
                      shares: item.shares.map((shareItem) => shareItem.shareId === share.shareId ? { ...shareItem, state: "revoked" } : shareItem),
                      visibility: item.shares.every((shareItem) => shareItem.shareId === share.shareId || shareItem.state !== "active") ? "private" : item.visibility,
                    } : item));
                  }}>{t("portfolio.revoke")}</Button> : null}
                  {share.copyNotice ? <span className="w-full text-xs text-muted">{share.copyNotice}</span> : null}
                </li>)}</ul> : null}
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
