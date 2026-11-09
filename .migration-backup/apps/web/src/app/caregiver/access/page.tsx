"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, Mail, AlertCircle } from "lucide-react";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import {
  listMyInvitations,
  acceptInvitation,
  declineInvitation,
} from "@/lib/api/wire/access";
import type { AccessInvitationSummary } from "@/lib/contracts/learner-permissions";
import { Loading } from "@/components/states/Loading";
import { CarePage, CarePageHeader, CareSection, CareState, careButtonClass } from "@/components/care-workspace/CarePage";

export default function CaregiverAccessPage() {
  const t = useTranslations("caregiver.access");
  const { effective, activeLearner, suspended, status, reload, nameFor, invitingParentName } = useCaregiverScope();
  const tc = useTranslations("common");
  const [invitations, setInvitations] = React.useState<AccessInvitationSummary[]>([]);
  const [loadingInvites, setLoadingInvites] = React.useState(true);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [acceptError, setAcceptError] = React.useState<string | null>(null);

  const [invitesFailed, setInvitesFailed] = React.useState(false);
  React.useEffect(() => {
    setLoadingInvites(true);
    setInvitesFailed(false);
    listMyInvitations()
      .then((res) => setInvitations(res.invitations))
      // A failed load must not render as "no pending invitations".
      .catch(() => setInvitesFailed(true))
      .finally(() => setLoadingInvites(false));
  }, []);

  if (status === "loading") {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={t("subtitle")} />
        <Loading label={tc("states.loading")} card />
      </CarePage>
    );
  }

  const grants = (effective?.grants ?? []).filter((g) => g.relationship === "caregiver");

  return (
    <CarePage>
      <CarePageHeader title={t("title")} description={t("subtitle")} />

      <CareSection title={t("sectionGrants")} icon={<ShieldCheck className="size-4" />}>
        {grants.length === 0 ? (
          <CareState kind="empty" title={t("noActive")} />
        ) : (
          <ul className="space-y-2">
            {grants.map((g) => (
              <li key={g.id} className="rounded-md border border-default bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {/* The child's name — an id fragment tells a grandparent
                        nothing about which grandchild this grant covers. */}
                    <div className="text-sm font-bold text-ink">{nameFor(g.learnerId) ?? tc("nameUnavailable")}</div>
                    <div className="text-xs text-muted">{t("invitedBy")} {invitingParentName ?? tc("theParent")}</div>
                  </div>
                  <span
                    className={
                      "inline-flex normal-case rounded-sm border px-2 py-1 text-xs font-bold " +
                      (g.status === "ACCEPTED"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : g.status === "SUSPENDED"
                          ? "border-amber-200 bg-amber-50 text-amber-800"
                          : "border-default bg-surface text-ink-2")
                    }
                  >
                    {g.status}
                  </span>
                </div>
                <div className="mt-3 text-sm font-bold text-ink">
                  {t("permissionsTitle")}
                </div>
                {g.permissions.length === 0 ? (
                  <div className="text-sm text-muted">{t("noPermissions")}</div>
                ) : (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {g.permissions.map((p) => (
                      <li key={p} className="inline-flex items-center gap-1.5 rounded-sm border border-default bg-card px-2 py-1 font-mono text-xs text-ink-2">{p}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </CareSection>

      <CareSection title={t("sectionInvitations")} icon={<Mail className="size-4" />}>
        {loadingInvites ? (
          <Loading label={tc("states.loading")} card={false} />
        ) : invitesFailed ? (
          <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-800">
            {t("invitationsLoadError")}
          </div>
        ) : invitations.length === 0 ? (
          <CareState kind="empty" title={t("noPendingInvitations")} />
        ) : (
          <ul className="space-y-2">
            {invitations.map((inv) => (
              <li key={inv.id} className="rounded-md border border-default bg-card p-4">
                <div className="text-sm font-bold text-ink">
                  {inv.relationship.replace(/_/g, " ")}
                </div>
                <div className="text-xs text-muted">
                  {nameFor(inv.learnerId) ?? tc("nameUnavailable")} · {t("invitedOn", { date: inv.expiresAt?.slice(0, 10) ?? "" })}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    disabled={busy === inv.id}
                    className={careButtonClass("primary", "sm")}
                    onClick={async () => {
                      // Token-less accept: family-svc verifies server-side that
                      // this signed-in session's (verified) email is the invited
                      // address. The emailed deep link remains an alternative.
                      setBusy(inv.id);
                      setAcceptError(null);
                      try {
                        await acceptInvitation(inv.id);
                        setInvitations((xs) => xs.filter((x) => x.id !== inv.id));
                        reload();
                      } catch {
                        setAcceptError(t("acceptError"));
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {t("accept")}
                  </button>
                  <button
                    disabled={busy === inv.id}
                    className={careButtonClass("secondary", "sm")}
                    onClick={async () => {
                      setBusy(inv.id);
                      setAcceptError(null);
                      try {
                        await declineInvitation(inv.id);
                        setInvitations((xs) => xs.filter((x) => x.id !== inv.id));
                      } catch {
                        // wire/access throws on non-2xx — surface it instead of
                        // leaving the row untouched with no feedback.
                        setAcceptError(t("acceptError"));
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {t("decline")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {acceptError && (
          <div
            role="alert"
            className="mt-3 rounded-sm border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-800"
          >
            {acceptError}
          </div>
        )}
      </CareSection>

      {suspended && (
        <section className="flex items-start gap-3 rounded-md border border-amber-300 bg-amber-50 p-4">
          <AlertCircle className="mt-0.5 size-[18px] text-amber-700" aria-hidden />
          <div>
            <div className="text-sm font-extrabold text-amber-800">{t("leaveTitle")}</div>
            <div className="text-sm text-amber-900">{t("leaveBody")}</div>
          </div>
        </section>
      )}
    </CarePage>
  );
}
