"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getEffectivePermissions, listAccessibleLearners, listMyInvitations, acceptInvitation, declineInvitation } from "@/lib/api/wire/access";
import type { AccessGrantSummary, AccessInvitationSummary } from "@/lib/contracts/learner-permissions";
import {
  useRequestedTherapistLearner,
  useTherapistExactRouteOverride,
} from "@/components/therapist/TherapistScope";
import { TherapistContextSwitcher } from "@/components/therapist/TherapistContextSwitcher";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

export default function TherapistAccessPage() {
  const t = useTranslations("therapist.access");
  const tc = useTranslations("common");
  const searchParams = useSearchParams();
  const exactRoute = useTherapistExactRouteOverride();
  const requestedLearnerId = exactRoute.unpinned ? null : searchParams.get("learner");
  const requestedGrantId = exactRoute.unpinned ? null : searchParams.get("grant");
  const { scope, selectionLoading, unavailable } =
    useRequestedTherapistLearner(requestedLearnerId);
  const { effective, status, reload, nameFor } = scope;
  const [requestedRecord, setRequestedRecord] = React.useState<{ grant: AccessGrantSummary | null; ended: boolean; loading: boolean } | null>(null);
  const [invitations, setInvitations] = React.useState<AccessInvitationSummary[]>([]);
  const [loadingInvites, setLoadingInvites] = React.useState(true);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [acceptError, setAcceptError] = React.useState<string | null>(null);

  const [invitesFailed, setInvitesFailed] = React.useState(false);
  React.useEffect(() => {
    if (!requestedLearnerId || !requestedGrantId) {
      setRequestedRecord(null);
      return;
    }
    if (status !== "ready" || selectionLoading || unavailable) {
      if (unavailable) {
        setRequestedRecord({ grant: null, ended: false, loading: false });
      }
      return;
    }
    let current = true;
    setRequestedRecord({ grant: null, ended: false, loading: true });
    Promise.all([getEffectivePermissions(requestedLearnerId), listAccessibleLearners()])
      .then(([permissionResult, accessResult]) => {
        if (!current) return;
        const grant = permissionResult.grants.find((item) => item.id === requestedGrantId && item.learnerId === requestedLearnerId) ?? null;
        const ended = (accessResult.endedGrants ?? []).some((item) => item.learnerId === requestedLearnerId);
        setRequestedRecord({ grant, ended, loading: false });
      })
      .catch(() => {
        if (current) setRequestedRecord({ grant: null, ended: false, loading: false });
    });
    return () => { current = false; };
  }, [requestedLearnerId, requestedGrantId, status, selectionLoading, unavailable]);
  React.useEffect(() => {
    setLoadingInvites(true);
    setInvitesFailed(false);
    listMyInvitations()
      .then((res) => setInvitations(res.invitations))
      // A failed load must not render as "no pending invitations".
      .catch(() => setInvitesFailed(true))
      .finally(() => setLoadingInvites(false));
  }, []);

  if (status === "loading" || selectionLoading) {
    return <Loading label={tc("states.loading")} card />;
  }
  if (status === "error") {
    return (
      <ErrorState
        title={tc("states.errorTitle")}
        onRetry={reload}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
      />
    );
  }
  if (status === "ready" && scope.learners.length === 0 && !requestedLearnerId) {
    return <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />;
  }

  const grants = (effective?.grants ?? []).filter(
    (g) =>
      g.relationship === "district_therapist" || g.relationship === "parent_invited_therapist",
  );
  const visibleGrants = requestedGrantId ? (requestedRecord?.grant ? [requestedRecord.grant] : []) : grants;

  return (
    <div>
      <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
      <h1 className="font-heading text-[28px] font-bold text-ink">
        {requestedLearnerId
          ? `${t("reviewAccess")} · ${nameFor(requestedLearnerId) ?? tc("nameUnavailable")}`
          : "Your access"}
      </h1>
      <p className="mt-1 text-[14px] text-muted">
        How you came to see each learner, and which permissions apply.
      </p>

      <section className="mt-6">
        <div className="mb-3 flex items-center gap-2 text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
          <ShieldCheck className="size-4" aria-hidden /> Active relationships
        </div>
        {requestedGrantId ? (
          requestedRecord?.loading || !requestedRecord ? (
            <Loading label={tc("states.loading")} card={false} />
          ) : requestedRecord.grant ? (
            <ul className="space-y-3">
              <li className="rounded-[14px] border border-default bg-card p-4">
                <div className="text-[13.5px] font-bold text-ink">{nameFor(requestedLearnerId!) ?? tc("nameUnavailable")}</div>
                <div className="text-[12.5px] text-muted">{requestedRecord.grant.relationship.replace(/_/g, " ")} · {requestedRecord.grant.status}</div>
                <ul className="mt-2 grid grid-cols-2 gap-2 text-[12.5px] text-muted">
                  {requestedRecord.grant.permissions.map((permission) => <li key={permission}>· {permission}</li>)}
                </ul>
              </li>
            </ul>
          ) : (
            <div className="rounded-[14px] border border-default bg-card p-4 text-[13.5px] text-muted">
              <p>{requestedRecord.ended ? t("recordEnded") : t("recordUnavailable")}</p>
              <Link href="/therapist/access" className="mt-2 inline-block font-bold text-primary">{t("reviewAccess")}</Link>
            </div>
          )
        ) : visibleGrants.length === 0 ? (
          <div className="rounded-[14px] border border-default bg-card p-4 text-[13.5px] text-muted">
            None — invitations awaiting acceptance appear below.
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleGrants.map((g) => (
              <li key={g.id} className="rounded-[14px] border border-default bg-card p-4">
                <div className="flex items-center justify-between">
                  <div>
                    {/* The client's name from the caseload read; when it has
                        not resolved we say so rather than printing an id. */}
                    <div className="text-[13.5px] font-bold text-ink">
                      {nameFor(g.learnerId) ?? tc("nameUnavailable")}
                    </div>
                    <div className="text-[12.5px] text-muted">
                      {g.relationship.replace(/_/g, " ")} ·{" "}
                      {g.invitationSource.replace(/_/g, " ")}
                    </div>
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
                <ul className="mt-2 grid grid-cols-2 gap-2 text-[12.5px] text-muted">
                  {g.permissions.map((p) => (
                    <li key={p}>· {p}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
          Pending invitations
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
                  {nameFor(inv.learnerId) ?? tc("nameUnavailable")} · {t("expiresOn", { date: inv.expiresAt?.slice(0, 10) ?? "" })}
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
                    Accept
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
                    Decline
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
    </div>
  );
}
