"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Lock, Check, X, ArrowRight, Shield, AlertTriangle } from "lucide-react";
import * as api from "@/lib/api";
import {
  acceptInvitation,
  declineInvitation,
  listMyInvitations,
  resolveInvitationByToken,
} from "@/lib/api/wire/access";
import type { AccessInvitationSummary } from "@/lib/contracts/learner-permissions";
import type { Invite } from "@/lib/contracts/types";
import { inviteReasonFromPreview, type InviteReason } from "@/lib/invites/reason";
import { trackInviteEvent } from "@/lib/invites/analytics";
import { FocusHeading } from "@/components/auth/clerk/FocusHeading";
import { InviteSignInButton } from "./InviteUnavailable";
import { AivoLogo } from "@/components/brand/AivoLogo";

type Phase =
  | "confirm"
  | "decline-confirm"
  | "accepted"
  | "declined"
  | "revoked"
  | "empty"
  | "error"
  | "other-account"
  /** The signed-in account does not hold the role the invitation is for; the invitation is still pending. */
  | "role-mismatch";

/** How long the page keeps asking for a just-accepted contributor's task. */
const TASK_READ_ATTEMPTS = 8;
const TASK_READ_INTERVAL_MS = 1500;

/** The accepted contributor's own task for the learner (contract ledger 6.2, 6.3). */
interface AcceptedTask {
  learnerId: string;
  access: "contribute_required" | "contribute_optional";
  taskState: "not_started" | "draft" | "submitted";
  syncState: string | null;
}

/**
 * Pull the upstream HTTP status back out of the Result error envelope
 * (`viaServiceWrite` encodes it as code `SVC_<status>` / ref `AIVO-SVC-<status>`
 * or `AIVO-FAMILY-<status>`), so the terminal state can be reason-mapped
 * (AIVO-DR-0021-C §02.5) instead of a generic "something went wrong".
 */
function statusFromResultError(err?: { code: string; ref?: string }): number | null {
  if (!err) return null;
  const fromCode = /^SVC_(\d{3})$/.exec(err.code);
  if (fromCode) return Number(fromCode[1]);
  const fromRef = /^AIVO-(?:SVC|FAMILY)-(\d{3})$/.exec(err.ref ?? "");
  return fromRef ? Number(fromRef[1]) : null;
}

/**
 * The service's own denial code for a failed accept/decline. The canonical
 * accept hands it over as `contractCode`. The composite accept goes through
 * `viaServiceWrite`, which keeps the Result code as `SVC_<status>` and carries
 * the response body, its `code` included, in `details`. Reading only the
 * Result code missed it there: a 403 for an unverified email rendered as a
 * revoked invitation.
 */
function denialCodeFromResultError(err?: { code: string; contractCode?: string; details?: unknown }): string | undefined {
  if (err?.contractCode) return err.contractCode;
  const bodyCode = (err?.details as { code?: unknown } | null | undefined)?.code;
  return typeof bodyCode === "string" ? bodyCode : err?.code;
}

/** Reason for a failed accept/decline result — offline-aware. */
function reasonFromResultError(err?: { code: string; ref?: string; contractCode?: string; details?: unknown }): InviteReason {
  if (err?.code === "SERVICE_UNREACHABLE" && typeof navigator !== "undefined" && !navigator.onLine) {
    return "offline";
  }
  const status = statusFromResultError(err);
  const contract = inviteReasonFromPreview(status ?? 0, denialCodeFromResultError(err));
  if (["verification_required", "sign_in_required", "wrong_account", "seat_limit"].includes(contract)) return contract;
  // No decodable status = the service never answered coherently → server_error.
  return status == null ? "server_error" : inviteReasonFromPreview(status);
}

/**
 * Reason for a FAILED exact-invitation resolution (`resolveInvitationByToken`
 * threw — anything but its clean "unknown / not mine" null). Offline-aware,
 * status-mapped when the wire error carries one, server_error otherwise.
 */
function resolveFailureReason(error: unknown): InviteReason {
  if (typeof navigator !== "undefined" && !navigator.onLine) return "offline";
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? inviteReasonFromPreview(status) : "server_error";
}

/** Reason-mapped copy for the error phase (mobile.pages.inviteGate.*). */
const ERROR_TITLE_KEY: Record<InviteReason, string> = {
  identity_valid: "unavailableTitle",
  collaboration: "unavailableTitle",
  invalid: "unavailableTitle",
  unknown: "unavailableTitle",
  revoked: "unavailableTitle",
  expired: "expiredTitle",
  consumed: "consumedTitle",
  rate_limited: "rateLimitedTitle",
  offline: "offlineTitle",
  server_error: "serverErrorTitle",
  verification_required: "verificationTitle",
  sign_in_required: "signInTitle",
  wrong_account: "wrongAccountTitle",
  seat_limit: "seatLimitTitle",
};
const ERROR_BODY_KEY: Record<InviteReason, string> = {
  identity_valid: "unavailableBody",
  collaboration: "unavailableBody",
  invalid: "invalidBody",
  unknown: "unknownBody",
  revoked: "revokedBody",
  expired: "expiredBody",
  consumed: "consumedBody",
  rate_limited: "rateLimitedBody",
  offline: "offlineBody",
  server_error: "serverErrorBody",
  verification_required: "verificationBody",
  sign_in_required: "signInBody",
  wrong_account: "wrongAccountBody",
  seat_limit: "seatLimitBody",
};

/**
 * Real (non-demo) invitation accept/decline, reached from the email deep link
 * `/accept-invite?token=…&email=…`. Unlike the fixture-backed `/invite/[token]`
 * preview, this drives the actual token-bound family-svc endpoints for the
 * already-signed-in, email-verified invitee.
 */
export function AcceptInviteClient({
  token,
  inviteId = null,
  inviteEmail,
  currentEmail,
  homeHref,
  offlineTitle,
}: {
  token: string | null;
  /** B05: nudge emails link `/accept-invite?invite=<id>` (no token, no email). */
  inviteId?: string | null;
  inviteEmail: string | null;
  currentEmail: string;
  homeHref: string;
  offlineTitle?: string;
}) {
  const t = useTranslations("mobile.pages.inviteGate");
  const ta = useTranslations("mobile.pages.acceptInvite");
  const tc = useTranslations("common");
  const teamAccept = useTranslations("team.accept");
  const sender = useTranslations("caregiver.access");
  const [phase, setPhase] = React.useState<Phase>("confirm");
  const [busy, setBusy] = React.useState(false);
  const [errMsg, setErrMsg] = React.useState<string | null>(null);
  // Reason taxonomy for the error phase — set alongside every identified
  // failure so the terminal state is never a bare "something went wrong".
  const [errReason, setErrReason] = React.useState<InviteReason | null>(null);
  // The token itself carries no role, so the guardian presentation is shown
  // only when the pending invites for this verified email are UNAMBIGUOUSLY
  // guardian ones — never guessed from a mixed set.
  const [pendingGuardian, setPendingGuardian] = React.useState(false);
  const [canonicalInvitationId, setCanonicalInvitationId] = React.useState<string | null>(null);
  const [canonicalLearnerId, setCanonicalLearnerId] = React.useState<string | null>(null);
  // The exact-invitation resolution is in flight: accept/decline WAIT for it.
  // Acting before the resolver answered used to fall through to the legacy
  // composite accept, which cannot claim an access invitation — on staging
  // it answered 403 (its verified-email gate) and a perfectly live
  // invitation rendered as "no longer available for your account"
  // (Deploy — Staging #928). Bumping `resolveAttempt` re-runs the resolution.
  const [resolving, setResolving] = React.useState(Boolean(token || inviteId));
  const [resolveAttempt, setResolveAttempt] = React.useState(0);
  const [inviterName, setInviterName] = React.useState<string | null>(null);
  // Set from the accept RESPONSE (server truth): the learner whose PARENT
  // assessment the new guardian is routed to.
  const [guardianLearnerId, setGuardianLearnerId] = React.useState<string | null>(null);
  // Set from the accept RESPONSE: the account role the invitation needs when
  // the signed-in account does not hold it.
  const [roleMismatch, setRoleMismatch] = React.useState<api.InviteNotAccepted | null>(null);
  // The accepted contributor's own task, read from the server after the
  // accept. Null until it is known, and when the contribution is not granted.
  const [acceptedTask, setAcceptedTask] = React.useState<AcceptedTask | null>(null);
  const tj = useTranslations("parent.journey.checklist");
  // The learner whose task is being read after an accept.
  const [taskLearnerId, setTaskLearnerId] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!taskLearnerId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    const read = async () => {
      const res = await api.getOrCreateParentAssessment(taskLearnerId);
      if (cancelled) return;
      const task = res.status === "success" ? res.data?.task : undefined;
      if (task && (task.access === "contribute_required" || task.access === "contribute_optional")) {
        setAcceptedTask({
          learnerId: taskLearnerId,
          access: task.access,
          taskState: task.taskState,
          syncState: res.status === "success" ? (res.data?.syncState ?? null) : null,
        });
        return;
      }
      // The new relationship reaches the canonical service a moment after the
      // accept. Ask again a few times; if it is still not a granted
      // contribution, offer nothing rather than guess.
      attempt += 1;
      if (attempt < TASK_READ_ATTEMPTS) timer = setTimeout(() => void read(), TASK_READ_INTERVAL_MS);
    };
    void read();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [taskLearnerId]);

  React.useEffect(() => {
    // §02.5: the collaboration branch of the invite gate was presented.
    trackInviteEvent({ event: "invite_gate_shown", reason: "collaboration" });
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    if (token || inviteId) setResolving(true);

    // The hash-keyed preview goes dark once an invitation is accepted or
    // revoked, and an access invitation's token never had one. It supplies the
    // inviter's name and the legacy match below, and never holds the buttons.
    const previewRequest: Promise<Invite | undefined> = token
      ? api.getInvite(token).then(
          (result) => (result.status === "success" ? result.data : undefined),
          () => undefined,
        )
      : Promise.resolve(undefined);
    void previewRequest.then((preview) => {
      if (!cancelled) setInviterName(preview?.inviterName || null);
    });

    // Every invitation this account was ever sent, in every status. It is the
    // only way to find a B05 nudge link's invitation or a legacy row's
    // canonical twin, so it is read for those two cases only. Accept used to
    // wait for it on every visit: a recipient with a long history downloaded
    // all of it (over 1 MB for the staging fixture recipient) before the
    // button for the one invitation the link names came alive (Deploy —
    // Staging #1266). A FAILED list is not an empty list, so the failure is
    // carried alongside.
    const readMyInvitations = (filter: { id: string } | { learnerId: string }) =>
      listMyInvitations({ status: "all", ...filter }).then(
        ({ invitations }) => ({ invitations, listFailure: null as unknown }),
        (error: unknown) => ({
          invitations: [] as AccessInvitationSummary[],
          listFailure: error ?? new Error("invitation listing failed"),
        }),
      );

    const resolve = async () => {
      // Exact, recipient-scoped resolution of the access invitation THIS token
      // names. It survives consumption, and it is all an access invitation
      // needs: server truth for the invitation and its grant.
      let resolved: Awaited<ReturnType<typeof resolveInvitationByToken>> = null;
      // A resolver FAILURE (transport, 5xx, 401/429) is not "no such
      // invitation": remembered so the composite fallback never runs on it.
      let resolveFailure: unknown = null;
      if (token) {
        try {
          resolved = await resolveInvitationByToken(token);
        } catch (error) {
          resolveFailure = error ?? new Error("invitation resolution failed");
        }
        if (cancelled) return;
      }

      if (resolved) {
        // A recovered "accepted" screen needs BOTH the accepted invitation and
        // a usable grant; a URL, a matching email or optimistic state is never
        // enough.
        const inv = resolved.invitation;
        const grantUsable =
          !!resolved.grant && ["ACCEPTED", "ACTIVE", "SUSPENDED"].includes(resolved.grant.status);
        if (inv.status === "PENDING") {
          setCanonicalInvitationId(inv.id);
          setCanonicalLearnerId(inv.learnerId);
          return;
        }
        if (inv.status === "ACCEPTED" && grantUsable) {
          setGuardianLearnerId(inv.relationship === "guardian" ? inv.learnerId : null);
          setPhase("accepted");
          return;
        }
        if (inv.status === "ACCEPTED" || inv.status === "CANCELLED") {
          // Cancelled before acceptance, or accepted and since revoked: the
          // link grants nothing now, and says so specifically to its recipient.
          setPhase("revoked");
          return;
        }
        if (inv.status === "DECLINED") {
          setPhase("declined");
          return;
        }
        if (inv.status === "EXPIRED") {
          setErrReason("expired");
          setPhase("error");
          return;
        }
      }

      if (!token && inviteId) {
        // B05 nudge link: resolve the named invitation among the ones
        // family-svc lists for THIS signed-in user. Absent means it was
        // addressed to someone else (or does not exist) — never "accept all".
        // By id: the history is bounded to its newest rows.
        const { invitations, listFailure } = await readMyInvitations({ id: inviteId });
        if (cancelled) return;
        const mine = invitations.find((invitation) => invitation.id === inviteId);
        if (!mine) {
          if (listFailure) {
            // The listing never answered — name the failure and offer the
            // retry; "sent to a different account" is a verdict the page
            // may only reach on a real, successful listing.
            setErrMsg(null);
            setErrReason(resolveFailureReason(listFailure));
            setPhase("error");
            return;
          }
          setPhase("other-account");
          return;
        }
        if (mine.status === "PENDING") {
          setCanonicalInvitationId(mine.id);
          setCanonicalLearnerId(mine.learnerId);
          return;
        }
        if (mine.status === "ACCEPTED") {
          setGuardianLearnerId(mine.relationship === "guardian" ? mine.learnerId : null);
          setPhase("accepted");
          return;
        }
        if (mine.status === "DECLINED") {
          setPhase("declined");
          return;
        }
        if (mine.status === "EXPIRED") {
          setErrReason("expired");
          setPhase("error");
          return;
        }
        setPhase("revoked");
        return;
      }

      if (resolveFailure) {
        // The exact resolver could not answer. Falling through to the
        // composite path here would claim the wrong thing or, for an access
        // invitation, answer a misleading 403/empty — so name the failure
        // and let the recipient retry the RESOLUTION ("Try again" below).
        setErrMsg(null);
        setErrReason(resolveFailureReason(resolveFailure));
        setPhase("error");
        return;
      }

      // A token the exact resolver does not know: a legacy collaboration row.
      // Its canonical twin, if it has one, is the listed invitation for the
      // same recipient and learner. Without a preview that names the learner
      // there is nothing to match, so the history is not read at all. The
      // listing is narrowed to that learner before family-svc's bound, so an
      // older twin is not crowded out by the recipient's other invitations.
      const preview = await previewRequest;
      if (cancelled) return;
      const learnerId = preview?.learnerId || null;
      if (!learnerId) return;
      const { invitations } = await readMyInvitations({ learnerId });
      if (cancelled) return;
      const invitationId = preview?.id || null;
      const recipientEmail = inviteEmail || preview?.inviteeEmail || null;
      const byRecipientAndLearner = invitations.filter(
        (invitation) =>
          !!recipientEmail &&
          invitation.recipientEmail?.toLowerCase() === recipientEmail.toLowerCase() &&
          invitation.learnerId === learnerId,
      );
      const exact = invitationId
        ? byRecipientAndLearner.filter((invitation) => invitation.id === invitationId)
        : [];
      const matching = exact.length > 0 ? exact : byRecipientAndLearner;
      const pending = matching.find((invitation) => invitation.status === "PENDING");
      if (pending) {
        setCanonicalInvitationId(pending.id);
        setCanonicalLearnerId(pending.learnerId);
        return;
      }
      const accepted = matching.find((invitation) => invitation.status === "ACCEPTED");
      if (accepted) {
        setGuardianLearnerId(accepted.relationship === "guardian" ? accepted.learnerId : null);
        setPhase("accepted");
        return;
      }
      if (matching.some((invitation) => invitation.status === "CANCELLED")) {
        setPhase("revoked");
      }
    };

    void resolve()
      .catch(() => {
        // Legacy collaboration rows continue through the composite API below.
      })
      .finally(() => {
        if (!cancelled) setResolving(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inviteEmail, token, inviteId, resolveAttempt]);

  React.useEffect(() => {
    let cancelled = false;
    void api.listPendingInvites().then((res) => {
      if (cancelled || res.status !== "success") return;
      const invites = res.data ?? [];
      setPendingGuardian(invites.length > 0 && invites.every((i) => i.role === "parent"));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const wrongAccount =
    !!inviteEmail && inviteEmail.toLowerCase() !== currentEmail.toLowerCase();

  const onAccept = async () => {
    setBusy(true);
    setErrMsg(null);
    setErrReason(null);
    const res = canonicalInvitationId
      ? await acceptInvitation(canonicalInvitationId, token ?? undefined)
          .then((accepted) => ({
            status: "success" as const,
            data: {
              accepted: [{ role: "caregiver", learnerId: canonicalLearnerId ?? "" }],
            },
          }))
          .catch((error: unknown) => ({
            status: "error" as const,
            error: {
              code: `SVC_${(error as { status?: number }).status ?? 500}`,
              contractCode: (error as { code?: string } | null)?.code,
              message: error instanceof Error ? error.message : "Invitation response failed",
            },
          }))
      : await api.acceptInvite(token ?? undefined);
    setBusy(false);
    if (res.status === "success") {
      const acceptedGrants = res.data?.accepted ?? [];
      const refused = (res.data as api.AcceptInviteResult | undefined)?.notAccepted ?? [];
      if (acceptedGrants.length === 0 && refused.length > 0) {
        // Nothing was bound: this account does not hold the role the
        // invitation is for. That is not "no pending invitations": the
        // invitation is still there for the right account.
        trackInviteEvent({ event: "invite_accept_result", outcome: "wrong_account" });
        setRoleMismatch(refused[0]);
        setPhase("role-mismatch");
        return;
      }
      const outcome = acceptedGrants.length > 0 ? "accepted" : "empty";
      trackInviteEvent({ event: "invite_accept_result", outcome });
      // A guardian seat routes to the PARENT assessment instrument — the
      // accepted role comes from the server response, never inferred.
      const parentSeat = acceptedGrants.find((a) => a.role === "parent");
      setGuardianLearnerId(parentSeat?.learnerId ?? null);
      setPhase(outcome);
      // A contributor's next step is their own instrument, when the canonical
      // service says a contribution is granted. Start, Resume and View
      // submission come from the server's task state, never from this page.
      const contribution = parentSeat ? undefined : acceptedGrants.find((a) => a.learnerId);
      if (contribution) setTaskLearnerId(contribution.learnerId);
      return;
    }
    const reason = reasonFromResultError(res.error);
    trackInviteEvent({ event: "invite_accept_result", outcome: reason });
    if (reason === "consumed") {
      // 409 on accept = the invite was already used — the empty/consumed
      // presentation (handoff §02.4), not a generic error.
      setPhase("empty");
      return;
    }
    setErrMsg(res.error?.message ?? null);
    setErrReason(reason);
    setPhase("error");
  };

  const onDecline = async () => {
    setBusy(true);
    setErrMsg(null);
    setErrReason(null);
    const res = canonicalInvitationId
      ? await declineInvitation(canonicalInvitationId)
          .then(() => ({ status: "success" as const, data: { declined: [] } }))
          .catch((error: unknown) => ({
            status: "error" as const,
            error: {
              code: `SVC_${(error as { status?: number }).status ?? 500}`,
              message: error instanceof Error ? error.message : "Invitation response failed",
            },
          }))
      : await api.declineInvite(token ?? undefined);
    setBusy(false);
    if (res.status === "success") {
      trackInviteEvent({ event: "invite_accept_result", outcome: "declined" });
      setPhase("declined");
      return;
    }
    const reason = reasonFromResultError(res.error);
    trackInviteEvent({ event: "invite_accept_result", outcome: reason });
    if (reason === "consumed") {
      setPhase("empty");
      return;
    }
    setErrMsg(res.error?.message ?? null);
    setErrReason(reason);
    setPhase("error");
  };

  return (
    <div className="aivo-access aivo-access-stage">
      <header className="aivo-access-header">
        <AivoLogo className="h-auto" />
        <span className="flex items-center gap-1.5 text-sm font-extrabold text-muted">
          <Lock className="size-4" aria-hidden /> {teamAccept("secure")}
        </span>
      </header>

      <main className="aivo-access-content">
        <div data-testid="invite-preview" className="aivo-access-card w-full text-center [overflow-wrap:anywhere]">
          {phase === "confirm" && (
            <>
              <FocusHeading className="aivo-access-heading text-center">{teamAccept("confirmTitle")}</FocusHeading>
              {inviterName && !resolving && !wrongAccount && (
                <p className="mt-3 rounded-input bg-primary/5 px-4 py-3 text-start">
                  {sender("invitedBy")} <bdi className="font-bold">{inviterName}</bdi>
                </p>
              )}
              {/* Guardian invitations state their scope BEFORE any child details. */}
              {pendingGuardian && (
                <div data-testid="invite-guardian-scope" className="mt-3 rounded-lg bg-primary/5 px-4 py-3 text-start">
                  <div className="text-sm font-extrabold text-primary-dark">{ta("roleParent")}</div>
                  <p className="mt-1 text-sm leading-relaxed text-ink-2">{ta("guardianScope")}</p>
                </div>
              )}
              <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">
                {teamAccept.rich("confirmBody", {
                  email: currentEmail,
                  b: (chunks) => <span dir="ltr" className="font-extrabold text-ink [unicode-bidi:isolate]">{chunks}</span>,
                })}
              </p>

              {wrongAccount && (
                <div
                  data-testid="invite-wrong-account"
                  className="aivo-access-alert mt-4 flex items-start gap-2.5 text-start"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                  <p className="text-sm leading-relaxed text-amber-800">
                    {teamAccept.rich("confirmWrongAccount", {
                      invited: inviteEmail ?? "",
                      current: currentEmail,
                      b: (chunks) => <span dir="ltr" className="font-extrabold [unicode-bidi:isolate]">{chunks}</span>,
                    })}{" "}
                    <Link href="/signin?returnTo=/accept-invite" className="inline-flex min-h-11 items-center font-extrabold text-amber-900 underline">
                      {teamAccept("wrongAccountCta")}
                    </Link>
                  </p>
                </div>
              )}

              <div className="mt-5 grid gap-3 min-[376px]:grid-cols-2">
                <button
                  data-testid="invite-accept-cta"
                  aria-busy={busy || resolving || undefined}
                  type="button"
                  onClick={onAccept}
                  disabled={busy || wrongAccount || resolving}
                  className="aivo-access-primary min-w-0 px-2 py-3 disabled:opacity-60"
                >
                  {busy ? teamAccept("working") : resolving ? t("probing") : teamAccept("accept")}
                </button>
                <button
                  data-testid="invite-decline"
                  type="button"
                  onClick={() => setPhase("decline-confirm")}
                  disabled={busy || resolving}
                  className="aivo-access-primary min-w-0 px-2 py-3 disabled:opacity-60"
                >
                  {teamAccept("declineShort")}
                </button>
              </div>
              <p className="mt-2.5 flex items-start justify-center gap-1.5 text-xs leading-relaxed text-muted">
                <Shield className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {teamAccept("singleUseNote")}
              </p>
            </>
          )}

          {phase === "decline-confirm" && (
            <>
              <FocusHeading className="aivo-access-heading text-center">{teamAccept("declineTitle")}</FocusHeading>
              <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">
                {teamAccept("declineBody", { inviter: inviterName || tc("theParent") })}
              </p>
              <button
                data-testid="invite-decline"
                type="button"
                onClick={onDecline}
                disabled={busy}
                className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3 disabled:opacity-60"
              >
                {busy ? ta("declining") : teamAccept("decline")}
              </button>
              <button
                type="button"
                onClick={() => setPhase("confirm")}
                disabled={busy}
                className="aivo-access-back mt-2 flex min-h-11 w-full items-center justify-center font-bold text-primary"
              >
                {teamAccept("goBack")}
              </button>
            </>
          )}

          {phase === "accepted" && (
            <div data-testid="invite-accepted" aria-live="polite">
              <div className="mx-auto mb-3.5 grid size-[74px] place-items-center rounded-full bg-emerald-50">
                <Check className="size-[38px] text-emerald-500" strokeWidth={2.4} aria-hidden />
              </div>
              <FocusHeading className="aivo-access-heading text-center">{teamAccept("joinedTitle")}</FocusHeading>
              {guardianLearnerId ? (
                <>
                  {/* Guardian seat: the next step is the PARENT instrument, not the dashboard. */}
                  <div className="mx-auto mt-2 max-w-sm text-sm font-extrabold text-primary-dark">{ta("roleParent")}</div>
                  <p className="mx-auto mt-1 max-w-sm text-base leading-relaxed text-muted">{ta("guardianAcceptedBody")}</p>
                  <Link
                    href={`/assessment/${encodeURIComponent(guardianLearnerId)}`}
                    data-testid="invite-guardian-assessment-cta"
                    className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3 disabled:opacity-60"
                  >
                    {ta("guardianStartAssessment")} <ArrowRight className="size-[18px] rtl:rotate-180" aria-hidden />
                  </Link>
                  <Link href={homeHref} className="aivo-access-back mt-3 inline-flex min-h-11 items-center font-bold text-primary">
                    {teamAccept("goToDashboard")}
                  </Link>
                </>
              ) : (
                <>
                  <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">
                    {teamAccept("joinedBody")}
                  </p>
                  {acceptedTask ? (
                    <>
                      <Link
                        href={`/assessment/${encodeURIComponent(acceptedTask.learnerId)}`}
                        data-testid="invite-task-cta"
                        data-task-state={acceptedTask.taskState}
                        data-access={acceptedTask.access}
                        data-sync-state={acceptedTask.syncState ?? ""}
                        className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3 disabled:opacity-60"
                      >
                        {acceptedTask.taskState === "submitted"
                          ? tj("actions.view")
                          : acceptedTask.taskState === "draft"
                            ? tj("actions.resume")
                            : teamAccept("provideAssessmentCta")}
                        <ArrowRight className="size-[18px] rtl:rotate-180" aria-hidden />
                      </Link>
                      {acceptedTask.taskState === "submitted" && acceptedTask.syncState ? (
                        <p className="mx-auto mt-2 max-w-sm text-sm text-muted" data-testid="invite-task-sync">
                          {acceptedTask.syncState === "counted" ? tj("statusLines.submitted") : tj("statusLines.confirming")}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                  <Link
                    href={homeHref}
                    className={acceptedTask ? "aivo-access-back mt-3 inline-flex min-h-11 items-center gap-2 font-bold text-primary" : "aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3"}
                  >
                    {teamAccept("goToDashboard")} <ArrowRight className="size-[18px] rtl:rotate-180" aria-hidden />
                  </Link>
                </>
              )}
            </div>
          )}

          {phase === "declined" && (
            <>
              <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-slate-100">
                <X className="size-[30px] text-muted-strong" aria-hidden />
              </div>
              <FocusHeading className="aivo-access-heading text-center">{teamAccept("declinedTitle")}</FocusHeading>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
                {teamAccept("declinedNotice")}
              </p>
              <Link href={homeHref} className="aivo-access-back mt-3 inline-flex min-h-11 items-center font-bold text-primary">
                {teamAccept("goToDashboard")}
              </Link>
            </>
          )}

          {phase === "revoked" && (
            <div data-testid="invite-unavailable-revoked" aria-live="polite">
              <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-slate-100">
                <AlertTriangle className="size-[28px] text-muted-strong" aria-hidden />
              </div>
              <FocusHeading className="aivo-access-heading text-center">{teamAccept("revokedTitle")}</FocusHeading>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
                {teamAccept("revokedBody")}
              </p>
              <Link href={homeHref} className="aivo-access-back mt-3 inline-flex min-h-11 items-center font-bold text-primary">
                {teamAccept("goToDashboard")}
              </Link>
            </div>
          )}

          {phase === "role-mismatch" && roleMismatch && (
            <div
              data-testid="invite-role-mismatch"
              data-required-role={roleMismatch.requiredAccountRole}
              data-invited-role={roleMismatch.role}
              aria-live="polite"
            >
              <div className="mx-auto mb-3.5 grid size-[74px] place-items-center rounded-full bg-amber-50">
                <AlertTriangle className="size-[38px] text-amber-600" strokeWidth={2.2} aria-hidden />
              </div>
              <FocusHeading className="aivo-access-heading text-center">{ta("mismatchTitle")}</FocusHeading>
              <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">
                {ta("invitedAs", {
                  role:
                    roleMismatch.role === "teacher"
                      ? ta("roleTeacher")
                      : roleMismatch.role === "therapist"
                        ? ta("roleTherapist")
                        : roleMismatch.role === "caregiver"
                          ? ta("roleCaregiver")
                          : ta("roleParent"),
                })}
              </p>
              <Link
                href={`/signin?returnTo=${encodeURIComponent(
                  token ? `/accept-invite?token=${encodeURIComponent(token)}` : "/accept-invite",
                )}`}
                data-testid="invite-role-mismatch-switch"
                className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3 disabled:opacity-60"
              >
                {ta("switchAccount")} <ArrowRight className="size-[18px] rtl:rotate-180" aria-hidden />
              </Link>
            </div>
          )}

          {phase === "other-account" && (
            <div data-testid="invite-other-account" aria-live="polite">
              <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-slate-100">
                <AlertTriangle className="size-[28px] text-muted-strong" aria-hidden />
              </div>
              <FocusHeading className="aivo-access-heading text-center">{teamAccept("wrongAccountTitle")}</FocusHeading>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
                {teamAccept("sentToOtherAccount")}
              </p>
              <a
                href={`/signin?returnTo=${encodeURIComponent(`/accept-invite?invite=${encodeURIComponent(inviteId ?? "")}`)}`}
                className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3"
              >
                {teamAccept("wrongAccountCta")}
              </a>
            </div>
          )}

          {phase === "empty" && (
            <div data-testid="invite-unavailable-consumed" aria-live="polite">
              <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-slate-100">
                <AlertTriangle className="size-[28px] text-muted-strong" aria-hidden />
              </div>
              <FocusHeading className="aivo-access-heading text-center">{teamAccept("noneTitle")}</FocusHeading>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
                {teamAccept("noneBody")}
              </p>
              <Link href={homeHref} className="aivo-access-back mt-5 inline-flex min-h-11 items-center font-bold text-primary">
                {teamAccept("goToDashboard")}
              </Link>
            </div>
          )}

          {phase === "error" && (
            <div
              data-testid={errReason ? `invite-unavailable-${errReason}` : "invite-error"}
              aria-live="polite"
            >
              <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-amber-50">
                <AlertTriangle className="size-[30px] text-amber-700" aria-hidden />
              </div>
              <FocusHeading className="aivo-access-heading text-center">
                {errReason === "offline" && offlineTitle
                  ? offlineTitle
                  : errReason ? t(ERROR_TITLE_KEY[errReason]) : tc("states.errorTitle")}
              </FocusHeading>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
                {errReason ? t(ERROR_BODY_KEY[errReason]) : (errMsg ?? teamAccept("errorBody"))}
              </p>
              {errReason === "sign_in_required" ? (
                <InviteSignInButton token={token} inviteId={inviteId} />
              ) : (
                <button
                  type="button"
                  data-testid="invite-try-again"
                  onClick={() => {
                    // Back to the confirm step AND re-run the exact resolution:
                    // a failure here may have been the resolver's own, and the
                    // accept action waits for a fresh answer either way.
                    setErrMsg(null);
                    setErrReason(null);
                    setPhase("confirm");
                    setResolveAttempt((attempt) => attempt + 1);
                  }}
                  className="aivo-access-primary mt-5 inline-flex w-full items-center justify-center gap-2 px-4 py-3 disabled:opacity-60"
                >
                  {t("tryAgain")}
                </button>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
