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
import { TherapistContextSwitcher, TherapistNameError } from "@/components/therapist/TherapistContextSwitcher";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { CarePage, CarePageHeader, CareSection } from "@/components/care-workspace/CarePage";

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
    return (
      <CarePage>
        <CarePageHeader
          title={requestedLearnerId
            ? `${t("reviewAccess")} · ${nameFor(requestedLearnerId) ?? tc("nameUnavailable")}`
            : "Your access"}
          description="How you came to see each learner, and which permissions apply."
        />
        <Loading label={tc("states.loading")} card />
      </CarePage>
    );
  }
  if (status === "error") {
    return (
      <CarePage>
        <CarePageHeader
          title={requestedLearnerId
            ? `${t("reviewAccess")} · ${nameFor(requestedLearnerId) ?? tc("nameUnavailable")}`
            : "Your access"}
          description="How you came to see each learner, and which permissions apply."
        />
        <ErrorState
          title={tc("states.errorTitle")}
          code={scope.errorCode}
          onRetry={reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      </CarePage>
    );
  }
  if (status === "ready" && scope.learners.length === 0 && !requestedLearnerId) {
    return (
      <CarePage>
        <CarePageHeader title="Your access" description="How you came to see each learner, and which permissions apply." />
        <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
      </CarePage>
    );
  }

  const grants = (effective?.grants ?? []).filter(
    (g) =>
      g.relationship === "district_therapist" || g.relationship === "parent_invited_therapist",
  );
  const visibleGrants = requestedGrantId ? (requestedRecord?.grant ? [requestedRecord.grant] : []) : grants;

  return (
    <CarePage>
      <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
      <CarePageHeader
        title={requestedLearnerId
          ? `${t("reviewAccess")} · ${nameFor(requestedLearnerId) ?? tc("nameUnavailable")}`
          : "Your access"}
        description="How you came to see each learner, and which permissions apply."
      />

      <TherapistNameError />
      <CareSection title="Active relationships" icon={<ShieldCheck className="size-4" />}>
        {requestedGrantId ? (
          requestedRecord?.loading || !requestedRecord ? (
            <Loading label={tc("states.loading")} card={false} />
          ) : requestedRecord.grant ? (
            <ul className="space-y-3">
              <li className="rounded-lg border border-default bg-card p-4">
                <div className="text-sm font-bold text-ink">{nameFor(requestedLearnerId!) ?? tc("nameUnavailable")}</div>
                <div className="text-xs text-muted">{requestedRecord.grant.relationship.replace(/_/g, " ")} · {requestedRecord.grant.status}</div>
                <ul className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted">
                  {requestedRecord.grant.permissions.map((permission) => <li key={permission}>· {permission}</li>)}
                </ul>
              </li>
            </ul>
          ) : (
            <div className="rounded-lg border border-default bg-card p-4 text-sm text-muted">
              <p>{requestedRecord.ended ? t("recordEnded") : t("recordUnavailable")}</p>
              <Link href="/therapist/access" className="mt-2 inline-block font-bold text-action">{t("reviewAccess")}</Link>
            </div>
          )
        ) : visibleGrants.length === 0 ? (
          <div className="rounded-lg border border-default bg-card p-4 text-sm text-muted">
            None — invitations awaiting acceptance appear below.
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleGrants.map((g) => (
              <li key={g.id} className="rounded-lg border border-default bg-card p-4">
                <div className="flex items-center justify-between">
                  <div>
                    {/* The client's name from the caseload read; when it has
                        not resolved we say so rather than printing an id. */}
                    <div className="text-sm font-bold text-ink">
                      {nameFor(g.learnerId) ?? tc("nameUnavailable")}
                    </div>
                    <div className="text-xs text-muted">
                      {g.relationship.replace(/_/g, " ")} ·{" "}
                      {g.invitationSource.replace(/_/g, " ")}
                    </div>
                  </div>
                  <span
                    className={
                      "inline-flex rounded-sm border px-2 py-1 text-xs font-bold " +
                      (g.status === "ACCEPTED"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : g.status === "SUSPENDED"
                          ? "border-amber-200 bg-amber-50 text-amber-700"
                          : "border-default bg-surface text-ink-2")
                    }
                  >
                    {g.status}
                  </span>
                </div>
                <ul className="mt-2 grid grid-cols-2 gap-2  text-muted">
                  {g.permissions.map((p) => (
                    <li key={p}>· {p}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </CareSection>

      <CareSection title="Pending invitations">
        {loadingInvites ? (
          <Loading label={tc("states.loading")} card={false} />
        ) : invitesFailed ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700">
            {t("invitationsLoadError")}
          </div>
        ) : invitations.length === 0 ? (
          <div className="rounded-lg border border-default bg-card p-4  text-muted">
            {t("noPendingInvitations")}
          </div>
        ) : (
          <ul className="space-y-3">
            {invitations.map((inv) => (
              <li key={inv.id} className="rounded-lg border border-default bg-card p-4">
                <div className="text-sm font-bold text-ink">
                  {inv.relationship.replace(/_/g, " ")}
                </div>
                <div className="text-xs text-muted">
                  {nameFor(inv.learnerId) ?? tc("nameUnavailable")} · {t("expiresOn", { date: inv.expiresAt?.slice(0, 10) ?? "" })}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    disabled={busy === inv.id}
                    className="rounded-md bg-action px-3 py-1.5  font-extrabold text-white"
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
                    className="rounded-md border border-default bg-surface px-3 py-1.5 text-xs font-extrabold text-ink"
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
            className="mt-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-700"
          >
            {acceptError}
          </div>
        )}
      </CareSection>
    </CarePage>
  );
}
