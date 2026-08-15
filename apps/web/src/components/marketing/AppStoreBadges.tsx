import * as React from "react";
import { getTranslations } from "next-intl/server";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/app-stores";

/* Brand marks from Simple Icons (CC0 1.0) — the official badge artwork can't be hotlinked
 * under the img-src 'self' CSP, so the glyphs are inlined. */
function AppleLogo(props: Readonly<React.SVGProps<SVGSVGElement>>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.037 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

function GooglePlayLogo(props: Readonly<React.SVGProps<SVGSVGElement>>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594zM1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924zm12.207 10.065l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973zm0 2.067l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z" />
    </svg>
  );
}

/**
 * App Store + Google Play download buttons for the mobile app, styled for the dark
 * final-CTA band on the landing page. Store URLs live in src/lib/app-stores.ts and
 * are null until an operator configures the live listing for the environment —
 * a badge that 404s is a false availability claim, so nothing renders until then.
 */
export async function AppStoreBadges() {
  if (!APP_STORE_URL && !PLAY_STORE_URL) return null;
  const t = await getTranslations("marketing.appDownload");
  const badge =
    "inline-flex items-center gap-2.5 rounded-pill bg-[#14101F]/80 px-5 py-3 font-heading text-[15px] font-semibold text-white ring-1 ring-white/25 transition hover:bg-[#14101F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary";
  return (
    <div className="mt-8 border-t border-white/15 pt-6">
      <p className="text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-white/75">{t("label")}</p>
      <div className="mt-3.5 flex flex-wrap justify-center gap-3">
        {APP_STORE_URL ? (
          <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className={badge}>
            <AppleLogo className="size-5" /> {t("appStore")}
          </a>
        ) : null}
        {PLAY_STORE_URL ? (
          <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" className={badge}>
            <GooglePlayLogo className="size-[18px]" /> {t("playStore")}
          </a>
        ) : null}
      </div>
    </div>
  );
}
