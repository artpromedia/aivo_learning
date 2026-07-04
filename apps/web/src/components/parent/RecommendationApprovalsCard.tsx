"use client";

/**
 * Parent approval card for recommendation-svc candidates (adaptive-learning
 * loop). Shows the pending, parent-approval-gated changes for ONE learner —
 * e.g. a delivery-level raise toward/above the enrolled grade, or a
 * rebaseline request — with the plain-language parentSummary and the
 * from → to change, plus Approve / Decline.
 *
 * Quiet-surface contract: in the self-contained PGlite topology (no
 * RECOMMENDATION_SVC_URL) the BFF answers 503 SERVICE_UNCONFIGURED; the card
 * then renders NOTHING. Parents never see an error here — the surface simply
 * doesn't exist until the service is wired.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import { useToast } from "@/components/primitives/Toast";
import {
  decideProfileRecommendation,
  listPendingProfileRecommendations,
  type ProfileRecommendation,
} from "@/lib/api/recommendation-approvals";

/** Small uppercase badge per candidate type; unknown types show no badge. */
const TYPE_KEY: Record<string, string> = {
  delivery_level_change: "typeDeliveryLevelChange",
  rebaseline_request: "typeRebaselineRequest",
};

/** Confirmation lingers briefly, then the decided card leaves the list. */
const CONFIRMATION_MS = 4000;

function renderableValue(v: unknown): v is string | number {
  return typeof v === "string" || typeof v === "number";
}

export function RecommendationApprovalsCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.recommendationApprovals");
  const tc = useTranslations("common");
  const { toast } = useToast();

  // Stay pending until the learner id resolves — never emit /learner/?status=… .
  const recs = useResult<ProfileRecommendation[]>(
    () => (learnerId ? listPendingProfileRecommendations(learnerId) : new Promise<never>(() => {})),
    [learnerId],
  );

  const [decided, setDecided] = React.useState<Record<string, "approved" | "declined">>({});
  const [hidden, setHidden] = React.useState<Set<string>>(new Set());
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const timers = React.useRef<number[]>([]);
  React.useEffect(
    () => () => {
      timers.current.forEach((h) => window.clearTimeout(h));
    },
    [],
  );

  const decide = async (rec: ProfileRecommendation, decision: "accept" | "decline") => {
    setBusyId(rec.id);
    const r = await decideProfileRecommendation(rec.id, decision);
    setBusyId(null);
    if (r.status !== "success") {
      toast(tc("states.errorToast"), { tone: "error" });
      return;
    }
    setDecided((prev) => ({ ...prev, [rec.id]: decision === "accept" ? "approved" : "declined" }));
    timers.current.push(
      window.setTimeout(() => {
        setHidden((prev) => {
          const next = new Set(prev);
          next.add(rec.id);
          return next;
        });
      }, CONFIRMATION_MS),
    );
  };

  // Quiet surface: nothing while loading and nothing on ANY error (503
  // SERVICE_UNCONFIGURED in the PGlite topology, unreachable svc, …).
  if (recs.status !== "success") return null;

  const items = (recs.data ?? []).filter((r) => r.status === "PENDING" && !hidden.has(r.id));

  return (
    <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-1 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
        <ShieldCheck className="size-[17px] text-primary" aria-hidden />
        {t("title")}
      </div>
      <p className="mb-3 text-[12.5px] text-muted-faint">{t("note")}</p>

      {items.length === 0 ? (
        <p className="text-[13px] text-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((r) => {
            const outcome = decided[r.id];
            if (outcome) {
              const approved = outcome === "approved";
              return (
                <li
                  key={r.id}
                  className="flex items-center gap-3 rounded-[14px] border border-default bg-surface p-4"
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full",
                      approved ? "bg-emerald-500 text-white" : "bg-slate-200 text-muted-strong",
                    )}
                  >
                    {approved ? (
                      <Check className="size-[17px]" strokeWidth={3} aria-hidden />
                    ) : (
                      <X className="size-[16px]" aria-hidden />
                    )}
                  </span>
                  <div>
                    <div className="text-[13.5px] font-extrabold text-ink">{r.title}</div>
                    <div
                      className={cn(
                        "text-[12.5px] font-bold",
                        approved ? "text-emerald-600" : "text-muted-strong",
                      )}
                    >
                      {approved ? t("approvedConfirmation") : t("declinedConfirmation")}
                    </div>
                  </div>
                </li>
              );
            }

            const typeKey = TYPE_KEY[r.type];
            const hasChange = renderableValue(r.currentValue) && renderableValue(r.proposedValue);
            const changeKey = r.type === "delivery_level_change" ? "levelChange" : "proposedChange";
            const busy = busyId === r.id;
            return (
              <li key={r.id} className="rounded-[14px] border border-default bg-surface p-4">
                {typeKey && (
                  <span className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                    {t(typeKey)}
                  </span>
                )}
                <div className="text-[14px] font-extrabold text-ink">{r.title}</div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{r.parentSummary}</p>
                {hasChange && (
                  <div className="mt-2 rounded-[11px] border border-subtle bg-card px-3.5 py-2 text-[13px] font-extrabold text-primary-dark">
                    {t(changeKey, {
                      from: r.currentValue as string | number,
                      to: r.proposedValue as string | number,
                    })}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void decide(r, "accept")}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-primary px-5 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <Check className="size-[15px]" strokeWidth={3} aria-hidden /> {t("approve")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void decide(r, "decline")}
                    disabled={busy}
                    className="rounded-[11px] px-3.5 py-2.5 text-[13px] font-extrabold text-orange-600 hover:bg-orange-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t("decline")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
