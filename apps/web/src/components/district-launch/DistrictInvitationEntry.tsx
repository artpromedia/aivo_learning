import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { AuthLanguageControl } from "@/components/auth/AuthLanguageControl";
import { acceptInviteWithPassword, signOutAction } from "@/lib/auth/actions";
import type { IdentityInvitePreview } from "@/lib/auth/identity";
import { DistrictSetup } from "./DistrictSetup";
import "./launch.css";

/** Public invite UI. The admin rail appears only after an authenticated grant. */
export function DistrictInvitationFrame({
  children,
  authenticated = false,
}: {
  children: ReactNode;
  authenticated?: boolean;
}) {
  return (
    <main className="aivo-launch mx-auto w-full max-w-2xl px-4 py-7 sm:px-7" data-testid="invite-gate">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AivoLogo className="h-9 w-auto" />
        <AuthLanguageControl authenticated={authenticated} />
      </div>
      {children}
    </main>
  );
}

export async function DistrictInvitationEntry({ token, invite, sessionEmail }: {
  token: string; invite: IdentityInvitePreview; sessionEmail: string | null;
}) {
  const t = await getTranslations("admin");
  return (
    <DistrictInvitationFrame authenticated={Boolean(sessionEmail)}>
      <h1 id="district-invite-heading">Accept district access</h1>
      <section aria-labelledby="district-invite-heading" data-testid="invite-preview">
        {invite.role.toUpperCase() === "DISTRICT_ADMIN" ? (
          <DistrictSetup screen="DA1" invite={{ state: "pending", token, email: invite.email,
            districtName: invite.districtName, expiresAt: invite.expiresAt, sessionEmail }}
            passwordAction={sessionEmail === null ? acceptInviteWithPassword : undefined} signOutAction={signOutAction} />
        ) : <p role="alert">{t("deniedBody")}</p>}
      </section>
    </DistrictInvitationFrame>
  );
}
