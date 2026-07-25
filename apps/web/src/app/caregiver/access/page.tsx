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

  if (status === "loading") return <Loading label="…" card />;

  const grants = (effective?.grants ?? []).filter((g) => g.relationship === "caregiver");

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[14px] text-muted">{t("subtitle")}</p>

      <section className="mt-6">
        <div className="mb-3 flex items-center gap-2 text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
          <ShieldCheck className="size-4" aria-hidden /> {t("sectionGrants")}
        </div>
        {grants.length === 0 ? (
          <div className="rounded-[14px] border border-default bg-card p-4 text-[13.5px] text-muted">
            {t("noActive")}
          </div>
        ) : (
          <ul className="space-y-3">
            {grants.map((g) => (
              <li key={g.id} className="rounded-[14px] border border-default bg-card p-4">
                <div className="flex items-center justify-between">
                  <div>
                    {/* The child's name — an id fragment tells a grandparent
                        nothing about which grandchild this grant covers. */}
                    <div className="text-[13.5px] font-bold text-ink">{nameFor(g.learnerId) ?? tc("nameUnavailable")}</div>
                    <div className="text-[12.5px] text-muted">{t("invitedBy")} {invitingParentName ?? tc("theParent")}</div>
                  </div>
                  <span
                    className={
                      "rounded-full px-2 py-0.5 text-[11.5px] font-extrabold uppercase " +
                      (g.status === "ACCEPTED"
                        ? "bg-emerald-50 text-emerald-700"
                        : g.status === "SUSPENDED"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-rose-50 text-rose-700")
                    }
                  >
                    {g.status}
                  </span>
                </div>
                <div className="mt-3 text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
                  {t("permissionsTitle")}
                </div>
                {g.permissions.length === 0 ? (
                  <div className="text-[13px] text-muted">{t("noPermissions")}</div>
                ) : (
                  <ul className="mt-1 grid grid-cols-2 gap-2 text-[12.5px] text-muted">
                    {g.permissions.map((p) => (
                      <li key={p}>· {p}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center gap-2 text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
          <Mail className="size-4" aria-hidden /> {t("sectionInvitations")}
        </div>
        {loadingInvites ? (
          <Loading label="…" card={false} />
        ) : invitesFailed ? (
          <div className="rounded-[14px] border border-rose-200 bg-rose-50 p-4 text-[13.5px] font-bold text-rose-700">
            {t("invitationsLoadError")}
          </div>
        ) : invitations.length === 0 ? (
          <div className="rounded-[14px] border border-default bg-card p-4 text-[13.5px] text-muted">
            {t("noPendingInvitations")}
          </div>
        ) : (
          <ul className="space-y-3">
            {invitations.map((inv) => (
              <li key={inv.id} className="rounded-[14px] border border-default bg-card p-4">
                <div className="text-[13.5px] font-bold text-ink">
                  {inv.relationship.replace(/_/g, " ")}
                </div>
                <div className="text-[12.5px] text-muted">
                  {nameFor(inv.learnerId) ?? tc("nameUnavailable")} · {t("invitedOn", { date: inv.expiresAt?.slice(0, 10) ?? "" })}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    disabled={busy === inv.id}
                    className="rounded-[10px] bg-primary px-3 py-1.5 text-[12.5px] font-extrabold text-white"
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
                    className="rounded-[10px] border border-default bg-surface px-3 py-1.5 text-[12.5px] font-extrabold text-ink"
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
            className="mt-3 rounded-[11px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-bold text-red-700"
          >
            {acceptError}
          </div>
        )}
      </section>

      {suspended && (
        <section className="mt-8 flex items-start gap-3 rounded-[14px] border border-amber-300 bg-amber-50 p-4">
          <AlertCircle className="mt-0.5 size-[18px] text-amber-700" aria-hidden />
          <div>
            <div className="text-[13px] font-extrabold text-amber-800">{t("leaveTitle")}</div>
            <div className="text-[12.5px] text-amber-900/80">{t("leaveBody")}</div>
          </div>
        </section>
      )}
    </div>
  );
}
