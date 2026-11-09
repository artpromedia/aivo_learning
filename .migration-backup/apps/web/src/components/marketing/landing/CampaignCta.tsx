"use client";

import * as React from "react";
import { Cta, type CtaProps } from "../primitives/Cta";
import { track } from "@/lib/marketing/analytics";
import { appHostUrl } from "@/lib/marketing-links";

/**
 * The campaign landing page's one primary action: every "Start on AIVO Free"
 * instance and the top-bar "Start free" pill lead to the SAME app-host signup
 * with Free preselected, carrying the ad's UTM parameters forward. On click it
 * fires `family_signup_started` (consent-gated and payload-safe at the
 * analytics choke point) and lets the anchor navigate — never preventDefault,
 * so a declined visitor still starts signup normally.
 *
 * `from` is the closed placement label; it carries no learner data.
 */
export type CampaignCtaPlacement = "start_hero" | "start_band" | "start_topbar";

/** Only these keys ride along, and only opaque, bounded values — the same shape as attribution ids. */
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
const UTM_VALUE = /^[A-Za-z0-9_.-]{1,64}$/;

/** The Free signup URL plus whichever allowlisted UTMs the landing URL carried. */
export function campaignSignupHref(search: string): string {
  const base = appHostUrl("/signup?plan=free");
  const incoming = new URLSearchParams(search);
  const carried = new URLSearchParams();
  for (const key of UTM_KEYS) {
    const value = incoming.get(key);
    if (value && UTM_VALUE.test(value)) carried.set(key, value);
  }
  const query = carried.toString();
  return query ? `${base}&${query}` : base;
}

export function CampaignCta({
  from,
  children,
  variant = "primary",
  size = "default",
  surface = "light",
  className,
}: {
  from: CampaignCtaPlacement;
  children: React.ReactNode;
  variant?: CtaProps["variant"];
  size?: CtaProps["size"];
  surface?: CtaProps["surface"];
  className?: string;
}) {
  // Server and first client render agree on the bare signup URL; the UTMs are
  // appended after hydration from the URL the ad actually landed on.
  const [href, setHref] = React.useState(() => appHostUrl("/signup?plan=free"));
  React.useEffect(() => {
    try {
      setHref(campaignSignupHref(window.location.search));
    } catch {
      /* URL parsing must never break the CTA — the bare signup link still works */
    }
  }, []);

  return (
    <Cta
      href={href}
      external
      variant={variant}
      size={size}
      surface={surface}
      className={className}
      onClick={() => track({ name: "family_signup_started", from })}
    >
      {children}
    </Cta>
  );
}
