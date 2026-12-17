"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { displayName } from "@aivo/identity-display";
import { TherapistContextSwitcher } from "@/components/therapist/TherapistContextSwitcher";
import { useTherapistScope } from "@/components/therapist/TherapistScope";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { AccessEndedGate } from "@/components/brain/lens/RoleLens";
import { endedAccessDecision } from "@/lib/ended-grants";
import { ProvisioningBadge } from "@/components/therapist/ProvisioningBadge";
import { useEducatorChoice } from "@/components/teacher/EducatorChoice";
import { CaseloadWorkspace } from "./CaseloadWorkspace";
import { CarePage, CarePageHeader } from "@/components/care-workspace/CarePage";

/**
 * The therapist's caseload — now the single canonical surface.
 *
 * The app shipped two live routes for one job: /therapist/caseload (context
 * switcher + a selectable learner list that rendered raw ids) and
 * /therapist/clients (a roster table with real names). They are merged here:
 * the context switcher and active-learner selection from one, the named roster
 * table from the other. /therapist/clients still resolves — it redirects here,
 * so links people have already shared keep working.
 */
export default function TherapistCaseloadPage() {
  const educator = useEducatorChoice();
  const t = useTranslations("therapist.caseload");
  const tr = useTranslations("therapist.clients");
  const tc = useTranslations("common");
  const data = useTranslations("states.data");
  const {
    status, errorCode, learners, activeLearnerId, setActiveLearnerId, contexts,
    activeContextIdx, endedGrants, nameFor, reload, caseload,
  } = useTherapistScope();
  const ctx = contexts[activeContextIdx];

  // Names, focus areas and next sessions come from the caseload read; the scope
  // provides which learners the active context authorizes.
  const byId = new Map((caseload.data ?? []).map((row) => [row.id, row]));
  const scoped = learners.filter((l) => l.status === "ACCEPTED" || l.status === "accepted" || !l.status);
  const rows = (scoped.length > 0 ? scoped : learners).map((l) => ({
    scope: l,
    profile: byId.get(l.learnerId),
  }));

  const district = rows.filter(({ profile }) =>
    profile?.provisioning === "district" || profile?.provisioning === "classroom",
  ).length;
  const priv = rows.filter(({ profile }) =>
    profile?.provisioning === "parent" || profile?.provisioning === "parent_invite",
  ).length;

  if (status === "no-access") {
    // D04: ended grants mean access existed and ended — gate, not empty.
    const ended = endedAccessDecision({ learners, endedGrants, selectedLearnerId: activeLearnerId });
    if (ended.kind === "ended") {
      return (
        <CarePage>
          <CarePageHeader title={t("title")} description={ctx?.kind === "district" ? t("districtSubtitle") : t("invitedSubtitle")} />
          <AccessEndedGate learnerId={ended.grant.learnerId} learnerName={nameFor(ended.grant.learnerId) ?? ""} endedAt={ended.grant.endedAt} />
        </CarePage>
      );
    }
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={ctx?.kind === "district" ? t("districtSubtitle") : t("invitedSubtitle")} />
        <EmptyState title={t("noAccessTitle")} body={t("noAccessBody")} />
      </CarePage>
    );
  }
  if (status === "loading" || (status === "ready" && caseload.status === "loading")) {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={ctx?.kind === "district" ? t("districtSubtitle") : t("invitedSubtitle")} />
        <Loading label={tc("states.loading")} card />
      </CarePage>
    );
  }
  if (status === "error" || caseload.status === "error") {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={ctx?.kind === "district" ? t("districtSubtitle") : t("invitedSubtitle")} />
        <ErrorState
          title={t("errorTitle")}
          code={status === "error" ? errorCode : caseload.error?.code}
          onRetry={status === "error" ? reload : caseload.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      </CarePage>
    );
  }
  // Both presentations use the same authorized rows, selection and retry paths.
  if (educator) {
    return (
      <CaseloadWorkspace
        key={activeContextIdx}
        rows={rows}
        description={ctx?.kind === "district" ? t("districtSubtitle") : t("invitedSubtitle")}
        breakdown={rows.length > 0 && district + priv === rows.length
          ? tr("subtitle", { count: rows.length, district, private: priv })
          : undefined}
        activeLearnerId={activeLearnerId}
        onSelect={setActiveLearnerId}
      />
    );
  }
  if (learners.length === 0) {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={ctx?.kind === "district" ? t("districtSubtitle") : t("invitedSubtitle")} />
        <TherapistContextSwitcher />
      </CarePage>
    );
  }

  return (
    <CarePage>
      <TherapistContextSwitcher />
      <CarePageHeader
        title={t("title")}
        description={ctx?.kind === "district" ? t("districtSubtitle") : t("invitedSubtitle")}
      />
      {/* A mixed or missing source cannot support a two-way breakdown. */}
      {rows.length > 0 && district + priv === rows.length ? (
        <p className="mt-1 text-sm text-muted-faint">
          {tr("subtitle", { count: rows.length, district, private: priv })}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <div className="mt-5">
          <EmptyState title={t("emptyTitle")} body={t("emptyBody")} variant="compact" />
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {rows.map(({ scope, profile }) => {
            const active = scope.learnerId === activeLearnerId;
            // A learner the context authorizes but the caseload read has not
            // returned yet gets an explicit "name unavailable" label. It never
            // falls back to the identifier: an opaque id tells a clinician
            // nothing and leaks a database key into the UI.
            const name = displayName(profile?.name);
            return (
              <li key={scope.learnerId}>
                <div
                  className={
                    "flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 transition " +
                    (active ? "border-action bg-surface" : "border-default bg-card")
                  }
                >
                  <button
                    type="button"
                    onClick={() => setActiveLearnerId(scope.learnerId)}
                    aria-pressed={active}
                    className="flex min-w-0 flex-1 items-center gap-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                  >
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white"
                      style={{ background: profile?.avatarColor ?? "var(--action-bg)" }}
                      aria-hidden
                    >
                      {profile?.initials ?? "·"}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-extrabold text-ink">
                        {name ?? t("nameUnavailable")}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {profile?.focus ?? scope.relationship.replace(/_/g, " ")}
                      </span>
                    </span>
                    {active ? <Check className="size-4 shrink-0 text-action" aria-hidden /> : null}
                  </button>

                  {profile ? (
                    <>
                      <ProvisioningBadge value={profile.provisioning} />
                      <span className="text-sm font-extrabold text-action">
                        {profile.goalsCount == null ? (
                          <>{tr("colGoals")} · <span>{data("unavailable")}</span></>
                        ) : tr("goals", { count: profile.goalsCount })}
                      </span>
                      <span className="text-xs text-muted">{profile.nextSession}</span>
                    </>
                  ) : null}

                  <Link
                    href={`/learners/${scope.learnerId}/iep`}
                    className="rounded-md border border-subtle bg-card px-3.5 py-1.5 text-xs font-extrabold text-action hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                  >
                    {tr("open")}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </CarePage>
  );
}
