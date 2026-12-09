"use client";

/**
 * Invitation acceptance, signed-in leg (design contract screen F).
 *
 * The invited role/school are set by the SENDER and validated entirely
 * server-side; this screen only presents the accept action and renders the
 * outcome states — match/accepted, mismatch (offers sign-out/switch-account,
 * NEVER mutates the invitation), expired, revoked/invalid, already-accepted.
 * After a successful accept it re-runs the context exchange so the session
 * cookie picks up the new grant through the one trusted mint path.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { MailOpen, ShieldAlert, Clock4, CheckCircle2, Lock } from "lucide-react";
import { trackAuthEvent } from "@/lib/auth/analytics";
import { Banner } from "./Banner";
import { Button } from "@/components/primitives/Button";
import { FocusHeading } from "./FocusHeading";
import { StatusCard } from "./StatusCard";
import { ExchangeRunner } from "./ExchangeRunner";
import { maskEmail } from "./mask";
import { clearSessionPendingLearnerCreate } from "@/lib/api/pending-learner-create";

type InviteState =
  | { name: "review" }
  | { name: "accepting" }
  | { name: "accepted" } // → exchange refresh
  | { name: "mismatch" }
  | { name: "expired" }
  | { name: "invalid" }
  | { name: "already" }
  | { name: "error" };

export function InviteAccept({
  token,
  currentEmail,
}: {
  token: string;
  /** The signed-in adult's email (session-derived, for the match hint). */
  currentEmail: string | null;
}) {
  const t = useTranslations("auth.invite");
  const router = useRouter();
  const clerk = useClerk();
  const [state, setState] = React.useState<InviteState>({ name: "review" });

  const accept = async () => {
    setState({ name: "accepting" });
    let res: Response;
    try {
      res = await fetch("/api/auth/clerk/accept-invite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
    } catch {
      setState({ name: "error" });
      return;
    }
    if (res.ok) {
      trackAuthEvent("auth_invitation_completed", { outcome: "accepted" });
      setState({ name: "accepted" });
      return;
    }
    let error = "";
    try {
      const body = (await res.json()) as { error?: string };
      error = body.error ?? "";
    } catch {
      /* mapped by status below */
    }
    if (res.status === 403 && error === "identity_mismatch") {
      trackAuthEvent("auth_invitation_completed", { outcome: "mismatch" });
      setState({ name: "mismatch" });
    } else if (res.status === 410) {
      trackAuthEvent("auth_invitation_completed", { outcome: "expired" });
      setState({ name: "expired" });
    } else if (res.status === 409) {
      setState({ name: "already" });
    } else if (res.status === 400) {
      trackAuthEvent("auth_invitation_completed", { outcome: "invalid" });
      setState({ name: "invalid" });
    } else {
      setState({ name: "error" });
    }
  };

  const switchAccount = () => {
    // The account in this tab is being left: forget its unsaved child.
    clearSessionPendingLearnerCreate();
    void clerk.signOut().finally(() => {
      window.location.assign(`/signin?invite=${encodeURIComponent(token)}&returnTo=${encodeURIComponent(`/invite/${token}`)}`);
    });
  };

  switch (state.name) {
    case "accepted":
      // Refresh contexts through the exchange; it routes onward (role home /
      // context chooser) once the cookie reflects the new grant.
      return <ExchangeRunner />;
    case "mismatch":
      // Screen F: the single most common staff-onboarding failure — invited
      // at one address, signed in with another. The invitation is NEVER
      // mutated, reassigned, or expired early here; recovery is switch to the
      // invited account, or add-and-verify that address on THIS account (the
      // person types it themselves in the security centre — the raw invited
      // address never reaches this client).
      return (
        <div data-testid="auth-invite-mismatch">
          <StatusCard
            tone="warn"
            icon={<ShieldAlert className="size-8" aria-hidden />}
            title={t("mismatchTitle")}
            body={t("mismatchBody")}
            primary={{ label: t("switchAccount"), onPress: switchAccount }}
            secondary={{
              label: t("addEmail"),
              onPress: () => router.push("/account/security"),
            }}
          >
            <span data-testid="auth-invite-switch-account" hidden />
            <span data-testid="auth-invite-add-email" hidden />
            <p className="mt-4">
              <a
                href="/contact?topic=invitation"
                className="inline-flex min-h-[44px] items-center justify-center text-sm font-extrabold text-primary hover:underline"
              >
                {t("askResend")}
              </a>
            </p>
          </StatusCard>
        </div>
      );
    case "expired":
      return (
        <StatusCard
          tone="warn"
          icon={<Clock4 className="size-8" aria-hidden />}
          title={t("expiredTitle")}
          body={t("expiredBody")}
          primary={{ label: t("done"), onPress: () => router.push("/") }}
        />
      );
    case "invalid":
      return (
        <StatusCard
          tone="warn"
          icon={<ShieldAlert className="size-8" aria-hidden />}
          title={t("invalidTitle")}
          body={t("invalidBody")}
          primary={{ label: t("done"), onPress: () => router.push("/") }}
        />
      );
    case "already":
      return (
        <StatusCard
          tone="info"
          icon={<CheckCircle2 className="size-8" aria-hidden />}
          title={t("alreadyTitle")}
          body={t("alreadyBody")}
          primary={{ label: t("continue"), onPress: () => setState({ name: "accepted" }) }}
        />
      );
    default:
      return (
        <>
          <FocusHeading className="aivo-access-heading text-center">
            {t("title")}
          </FocusHeading>
          <p className="aivo-access-lede mt-2 text-center">{t("subtitle")}</p>

          <div className="mt-5 rounded-input border border-default bg-primary/5 px-4 py-3.5">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-input bg-primary text-white" aria-hidden>
                <MailOpen className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-ink">{t("scopeNote")}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm leading-snug text-primary">
                  <Lock className="size-3.5 shrink-0" aria-hidden />
                  {t("readOnly")}
                </p>
              </div>
            </div>
          </div>

          {currentEmail && (
            <Banner tone="success" className="mt-3">
              {t("signedInAs", { maskedEmail: maskEmail(currentEmail) })}
            </Banner>
          )}

          {state.name === "error" && (
            <Banner tone="error" className="mt-3">
              {t("error")}
            </Banner>
          )}

          <div className="mt-6 flex flex-col gap-3">
            <Button
              className="aivo-access-primary inline-flex w-full items-center justify-center gap-2 px-4 py-3"
              type="button"
              size="lg"
              shape="rounded"
              fullWidth
              loading={state.name === "accepting"}
              onClick={() => void accept()}
              data-testid="auth-invite-accept"
            >
              {t("accept")}
            </Button>
            <Button className="aivo-access-secondary" type="button" variant="ghost" size="lg" shape="rounded" fullWidth onClick={switchAccount}>
              {t("switchAccount")}
            </Button>
          </div>
        </>
      );
  }
}
