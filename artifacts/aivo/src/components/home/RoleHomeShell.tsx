"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { trackHomeEvent } from "./contract";

/**
 * Page scaffold for a recomposed role home (doc 11). Zones render in strict
 * order — context header, L1, L2, L3 story, L4 utility — with the desktop
 * main+rail split (doc 09: `minmax(0,1fr) 340px` ≥1280, single column
 * below). The surrounding app shell keeps the only logo and nav.
 */
export function RoleHomeShell({
  role,
  header,
  primary,
  inbox,
  story,
  utility,
  rail,
  className,
}: {
  role: string;
  header: React.ReactNode;
  primary?: React.ReactNode;
  inbox?: React.ReactNode;
  story?: React.ReactNode;
  utility?: React.ReactNode;
  /** Secondary rail (context detail, NextSessionCard, role module, quiet meter). */
  rail?: React.ReactNode;
  className?: string;
}) {
  React.useEffect(() => {
    trackHomeEvent({ event: "home.viewed", role, platform: "web" });
  }, [role]);

  const main = (
    <div className="min-w-0 space-y-5">
      {primary ? <section data-home-primary>{primary}</section> : null}
      {inbox}
      {story}
      {utility}
    </div>
  );

  return (
    <div className={cn("space-y-6", className)}>
      {header}
      {rail ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          {main}
          <div className="min-w-0 space-y-5">{rail}</div>
        </div>
      ) : (
        main
      )}
    </div>
  );
}
