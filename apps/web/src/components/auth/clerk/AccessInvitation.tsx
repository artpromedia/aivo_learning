"use client";

import * as React from "react";
import { MailOpen, UserRoundCheck, MailWarning } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { signOutAction } from "@/lib/auth/actions";
import type { AuthCapabilities } from "@/lib/auth/capabilities";
import { InviteUnavailable } from "@/components/invite/InviteUnavailable";
import { AuthLanguageControl } from "@/components/auth/AuthLanguageControl";
import { AccessEntry } from "./AccessEntry";
import { IdentityReview } from "./IdentityReview";
import { PrivilegedVerification } from "./PrivilegedVerification";
import { ExchangeRunner } from "./ExchangeRunner";
import { Banner } from "./Banner";
import { AccessFrame, AccessSkipLink } from "@/components/auth/AccessFrame";
import step from "../AccessStep.module.css";
import styles from "./AccessInvitation.module.css";
import { invitationLabels } from "./AccessInvitationLabels";
import { AuthCard } from "./AuthCard";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { maskEmail, emailDomainTail } from "./mask";
import { FocusHeading } from "./FocusHeading";

type Invitation = {
  contextId: string;
  email: string;
  role: string;
  kind: "identity" | "collaboration";
  inviterName?: string | null;
  organizationName?: string | null;
};
type Failure = "expired" | "unknown" | "rate_limited" | "server_error";
function SignedInAddress({ userId }: { userId: string }) {
  const { user } = useUser();
  const t = useTranslations("auth");
  const address = user?.id === userId ? user.primaryEmailAddress?.emailAddress : null;
  if (!address) return null;
  return (
    <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3">
      <dt className="text-muted">{t("access.signedInAccount")}</dt>
      <dd className="min-w-0 font-bold [overflow-wrap:anywhere]">
        <bdi aria-hidden dir="ltr">{maskEmail(address)}</bdi>
        <span className="sr-only">{t("security.srEmail", { domain: emailDomainTail(address) })}</span>
      </dd>
    </div>
  );
}

function InvitationTitle({ invite, role, fallback }: { invite: Invitation; role?: string; fallback: string }) {
  const titles = invitationLabels(useLocale());
  if (role === "parent" || role === "caregiver") return titles.family;
  // A family may invite a teacher to collaborate without assigning school access.
  if (invite.kind === "identity") {
    if (role === "district_admin") return titles.district;
    if (role === "teacher" || role === "school_admin") return titles.school;
  }
  return fallback;
}

type InvitationProps = {
  token: string | null;
  revision?: string;
  capabilities: AuthCapabilities;
  oneProduct?: boolean;
};

function InvitationFrame({ oneProduct, children }: { oneProduct: boolean; children: React.ReactNode }) {
  const header = (
    <header className="aivo-access-header">
      {oneProduct && <AccessSkipLink />}
      <AivoLogo className="h-auto" />
      <AuthLanguageControl />
    </header>
  );
  if (oneProduct) {
    return (
      <div data-aivo-surface="auth" className="theme-warm aivo-access aivo-access-stage">
        {header}
        <AccessFrame>
          <div className={`${step.step} ${styles.review}`} data-access-step="invitation">
            {children}
          </div>
        </AccessFrame>
      </div>
    );
  }
  return (
    <main className="aivo-access aivo-access-stage">
      {header}
      <div className="aivo-access-content">
        <AuthCard>{children}</AuthCard>
      </div>
    </main>
  );
}

const FAMILY_PARENT_ROLES = new Set(["parent", "guardian", "second", "second_parent", "co_parent"]);

export function AccessInvitation(props: InvitationProps) {
  // A response from an earlier link must never replace the next review.
  return <InvitationReview key={JSON.stringify([props.token, props.revision])} {...props} />;
}

function InvitationReview({
  token,
  revision,
  capabilities,
  oneProduct = false,
}: InvitationProps) {
  const t = useTranslations("auth");
  const router = useRouter();
  const { isSignedIn, isLoaded, userId } = useAuth();
  const [mismatch, setMismatch] = React.useState(false);
  const [delayed, setDelayed] = React.useState(false);
  React.useEffect(() => { setMismatch(false); }, [userId, isSignedIn]);
  const [invite, setInvite] = React.useState<Invitation | null>(null);
  const [error, setError] = React.useState<Failure | null>(null);
  const [choice, setChoice] = React.useState<"existing" | "new" | null>(null);
  const [acceptError, setAcceptError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [mfaRequired, setMfaRequired] = React.useState(false);
  const [identityReview, setIdentityReview] = React.useState(false);
  const [invitationChanged, setInvitationChanged] = React.useState(false);
  const [accepted, setAccepted] = React.useState(false);
  const [resourcePath, setResourcePath] = React.useState<string | null>(null);
  const [retry, setRetry] = React.useState(0);
  React.useEffect(() => {
    const abort = new AbortController();
    setError(null);
    setInvite(null);
    fetch("/api/auth/invitations/context", {
      method: "POST",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(token ? { token } : {}),
      signal: abort.signal,
    })
      .then(async (r) => {
        if (abort.signal.aborted) return;
        if (!r.ok) {
          if (r.status === 404 && token) {
            const error = await r.json().catch(() => null);
            if (abort.signal.aborted) return;
            if (error?.error === "invite_invalid") {
              const query = new URLSearchParams({ token, review: "recipient" });
              if (revision) query.set("revision", revision);
              router.replace("/accept-invite?" + query);
              return;
            }
          }
          setError(
            r.status === 410
              ? "expired"
              : r.status === 404
                ? "unknown"
                : r.status === 429
                  ? "rate_limited"
                  : "server_error",
          );
          return;
        }
        const data = await r.json();
        if (abort.signal.aborted) return;
        if (typeof data.email !== "string" || !data.email || typeof data.contextId !== "string" || !data.contextId || typeof data.role !== "string") {
          setError("server_error");
          return;
        }
        setInvite(data);
        if (token) window.history.replaceState(window.history.state, "", "/invite/access");
      })
      .catch(() => {
        if (!abort.signal.aborted) setError("server_error");
      });
    return () => abort.abort();
  }, [token, revision, retry, router]);

  // Give a stalled provider or invitation lookup a way out. Never resend
  // an acceptance or show recipient details while identity is unresolved.
  React.useEffect(() => {
    if (error || (invite && isLoaded)) {
      setDelayed(false);
      return;
    }
    const timer = window.setTimeout(() => setDelayed(true), 12_000);
    return () => window.clearTimeout(timer);
  }, [error, invite, isLoaded]);

  const rawRole = invite?.role?.toLowerCase();
  const roleLabels: Record<string, string> = {
    co_parent: "parent",
    second_parent: "parent",
    second: "parent",
    guardian: "parent",
    parent_invited_teacher: "teacher",
    parent_invited_therapist: "therapist",
  };
  const role = rawRole && (roleLabels[rawRole] ?? rawRole);
  const roleLabel =
    oneProduct && role === "district_admin"
      ? t("signup.districtAdminRole")
      : role && ["parent", "caregiver", "teacher", "therapist"].includes(role)
        ? t(`roles.${role}`)
        : role?.includes("admin")
          ? t("context.adminRole")
          : null;

  async function accept() {
    if (busy || !invite) return;
    setBusy(true);
    setAcceptError("");
    try {
      const r = await fetch("/api/auth/clerk/accept-invite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contextId: invite.contextId }),
      });
      if (r.ok) {
        const receipt = await r.json();
        const homeByRole: Record<string, string> = {
          parent: "P1",
          guardian: "P1",
          second: "P2",
          second_parent: "P2",
          co_parent: "P2",
          caregiver: "C1",
          teacher: "T1",
          parent_invited_teacher: "T1",
          therapist: "TH1",
          parent_invited_therapist: "TH1",
        };
        const screen = homeByRole[invite.role.toLowerCase()];
        if (
          screen &&
          (receipt?.source === "family" || receipt?.source === "district") &&
          typeof receipt?.learnerId === "string" &&
          /^[a-zA-Z0-9_-]{1,128}$/.test(receipt.learnerId)
        ) {
          const workspace =
            "/adult-workspace?" +
            new URLSearchParams({ screen, learnerId: receipt.learnerId, source: receipt.source });
          // A parent invited into a family is asked for their own parent
          // assessment of the child first (the contributor invitation binds a
          // required parent_assessment to their seat), then lands on the
          // child's workspace.
          setResourcePath(
            receipt.source === "family" && FAMILY_PARENT_ROLES.has(invite.role.toLowerCase())
              ? "/onboarding/assessment?" + new URLSearchParams({ learnerId: receipt.learnerId, returnTo: workspace })
              : workspace,
          );
        }
        setAccepted(true);
        return;
      }
      const body = await r.json().catch(() => null);
      if (r.status === 403 && body?.error === "mfa_required") {
        setMfaRequired(true);
        return;
      }
      if (r.status === 410) setError("expired");
      else if (r.status === 403 && (body?.error === "identity_mismatch" || body?.error === "invite_email_mismatch")) {
        setMismatch(true);
      } else if (r.status === 409 && body?.error === "identity_review") {
        setIdentityReview(true);
      } else if (r.status === 409 && body?.error === "invitation_changed") {
        setInvitationChanged(true);
      } else if (r.status === 429) {
        setAcceptError(t("code.rate"));
      } else if (r.status >= 500) {
        setAcceptError(t("invite.error"));
      } else {
        setAcceptError(t("access.inviteRefused"));
      }
    } catch {
      setAcceptError(t("invite.error"));
    } finally {
      setBusy(false);
    }
  }

  const wrongAccount = isSignedIn && mismatch;
  const waiting = !invite || !isLoaded;
  return (
    <InvitationFrame oneProduct={oneProduct}>
      {accepted ? (
        <ExchangeRunner invitationDestination={resourcePath} />
      ) : identityReview ? (
        <IdentityReview variant="adopt" oneProduct={oneProduct} />
      ) : mfaRequired ? (
        <PrivilegedVerification
          onVerified={() => {
            setMfaRequired(false);
            void accept();
          }}
        />
      ) : invitationChanged ? (
        <div data-testid="invite-changed" className="space-y-4">
          <div className={oneProduct ? step.icon : "mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary"}>
            <MailWarning aria-hidden className="size-7" />
          </div>
          <FocusHeading className="aivo-access-heading text-center">{t("access.inviteChangedTitle")}</FocusHeading>
          <Banner tone="warn">{t("access.inviteChangedBody")}</Banner>
          <Button
            fullWidth
            className="aivo-access-primary py-3"
            onClick={() => {
              setInvitationChanged(false);
              setRetry((n) => n + 1);
            }}
          >
            {t("access.inviteChangedAction")}
          </Button>
        </div>
      ) : error === "expired" || error === "unknown" ? (
        <InviteUnavailable reason={error} token={null} embedded />
      ) : error || (waiting && delayed) ? (
        <div className="space-y-4">
          <div className={oneProduct ? step.icon : "mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary"}>
            <MailWarning aria-hidden className="size-7" />
          </div>
          <FocusHeading className="aivo-access-heading text-center">{t("access.invitePaused")}</FocusHeading>
          <Banner tone="warn">{error === "rate_limited" ? t("code.rate") : t("access.service")}</Banner>
          <Button
            fullWidth
            className="aivo-access-primary py-3"
            onClick={() => {
              if (delayed) window.location.reload();
              else setRetry((n) => n + 1);
            }}
          >
            {t("exchange.retry")}
          </Button>
        </div>
      ) : !invite || !isLoaded ? (
        <div className="space-y-4 text-center">
          <MailOpen className="mx-auto size-9 text-primary" aria-hidden />
          <p role="status" className="aivo-access-status">{t("exchange.loadingTitle")}</p>
        </div>
      ) : choice && !isSignedIn ? (
        <AccessEntry
          key={choice}
          oneProduct={oneProduct}
          capabilities={capabilities}
          invitedEmail={invite.email}
          inviteSetup={choice === "new"}
        />
      ) : (
        <div className="space-y-4">
          <div className={oneProduct ? step.icon : "mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary"}>
            {wrongAccount ? <UserRoundCheck className="size-7" aria-hidden /> : <MailOpen className="size-7" aria-hidden />}
          </div>
          <FocusHeading key={wrongAccount ? "switch" : "review"} className="aivo-access-heading text-center">
            {wrongAccount ? t("invite.mismatchTitle") : oneProduct ? (
              <InvitationTitle invite={invite} role={role} fallback={t("invite.title")} />
            ) : t("invite.title")}
          </FocusHeading>
          {oneProduct && !wrongAccount && (
            <p className="aivo-access-lede">{t("invite.subtitle")}</p>
          )}
          {wrongAccount && <Banner tone="warn">{t("invite.mismatchBody")}</Banner>}
          {!wrongAccount && invite.organizationName && (
            <p className="aivo-access-lede text-center [overflow-wrap:anywhere]">
              {t("access.inviteScope", { scope: invite.organizationName })}
            </p>
          )}
          <dl className="divide-y divide-default rounded-input bg-primary/5 px-4 py-1 text-start">
            {wrongAccount && userId && <SignedInAddress userId={userId} />}
            {!wrongAccount && invite.inviterName && (
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3">
                <dt className="text-muted">{t("access.invitedBy")}</dt>
                <dd className="min-w-0 font-bold [overflow-wrap:anywhere]" dir="auto">{invite.inviterName}</dd>
              </div>
            )}
            {roleLabel && (
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3">
                <dt className="text-muted">{t("access.invitationRole")}</dt>
                <dd className="font-bold">{roleLabel}</dd>
              </div>
            )}
            <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3">
              <dt className="text-muted">{wrongAccount ? t("access.invitedAccount") : t("password.emailLabel")}</dt>
              <dd className="min-w-0 font-bold [overflow-wrap:anywhere]">
                <p><bdi dir="ltr">{invite.email}</bdi></p>
              </dd>
            </div>
          </dl>
          {acceptError && <Banner tone="error">{acceptError}</Banner>}
          {isSignedIn ? (
            <>
              {!wrongAccount && (
                <Button fullWidth className="aivo-access-primary py-3" onClick={() => void accept()} loading={busy}>
                  {t("access.acceptInvite")}
                </Button>
              )}
              <form action={signOutAction}>
                <input type="hidden" name="accessInviteReturn" value="1" />
                <Button
                  key={wrongAccount ? "switch-required" : "switch-optional"}
                  fullWidth
                  className={wrongAccount ? "aivo-access-primary py-3" : "aivo-access-secondary"}
                  variant={wrongAccount ? "primary" : "ghost"}
                  type="submit"
                >
                  {t("invite.switchAccount")}
                </Button>
              </form>
            </>
          ) : (
            <>
              <Button fullWidth className="aivo-access-primary py-3" onClick={() => setChoice("existing")}>
                {t("password.cta")}
              </Button>
              <Button fullWidth className="aivo-access-secondary" variant="secondary" onClick={() => setChoice("new")}>
                {t("access.inviteSetup")}
              </Button>
            </>
          )}
        </div>
      )}
    </InvitationFrame>
  );
}
