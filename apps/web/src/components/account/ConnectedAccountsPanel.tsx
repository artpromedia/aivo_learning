"use client";

/**
 * Connected accounts (identity-svc /api/auth/links) — the SAME linked-identity
 * surface every persona's mobile Settings screen renders. Extracted from the
 * parent SettingsView security tab so caregiver / learner / teacher /
 * therapist settings expose account linking too (mobile↔web read parity for
 * api.listAccountLinks): link state is real, connects verify a provider
 * id_token server-side, and disconnects honour step-up requirements.
 *
 * i18n reuses the parent.settings.security.* keys — the copy is persona-
 * neutral ("Linked accounts") and every locale already carries it.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Link as LinkIcon } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { getProviderIdToken } from "@/lib/auth/providerIdToken";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

type LinkProvider = "google" | "microsoft" | "apple";

export function ConnectedAccountsPanel() {
  const t = useTranslations("parent.settings.security");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();

  const linksResult = useResult(() => api.listAccountLinks(), []);
  const [linkBusy, setLinkBusy] = React.useState<string | null>(null);

  const doConnect = async (provider: LinkProvider) => {
    setLinkBusy(provider);
    const tokenRes = await getProviderIdToken(provider);
    if (!tokenRes.ok) {
      setLinkBusy(null);
      toast(tokenRes.error, { tone: "error" });
      return;
    }
    const r = await api.connectAccount(provider, tokenRes.idToken);
    setLinkBusy(null);
    if (r.status === "success") {
      linksResult.reload();
      toast(tc("states.savedToast"), { tone: "success" });
    } else if (r.error?.code === "STEP_UP_REQUIRED") {
      toast(t("linkStepUpRequired"), { tone: "error" });
    } else {
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  const doDisconnect = async (provider: LinkProvider) => {
    setLinkBusy(provider);
    const r = await api.disconnectAccount(provider);
    setLinkBusy(null);
    if (r.status === "success") {
      linksResult.reload();
      toast(tc("states.savedToast"), { tone: "success" });
    } else if (r.error?.code === "STEP_UP_REQUIRED") {
      toast(t("linkStepUpRequired"), { tone: "error" });
    } else {
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  return (
    <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
      <div className="mb-3.5 font-heading text-[15px] font-bold text-ink">{t("linkedAccountsTitle")}</div>
      <p className="mb-3 text-[12.5px] text-muted-faint">{t("linkedAccountsDesc")}</p>
      {linksResult.status === "loading" && <Loading label={tc("states.loading")} />}
      {linksResult.status === "error" && (
        <ErrorState onRetry={linksResult.reload} retryLabel={tc("actions.tryAgain")} />
      )}
      {linksResult.status === "success" &&
        (linksResult.data ?? []).filter((prov) => prov.available || prov.linked).map((prov, i, arr) => (
          <div key={prov.provider} className={cn("flex items-center gap-3.5 py-2.5", i < arr.length - 1 && "border-b border-subtle")}>
            <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-primary/10">
              <LinkIcon className="size-5 text-primary" aria-hidden />
            </span>
            <div className="flex-1">
              <div className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
                {prov.label}
                {prov.linked && <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-600">{t("linked")}</span>}
              </div>
              <div className="text-xs text-muted-faint">
                {prov.linked ? (prov.email ?? t("linkedNoEmail")) : t("notLinked")}
              </div>
            </div>
            {prov.linked ? (
              <button
                type="button"
                disabled={linkBusy !== null}
                onClick={() => doDisconnect(prov.provider)}
                className="text-[12.5px] font-extrabold text-orange-600 hover:underline disabled:opacity-50"
              >
                {linkBusy === prov.provider ? tc("states.loading") : t("disconnect")}
              </button>
            ) : (
              <button
                type="button"
                disabled={linkBusy !== null}
                onClick={() => doConnect(prov.provider)}
                className="rounded-[10px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
              >
                {linkBusy === prov.provider ? tc("states.loading") : t("connect")}
              </button>
            )}
          </div>
        ))}
      {linksResult.status === "success" && (linksResult.data ?? []).every((prov) => !prov.available && !prov.linked) && (
        <p className="text-[13px] text-muted-faint">{t("noProvidersConfigured")}</p>
      )}
    </div>
  );
}
