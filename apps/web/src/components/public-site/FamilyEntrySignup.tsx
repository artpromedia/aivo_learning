"use client";

import { useEffect, useState, type ReactNode } from "react";
import { campaignSignupHref } from "@/components/marketing/landing/CampaignCta";
import { appHostUrl } from "@/lib/marketing-links";
import { track } from "@/lib/marketing/analytics";

type Props = {
  children: ReactNode;
  className: string;
} & (
  | { from: "get_started"; href: string }
  | { from: "start_hero" | "start_band" }
);

/** Keep the original placements, URL allowlist and consent-gated click without the legacy CTA styles. */
export function FamilyEntrySignup(props: Props) {
  const { from, children, className } = props;
  const campaign = from !== "get_started";
  const [campaignHref, setCampaignHref] = useState(() => appHostUrl("/signup?plan=free"));
  useEffect(() => {
    if (campaign) {
      try {
        setCampaignHref(campaignSignupHref(window.location.search));
      } catch {
        // Keep the server's free signup link when the incoming query cannot be read.
      }
    }
  }, [campaign]);

  return (
    <a
      href={props.from === "get_started" ? props.href : campaignHref}
      className={className}
      onClick={() => track({ name: "family_signup_started", from })}
    >
      {children}
    </a>
  );
}
