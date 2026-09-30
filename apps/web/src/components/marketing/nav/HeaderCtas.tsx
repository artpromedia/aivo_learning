"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Cta } from "../primitives/Cta";
import { appHostUrl } from "@/lib/marketing-links";
import { track, type AudiencePath } from "@/lib/marketing/analytics";

/**
 * Audience-aware header CTAs.
 *
 * GTM rule: the header must NEVER show three equally dominant calls to action.
 * The visitor's selected path decides which single CTA is primary; the others
 * demote to secondary or drop out entirely. Matrix of record:
 * docs/design/marketing-gtm-aligned-v2.md §9.
 *
 * The selected path is client state persisted for the session (not a cookie —
 * it is a UI preference, not tracking, and it must work before consent).
 */

const STORAGE_KEY = "aivo.marketing.audience";

type Config = {
  primary: { key: string; href: string; external?: boolean };
  secondary?: { key: string; href: string; external?: boolean };
};

const BY_PATH: Record<"unselected" | AudiencePath, Config> = {
  unselected: {
    primary: { key: "startFree", href: appHostUrl("/signup"), external: true },
    secondary: { key: "bookDiscoveryCall", href: "/institutions/discovery" },
  },
  family: {
    primary: { key: "startFree", href: appHostUrl("/signup"), external: true },
    secondary: { key: "familyPricing", href: "/families/pricing" },
  },
  institution: {
    primary: { key: "bookDiscoveryCall", href: "/institutions/discovery" },
    secondary: { key: "startFree", href: appHostUrl("/signup"), external: true },
  },
  partner: {
    primary: { key: "explorePartnership", href: "/partners/foundations" },
    secondary: { key: "bookDiscoveryCall", href: "/institutions/discovery" },
  },
};

export function useAudiencePath() {
  const [path, setPath] = React.useState<"unselected" | AudiencePath>("unselected");

  React.useEffect(() => {
    try {
      const v = window.sessionStorage.getItem(STORAGE_KEY);
      if (v === "family" || v === "institution" || v === "partner") setPath(v);
    } catch {
      /* storage blocked — the unselected default is correct */
    }
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<AudiencePath>).detail;
      if (next) setPath(next);
    };
    window.addEventListener("aivo:audience", onChange);
    return () => window.removeEventListener("aivo:audience", onChange);
  }, []);

  return path;
}

/** Called by the homepage audience cards. Broadcasts so the header re-renders. */
export function selectAudiencePath(next: AudiencePath): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* non-fatal */
  }
  window.dispatchEvent(new CustomEvent("aivo:audience", { detail: next }));
  track({ name: "audience_selected", path: next });
}

export function HeaderCtas() {
  const t = useTranslations("marketing.cta");
  const path = useAudiencePath();
  const config = BY_PATH[path];

  return (
    <div className="flex items-center gap-3">
      <a
        href={appHostUrl("/signin")}
        className="hidden font-body text-sm font-bold text-muted-strong transition hover:text-primary sm:inline"
      >
        {t("logIn")}
      </a>
      {config.secondary ? (
        <Cta
          href={config.secondary.href}
          external={config.secondary.external}
          variant="secondary"
          size="header"
          className="hidden 2xl:inline-flex"
        >
          {t(config.secondary.key)}
        </Cta>
      ) : null}
      <Cta href={config.primary.href} external={config.primary.external} variant="primary" size="header">
        {t(config.primary.key)}
      </Cta>
    </div>
  );
}
