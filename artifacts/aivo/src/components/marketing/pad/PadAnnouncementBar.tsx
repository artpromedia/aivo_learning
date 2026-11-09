"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { PadReserveLink } from "./PadReserveCta";

const DISMISS_KEY = "aivo-pad-announce-dismissed";

/**
 * Config-toggled announcement bar with a persisted
 * dismissal. Rendered above the marketing header on /aivo-pad only.
 */
export function PadAnnouncementBar() {
  const t = useTranslations("marketing.aivoPad");
  // Start hidden and reveal after the localStorage check so a dismissed bar
  // never flashes (server HTML carries no bar either way).
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    try {
      if (localStorage.getItem(DISMISS_KEY) !== "1") setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;
  return (
    <div className="bg-ink text-white">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-4 px-6 py-2.5">
        <span className="text-sm font-bold text-white/80">{t("announcement.text")}</span>
        <PadReserveLink
          placement="announcement"
          className="whitespace-nowrap rounded-pill border border-white/25 bg-white/15 px-4 py-1.5 text-sm font-extrabold text-white transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {t("common.cta")}
        </PadReserveLink>
        <button
          type="button"
          onClick={() => {
            setVisible(false);
            try {
              localStorage.setItem(DISMISS_KEY, "1");
            } catch {
              /* dismissal simply won't persist */
            }
          }}
          aria-label={t("announcement.dismiss")}
          className="p-1.5 text-lg leading-none text-white/70 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
