"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import { PortfolioRevisionContent, type PortfolioRevisionState } from "@/components/learning-experience/PortfolioRevisionContent";
import {
  getPortfolioShare,
  listPortfolioSharedWithMe,
  type PortfolioSharedItem,
} from "@/lib/api/learning-experience/projects";

interface SharedWork {
  learnerLabel: string;
  share: PortfolioSharedItem;
  revision: PortfolioRevisionState;
  copyNotice?: string;
}

export function AdultPortfolio({ learners, enabled = true }: { learners: Array<{ id: string; name: string }>; enabled?: boolean }) {
  const t = useTranslations("learningExperience");
  const [items, setItems] = useState<SharedWork[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const lists = await Promise.all(learners.map(async (learner) => ({
      learner,
      result: await listPortfolioSharedWithMe(learner.id),
    })));
    const hasData = lists.some(({ result }) => result.status === "success" && result.data);
    if (!hasData && lists.some(({ result }) => result.status !== "success")) {
      setItems(null);
      setFailed(true);
      setOffline(lists.some(({ result }) => result.status === "error" && result.error?.code === "SERVICE_UNREACHABLE"));
      return;
    }

    const shares = lists.flatMap(({ learner, result }) => result.status === "success" && result.data
      ? result.data.shares.map((share) => ({ learner, share }))
      : []);
    const details = await Promise.all(shares.map(async ({ learner, share }) => ({
      learner,
      share,
      result: await getPortfolioShare(share.shareId),
    })));
    setItems(details.map(({ learner, share, result }) => {
      if (result.status === "success" && result.data) {
        return {
          learnerLabel: learner.name,
          share,
          revision: { status: "ready", revision: result.data.revision },
          copyNotice: result.data.copyNotice,
        };
      }
      const unshared = ["FORBIDDEN", "share_revoked", "share_not_found"].includes(result.error?.code ?? "");
      return {
        learnerLabel: learner.name,
        share,
        revision: unshared ? { status: "unshared" } : { status: "unavailable" },
      };
    }));
    setFailed(false);
    setOffline(details.some(({ result }) => result.status === "error" && result.error?.code === "SERVICE_UNREACHABLE"));
  }, [enabled, learners]);

  useEffect(() => { void reload(); }, [reload]);

  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/parent/home" />;
  if (!enabled) return <LxUnavailable onRetry={() => window.location.reload()} backHref="/parent/home" />;
  if (failed || !items) return <LxUnavailable onRetry={() => void reload()} backHref="/parent/home" />;
  return (
    <section className="space-y-4">
      <header className="border-b border-default pb-5">
        <h1 className="font-heading text-3xl font-bold text-ink">{t("portfolio.sharedWork")}</h1>
        <p className="mt-1 text-sm text-muted">{t("portfolio.sharedWorkDescription")}</p>
      </header>
      {items.length === 0 ? <Card><p className="text-sm text-muted">{t("portfolio.noSharedWork")}</p></Card> : null}
      <ul className="grid items-start gap-4 lg:grid-cols-2">{items.map((item) => <li key={item.share.shareId}><Card>
        <h2 className="font-heading text-xl font-bold text-ink">{item.share.title}</h2>
        <p className="mt-1 text-sm text-muted">{item.learnerLabel} · {t("portfolio.pinnedVersion")}</p>
        <PortfolioRevisionContent state={item.revision} />
        {item.copyNotice ? <p className="mt-2 text-xs text-muted">{item.copyNotice}</p> : null}
      </Card></li>)}</ul>
    </section>
  );
}
