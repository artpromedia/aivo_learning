import type { ReactNode } from "react";
import { MailOpen } from "lucide-react";
import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import { getLocale, getTranslations } from "next-intl/server";
import { AccessFrame, AccessSkipLink } from "@/components/auth/AccessFrame";
import step from "@/components/auth/AccessStep.module.css";
import review from "@/components/auth/clerk/AccessInvitation.module.css";
import { invitationLabels } from "@/components/auth/clerk/AccessInvitationLabels";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { AuthLanguageControl } from "@/components/auth/AuthLanguageControl";
import { acceptInviteWithPassword, signOutAction } from "@/lib/auth/actions";
import type { IdentityInvitePreview } from "@/lib/auth/identity";
import { DistrictSetup } from "./DistrictSetup";
import "./launch.css";
import styles from "./DistrictInvitationEntry.module.css";
import invitationText from "./district-invitation.json";

const labels: Record<SupportedLocale, typeof invitationText.en> = invitationText;

/** Public invite UI. The admin rail appears only after an authenticated grant. */
export function DistrictInvitationFrame({ children, oneProduct = false }: { children: ReactNode; oneProduct?: boolean }) {
  if (oneProduct) {
    return (
      <div data-testid="invite-gate" data-aivo-surface="auth" className="theme-warm aivo-access aivo-access-stage">
        <AccessSkipLink />
        <header className="aivo-access-header">
          <AivoLogo className="h-auto" />
          <AuthLanguageControl />
        </header>
        <AccessFrame>
          <div className={`${step.step} ${review.review}`} data-access-step="invitation">{children}</div>
        </AccessFrame>
      </div>
    );
  }
  return (
    <main className="aivo-access aivo-launch mx-auto w-full max-w-2xl px-4 py-7 sm:px-7" data-testid="invite-gate">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AivoLogo className="h-9 w-auto" />
        <AuthLanguageControl />
      </div>
      {children}
    </main>
  );
}

export async function DistrictInvitationEntry({ token, invite, sessionEmail, oneProduct = false }: {
  token: string; invite: IdentityInvitePreview; sessionEmail: string | null; oneProduct?: boolean;
}) {
  const t = await getTranslations("admin");
  const locale = oneProduct ? coerceToSupported(await getLocale()) : undefined;
  const copy = locale && { ...labels[locale], locale };
  return (
    <DistrictInvitationFrame oneProduct={oneProduct}>
      {oneProduct && <span className={step.icon} aria-hidden><MailOpen /></span>}
      <h1 className="aivo-access-heading text-center" id="district-invite-heading">
        {locale ? invitationLabels(locale).district : "Accept district access"}
      </h1>
      <section className={oneProduct ? styles.invitation : "aivo-access-card mx-auto"} aria-labelledby="district-invite-heading" data-testid="invite-preview">
        {invite.role.toUpperCase() === "DISTRICT_ADMIN" ? (
          <DistrictSetup screen="DA1" inviteLabels={copy} invite={{ state: "pending", token, email: invite.email,
            districtName: invite.districtName, expiresAt: invite.expiresAt, sessionEmail }}
            passwordAction={sessionEmail === null ? acceptInviteWithPassword : undefined} signOutAction={signOutAction} />
        ) : <p role="alert">{t("deniedBody")}</p>}
      </section>
    </DistrictInvitationFrame>
  );
}
