"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  Lock,
  Mail,
  GraduationCap,
  Brain,
  HeartHandshake,
  Users,
  Check,
  X,
  ArrowRight,
  Shield,
  type LucideIcon,
} from "lucide-react";
import type { Role, Invite } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { roleHome } from "@/lib/auth/roles";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { AivoLogo } from "@/components/brand/AivoLogo";

type Screen =
  | "landing"
  | "decline"
  | "accepted"
  | "declined"
  /** The accept bound nothing: the invitation is not open for this account any more. */
  | "unavailable";

const ROLE_META: Record<string, { icon: LucideIcon; color: string; bg: string }> = {
  teacher: { icon: GraduationCap, color: "#0D7E72", bg: "#E6F7F4" },
  therapist: { icon: Brain, color: "var(--workspace-warm-fg-1)", bg: "var(--workspace-warm-panel)" },
  caregiver: { icon: HeartHandshake, color: "#B45309", bg: "#FBEFD9" },
  parent: { icon: Users, color: "var(--workspace-warm-fg-1)", bg: "var(--workspace-warm-panel)" },
};
const SCENARIOS = ["teacher", "therapist", "caregiver", "parent"] as const;

export function AcceptInviteView({ token, currentEmail }: { token: string; currentEmail: string | null }) {
  const t = useTranslations("team.accept");
  const tc = useTranslations("common");
  const router = useRouter();
  const invite = useResult(() => api.getInvite(token), [token]);
  const [screen, setScreen] = React.useState<Screen>("landing");
  const helpHref = "/help/invite";
  const openHelp = () => router.push(helpHref);

  // reset to landing whenever the previewed invite changes
  React.useEffect(() => setScreen("landing"), [token]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--workspace-warm-canvas)]">
      <header className="mx-auto flex w-full max-w-[1080px] flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-7">
        <AivoLogo className="h-[30px] w-auto" />
        <span className="flex items-center gap-1.5 text-sm font-extrabold text-muted">
          <Lock className="size-4" aria-hidden /> {t("secure")}
        </span>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pb-12 pt-6 sm:pt-10">
        {invite.status === "loading" && <Loading label={tc("states.loading")} />}
        {invite.status === "error" && (
          <div className="w-full max-w-md">
            <ErrorState title={t("errorTitle")} onRetry={invite.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={openHelp} helpLabel={tc("actions.getHelp")} />
          </div>
        )}
        {invite.status === "success" && invite.data && (
          <InviteBody
            invite={invite.data}
            currentEmail={currentEmail}
            screen={screen}
            setScreen={setScreen}
            token={token}
            helpHref={helpHref}
          />
        )}
      </main>

      {/* demo scenario switcher — ONLY on the named preview slugs, never on a real
          invite token in production */}
      {(SCENARIOS as readonly string[]).includes(token) && (
        <div className="fixed bottom-4 left-1/2 z-40 flex max-w-[94%] -translate-x-1/2 flex-wrap justify-center gap-1.5 rounded-pill border border-default bg-white p-1.5 shadow-lg">
          {SCENARIOS.map((s) => (
            <Link
              key={s}
              href={`/invite/${s}`}
              className={cn(
                "rounded-pill px-3 py-2 text-xs font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                token === s ? "bg-gradient-primary text-white" : "text-muted-strong hover:bg-surface",
              )}
            >
              {t(`scenarios.${s}`)}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function InviteBody({
  invite,
  currentEmail,
  screen,
  setScreen,
  token,
  helpHref,
}: {
  invite: Invite;
  currentEmail: string | null;
  screen: Screen;
  setScreen: (s: Screen) => void;
  token: string;
  helpHref: string;
}) {
  const t = useTranslations("team.accept");
  const errorText = useErrorText();
  const tr = useTranslations("team.roles");
  const tc = useTranslations("common");
  const router = useRouter();
  const openHelp = () => router.push(helpHref);
  const [busy, setBusy] = React.useState(false);
  const [actionErr, setActionErr] = React.useState<string | null>(null);

  // edge: withdrawn by the inviter (cancelled or removed), or an accept that
  // the service answered without binding anything. No Accept is offered: this
  // state used to fall through to the landing card as if the invitation were
  // open.
  if (invite.status === "revoked" || screen === "unavailable") {
    return (
      <div data-testid="invite-unavailable-revoked" className="w-full max-w-md">
        <ErrorState title={t("revokedTitle")} body={t("revokedBody")} onGetHelp={openHelp} helpLabel={tc("actions.getHelp")} />
      </div>
    );
  }
  // edge: expired / already-used invite
  if (invite.status === "expired") {
    return (
      <div className="w-full max-w-md">
        <ErrorState title={t("expiredTitle")} body={t("expiredBody", { inviter: invite.inviterName })} onGetHelp={openHelp} helpLabel={tc("actions.getHelp")} />
      </div>
    );
  }
  if (invite.status === "accepted" || invite.status === "declined") {
    return (
      <div className="w-full max-w-md">
        <ErrorState title={t("usedTitle")} body={t("usedBody", { inviter: invite.inviterName })} onGetHelp={openHelp} helpLabel={tc("actions.getHelp")} />
      </div>
    );
  }
  // edge: signed in as the wrong account
  if (currentEmail && currentEmail.toLowerCase() !== invite.inviteeEmail.toLowerCase()) {
    return (
      <div data-testid="invite-wrong-account" className="w-full max-w-md">
        <PermissionDenied
          title={t("wrongAccountTitle")}
          body={t("wrongAccountBody", { invited: invite.inviteeEmail, current: currentEmail })}
          actionLabel={t("wrongAccountCta")}
          actionHref={`/signin?returnTo=${encodeURIComponent(`/invite/${token}`)}`}
        />
      </div>
    );
  }

  const shownRole: Role = invite.inviteeRole ?? invite.role;
  const meta = ROLE_META[shownRole] ?? ROLE_META.teacher;
  const Icon = meta.icon;
  const roleLabel = tr(shownRole);
  const needsAccount = shownRole === "parent" || shownRole === "caregiver";

  const accept = async () => {
    if (busy) return;
    setBusy(true);
    setActionErr(null);
    // Real path for a signed-in invitee: family-svc matches their PENDING teacher/
    // caregiver/therapist links by the authenticated email and flips them to ACCEPTED
    // (Track 2). The demo/preview path (no session) keeps the fixture respond-by-token.
    // Scoped to THIS invitation by its role and learner, so accepting it never
    // sweeps up the address's other pending invites. The URL token is the
    // invitation's row id and is not sent as `token`: the service reads that
    // field as the emailed single-use secret, a row id matches none, and the
    // accept answered 200 with nothing accepted.
    if (!currentEmail) {
      const res = await api.respondToInvite(token, true);
      setBusy(false);
      if (res.status !== "success") {
        setActionErr(errorText(res.error, t("actionError")));
        return;
      }
      setScreen("accepted");
      return;
    }
    const res = await api.acceptInvite(undefined, { role: invite.role, learnerId: invite.learnerId });
    setBusy(false);
    if (res.status !== "success") {
      setActionErr(errorText(res.error, t("actionError")));
      return;
    }
    // "You're on the team" needs an invitation the service actually bound; a
    // 200 alone used to be enough.
    if ((res.data?.accepted ?? []).length === 0) {
      if ((res.data?.notAccepted ?? []).length > 0) {
        // This account does not hold the invited role. The invitation is
        // still open for the right account.
        setActionErr(t("wrongAccountTitle"));
        return;
      }
      setScreen("unavailable");
      return;
    }
    setScreen("accepted");
  };
  const confirmDecline = async () => {
    if (busy) return;
    setBusy(true);
    setActionErr(null);
    const res = await api.respondToInvite(token, false);
    setBusy(false);
    if (res.status !== "success") {
      setActionErr(errorText(res.error, t("actionError")));
      return;
    }
    setScreen("declined");
  };

  if (screen === "decline") {
    return (
      <div data-testid="invite-decline" className="w-full max-w-[460px] rounded-panel border border-default bg-card p-8 text-center">
        <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-red-50">
          <X className="size-[30px] text-journey-status-failure-fg" aria-hidden />
        </div>
        <h1 className="font-heading text-xl font-bold text-ink">{t("declineTitle")}</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">{t("declineBody", { inviter: invite.inviterName })}</p>
        {actionErr && (
          <p role="alert" className="mt-3 rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-700">{actionErr}</p>
        )}
        <button type="button" onClick={confirmDecline} disabled={busy} className="mt-5 h-[50px] w-full rounded-lg bg-red-100 text-base font-extrabold text-red-700 hover:bg-red-200 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2">
          {t("declineConfirm")}
        </button>
        <button type="button" onClick={() => setScreen("landing")} className="mt-2 h-[46px] w-full text-sm font-extrabold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {t("goBack")}
        </button>
      </div>
    );
  }

  if (screen === "declined") {
    return (
      <div className="w-full max-w-[460px] rounded-panel border border-default bg-card p-9 text-center">
        <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-slate-100">
          <X className="size-[30px] text-muted-strong" aria-hidden />
        </div>
        <h1 className="font-heading text-xl font-bold text-ink">{t("declinedTitle")}</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">{t("declinedBody", { inviter: invite.inviterName })}</p>
      </div>
    );
  }

  if (screen === "accepted") {
    // Teacher / caregiver / therapist were invited to support the child — route
    // them to provide their assessment (the SAME shared instrument the parent
    // filled out), so AIVO gets consistent multi-rater input. The teacher→parent
    // account-claim flow keeps its account-setup CTA.
    const canAssess = (shownRole === "teacher" || shownRole === "therapist" || shownRole === "caregiver") && !!invite.learnerId;
    const primaryHref = canAssess
      ? `/assessment/${encodeURIComponent(invite.learnerId)}?name=${encodeURIComponent(invite.learnerName)}`
      : needsAccount
        ? "/signup"
        : roleHome(shownRole);
    const primaryLabel = canAssess ? t("provideAssessmentCta") : needsAccount ? t("setupCta") : t("dashboardCta");
    return (
      <div data-testid="invite-accepted" className="w-full max-w-[480px] rounded-panel border border-default bg-card px-5 py-7 sm:px-8 sm:py-9 text-center">
        <div className="mx-auto mb-3.5 grid size-[74px] place-items-center rounded-full bg-emerald-50">
          <Check className="size-[38px] text-emerald-500" strokeWidth={2.4} aria-hidden />
        </div>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("acceptedTitle")}</h1>
        <p className="mx-auto mt-2 max-w-sm text-base leading-relaxed text-muted">
          {t("acceptedBody", { learner: invite.learnerName, role: roleLabel.toLowerCase(), inviter: invite.inviterName })}
        </p>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-faint">
          {canAssess ? t("assessNote", { learner: invite.learnerName }) : needsAccount ? t("needsAccountNote") : t("hasAccountNote")}
        </p>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">{t("usedNote")}</p>
        <Link
          href={primaryHref}
          className="mt-5 inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-lg bg-gradient-primary font-heading text-lg font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {primaryLabel} <ArrowRight className="size-[18px]" aria-hidden />
        </Link>
        {canAssess && (
          <Link href={roleHome(shownRole)} className="mt-2.5 inline-block text-sm font-extrabold text-muted">
            {t("skipToDashboard")}
          </Link>
        )}
      </div>
    );
  }

  // landing
  return (
    <div data-testid="invite-preview" className="w-full max-w-[540px] rounded-panel border border-default bg-card p-8 sm:p-9">
      <div className="mb-2 flex justify-center">
        <img src="/assets/cloud-coach.png" alt="" className="h-20 w-auto" aria-hidden />
      </div>
      <div
        className="mx-auto mb-3.5 flex w-max items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-xs font-extrabold"
        style={{ background: meta.bg, color: meta.color }}
      >
        <Icon className="size-3.5" aria-hidden /> {t("invitedAs", { role: roleLabel })}
      </div>
      <h1 className="text-start font-heading text-3xl font-bold leading-tight text-ink">
        {t("heading", { inviter: invite.inviterName, learner: invite.learnerName })}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-center text-base leading-relaxed text-muted">
        {t(`blurb.${shownRole}`, { inviter: invite.inviterName, learner: invite.learnerName })}
      </p>

      <div className="mt-5 rounded-lg border border-subtle bg-surface/60 p-[18px]">
        <div className="mb-3 text-xs font-extrabold uppercase tracking-[0.05em] text-muted-faint">{t("willSee")}</div>
        {invite.permissions.map((p) => (
          <div key={p} className="flex items-center gap-3 py-1.5">
            <span className="grid size-[26px] shrink-0 place-items-center rounded-lg bg-emerald-50">
              <Check className="size-[15px] text-emerald-500" strokeWidth={2.6} aria-hidden />
            </span>
            <span className="text-sm font-semibold text-ink-2">{p}</span>
          </div>
        ))}
      </div>

      <div className="mt-3.5 flex items-center gap-3 rounded-lg bg-primary/5 px-3.5 py-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-white text-primary"><Mail className="size-5" aria-hidden /></span>
        <div className="min-w-0">
          <div className="truncate text-sm font-extrabold text-ink">{invite.inviteeEmail}</div>
          <div className="text-xs text-muted-faint">{t("sentExpires", { when: t("sentToday") })}</div>
        </div>
      </div>

      {actionErr && (
        <p role="alert" className="mt-4 rounded-input border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-700">{actionErr}</p>
      )}
      <button
        data-testid="invite-accept-cta"
        type="button"
        onClick={accept}
        disabled={busy}
        className="mt-5 h-[54px] w-full rounded-lg bg-gradient-primary font-heading text-lg font-semibold text-white shadow-purple disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {t("acceptCta")}
      </button>
      <button
        data-testid="invite-decline"
        type="button"
        onClick={() => setScreen("decline")}
        disabled={busy}
        className="mt-2.5 h-12 w-full text-sm font-extrabold text-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {t("decline")}
      </button>
      <p className="mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed text-muted-faint">
        <Shield className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {t("trust", { inviter: invite.inviterName })}
      </p>
    </div>
  );
}
