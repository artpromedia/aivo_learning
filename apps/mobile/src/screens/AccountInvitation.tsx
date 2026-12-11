import { access } from "@mobile/components/auth/accessStyles";
import * as React from "react";
import { apiUrl } from "@/lib/api/wire/base";
import { MobileButton } from "@mobile/components/mobile-foundation";
import { Text } from "@mobile/components/ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { AccountEntry } from "./AccountEntry";
import { ClerkCard } from "./ClerkAuth";

type Context = NonNullable<React.ComponentProps<typeof AccountEntry>["invitation"]>;
export function AccountInvitation({ token, onClose, onMissingContext, onAccepted }: { token: string; onClose: () => void; onMissingContext: () => void; onAccepted: (learnerId?: string, role?: string) => void }) {
  const t = useTranslations("mobile.accountEntry");
  const gate = useTranslations("mobile.pages.inviteGate");
  const status = useTranslations("mobileAdultJourney.invitation");
  const [context, setContext] = React.useState<Context | null>(null);
  const [state, setState] = React.useState<"loading" | "retry" | "ended">("loading");
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setState("retry");
    }, 12_000);
    const load = async () => {
      setContext(null); setState("loading");
      try {
        const result = await fetch(apiUrl("/api/mobile/invitations/context"), {
          signal: controller.signal, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }),
        });
        if (controller.signal.aborted) return;
        if (result.status === 404) { onMissingContext(); return; }
        if (!result.ok) { setState([409, 410].includes(result.status) ? "ended" : "retry"); return; }
        const data = await result.json();
        if (controller.signal.aborted) return;
        if (typeof data.email !== "string" || typeof data.role !== "string") { setState("ended"); return; }
        setContext({ token, email: data.email, role: data.role, inviterName: data.inviterName, organizationName: data.organizationName });
      } catch { if (!controller.signal.aborted) setState("retry"); }
    };
    void load().finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [token, attempt, onMissingContext]);
  if (context?.token === token) return <AccountEntry invitation={context} onClose={onClose} onInviteAccepted={onAccepted} onLearner={onClose} />;
  return <ClerkCard title={state === "ended" ? gate("unavailableTitle") : status(state === "retry" ? "retryTitle" : "checkingTitle")}
    testID={"auth-invite-context-" + state} onBack={onClose} backLabel={gate("returnToSignIn")}>
    <Text accessibilityLiveRegion="polite" style={access.note}>{t(state === "loading" ? "loadingInvite" : state === "ended" ? "inviteUnavailable" : "retryInvite")}</Text>
    {state === "retry" && <MobileButton label={t("retry")} onPress={() => setAttempt(n => n + 1)} />}
  </ClerkCard>;
}
