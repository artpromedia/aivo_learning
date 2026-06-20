"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LogIn } from "lucide-react";
import { useImpersonation, stopImpersonation } from "./impersonation";

/** App-wide banner shown while a platform admin is "logged in as" a user. */
export function ImpersonationBanner() {
  const t = useTranslations("admin.impersonation");
  const name = useImpersonation();
  if (!name) return null;
  return (
    <div className="flex items-center gap-3 border-b border-amber-200 bg-amber-100 px-5 py-2.5 sm:px-6" role="alert">
      <LogIn className="size-[17px] shrink-0 text-amber-700" aria-hidden />
      <span className="text-[13.5px] font-bold text-amber-900">{t("banner", { name })}</span>
      <button
        type="button"
        onClick={stopImpersonation}
        className="ml-auto rounded-[9px] bg-amber-800 px-3.5 py-1.5 text-[12.5px] font-extrabold text-white hover:bg-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
      >
        {t("exit")}
      </button>
    </div>
  );
}
