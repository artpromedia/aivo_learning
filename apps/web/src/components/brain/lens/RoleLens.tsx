"use client";
/**
 * D04 role lens components (brief P3 §2) — render the server projection at
 * GET /api/family/learners/:id/brain/lens. The server is authoritative: these
 * components only ever display what the projection carries, and hidden
 * fields are counted, never named, for non-guardian roles.
 */
import * as React from "react";
import { useTranslations, useLocale } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import { getBrainLens, type BrainLens } from "@/lib/api/brain-lens";
import { formatDateTime } from "@/lib/time";

export function useBrainLens(learnerId: string | null) {
  return useResult<BrainLens | null>(
    () => (learnerId ? getBrainLens(learnerId) : Promise.resolve({ status: "success", data: null } as const)),
    [learnerId],
  );
}

/** Role badge + "what you can see" summary + provenance. */
export function RoleLensHeader({ learnerId }: { learnerId: string }) {
  const t = useTranslations("lens");
  const r = useBrainLens(learnerId);
  if (r.status !== "success" || !r.data) return null;
  const lens = r.data;
  const visible = lens.scope.fields.filter((f) => f.capability !== "hidden");
  const editable = visible.filter((f) => f.capability === "edit" || f.capability === "request");
  return (
    <section data-testid="role-lens-header" className="rounded-md border border-default bg-card p-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="rounded-sm border border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink-2">{t(`role.${lens.role}`)}</span>
        <span className="text-xs text-muted-foreground">{t(`policy.${lens.provenance.policy}`)}</span>
      </div>
      <p className="mt-1 text-muted-foreground">
        {t("seeSummary", { fields: visible.length, editable: editable.length, hidden: lens.hiddenCount })}
      </p>
    </section>
  );
}

/** The capability table — hidden fields counted, not named. */
export function FieldCapabilityTable({ learnerId }: { learnerId: string }) {
  const t = useTranslations("lens");
  const r = useBrainLens(learnerId);
  if (r.status !== "success" || !r.data) return null;
  const fields = r.data.scope.fields;
  return (
    <section data-testid="field-capability-table" className="rounded-md border border-default bg-card p-3 text-sm">
      <h3 className="font-bold">{t("fieldsTitle")}</h3>
      <ul className="mt-2 space-y-1">
        {fields.map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-2">
            <span>{f.label || f.id}</span>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{t(`cap.${f.capability}`)}</span>
          </li>
        ))}
      </ul>
      {r.data.hiddenCount > 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">{t("hiddenCount", { n: r.data.hiddenCount })}</p>
      ) : null}
    </section>
  );
}

/** 403 field_not_permitted: say what IS visible instead of the denied field. */
export function NotSharedDialog({ fieldLabel, ownerLabel, visibleLabels, onClose }: {
  fieldLabel: string; ownerLabel: string; visibleLabels: string[]; onClose: () => void;
}) {
  const t = useTranslations("lens");
  return (
    <div role="dialog" aria-modal="true" data-testid="not-shared-dialog" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-lg border border-default bg-card p-5">
        <h2 className="font-bold">{t("notShared.title", { owner: ownerLabel, field: fieldLabel })}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("notShared.body", { owner: ownerLabel })}</p>
        {visibleLabels.length > 0 ? (
          <ul className="mt-3 list-disc pl-5 text-sm">
            {visibleLabels.map((v) => <li key={v}>{v}</li>)}
          </ul>
        ) : null}
        <button type="button" onClick={onClose} className="mt-4 rounded-sm bg-action px-4 py-2 text-sm font-bold text-action-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
          {t("notShared.ok")}
        </button>
      </div>
    </div>
  );
}

/**
 * 401 access_revoked: full gate + purge learner-scoped client caches
 * (react-query-free app — clears sessionStorage/localStorage keys that
 * carry this learner's id) and renders the ended-access copy.
 */
export function AccessEndedGate({ learnerId, learnerName, endedAt }: { learnerId: string; learnerName: string; endedAt: string | null }) {
  const t = useTranslations("lens");
  const locale = useLocale();
  // endedGrants deliberately carries no profile data — render name-less
  // variants rather than an empty possessive, and format the date for the
  // locale rather than leaking the raw ISO timestamp.
  const dateLabel = endedAt ? formatDateTime(endedAt, locale) : "—";
  const named = learnerName.trim().length > 0;
  const title = named ? t("accessEnded.title", { learner: learnerName, date: dateLabel }) : t("accessEnded.titleNoName", { date: dateLabel });
  const body = named ? t("accessEnded.body", { learner: learnerName, date: dateLabel }) : t("accessEnded.bodyNoName", { date: dateLabel });
  React.useEffect(() => {
    try {
      for (const store of [window.sessionStorage, window.localStorage]) {
        const doomed: string[] = [];
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          if (k && k.includes(learnerId)) doomed.push(k);
        }
        doomed.forEach((k) => store.removeItem(k));
      }
    } catch {
      // storage unavailable (SSR/test) — nothing to purge.
    }
  }, [learnerId]);
  return (
    <div data-testid="access-ended-gate" className="flex min-h-[40vh] flex-col items-center justify-center p-8 text-center">
      <h1 className="text-xl font-extrabold">{title}</h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
