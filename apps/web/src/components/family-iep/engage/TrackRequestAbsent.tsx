"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { hasRequestDraft } from "./drafts";

/**
 * W5 §6.5 "Track my request" — the HONEST absent state.
 *
 * Nothing real is trackable here: the request wizard (§6.4) cannot file a
 * request with the school (no family-scoped write exists on the canonical
 * plane — recorded in backend-dependency-ledger.md), so no server entity
 * exists to read a status from, and this screen refuses to invent a
 * timeline. The one true thing it CAN say is whether a draft exists on this
 * device (localStorage), which it says with honest "on this device" copy.
 *
 * `requestId` from the route is deliberately NOT rendered: showing a
 * "request #N" header would imply a filed record that does not exist.
 */
export function TrackRequestAbsent({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.engage.track");
  const tc = useTranslations("familyIep.engage.common");
  const [draftExists, setDraftExists] = React.useState(false);

  React.useEffect(() => {
    setDraftExists(hasRequestDraft(learnerId));
  }, [learnerId]);

  return (
    <div className="mx-auto flex max-w-[680px] flex-col gap-4 p-5">
      <Link href={`/family/${learnerId}/iep`} className="self-start text-[12.5px] font-extrabold text-primary underline">
        ← {tc("backToPlan")}
      </Link>
      <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>

      <div role="status" className="flex flex-col gap-2 rounded-card border border-default bg-card p-5">
        <h2 className="text-[15px] font-extrabold text-ink">{t("absentTitle")}</h2>
        <p className="text-[13px] font-semibold leading-relaxed text-ink-2">{t("absentBody")}</p>
      </div>

      {draftExists && (
        <div className="flex flex-wrap items-center gap-3 rounded-input border border-subtle bg-surface px-4 py-3">
          <p className="text-[12.5px] font-bold text-ink-2">{t("draftNote")}</p>
          <Link
            href={`/family/${learnerId}/request`}
            className="text-[12.5px] font-extrabold text-primary underline"
          >
            {t("openDraft")}
          </Link>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        <Link
          href={`/family/${learnerId}/request`}
          className="inline-flex min-h-[48px] items-center rounded-pill px-4 text-[13px] font-extrabold text-white"
          style={{ backgroundColor: "var(--brand-600)" }}
        >
          {t("prepare")}
        </Link>
        <Link
          href={`/family/${learnerId}/iep`}
          className="inline-flex min-h-[48px] items-center rounded-pill border border-default bg-card px-4 text-[13px] font-extrabold text-ink-2"
        >
          {t("goToPlan")}
        </Link>
      </div>
    </div>
  );
}
