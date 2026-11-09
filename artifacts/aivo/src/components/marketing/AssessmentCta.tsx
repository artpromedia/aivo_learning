"use client";

import * as React from "react";
import { Cta } from "./primitives/Cta";
import { track } from "@/lib/marketing/analytics";
import type { SignupPlacement } from "@/lib/marketing/analytics";

/**
 * The free-assessment call to action, instrumented for acquisition
 * measurement. On click it fires `family_signup_started` (consent-gated and
 * payload-safe at the analytics choke point) and then lets the anchor navigate
 * to the SAME existing /signup destination — the event never blocks or delays
 * the handoff, and a declined visitor still starts signup normally.
 *
 * `from` is one of the catalogued CTA placements (event-schema.ts
 * SIGNUP_PLACEMENTS); it carries no learner data.
 */
export function AssessmentCta({
  href,
  from,
  children,
  size = "hero",
  surface = "light",
}: {
  href: string;
  from: SignupPlacement;
  children: React.ReactNode;
  size?: "hero" | "default";
  surface?: "light" | "dark";
}) {
  return (
    <Cta
      href={href}
      external
      variant="primary"
      size={size}
      surface={surface}
      onClick={() => track({ name: "family_signup_started", from })}
    >
      {children}
    </Cta>
  );
}
